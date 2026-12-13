// A real Rust host catches duplicate std symbols that a C++-only smoke test
// misses. Mirror the small registry ABI from the pinned SDK's pluralrules.h.
use std::{env, ffi::c_void, fs, ptr, slice, str};

#[repr(C)]
struct Bytes {
    data: *mut u8,
    len: usize,
}

#[link(name = "formatjs_intl_hermes", kind = "static")]
unsafe extern "C" {
    fn formatjs_plural_registry_create(out: *mut *mut c_void) -> i32;
    fn formatjs_plural_registry_info(registry: *const c_void, out: *mut Bytes) -> i32;
    fn formatjs_plural_registry_load(registry: *mut c_void, data: *const u8, len: usize) -> i32;
    fn formatjs_plural_registry_destroy(registry: *mut c_void);
    fn formatjs_plural_bytes_free(value: Bytes);
}

fn main() {
    let pack = fs::read(env::args_os().nth(1).expect("missing ko.json")).unwrap();
    // The same SDK owns and frees both the registry and its output buffers.
    unsafe {
        let mut registry = ptr::null_mut();
        assert_eq!(formatjs_plural_registry_create(&mut registry), 0);
        assert!(!registry.is_null());
        let info = || {
            let mut bytes = Bytes {
                data: ptr::null_mut(),
                len: 0,
            };
            assert_eq!(formatjs_plural_registry_info(registry, &mut bytes), 0);
            assert!(!bytes.data.is_null());
            let json = str::from_utf8(slice::from_raw_parts(bytes.data, bytes.len))
                .unwrap()
                .to_owned();
            formatjs_plural_bytes_free(bytes);
            println!("{json}");
            json
        };
        assert!(info().contains(r#""available":[]"#));
        assert_eq!(
            formatjs_plural_registry_load(registry, pack.as_ptr(), pack.len()),
            0
        );
        let loaded = info();
        assert!(loaded.contains(r#""ko""#) && !loaded.contains(r#""en""#));
        formatjs_plural_registry_destroy(registry);
    }
}
