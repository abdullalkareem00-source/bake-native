//! The host end of the dev control protocol (version 1) that `bake dev` serves over TCP.
//!
//! Every message is one frame: a 4-byte big-endian length, that many bytes of UTF-8 JSON (the
//! header), then `header.len` payload bytes (none when `len` is absent or 0).
//!
//! The host sends (no payload):
//!   `{"type":"hello","platform":"windows"|"mac","protocol":1,"build":n}` once connected,
//!   `{"type":"shown","build":n,"ms":f,"phase":"hydrated"|"baked"}` when a build is on screen,
//!   `{"type":"applied","seq":n,"level":0|1|2|3,"ms":f}` after a `css`, `js` or `reload` frame,
//!   `{"type":"error","seq":n,"message":s,"needsReload":b}` when one could not be applied,
//!   `{"type":"console","level":"log"|"warn"|"error","text":s}` for each JS console line.
//!
//! The server sends:
//!   `{"type":"js","seq":n,"modules":[..],"len":n}` + a Hermes bytecode (or source) patch,
//!   `{"type":"css","seq":n,"key":s,"len":n}` + the stylesheet's UTF-8 text,
//!   `{"type":"reload","seq":n,"build":n,"dir":s}` to load the build in `dir` in this window,
//!   `{"type":"restart","seq":n}` to exit.
//!
//! [`DevClient`] owns the socket on two threads (one writes, one reads) and connects again when
//! the server goes away. Frames from the server go to the sink it was given, which hands them
//! to the UI thread ([`crate::host::DesktopHostHandle`]).

use std::collections::VecDeque;
use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpStream, ToSocketAddrs};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, mpsc};
use std::time::Duration;

use serde_json::{Value, json};

pub(crate) const PROTOCOL_VERSION: u32 = 1;

/// A header is a small JSON object and a payload one bundle or stylesheet: longer lengths are
/// not this protocol (a wrong port, a corrupt stream) and end the connection.
const MAX_HEADER_BYTES: usize = 1 << 20;
const MAX_PAYLOAD_BYTES: usize = 1 << 30;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const RECONNECT_DELAY: Duration = Duration::from_millis(500);
/// Frames kept for the next connection while there is none (the oldest go first).
const MAX_BACKLOG: usize = 256;
/// How often the writer looks at whether its connection ended while it has nothing to send.
const WRITER_POLL: Duration = Duration::from_millis(200);

/// The thrown message that asks for a full reload of the bundle (HMR cannot apply the patch).
pub(crate) const NEEDS_RELOAD_MARKER: &str = "__BAKE_HMR_RELOAD__";

/// A frame from the dev server.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum ServerFrame {
    /// A patch to evaluate on the live JS runtime.
    Js { seq: u32, modules: Vec<String>, bytes: Vec<u8> },
    /// The stylesheet named `key` is now `css`.
    Css { seq: u32, key: String, css: String },
    /// Load build `build` from `dir` in the same window.
    Reload { seq: u32, build: u32, dir: PathBuf },
    /// Exit, so `bake dev` can start the host again.
    Restart { seq: u32 },
}

/// A frame to the dev server.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum HostFrame {
    Hello { platform: &'static str, build: u32 },
    Shown { build: u32, ms: f64, phase: &'static str },
    Applied { seq: u32, level: u8, ms: f64 },
    Error { seq: u32, message: String, needs_reload: bool },
    Console { level: &'static str, text: String },
}

impl HostFrame {
    pub(crate) fn header(&self) -> Value {
        match self {
            Self::Hello { platform, build } => {
                json!({ "type": "hello", "platform": platform, "protocol": PROTOCOL_VERSION, "build": build })
            }
            Self::Shown { build, ms, phase } => json!({ "type": "shown", "build": build, "ms": ms, "phase": phase }),
            Self::Applied { seq, level, ms } => json!({ "type": "applied", "seq": seq, "level": level, "ms": ms }),
            Self::Error { seq, message, needs_reload } => {
                json!({ "type": "error", "seq": seq, "message": message, "needsReload": needs_reload })
            }
            Self::Console { level, text } => json!({ "type": "console", "level": level, "text": text }),
        }
    }

    /// The `error` frame for a JS patch that threw `message`.
    pub(crate) fn js_error(seq: u32, message: String) -> Self {
        let needs_reload = message.contains(NEEDS_RELOAD_MARKER);
        Self::Error { seq, message, needs_reload }
    }
}

/// The console level names of the levels the JS runtime reports (0 log and info, 1 warn, 2 error).
pub(crate) fn console_level_name(level: i32) -> &'static str {
    match level {
        1 => "warn",
        2 => "error",
        _ => "log",
    }
}

fn invalid(msg: impl Into<String>) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, msg.into())
}

/// Write one frame. `header.len` is set to the payload's length when there is a payload.
pub(crate) fn write_frame(w: &mut impl Write, header: &Value, payload: &[u8]) -> io::Result<()> {
    let mut header = header.clone();
    if !payload.is_empty() {
        header["len"] = json!(payload.len());
    }
    let text = header.to_string();
    let mut out = Vec::with_capacity(4 + text.len() + payload.len());
    out.extend_from_slice(&u32::try_from(text.len()).map_err(|_| invalid("header too long"))?.to_be_bytes());
    out.extend_from_slice(text.as_bytes());
    out.extend_from_slice(payload);
    w.write_all(&out)?;
    w.flush()
}

/// Read one frame: its header and its payload.
pub(crate) fn read_frame(r: &mut impl Read) -> io::Result<(Value, Vec<u8>)> {
    let mut len = [0u8; 4];
    r.read_exact(&mut len)?;
    let header_len = u32::from_be_bytes(len) as usize;
    if header_len == 0 || header_len > MAX_HEADER_BYTES {
        return Err(invalid(format!("dev frame header of {header_len} bytes")));
    }
    let mut text = vec![0u8; header_len];
    r.read_exact(&mut text)?;
    let header: Value = serde_json::from_slice(&text).map_err(|e| invalid(format!("dev frame header: {e}")))?;
    let payload_len = match header.get("len") {
        None | Some(Value::Null) => 0,
        Some(v) => v.as_u64().ok_or_else(|| invalid("dev frame `len` is not a length"))? as usize,
    };
    if payload_len > MAX_PAYLOAD_BYTES {
        return Err(invalid(format!("dev frame payload of {payload_len} bytes")));
    }
    let mut payload = vec![0u8; payload_len];
    r.read_exact(&mut payload)?;
    Ok((header, payload))
}

/// The server frame a header and its payload spell, or why they spell none.
pub(crate) fn parse_server_frame(header: &Value, payload: Vec<u8>) -> Result<ServerFrame, String> {
    let kind = header.get("type").and_then(Value::as_str).ok_or("dev frame without a type")?;
    let number = |name: &str| -> Result<u32, String> {
        header
            .get(name)
            .and_then(Value::as_u64)
            .and_then(|n| u32::try_from(n).ok())
            .ok_or_else(|| format!("dev `{kind}` frame without `{name}`"))
    };
    let string = |name: &str| -> Result<&str, String> {
        header.get(name).and_then(Value::as_str).ok_or_else(|| format!("dev `{kind}` frame without `{name}`"))
    };
    match kind {
        "js" => Ok(ServerFrame::Js {
            seq: number("seq")?,
            modules: header
                .get("modules")
                .and_then(Value::as_array)
                .map(|a| a.iter().filter_map(Value::as_str).map(str::to_owned).collect())
                .unwrap_or_default(),
            bytes: payload,
        }),
        "css" => Ok(ServerFrame::Css {
            seq: number("seq")?,
            key: string("key")?.to_owned(),
            css: String::from_utf8(payload).map_err(|_| "dev `css` frame is not UTF-8".to_owned())?,
        }),
        "reload" => Ok(ServerFrame::Reload {
            seq: number("seq")?,
            build: number("build")?,
            dir: PathBuf::from(string("dir")?),
        }),
        "restart" => Ok(ServerFrame::Restart { seq: number("seq")? }),
        other => Err(format!("unknown dev frame `{other}`")),
    }
}

/// `host:port` from `--dev-server` or `$BAKE_DEV_SERVER`; a `tcp://` prefix is accepted.
pub(crate) fn normalize_addr(addr: &str) -> Option<String> {
    let addr = addr.trim();
    let addr = addr.strip_prefix("tcp://").unwrap_or(addr).trim_end_matches('/');
    (!addr.is_empty()).then(|| addr.to_owned())
}

/// The connection to the dev server. Dropping it ends its threads.
pub(crate) struct DevClient {
    tx: mpsc::Sender<HostFrame>,
    build: Arc<AtomicU32>,
}

impl DevClient {
    /// Connect to `addr` on a background thread, and again whenever the connection ends. Each
    /// connection opens with `hello` for the build shown then ([`DevClient::set_build`]);
    /// `on_frame` gets every frame the server sends, on the reader thread.
    pub(crate) fn connect(
        addr: String,
        platform: &'static str,
        build: u32,
        on_frame: impl Fn(ServerFrame) + Send + Sync + 'static,
    ) -> Self {
        let (tx, rx) = mpsc::channel::<HostFrame>();
        let build = Arc::new(AtomicU32::new(build));
        let hello_build = build.clone();
        let on_frame: Arc<dyn Fn(ServerFrame) + Send + Sync> = Arc::new(on_frame);
        std::thread::Builder::new()
            .name("bake-dev-client".into())
            .spawn(move || run(&addr, platform, &hello_build, &rx, &on_frame))
            .expect("spawn the dev client thread");
        Self { tx, build }
    }

    /// Queue `frame` for the server. Frames queued while disconnected go out after the next
    /// `hello`.
    pub(crate) fn send(&self, frame: HostFrame) {
        let _ = self.tx.send(frame);
    }

    /// The build the next `hello` names (the one on screen).
    pub(crate) fn set_build(&self, build: u32) {
        self.build.store(build, Ordering::Release);
    }

    /// A sender for frames produced off the UI thread's host (the console callback).
    pub(crate) fn sender(&self) -> mpsc::Sender<HostFrame> {
        self.tx.clone()
    }
}

fn connect_once(addr: &str) -> io::Result<TcpStream> {
    let mut last = io::Error::new(io::ErrorKind::AddrNotAvailable, format!("{addr} names no address"));
    for sock in addr.to_socket_addrs()? {
        match TcpStream::connect_timeout(&sock, CONNECT_TIMEOUT) {
            Ok(stream) => {
                let _ = stream.set_nodelay(true);
                return Ok(stream);
            }
            Err(e) => last = e,
        }
    }
    Err(last)
}

/// The writer thread: one connection after another until the host drops its [`DevClient`].
fn run(
    addr: &str,
    platform: &'static str,
    build: &AtomicU32,
    rx: &mpsc::Receiver<HostFrame>,
    on_frame: &Arc<dyn Fn(ServerFrame) + Send + Sync>,
) {
    let mut reported: Option<String> = None;
    // Frames taken from the queue with no connection to carry them go out on the next.
    let mut backlog: VecDeque<HostFrame> = VecDeque::new();
    loop {
        let mut stream = match connect_once(addr) {
            Ok(stream) => {
                if reported.take().is_some() {
                    eprintln!("bake dev: connected to {addr}");
                }
                stream
            }
            Err(e) => {
                let msg = e.to_string();
                if reported.as_deref() != Some(msg.as_str()) {
                    eprintln!("bake dev: cannot reach the dev server at {addr}: {msg} (trying again)");
                    reported = Some(msg);
                }
                // Stop when the host is gone, else try again.
                match rx.recv_timeout(RECONNECT_DELAY) {
                    Err(mpsc::RecvTimeoutError::Disconnected) => return,
                    Ok(frame) => {
                        if backlog.len() == MAX_BACKLOG {
                            backlog.pop_front();
                        }
                        backlog.push_back(frame);
                    }
                    Err(mpsc::RecvTimeoutError::Timeout) => {}
                }
                continue;
            }
        };

        let alive = Arc::new(AtomicBool::new(true));
        let reader = stream.try_clone().map(|mut read_half| {
            let alive = alive.clone();
            let on_frame = on_frame.clone();
            std::thread::Builder::new().name("bake-dev-reader".into()).spawn(move || {
                loop {
                    match read_frame(&mut read_half) {
                        Ok((header, payload)) => match parse_server_frame(&header, payload) {
                            Ok(frame) => on_frame(frame),
                            // A frame this host does not know (a newer server) is skipped.
                            Err(why) => eprintln!("bake dev: {why}"),
                        },
                        Err(_) => break,
                    }
                }
                alive.store(false, Ordering::Release);
                let _ = read_half.shutdown(Shutdown::Both);
            })
        });
        if !matches!(reader, Ok(Ok(_))) {
            let _ = stream.shutdown(Shutdown::Both);
            std::thread::sleep(RECONNECT_DELAY);
            continue;
        }

        let hello = HostFrame::Hello { platform, build: build.load(Ordering::Acquire) };
        let mut ok = write_frame(&mut stream, &hello.header(), &[]).is_ok();
        while ok && alive.load(Ordering::Acquire) {
            let frame = match backlog.pop_front() {
                Some(frame) => frame,
                None => match rx.recv_timeout(WRITER_POLL) {
                    Ok(frame) => frame,
                    Err(mpsc::RecvTimeoutError::Timeout) => continue,
                    Err(mpsc::RecvTimeoutError::Disconnected) => {
                        let _ = stream.shutdown(Shutdown::Both);
                        return;
                    }
                },
            };
            if write_frame(&mut stream, &frame.header(), &[]).is_err() {
                backlog.push_front(frame);
                ok = false;
            }
        }
        let _ = stream.shutdown(Shutdown::Both);
        eprintln!("bake dev: the dev server at {addr} closed the connection (connecting again)");
        reported = Some(String::new());
        std::thread::sleep(RECONNECT_DELAY);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn round_trip(header: Value, payload: &[u8]) -> (Value, Vec<u8>) {
        let mut wire = Vec::new();
        write_frame(&mut wire, &header, payload).unwrap();
        let mut rest = wire.as_slice();
        let frame = read_frame(&mut rest).unwrap();
        assert!(rest.is_empty(), "one frame, read whole");
        frame
    }

    /// The bytes on the wire: big-endian header length, the JSON, the payload.
    #[test]
    fn a_frame_is_a_big_endian_length_a_json_header_and_its_payload() {
        let mut wire = Vec::new();
        write_frame(&mut wire, &json!({ "type": "css", "seq": 7, "key": "app.css" }), b".a{}").unwrap();
        let header_len = u32::from_be_bytes(wire[..4].try_into().unwrap()) as usize;
        let header: Value = serde_json::from_slice(&wire[4..4 + header_len]).unwrap();
        assert_eq!(header, json!({ "type": "css", "seq": 7, "key": "app.css", "len": 4 }));
        assert_eq!(&wire[4 + header_len..], b".a{}");

        // No payload, no `len`.
        let mut wire = Vec::new();
        write_frame(&mut wire, &HostFrame::Applied { seq: 7, level: 0, ms: 1.5 }.header(), &[]).unwrap();
        let header_len = u32::from_be_bytes(wire[..4].try_into().unwrap()) as usize;
        assert_eq!(wire.len(), 4 + header_len);
        let header: Value = serde_json::from_slice(&wire[4..]).unwrap();
        assert_eq!(header, json!({ "type": "applied", "seq": 7, "level": 0, "ms": 1.5 }));
    }

    #[test]
    fn host_frames_spell_the_protocol_s_headers() {
        assert_eq!(
            HostFrame::Hello { platform: "windows", build: 3 }.header(),
            json!({ "type": "hello", "platform": "windows", "protocol": 1, "build": 3 })
        );
        assert_eq!(
            HostFrame::Shown { build: 3, ms: 12.25, phase: "hydrated" }.header(),
            json!({ "type": "shown", "build": 3, "ms": 12.25, "phase": "hydrated" })
        );
        assert_eq!(
            HostFrame::js_error(4, "ReferenceError: x".into()).header(),
            json!({ "type": "error", "seq": 4, "message": "ReferenceError: x", "needsReload": false })
        );
        assert_eq!(
            HostFrame::js_error(5, "Error: __BAKE_HMR_RELOAD__ graph changed".into()).header()["needsReload"],
            json!(true)
        );
        assert_eq!(
            HostFrame::Console { level: console_level_name(1), text: "careful".into() }.header(),
            json!({ "type": "console", "level": "warn", "text": "careful" })
        );
        assert_eq!((console_level_name(0), console_level_name(2)), ("log", "error"));
    }

    #[test]
    fn server_frames_parse_with_their_payloads() {
        let (h, p) = round_trip(json!({ "type": "js", "seq": 1, "modules": ["src/App.tsx", "src/a.ts"] }), &[0xc6, 0x1f, 0]);
        assert_eq!(
            parse_server_frame(&h, p),
            Ok(ServerFrame::Js { seq: 1, modules: vec!["src/App.tsx".into(), "src/a.ts".into()], bytes: vec![0xc6, 0x1f, 0] })
        );
        let (h, p) = round_trip(json!({ "type": "css", "seq": 2, "key": "app.css" }), ".a { color: red }".as_bytes());
        assert_eq!(
            parse_server_frame(&h, p),
            Ok(ServerFrame::Css { seq: 2, key: "app.css".into(), css: ".a { color: red }".into() })
        );
        // An emptied stylesheet: no payload, `len` 0.
        let (h, p) = round_trip(json!({ "type": "css", "seq": 3, "key": "app.css", "len": 0 }), &[]);
        assert_eq!(parse_server_frame(&h, p), Ok(ServerFrame::Css { seq: 3, key: "app.css".into(), css: String::new() }));
        let (h, p) = round_trip(json!({ "type": "reload", "seq": 4, "build": 9, "dir": "C:/app/.bake/dev/9", "len": 0 }), &[]);
        assert_eq!(
            parse_server_frame(&h, p),
            Ok(ServerFrame::Reload { seq: 4, build: 9, dir: PathBuf::from("C:/app/.bake/dev/9") })
        );
        let (h, p) = round_trip(json!({ "type": "restart", "seq": 5, "len": 0 }), &[]);
        assert_eq!(parse_server_frame(&h, p), Ok(ServerFrame::Restart { seq: 5 }));
    }

    /// What is not a frame of this protocol is refused, never guessed at.
    #[test]
    fn malformed_frames_are_errors() {
        assert!(parse_server_frame(&json!({ "type": "nope", "seq": 1 }), vec![]).is_err());
        assert!(parse_server_frame(&json!({ "type": "css", "seq": 1 }), vec![]).is_err(), "no key");
        assert!(parse_server_frame(&json!({ "type": "css", "seq": 1, "key": "a" }), vec![0xff, 0xfe]).is_err());
        assert!(parse_server_frame(&json!({ "type": "reload", "seq": 1, "build": 2 }), vec![]).is_err(), "no dir");
        assert!(parse_server_frame(&json!({ "type": "js", "modules": [] }), vec![]).is_err(), "no seq");

        // A payload shorter than `len`, a header that is not JSON, and a length no header has.
        let mut wire = Vec::new();
        write_frame(&mut wire, &json!({ "type": "js", "seq": 1 }), b"abcdef").unwrap();
        wire.truncate(wire.len() - 2);
        assert!(read_frame(&mut wire.as_slice()).is_err());
        assert!(read_frame(&mut [0u8, 0, 0, 2, b'n', b'o'].as_slice()).is_err());
        assert!(read_frame(&mut [0xffu8, 0xff, 0xff, 0xff, b'{'].as_slice()).is_err());
        assert!(read_frame(&mut [0u8, 0, 0, 0].as_slice()).is_err());
    }

    #[test]
    fn dev_server_addresses_are_host_and_port() {
        assert_eq!(normalize_addr(" 127.0.0.1:5173 "), Some("127.0.0.1:5173".into()));
        assert_eq!(normalize_addr("tcp://localhost:9000/"), Some("localhost:9000".into()));
        assert_eq!(normalize_addr("  "), None);
    }
}
