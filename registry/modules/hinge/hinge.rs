use crate::hinge_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};

#[derive(Default)]
pub struct HingeModule;

impl HingeSpec for HingeModule {
    fn is_available(&self) -> Result<bool, ModuleError> {
        Ok(false)
    }
    fn get_state(&self) -> Result<Option<HingeState>, ModuleError> {
        Ok(None)
    }
    fn on_change(
        &self,
        _: Box<dyn Fn(Option<HingeState>) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        Ok(Box::new(|| {}))
    }
}
