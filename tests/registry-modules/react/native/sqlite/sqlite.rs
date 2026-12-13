// Sqlite on Windows: dynamically loads the system winsqlite3.dll (shipped with Windows 10/11)
// via LoadLibraryW / GetProcAddress — zero external crates. Spec: Sqlite.native.ts next to this
// file. Copied into the app by `bake add sqlite` (registry/modules/sqlite); the app owns it.

use std::collections::HashMap;
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};

use crate::sqlite_spec::*;
use bake_runtime::modules::{Any, ModuleError};

struct DbPtr(*mut c_void);
unsafe impl Send for DbPtr {}

pub struct SqliteModule {
    next_id: AtomicU64,
    databases: Mutex<HashMap<String, DbPtr>>,
}

impl Default for SqliteModule {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
            databases: Mutex::new(HashMap::new()),
        }
    }
}

impl Drop for SqliteModule {
    fn drop(&mut self) {
        if let Ok(api) = winsqlite::api() {
            let mut map = self.databases.lock().unwrap();
            for (_, db) in map.drain() {
                unsafe { (api.close_v2)(db.0) };
            }
        }
    }
}

impl SqliteSpec for SqliteModule {
    fn open(&self, name: String) -> Result<String, ModuleError> {
        if name.is_empty() {
            return Err(ModuleError::new("E_ARGUMENT", "Sqlite.open: database name is empty"));
        }
        let api = winsqlite::api()?;
        let path = if name == ":memory:" || name.contains('\\') || name.contains('/') || name.contains(':') {
            name
        } else {
            let dir = default_db_dir();
            let _ = std::fs::create_dir_all(&dir);
            dir.join(name).to_string_lossy().into_owned()
        };
        let c_path = CString::new(path).map_err(|_| ModuleError::new("E_ARGUMENT", "Sqlite.open: path has NUL byte"))?;
        let mut db: *mut c_void = std::ptr::null_mut();
        let flags = winsqlite::SQLITE_OPEN_READWRITE | winsqlite::SQLITE_OPEN_CREATE | winsqlite::SQLITE_OPEN_FULLMUTEX;
        let rc = unsafe { (api.open_v2)(c_path.as_ptr(), &mut db, flags, std::ptr::null()) };
        if rc != winsqlite::SQLITE_OK || db.is_null() {
            let msg = if !db.is_null() {
                let s = winsqlite::err_msg(api, db);
                unsafe { (api.close_v2)(db) };
                s
            } else {
                format!("sqlite3_open_v2 failed ({rc})")
            };
            return Err(ModuleError::new("E_FAILED", format!("Sqlite.open: {msg}")));
        }
        let handle = format!("db-{}", self.next_id.fetch_add(1, Ordering::Relaxed));
        self.databases.lock().unwrap().insert(handle.clone(), DbPtr(db));
        Ok(handle)
    }

    fn close(&self, handle: String) -> Result<(), ModuleError> {
        let api = winsqlite::api()?;
        let db = self.databases.lock().unwrap().remove(&handle);
        if let Some(db) = db {
            let rc = unsafe { (api.close_v2)(db.0) };
            if rc != winsqlite::SQLITE_OK {
                return Err(ModuleError::new("E_FAILED", format!("Sqlite.close failed ({rc})")));
            }
        }
        Ok(())
    }

    fn execute(&self, handle: String, sql: String, params: Option<Vec<Any>>) -> Result<SqliteExecuteResult, ModuleError> {
        if sql.trim().is_empty() {
            return Err(ModuleError::new("E_ARGUMENT", "Sqlite.execute: SQL statement is empty"));
        }
        let api = winsqlite::api()?;
        let map = self.databases.lock().unwrap();
        let db = map
            .get(&handle)
            .ok_or_else(|| ModuleError::new("E_ARGUMENT", format!("Sqlite: unknown handle \"{handle}\"")))?
            .0;

        let c_sql = CString::new(sql).map_err(|_| ModuleError::new("E_ARGUMENT", "Sqlite.execute: SQL has NUL byte"))?;
        let mut stmt: *mut c_void = std::ptr::null_mut();
        if unsafe { (api.prepare_v2)(db, c_sql.as_ptr(), -1, &mut stmt, std::ptr::null_mut()) } != winsqlite::SQLITE_OK {
            return Err(ModuleError::new("E_FAILED", format!("Sqlite.execute: {}", winsqlite::err_msg(api, db))));
        }
        if stmt.is_null() {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Sqlite.execute: SQL contains no executable statement",
            ));
        }

        let res = (|| -> Result<SqliteExecuteResult, ModuleError> {
            winsqlite::bind_params(api, stmt, &params.unwrap_or_default())?;
            loop {
                let rc = unsafe { (api.step)(stmt) };
                if rc == winsqlite::SQLITE_DONE {
                    break;
                }
                if rc == winsqlite::SQLITE_ROW {
                    continue;
                }
                return Err(ModuleError::new("E_FAILED", format!("Sqlite.execute: {}", winsqlite::err_msg(api, db))));
            }
            let changes = unsafe { (api.changes)(db) } as i64;
            let row_id = unsafe { (api.last_insert_rowid)(db) };
            Ok(SqliteExecuteResult {
                changes,
                lastInsertRowId: row_id,
            })
        })();
        unsafe { (api.finalize)(stmt) };
        res
    }

    fn query(&self, handle: String, sql: String, params: Option<Vec<Any>>) -> Result<SqliteQueryResult, ModuleError> {
        if sql.trim().is_empty() {
            return Err(ModuleError::new("E_ARGUMENT", "Sqlite.query: SQL statement is empty"));
        }
        let api = winsqlite::api()?;
        let map = self.databases.lock().unwrap();
        let db = map
            .get(&handle)
            .ok_or_else(|| ModuleError::new("E_ARGUMENT", format!("Sqlite: unknown handle \"{handle}\"")))?
            .0;

        let c_sql = CString::new(sql).map_err(|_| ModuleError::new("E_ARGUMENT", "Sqlite.query: SQL has NUL byte"))?;
        let mut stmt: *mut c_void = std::ptr::null_mut();
        if unsafe { (api.prepare_v2)(db, c_sql.as_ptr(), -1, &mut stmt, std::ptr::null_mut()) } != winsqlite::SQLITE_OK {
            return Err(ModuleError::new("E_FAILED", format!("Sqlite.query: {}", winsqlite::err_msg(api, db))));
        }
        if stmt.is_null() {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Sqlite.query: SQL contains no executable statement",
            ));
        }

        let res = (|| -> Result<SqliteQueryResult, ModuleError> {
            winsqlite::bind_params(api, stmt, &params.unwrap_or_default())?;
            let col_count = unsafe { (api.column_count)(stmt) };
            let mut columns = Vec::with_capacity(col_count.max(0) as usize);
            for i in 0..col_count {
                let ptr = unsafe { (api.column_name)(stmt, i) };
                let name = if ptr.is_null() {
                    format!("col_{i}")
                } else {
                    unsafe { CStr::from_ptr(ptr) }.to_string_lossy().into_owned()
                };
                columns.push(name);
            }

            let mut rows = Vec::new();
            loop {
                let rc = unsafe { (api.step)(stmt) };
                if rc == winsqlite::SQLITE_DONE {
                    break;
                }
                if rc != winsqlite::SQLITE_ROW {
                    return Err(ModuleError::new("E_FAILED", format!("Sqlite.query: {}", winsqlite::err_msg(api, db))));
                }
                let mut row = Vec::with_capacity(col_count.max(0) as usize);
                for i in 0..col_count {
                    let col_type = unsafe { (api.column_type)(stmt, i) };
                    let val: Any = match col_type {
                        winsqlite::SQLITE_INTEGER => serde_json::json!(unsafe { (api.column_int64)(stmt, i) }),
                        winsqlite::SQLITE_FLOAT => serde_json::json!(unsafe { (api.column_double)(stmt, i) }),
                        winsqlite::SQLITE_TEXT => {
                            let ptr = unsafe { (api.column_text)(stmt, i) };
                            if ptr.is_null() {
                                Any::Null
                            } else {
                                serde_json::json!(unsafe { CStr::from_ptr(ptr.cast()) }.to_string_lossy())
                            }
                        }
                        winsqlite::SQLITE_BLOB => {
                            let len = unsafe { (api.column_bytes)(stmt, i) };
                            let ptr = unsafe { (api.column_blob)(stmt, i) };
                            if len > 0 && !ptr.is_null() {
                                let bytes = unsafe { std::slice::from_raw_parts(ptr, len as usize) };
                                serde_json::json!(encode_base64(bytes))
                            } else {
                                serde_json::json!("")
                            }
                        }
                        _ => Any::Null,
                    };
                    row.push(val);
                }
                rows.push(row);
            }
            Ok(SqliteQueryResult { columns, rows })
        })();
        unsafe { (api.finalize)(stmt) };
        res
    }

    fn execute_batch(&self, handle: String, statements: Vec<String>) -> Result<(), ModuleError> {
        let api = winsqlite::api()?;
        let map = self.databases.lock().unwrap();
        let db = map
            .get(&handle)
            .ok_or_else(|| ModuleError::new("E_ARGUMENT", format!("Sqlite: unknown handle \"{handle}\"")))?
            .0;

        winsqlite::exec_raw(api, db, "BEGIN IMMEDIATE")?;
        for sql in &statements {
            if let Err(err) = winsqlite::exec_raw(api, db, sql) {
                let _ = winsqlite::exec_raw(api, db, "ROLLBACK");
                return Err(err);
            }
        }
        winsqlite::exec_raw(api, db, "COMMIT")
    }
}

fn default_db_dir() -> PathBuf {
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        return PathBuf::from(local).join("BakeNative").join("sqlite");
    }
    if let Some(home) = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")) {
        return PathBuf::from(home).join("BakeNative").join("sqlite");
    }
    std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("BakeNative")
        .join("sqlite")
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

mod winsqlite {
    use super::*;

    pub const SQLITE_OK: c_int = 0;
    pub const SQLITE_ROW: c_int = 100;
    pub const SQLITE_DONE: c_int = 101;
    pub const SQLITE_INTEGER: c_int = 1;
    pub const SQLITE_FLOAT: c_int = 2;
    pub const SQLITE_TEXT: c_int = 3;
    pub const SQLITE_BLOB: c_int = 4;
    pub const SQLITE_OPEN_READWRITE: c_int = 0x0000_0002;
    pub const SQLITE_OPEN_CREATE: c_int = 0x0000_0004;
    pub const SQLITE_OPEN_FULLMUTEX: c_int = 0x0001_0000;
    const SQLITE_TRANSIENT: isize = -1;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn LoadLibraryW(name: *const u16) -> *mut c_void;
        fn GetProcAddress(module: *mut c_void, proc_name: *const u8) -> *const c_void;
    }

    pub struct Api {
        pub open_v2: unsafe extern "C" fn(*const c_char, *mut *mut c_void, c_int, *const c_char) -> c_int,
        pub close_v2: unsafe extern "C" fn(*mut c_void) -> c_int,
        pub exec: unsafe extern "C" fn(*mut c_void, *const c_char, *const c_void, *mut c_void, *mut *mut c_char) -> c_int,
        pub free: unsafe extern "C" fn(*mut c_void),
        pub errmsg: unsafe extern "C" fn(*mut c_void) -> *const c_char,
        pub prepare_v2: unsafe extern "C" fn(*mut c_void, *const c_char, c_int, *mut *mut c_void, *mut *const c_char) -> c_int,
        pub finalize: unsafe extern "C" fn(*mut c_void) -> c_int,
        pub step: unsafe extern "C" fn(*mut c_void) -> c_int,
        pub changes: unsafe extern "C" fn(*mut c_void) -> c_int,
        pub last_insert_rowid: unsafe extern "C" fn(*mut c_void) -> i64,
        pub bind_null: unsafe extern "C" fn(*mut c_void, c_int) -> c_int,
        pub bind_int64: unsafe extern "C" fn(*mut c_void, c_int, i64) -> c_int,
        pub bind_double: unsafe extern "C" fn(*mut c_void, c_int, f64) -> c_int,
        pub bind_text: unsafe extern "C" fn(*mut c_void, c_int, *const c_char, c_int, isize) -> c_int,
        pub column_count: unsafe extern "C" fn(*mut c_void) -> c_int,
        pub column_name: unsafe extern "C" fn(*mut c_void, c_int) -> *const c_char,
        pub column_type: unsafe extern "C" fn(*mut c_void, c_int) -> c_int,
        pub column_int64: unsafe extern "C" fn(*mut c_void, c_int) -> i64,
        pub column_double: unsafe extern "C" fn(*mut c_void, c_int) -> f64,
        pub column_text: unsafe extern "C" fn(*mut c_void, c_int) -> *const u8,
        pub column_blob: unsafe extern "C" fn(*mut c_void, c_int) -> *const u8,
        pub column_bytes: unsafe extern "C" fn(*mut c_void, c_int) -> c_int,
    }

    static API: OnceLock<Result<Api, String>> = OnceLock::new();

    pub fn api() -> Result<&'static Api, ModuleError> {
        API.get_or_init(load_api)
            .as_ref()
            .map_err(|msg| ModuleError::new("E_UNAVAILABLE", msg.clone()))
    }

    fn load_api() -> Result<Api, String> {
        let dll: Vec<u16> = "winsqlite3.dll\0".encode_utf16().collect();
        let lib = unsafe { LoadLibraryW(dll.as_ptr()) };
        if lib.is_null() {
            return Err("Windows: winsqlite3.dll could not be loaded".into());
        }
        macro_rules! sym {
            ($name:literal) => {{
                let p = unsafe { GetProcAddress(lib, concat!($name, "\0").as_ptr()) };
                if p.is_null() {
                    return Err(format!("winsqlite3.dll is missing symbol {}", $name));
                }
                unsafe { std::mem::transmute(p) }
            }};
        }
        Ok(Api {
            open_v2: sym!("sqlite3_open_v2"),
            close_v2: sym!("sqlite3_close_v2"),
            exec: sym!("sqlite3_exec"),
            free: sym!("sqlite3_free"),
            errmsg: sym!("sqlite3_errmsg"),
            prepare_v2: sym!("sqlite3_prepare_v2"),
            finalize: sym!("sqlite3_finalize"),
            step: sym!("sqlite3_step"),
            changes: sym!("sqlite3_changes"),
            last_insert_rowid: sym!("sqlite3_last_insert_rowid"),
            bind_null: sym!("sqlite3_bind_null"),
            bind_int64: sym!("sqlite3_bind_int64"),
            bind_double: sym!("sqlite3_bind_double"),
            bind_text: sym!("sqlite3_bind_text"),
            column_count: sym!("sqlite3_column_count"),
            column_name: sym!("sqlite3_column_name"),
            column_type: sym!("sqlite3_column_type"),
            column_int64: sym!("sqlite3_column_int64"),
            column_double: sym!("sqlite3_column_double"),
            column_text: sym!("sqlite3_column_text"),
            column_blob: sym!("sqlite3_column_blob"),
            column_bytes: sym!("sqlite3_column_bytes"),
        })
    }

    pub fn err_msg(api: &Api, db: *mut c_void) -> String {
        let ptr = unsafe { (api.errmsg)(db) };
        if ptr.is_null() {
            "SQLite error".into()
        } else {
            unsafe { CStr::from_ptr(ptr) }.to_string_lossy().into_owned()
        }
    }

    pub fn exec_raw(api: &Api, db: *mut c_void, sql: &str) -> Result<(), ModuleError> {
        let c_sql = CString::new(sql).map_err(|_| ModuleError::new("E_ARGUMENT", "Sqlite: SQL has NUL byte"))?;
        let mut err_ptr: *mut c_char = std::ptr::null_mut();
        let rc = unsafe { (api.exec)(db, c_sql.as_ptr(), std::ptr::null(), std::ptr::null_mut(), &mut err_ptr) };
        if rc != SQLITE_OK {
            let msg = if !err_ptr.is_null() {
                let s = unsafe { CStr::from_ptr(err_ptr) }.to_string_lossy().into_owned();
                unsafe { (api.free)(err_ptr.cast()) };
                s
            } else {
                err_msg(api, db)
            };
            return Err(ModuleError::new("E_FAILED", format!("Sqlite: {msg}")));
        }
        Ok(())
    }

    pub fn bind_params(api: &Api, stmt: *mut c_void, params: &[Any]) -> Result<(), ModuleError> {
        for (i, v) in params.iter().enumerate() {
            let idx = (i + 1) as c_int;
            let rc = match v {
                Any::Null => unsafe { (api.bind_null)(stmt, idx) },
                Any::Bool(b) => unsafe { (api.bind_int64)(stmt, idx, if *b { 1 } else { 0 }) },
                Any::Number(n) => {
                    if let Some(iv) = n.as_i64() {
                        unsafe { (api.bind_int64)(stmt, idx, iv) }
                    } else {
                        unsafe { (api.bind_double)(stmt, idx, n.as_f64().unwrap_or(0.0)) }
                    }
                }
                Any::String(s) => {
                    unsafe { (api.bind_text)(stmt, idx, s.as_ptr().cast(), s.len() as c_int, SQLITE_TRANSIENT) }
                }
                other => {
                    let s = other.to_string();
                    unsafe { (api.bind_text)(stmt, idx, s.as_ptr().cast(), s.len() as c_int, SQLITE_TRANSIENT) }
                }
            };
            if rc != SQLITE_OK {
                return Err(ModuleError::new(
                    "E_ARGUMENT",
                    format!("Sqlite: failed to bind parameter at index {i}"),
                ));
            }
        }
        Ok(())
    }
}
