//! Desktop/Windows placeholder for the `web-view` registry custom view.

#[derive(Default)]
pub struct WebViewView {
    pub last_payload: String,
}

impl WebViewView {
    pub fn apply_custom_payload(&mut self, payload: &str) {
        self.last_payload = payload.to_owned();
    }
}
