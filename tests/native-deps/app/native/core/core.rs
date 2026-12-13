// Calls into its crate dependency (itoa).
use crate::core_spec::*;
use bake_runtime::modules::ModuleError;

#[derive(Default)]
pub struct CoreModule;

impl CoreSpec for CoreModule {
    fn ping(&self) -> Result<(), ModuleError> {
        let mut buffer = itoa::Buffer::new();
        let _ = buffer.format(1u32);
        Ok(())
    }
}
