//! Desktop/Windows implementation for the `enriched-markdown` registry custom view.

#[derive(Default, Debug, Clone)]
pub struct EnrichedMarkdownView {
    pub markdown: String,
    pub selectable: bool,
    pub streaming: bool,
}

impl EnrichedMarkdownView {
    pub fn apply_custom_payload(&mut self, payload: &str) {
        self.markdown = payload.to_owned();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_markdown_payload() {
        let mut view = EnrichedMarkdownView::default();
        view.apply_custom_payload(r#"{"markdown":"**bold** text"}"#);
        assert!(view.markdown.contains("**bold**"));
    }
}
