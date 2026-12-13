// Linking on Windows: ShellExecuteW, the URL protocol registry and the launch URL, through the
// host's link plumbing (bake_host_windows::links: the URL the process was launched with, the
// running-instance hand-over that sends later URLs as the host event `url`). Spec:
// Linking.native.ts next to this file. Copied into the app by `bake add linking`
// (registry/modules/linking); the app owns it.

use crate::linking_spec::*;
use bake_host_windows::links;
use bake_runtime::modules::ModuleError;

/// `native.Linking`: the async members run on a worker thread (the generated glue), so
/// ShellExecuteW, which may start an app and block on it, is off the JS thread.
#[derive(Default)]
pub struct LinkingModule;

impl LinkingSpec for LinkingModule {
    fn open_url(&self, url: String) -> Result<(), ModuleError> {
        links::open_url(&url)
    }

    fn can_open_url(&self, url: String) -> Result<bool, ModuleError> {
        Ok(links::scheme_of(&url).is_some_and(|s| links::scheme_handled(&s)))
    }

    fn get_initial_url(&self) -> Result<Option<String>, ModuleError> {
        Ok(links::initial_url())
    }

    /// Read before the first commit (the router's initial state): a deep link launch draws its
    /// screen from the first frame. The host sets it before the view exists, so it never waits.
    fn get_initial_url_sync(&self) -> Result<Option<String>, ModuleError> {
        Ok(links::initial_url())
    }
}
