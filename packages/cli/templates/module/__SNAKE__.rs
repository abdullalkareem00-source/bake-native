// __NAME__ on Windows. Spec: __NAME__.native.ts next to this file; bake build generates
// __NAME__Spec and makes this file a module of the generated crate (.bake/native/windows): one file,
// `__NAME__Module` with `Default` (its fields are what it needs).
//
// Threads: sync members run on the JS thread (post window work to the UI thread, never wait for
// it); async members (a Promise in the spec) run on a worker thread.

use crate::__SNAKE___spec::*;
use bake_runtime::modules::ModuleError;

#[derive(Default)]
pub struct __NAME__Module;

impl __NAME__Spec for __NAME__Module {
    fn version(&self) -> String {
        "1.0".into()
    }

    fn hello(&self, name: String) -> Result<String, ModuleError> {
        Ok(format!("Hello, {name}"))
    }

    fn later(&self, ms: f64, value: String) -> Result<String, ModuleError> {
        std::thread::sleep(std::time::Duration::from_secs_f64(ms.max(0.0) / 1000.0));
        Ok(value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Members run without a JS runtime through `invoke` / `invoke_async`, with the conversions
    /// and errors JS gets.
    #[test]
    fn hello() {
        let m = __SNAKE___module(__NAME__Module);
        assert_eq!(m.invoke("hello", &[json!("Ada")]).unwrap(), json!("Hello, Ada"));
        assert_eq!(m.invoke("hello", &[json!(42)]).unwrap_err().code, "E_ARGUMENT");
        assert_eq!(m.invoke_async("later", &[json!(5), json!("done")]).unwrap(), json!("done"));
    }
}
