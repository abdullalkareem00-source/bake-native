use std::collections::HashMap;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SvgElement {
    pub tag: String,
    pub attributes: HashMap<String, String>,
    pub children: Vec<Self>,
}

impl SvgElement {
    pub fn new(tag: impl Into<String>) -> Self {
        Self {
            tag: tag.into(),
            attributes: HashMap::new(),
            children: Vec::new(),
        }
    }

    /// A character data node (tag `#text`, the text in attribute `data`): the content of
    /// `<text>`, `<tspan>` and `<style>`.
    pub fn text_node(data: impl Into<String>) -> Self {
        let mut e = Self::new(Self::TEXT);
        e.attributes.insert("data".into(), data.into());
        e
    }

    pub const TEXT: &'static str = "#text";

    pub fn is_text(&self) -> bool {
        self.tag == Self::TEXT
    }

    /// The concatenated character data of the subtree.
    pub fn text_content(&self) -> String {
        if self.is_text() {
            return self.exact("data").unwrap_or_default().to_owned();
        }
        self.children.iter().map(Self::text_content).collect()
    }

    /// Builds a tree from inline SVG/XML markup. Character data is kept (as [`Self::text_node`]
    /// children) where it is not only whitespace, and inside `<text>` / `<tspan>` always.
    pub fn parse(xml: &str) -> Option<Self> {
        crate::xml::parse(xml)
    }

    /// The local tag name (no prefix) equals `name`, ignoring ASCII case.
    pub fn local_tag_is(&self, name: &str) -> bool {
        self.tag.rsplit(':').next().unwrap_or_default().eq_ignore_ascii_case(name)
    }

    pub(crate) fn local_name(&self) -> String {
        self.tag
            .rsplit(':')
            .next()
            .unwrap_or_default()
            .to_lowercase()
    }

    /// Looks up the authored spelling, then camelCase, then lowercase.
    pub fn attribute(&self, name: &str) -> Option<&str> {
        self.attributes.get(name).map(String::as_str).or_else(|| {
            if name.contains('-') {
                let mut pieces = name.split('-');
                let mut camel = pieces.next().unwrap_or_default().to_owned();
                for piece in pieces {
                    let mut chars = piece.chars();
                    if let Some(initial) = chars.next() {
                        camel.extend(initial.to_uppercase());
                        camel.push_str(chars.as_str());
                    }
                }
                if let Some(value) = self.attributes.get(&camel) {
                    return Some(value.as_str());
                }
            }
            let lower = name.to_lowercase();
            self.attributes.get(&lower).map(String::as_str)
        })
    }

    pub fn exact(&self, name: &str) -> Option<&str> {
        self.attributes.get(name).map(String::as_str)
    }
}
