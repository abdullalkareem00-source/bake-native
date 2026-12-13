//! Desktop/Windows placeholder for the `camera-view` registry custom view.

#[derive(Default)]
pub struct CameraViewView {
    pub last_payload: String,
}

impl CameraViewView {
    pub fn apply_custom_payload(&mut self, payload: &str) {
        self.last_payload = payload.to_owned();
    }
}
