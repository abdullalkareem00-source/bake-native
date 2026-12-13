// Biometrics on Windows: reports biometrics as unavailable until WinRT UserConsentVerifier
// interactive verification is integrated. Spec: Biometrics.native.ts next to this file.
// Copied into the app by `bake add biometrics` (registry/modules/biometrics); the app owns it.

use crate::biometrics_spec::*;
use bake_runtime::modules::ModuleError;

#[derive(Default)]
pub struct BiometricsModule;

impl BiometricsSpec for BiometricsModule {
    fn is_available(&self) -> Result<bool, ModuleError> {
        Ok(false)
    }

    fn is_enrolled(&self) -> Result<bool, ModuleError> {
        Ok(false)
    }

    fn supported_types(&self) -> Result<Vec<BiometryType>, ModuleError> {
        Ok(Vec::new())
    }

    fn authenticate(&self, options: BiometricPromptOptions) -> Result<BiometricAuthResult, ModuleError> {
        if options.promptMessage.trim().is_empty() {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Biometrics.authenticate: promptMessage must not be empty",
            ));
        }
        Ok(BiometricAuthResult {
            success: false,
            code: Some(BiometricErrorCode::Unavailable),
            error: Some(
                "Windows Hello interactive verification requires WinRT UserConsentVerifier integration".into(),
            ),
        })
    }
}
