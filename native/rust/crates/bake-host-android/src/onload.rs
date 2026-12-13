//! `JNI_OnLoad` of the runtime AAR's single `libbakenative.so` (feature `runtime-aar`).
//!
//! That library links Hermes, the C++ runtime and this crate into one shared object whose only
//! exported symbol is `JNI_OnLoad` (tools/build-android-aar: version script, `--gc-sections`).
//! The VM cannot look the `Java_*` functions up by name there, so they are registered here, on
//! their classes, from the generated table ([`crate::natives`]). A method whose descriptor does
//! not match its Kotlin declaration fails the load (`NoSuchMethodError`, logged), never a later
//! call.

use jni::sys::{JNI_ERR, JNI_OK, JNI_VERSION_1_6, JNINativeMethod, JavaVM, jint};
use std::ffi::c_void;

/// Registers every native method of the table. Runs once, in `System.loadLibrary("bakenative")`, on
/// the thread that loads the library (the app's class loader finds the classes).
#[unsafe(no_mangle)]
pub extern "system" fn JNI_OnLoad(vm: *mut JavaVM, _reserved: *mut c_void) -> jint {
    unsafe {
        let mut env: *mut c_void = std::ptr::null_mut();
        let Some(get_env) = (**vm).GetEnv else { return JNI_ERR };
        if get_env(vm, &mut env, JNI_VERSION_1_6) != JNI_OK {
            return JNI_ERR;
        }
        let env = env.cast::<jni::sys::JNIEnv>();
        let f = &**env;
        let (Some(find_class), Some(register), Some(delete), Some(describe), Some(clear)) =
            (f.FindClass, f.RegisterNatives, f.DeleteLocalRef, f.ExceptionDescribe, f.ExceptionClear)
        else {
            return JNI_ERR;
        };
        for class in crate::natives::CLASSES {
            let cls = find_class(env, class.name.as_ptr());
            if cls.is_null() {
                describe(env);
                clear(env);
                return JNI_ERR;
            }
            let methods: Vec<JNINativeMethod> = class
                .methods
                .iter()
                .map(|(name, sig, f)| JNINativeMethod {
                    name: name.as_ptr().cast_mut(),
                    signature: sig.as_ptr().cast_mut(),
                    fnPtr: *f as *mut c_void,
                })
                .collect();
            let status = register(env, cls, methods.as_ptr(), methods.len() as jint);
            delete(env, cls);
            if status != JNI_OK {
                describe(env);
                clear(env);
                return JNI_ERR;
            }
        }
        JNI_VERSION_1_6
    }
}
