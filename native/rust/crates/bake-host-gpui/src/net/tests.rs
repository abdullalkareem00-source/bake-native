use super::*;
use std::net::TcpListener;

#[test]
fn uploads_follow_redirects_without_replaying_discarded_bodies() {
    let bytes = [0, 255, 128];
    for (status, from, to) in [
        (301, "POST", "GET"),
        (302, "POST", "GET"),
        (303, "PUT", "GET"),
        (303, "HEAD", "HEAD"),
        (307, "POST", "POST"),
        (308, "POST", "POST"),
    ] {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/upload", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            for hop in 0..2 {
                let mut request = BufReader::new(listener.accept().unwrap().0);
                let mut lines = request.by_ref().lines().map(Result::unwrap);
                let first = lines.next().unwrap();
                let headers: HashMap<_, _> = lines
                    .take_while(|line| !line.is_empty())
                    .map(|line| {
                        let (key, value) = line.split_once(':').unwrap();
                        (key.to_lowercase(), value.trim().to_owned())
                    })
                    .collect();
                let keep = if hop == 0 {
                    from != "HEAD"
                } else {
                    to == "POST"
                };
                assert_eq!(headers.contains_key("content-length"), keep, "{status}");
                assert_eq!(headers.contains_key("content-type"), keep, "{status}");
                assert_eq!(headers["x-test"], "kept");
                if keep {
                    let mut body = [0; 3];
                    request.read_exact(&mut body).unwrap();
                    assert_eq!(body, bytes);
                }
                let socket = request.get_mut();
                if hop == 0 {
                    write!(socket, "HTTP/1.1 {status} Redirect\r\nLocation: /final\r\nContent-Length: 0\r\n\r\n").unwrap();
                } else {
                    assert_eq!(first, format!("{to} /final HTTP/1.1"), "{status}");
                    socket
                        .write_all(b"HTTP/1.1 204 No Content\r\n\r\n")
                        .unwrap();
                }
            }
        });
        let mut headers = vec![("X-Test".into(), "kept".into())];
        if from != "HEAD" {
            headers.push(("Content-Type".into(), "application/octet-stream".into()));
            headers.push(("Content-Length".into(), bytes.len().to_string()));
        }
        stream_request(
            &url,
            from,
            &headers,
            if from == "HEAD" { &[] } else { &bytes },
            &AtomicBool::new(false),
            Duration::from_secs(5),
            |status, _| assert_eq!(status, 204),
            |_| true,
        )
        .unwrap();
        server.join().unwrap();
    }
}

#[test]
fn rejects_truncated_binary_responses_including_incomplete_chunk_framing() {
    for (key, value, wire, valid) in [
        ("content-length", "4", &b"\x00\xff"[..], false),
        ("content-length", "2", b"\x00\xff", true),
        ("transfer-encoding", "chunked", b"2\r\n\x00\xff", false),
        ("transfer-encoding", "chunked", b"2\r\n\x00\xff\r\n", false),
        (
            "transfer-encoding",
            "chunked",
            b"2\r\n\x00\xff\r\n0\r\n",
            false,
        ),
        (
            "transfer-encoding",
            "chunked",
            b"2\r\n\x00\xff\r\n0\r\nX-Foo: bar\r\n\r\n",
            true,
        ),
    ] {
        let mut out = Vec::new();
        let result = pump_response_body(
            &mut BufReader::new(wire),
            200,
            "GET",
            &HashMap::from([(key.to_owned(), value.to_owned())]),
            &AtomicBool::new(false),
            std::time::Instant::now() + Duration::from_secs(1),
            |chunk| {
                out.extend_from_slice(chunk);
                true
            },
        );
        assert_eq!(result.is_ok(), valid, "{key}={value}, bytes {wire:?}");
        if valid {
            assert_eq!(out, [0, 255]);
        }
    }
}
