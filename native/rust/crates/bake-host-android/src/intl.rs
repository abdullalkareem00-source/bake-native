//! Connect Hermes' process-wide Intl provider to android.icu before the first runtime starts.

use jni::objects::{GlobalRef, JByteArray, JValue};
use jni::{JNIEnv, JavaVM};
use std::ffi::c_void;
use std::sync::OnceLock;

type Callback =
    unsafe extern "C" fn(*mut c_void, *const u8, usize, *mut u8, usize, *mut usize) -> i32;

// Field order and callback status codes are part of tools/build-hermes/intl/bake_intl_abi.h.
#[repr(C)]
struct Provider {
    size: u32,
    context: *mut c_void,
    locales: Callback,
    time_zone: Callback,
    locale_info: Callback,
    date_pattern: Callback,
    date_format: Callback,
    number_format: Callback,
    collate: Callback,
    case_map: Callback,
}

unsafe extern "C" {
    fn bake_hermes_intl_install(provider: *const Provider);
}

static ICU: OnceLock<(JavaVM, GlobalRef)> = OnceLock::new();

pub fn install(env: &mut JNIEnv) {
    let object = env
        .get_static_field(
            "com/bakenative/BakeNativeIntl",
            "INSTANCE",
            "Lcom/bakenative/BakeNativeIntl;",
        )
        .and_then(|v| v.l())
        .expect("BakeNativeIntl.INSTANCE");
    ICU.set((
        env.get_java_vm().unwrap(),
        env.new_global_ref(object).unwrap(),
    ))
    .unwrap();

    macro_rules! callback {
        ($name:literal) => {{
            unsafe extern "C" fn call(
                _: *mut c_void,
                input: *const u8,
                len: usize,
                out: *mut u8,
                cap: usize,
                written: *mut usize,
            ) -> i32 {
                // Hermes owns the request and output buffers for this synchronous call.
                let bytes = unsafe { std::slice::from_raw_parts(input, len) };
                let Some(answer) = request($name, bytes) else {
                    return -1;
                };
                unsafe { *written = answer.len() };
                if answer.len() > cap {
                    return -8;
                }
                unsafe { std::ptr::copy_nonoverlapping(answer.as_ptr(), out, answer.len()) };
                0
            }
            call
        }};
    }

    let provider = Provider {
        size: size_of::<Provider>() as u32,
        context: std::ptr::null_mut(),
        locales: callback!("locales"),
        time_zone: callback!("timeZone"),
        locale_info: callback!("localeInfo"),
        date_pattern: callback!("datePattern"),
        date_format: callback!("dateFormat"),
        number_format: callback!("numberFormat"),
        collate: callback!("collate"),
        case_map: callback!("caseMap"),
    };
    // Hermes copies the table. The Java singleton stays alive across root unmounts.
    unsafe { bake_hermes_intl_install(&provider) };
}

fn request(method: &str, bytes: &[u8]) -> Option<Vec<u8>> {
    let (vm, object) = ICU.get()?;
    let mut env = vm.attach_current_thread().ok()?;
    let result = env.with_local_frame(4, |env| {
        let input = env.byte_array_from_slice(bytes)?;
        let output = env
            .call_method(object, method, "([B)[B", &[JValue::Object(&input)])?
            .l()?;
        env.convert_byte_array(JByteArray::from(output))
    });
    if result.is_err() {
        let _ = env.exception_clear();
    }
    result.ok()
}
