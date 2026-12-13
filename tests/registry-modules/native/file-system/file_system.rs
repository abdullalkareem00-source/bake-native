// FileSystem on Windows: std::fs sandboxed file I/O, temp handoff, pure-Rust base64 and WinInet
// HTTP downloads. Spec: FileSystem.native.ts next to this file. Copied into the app by
// `bake add file-system` (registry/modules/file-system); the app owns it.

use crate::file_system_spec::*;
use bake_runtime::modules::ModuleError;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub struct FileSystemModule {
    documents: PathBuf,
    cache: PathBuf,
    temp: PathBuf,
}

impl FileSystemModule {
    pub fn with_dirs(documents: PathBuf, cache: PathBuf, temp: PathBuf) -> Self {
        let _ = fs::create_dir_all(&documents);
        let _ = fs::create_dir_all(&cache);
        let _ = fs::create_dir_all(&temp);
        Self { documents, cache, temp }
    }
}

impl Default for FileSystemModule {
    fn default() -> Self {
        let base = std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(std::env::temp_dir)
            .join("BakeNative");
        Self::with_dirs(
            base.join("Documents"),
            base.join("Cache"),
            std::env::temp_dir().join("bakenative-tmp"),
        )
    }
}

impl FileSystemSpec for FileSystemModule {
    fn document_directory(&self) -> String {
        dir_uri(&self.documents)
    }

    fn cache_directory(&self) -> String {
        dir_uri(&self.cache)
    }

    fn temp_directory(&self) -> String {
        dir_uri(&self.temp)
    }

    fn to_temp_file(&self, uri: String) -> Result<FileInfo, ModuleError> {
        let handoff = self.temp.join("handoff");
        fs::create_dir_all(&handoff)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.toTempFile: {e}")))?;
        let stamp = unique_stamp();
        let lower = uri.to_ascii_lowercase();
        if lower.starts_with("http://") || lower.starts_with("https://") {
            let ext = url_extension(&uri);
            let name = if ext.is_empty() { stamp } else { format!("{stamp}.{ext}") };
            let dest = handoff.join(name);
            let result = self.download_file(uri, path_to_uri(&dest), None)?;
            if result.status < 200 || result.status >= 300 {
                let _ = fs::remove_file(&dest);
                return Err(ModuleError::new(
                    "E_FAILED",
                    format!("FileSystem.toTempFile: HTTP {}", result.status),
                ));
            }
            return Ok(file_info(&dest));
        }
        let source = resolve_path(&uri)?;
        if !source.exists() {
            return Err(ModuleError::new("E_NOT_FOUND", format!("FileSystem.toTempFile: \"{uri}\" does not exist")));
        }
        let ext = source.extension().and_then(|e| e.to_str()).unwrap_or("");
        let name = if ext.is_empty() { stamp } else { format!("{stamp}.{ext}") };
        let dest = handoff.join(name);
        fs::copy(&source, &dest)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.toTempFile: {e}")))?;
        Ok(file_info(&dest))
    }

    fn get_info(&self, uri: String) -> Result<FileInfo, ModuleError> {
        let path = resolve_path(&uri)?;
        Ok(file_info(&path))
    }

    fn read_as_string(&self, uri: String, options: Option<ReadOptions>) -> Result<String, ModuleError> {
        let path = resolve_path(&uri)?;
        if !path.exists() {
            return Err(ModuleError::new("E_NOT_FOUND", format!("FileSystem.readAsString: \"{uri}\" does not exist")));
        }
        let bytes = fs::read(&path)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.readAsString: {e}")))?;
        match options.and_then(|o| o.encoding).unwrap_or(FileEncoding::Utf8) {
            FileEncoding::Utf8 => String::from_utf8(bytes)
                .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.readAsString: invalid UTF-8: {e}"))),
            FileEncoding::Base64 => Ok(base64_encode(&bytes)),
        }
    }

    fn write_as_string(&self, uri: String, content: String, options: Option<WriteOptions>) -> Result<(), ModuleError> {
        let path = resolve_path(&uri)?;
        let bytes = match options.and_then(|o| o.encoding).unwrap_or(FileEncoding::Utf8) {
            FileEncoding::Utf8 => content.into_bytes(),
            FileEncoding::Base64 => base64_decode(&content)
                .map_err(|msg| ModuleError::new("E_ARGUMENT", format!("FileSystem.writeAsString: {msg}")))?,
        };
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.writeAsString: {e}")))?;
        }
        fs::write(&path, bytes)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.writeAsString: {e}")))
    }

    fn delete(&self, uri: String, options: Option<DeleteOptions>) -> Result<(), ModuleError> {
        let path = resolve_path(&uri)?;
        if !path.exists() {
            if options.and_then(|o| o.idempotent).unwrap_or(false) {
                return Ok(());
            }
            return Err(ModuleError::new("E_NOT_FOUND", format!("FileSystem.delete: \"{uri}\" does not exist")));
        }
        let res = if path.is_dir() {
            fs::remove_dir_all(&path)
        } else {
            fs::remove_file(&path)
        };
        res.map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.delete: {e}")))
    }

    fn copy(&self, from: String, to: String) -> Result<(), ModuleError> {
        let src = resolve_path(&from)?;
        let dst = resolve_path(&to)?;
        if !src.exists() {
            return Err(ModuleError::new("E_NOT_FOUND", format!("FileSystem.copy: \"{from}\" does not exist")));
        }
        copy_recursive(&src, &dst)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.copy: {e}")))
    }

    fn r#move(&self, from: String, to: String) -> Result<(), ModuleError> {
        let src = resolve_path(&from)?;
        let dst = resolve_path(&to)?;
        if !src.exists() {
            return Err(ModuleError::new("E_NOT_FOUND", format!("FileSystem.move: \"{from}\" does not exist")));
        }
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.move: {e}")))?;
        }
        if dst.exists() {
            let _ = if dst.is_dir() { fs::remove_dir_all(&dst) } else { fs::remove_file(&dst) };
        }
        if fs::rename(&src, &dst).is_err() {
            copy_recursive(&src, &dst)
                .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.move: {e}")))?;
            if src.is_dir() {
                fs::remove_dir_all(&src)
            } else {
                fs::remove_file(&src)
            }
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.move: {e}")))?;
        }
        Ok(())
    }

    fn make_directory(&self, uri: String, options: Option<MakeDirOptions>) -> Result<(), ModuleError> {
        let path = resolve_path(&uri)?;
        let res = if options.and_then(|o| o.intermediates).unwrap_or(false) {
            fs::create_dir_all(&path)
        } else {
            fs::create_dir(&path)
        };
        res.map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.makeDirectory: {e}")))
    }

    fn read_directory(&self, uri: String) -> Result<Vec<String>, ModuleError> {
        let path = resolve_path(&uri)?;
        if !path.exists() {
            return Err(ModuleError::new("E_NOT_FOUND", format!("FileSystem.readDirectory: \"{uri}\" does not exist")));
        }
        if !path.is_dir() {
            return Err(ModuleError::new("E_ARGUMENT", format!("FileSystem.readDirectory: \"{uri}\" is not a directory")));
        }
        let mut names = Vec::new();
        let entries = fs::read_dir(&path)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.readDirectory: {e}")))?;
        for entry in entries {
            let entry = entry.map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.readDirectory: {e}")))?;
            names.push(entry.file_name().to_string_lossy().into_owned());
        }
        names.sort();
        Ok(names)
    }

    fn download_file(
        &self,
        url: String,
        to: String,
        options: Option<DownloadOptions>,
    ) -> Result<DownloadResult, ModuleError> {
        let lower = url.to_ascii_lowercase();
        if !lower.starts_with("http://") && !lower.starts_with("https://") {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                format!("FileSystem.downloadFile: \"{url}\" must be an http or https URL"),
            ));
        }
        let dest = resolve_path(&to)?;
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.downloadFile: {e}")))?;
        }
        let headers = options.and_then(|o| o.headers).unwrap_or_default();
        let (status, resp_headers, body) = wininet::download(&url, &headers)?;
        fs::write(&dest, &body)
            .map_err(|e| ModuleError::new("E_FAILED", format!("FileSystem.downloadFile: {e}")))?;
        Ok(DownloadResult {
            uri: path_to_uri(&dest),
            status,
            headers: resp_headers,
        })
    }
}

fn copy_recursive(src: &Path, dst: &Path) -> std::io::Result<()> {
    if src.is_dir() {
        fs::create_dir_all(dst)?;
        for entry in fs::read_dir(src)? {
            let entry = entry?;
            copy_recursive(&entry.path(), &dst.join(entry.file_name()))?;
        }
        Ok(())
    } else {
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(src, dst)?;
        Ok(())
    }
}

fn unique_stamp() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{}-{}", std::process::id(), nanos)
}

fn url_extension(url: &str) -> &str {
    let clean = url.split(['?', '#']).next().unwrap_or(url);
    let last = clean.rsplit('/').next().unwrap_or("");
    last.rsplit_once('.').map(|(_, ext)| ext).unwrap_or("")
}

fn path_to_uri(path: &Path) -> String {
    let norm = path.to_string_lossy().replace('\\', "/");
    if norm.starts_with('/') {
        format!("file://{norm}")
    } else {
        format!("file:///{norm}")
    }
}

fn dir_uri(path: &Path) -> String {
    let u = path_to_uri(path);
    if u.ends_with('/') { u } else { format!("{u}/") }
}

fn resolve_path(raw: &str) -> Result<PathBuf, ModuleError> {
    if raw.is_empty() {
        return Err(ModuleError::new("E_ARGUMENT", "FileSystem: URI must not be empty"));
    }
    if let Some(rest) = raw.strip_prefix("file:///") {
        // Windows drive path (file:///C:/...) vs Unix path (file:///tmp/...)
        let bytes = rest.as_bytes();
        if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
            return Ok(PathBuf::from(rest.replace('/', "\\")));
        }
        return Ok(PathBuf::from(format!("/{rest}")));
    }
    if let Some(rest) = raw.strip_prefix("file://") {
        return Ok(PathBuf::from(rest));
    }
    if raw.contains("://") {
        return Err(ModuleError::new("E_ARGUMENT", format!("FileSystem: unsupported URI scheme in \"{raw}\"")));
    }
    Ok(PathBuf::from(raw))
}

fn mime_for_ext(ext: &str) -> Option<String> {
    let m = match ext.to_ascii_lowercase().as_str() {
        "txt" => "text/plain",
        "json" => "application/json",
        "html" | "htm" => "text/html",
        "css" => "text/css",
        "js" => "application/javascript",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        "mp4" => "video/mp4",
        "mp3" => "audio/mpeg",
        "zip" => "application/zip",
        _ => return None,
    };
    Some(m.to_string())
}

fn file_info(path: &Path) -> FileInfo {
    match fs::metadata(path) {
        Err(_) => FileInfo {
            exists: false,
            uri: path_to_uri(path),
            isDirectory: false,
            size: None,
            modificationTime: None,
            mimeType: None,
        },
        Ok(meta) => {
            let is_dir = meta.is_dir();
            let size = if is_dir { None } else { Some(meta.len() as i64) };
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs_f64());
            let mime = if is_dir {
                None
            } else {
                path.extension().and_then(|e| mime_for_ext(&e.to_string_lossy()))
            };
            FileInfo {
                exists: true,
                uri: path_to_uri(path),
                isDirectory: is_dir,
                size,
                modificationTime: mtime,
                mimeType: mime,
            }
        }
    }
}

const B64_TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

fn base64_encode(input: &[u8]) -> String {
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(B64_TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(B64_TABLE[((n >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 { B64_TABLE[((n >> 6) & 0x3f) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { B64_TABLE[(n & 0x3f) as usize] as char } else { '=' });
    }
    out
}

fn base64_decode(input: &str) -> Result<Vec<u8>, &'static str> {
    let filtered: Vec<u8> = input.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
    if filtered.len() % 4 != 0 {
        return Err("invalid base64 length");
    }
    let val = |b: u8| -> Result<u32, &'static str> {
        match b {
            b'A'..=b'Z' => Ok((b - b'A') as u32),
            b'a'..=b'z' => Ok((b - b'a' + 26) as u32),
            b'0'..=b'9' => Ok((b - b'0' + 52) as u32),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err("invalid base64 character"),
        }
    };
    let mut out = Vec::with_capacity((filtered.len() / 4) * 3);
    for chunk in filtered.chunks_exact(4) {
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        let c = if chunk[2] == b'=' { 0 } else { val(chunk[2])? };
        let d = if chunk[3] == b'=' { 0 } else { val(chunk[3])? };
        let n = (a << 18) | (b << 12) | (c << 6) | d;
        out.push(((n >> 16) & 0xff) as u8);
        if chunk[2] != b'=' {
            out.push(((n >> 8) & 0xff) as u8);
        }
        if chunk[3] != b'=' {
            out.push((n & 0xff) as u8);
        }
    }
    Ok(out)
}

mod wininet {
    use bake_runtime::modules::ModuleError;
    use std::collections::HashMap;
    use std::ffi::c_void;

    const INTERNET_OPEN_TYPE_PRECONFIG: u32 = 0;
    const INTERNET_FLAG_RELOAD: u32 = 0x8000_0000;
    const HTTP_QUERY_STATUS_CODE: u32 = 19;
    const HTTP_QUERY_RAW_HEADERS_CRLF: u32 = 22;
    const HTTP_QUERY_FLAG_NUMBER: u32 = 0x2000_0000;

    #[link(name = "wininet")]
    unsafe extern "system" {
        fn InternetOpenW(
            agent: *const u16,
            access_type: u32,
            proxy: *const u16,
            proxy_bypass: *const u16,
            flags: u32,
        ) -> *mut c_void;
        fn InternetOpenUrlW(
            internet: *mut c_void,
            url: *const u16,
            headers: *const u16,
            headers_len: u32,
            flags: u32,
            context: usize,
        ) -> *mut c_void;
        fn HttpQueryInfoW(
            request: *mut c_void,
            info_level: u32,
            buffer: *mut c_void,
            buffer_len: *mut u32,
            index: *mut u32,
        ) -> i32;
        fn InternetReadFile(
            file: *mut c_void,
            buffer: *mut c_void,
            to_read: u32,
            read: *mut u32,
        ) -> i32;
        fn InternetCloseHandle(handle: *mut c_void) -> i32;
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn download(
        url: &str,
        headers: &HashMap<String, String>,
    ) -> Result<(i64, HashMap<String, String>, Vec<u8>), ModuleError> {
        let agent = wide("BakeNative/1.0");
        let session = unsafe {
            InternetOpenW(agent.as_ptr(), INTERNET_OPEN_TYPE_PRECONFIG, std::ptr::null(), std::ptr::null(), 0)
        };
        if session.is_null() {
            return Err(ModuleError::new("E_FAILED", "FileSystem.downloadFile: InternetOpenW failed"));
        }
        let header_str: String = headers.iter().map(|(k, v)| format!("{k}: {v}\r\n")).collect();
        let header_w = if header_str.is_empty() { None } else { Some(wide(&header_str)) };
        let url_w = wide(url);
        let req = unsafe {
            InternetOpenUrlW(
                session,
                url_w.as_ptr(),
                header_w.as_ref().map_or(std::ptr::null(), |v| v.as_ptr()),
                header_w.as_ref().map_or(0, |v| (v.len() - 1) as u32),
                INTERNET_FLAG_RELOAD,
                0,
            )
        };
        if req.is_null() {
            unsafe { InternetCloseHandle(session) };
            return Err(ModuleError::new("E_FAILED", format!("FileSystem.downloadFile: could not open \"{url}\"")));
        }

        let mut status: u32 = 200;
        let mut status_len = std::mem::size_of::<u32>() as u32;
        let mut index = 0u32;
        unsafe {
            HttpQueryInfoW(
                req,
                HTTP_QUERY_STATUS_CODE | HTTP_QUERY_FLAG_NUMBER,
                (&mut status as *mut u32).cast(),
                &mut status_len,
                &mut index,
            );
        }

        let mut resp_headers = HashMap::new();
        let mut hlen = 0u32;
        index = 0;
        unsafe {
            HttpQueryInfoW(req, HTTP_QUERY_RAW_HEADERS_CRLF, std::ptr::null_mut(), &mut hlen, &mut index);
        }
        if hlen > 0 {
            let mut hbuf = vec![0u16; (hlen as usize).div_ceil(2) + 1];
            index = 0;
            if unsafe {
                HttpQueryInfoW(req, HTTP_QUERY_RAW_HEADERS_CRLF, hbuf.as_mut_ptr().cast(), &mut hlen, &mut index)
            } != 0
            {
                let raw = String::from_utf16_lossy(&hbuf[..(hlen as usize / 2)]);
                for line in raw.lines().skip(1) {
                    if let Some((k, v)) = line.split_once(':') {
                        resp_headers.insert(k.trim().to_string(), v.trim().to_string());
                    }
                }
            }
        }

        let mut body = Vec::new();
        let mut chunk = [0u8; 16384];
        loop {
            let mut read = 0u32;
            let ok = unsafe { InternetReadFile(req, chunk.as_mut_ptr().cast(), chunk.len() as u32, &mut read) };
            if ok == 0 || read == 0 {
                break;
            }
            body.extend_from_slice(&chunk[..read as usize]);
        }

        unsafe {
            InternetCloseHandle(req);
            InternetCloseHandle(session);
        }
        Ok((status as i64, resp_headers, body))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_utf8_base64_copy_move_and_delete() {
        let root = std::env::temp_dir().join(format!("bakenative-fs-test-{}", unique_stamp()));
        let fs_mod = FileSystemModule::with_dirs(root.join("docs"), root.join("cache"), root.join("tmp"));

        let file_uri = format!("{}hello.txt", fs_mod.document_directory());
        fs_mod.write_as_string(file_uri.clone(), "hello world".into(), None).unwrap();
        assert_eq!(fs_mod.read_as_string(file_uri.clone(), None).unwrap(), "hello world");

        let b64 = fs_mod
            .read_as_string(file_uri.clone(), Some(ReadOptions { encoding: Some(FileEncoding::Base64) }))
            .unwrap();
        assert_eq!(b64, "aGVsbG8gd29ybGQ=");

        let info = fs_mod.get_info(file_uri.clone()).unwrap();
        assert!(info.exists);
        assert!(!info.isDirectory);
        assert_eq!(info.size, Some(11));

        let temp_info = fs_mod.to_temp_file(file_uri.clone()).unwrap();
        assert!(temp_info.exists);
        assert_eq!(fs_mod.read_as_string(temp_info.uri, None).unwrap(), "hello world");

        let copy_uri = format!("{}copy.txt", fs_mod.cache_directory());
        fs_mod.copy(file_uri.clone(), copy_uri.clone()).unwrap();
        let moved_uri = format!("{}moved.txt", fs_mod.cache_directory());
        fs_mod.r#move(copy_uri.clone(), moved_uri.clone()).unwrap();
        assert!(!fs_mod.get_info(copy_uri).unwrap().exists);
        assert!(fs_mod.get_info(moved_uri.clone()).unwrap().exists);

        fs_mod.delete(moved_uri.clone(), None).unwrap();
        assert!(fs_mod.delete(moved_uri, Some(DeleteOptions { idempotent: Some(true) })).is_ok());

        let _ = fs::remove_dir_all(&root);
    }
}
