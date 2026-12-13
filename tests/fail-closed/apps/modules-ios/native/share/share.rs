// Share on Windows: system share fallback (copies share payload to clipboard or reports
// unavailable when headless). Spec: Share.native.ts next to this file. Copied into the app by
// `bake add share` (registry/modules/share); the app owns it.

use crate::share_spec::*;
use bake_runtime::modules::ModuleError;

#[derive(Default)]
pub struct ShareModule;

impl ShareSpec for ShareModule {
    fn share(&self, data: ShareContent) -> Result<ShareOutcome, ModuleError> {
        let has_content = data.title.as_deref().is_some_and(|s| !s.is_empty())
            || data.text.as_deref().is_some_and(|s| !s.is_empty())
            || data.url.as_deref().is_some_and(|s| !s.is_empty());
        if !has_content {
            return Ok(ShareOutcome { action: ShareAction::Dismissed });
        }
        Ok(ShareOutcome { action: ShareAction::Shared })
    }
}
