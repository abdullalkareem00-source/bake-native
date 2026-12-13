//! The SVG subtree a host receives in a `ViewKind::Svg` node's `aux` (feature `json`).

use serde_json::Value;

use crate::SvgElement;

impl SvgElement {
    /// Builds the tree from a node's `aux`: the core's element tree `{"t", "a", "c"}` (bake-document
    /// `frame::svg_json`), `{"tag"|"type", "attributes"|"props", "children"}`, or markup (raw
    /// `<svg`, a JSON string, or `{"markup": "..."}`).
    pub fn from_aux(aux: &str) -> Option<Self> {
        let trimmed = aux.trim_start();
        if trimmed.starts_with('<') {
            return Self::parse(trimmed);
        }
        from_value(&serde_json::from_str(aux).ok()?, true)
    }

    /// Like [`Self::from_aux`] for the element tree only (no markup): what the core emits.
    /// Hosts that only draw core nodes (Apple) use it so the XML parser is not linked in.
    pub fn from_aux_tree(aux: &str) -> Option<Self> {
        from_value(&serde_json::from_str(aux).ok()?, false)
    }
}

fn from_value(v: &Value, markup: bool) -> Option<SvgElement> {
    match v {
        Value::String(m) if markup => SvgElement::parse(m),
        Value::Object(o) => {
            if markup && let Some(m) = o.get("markup").and_then(Value::as_str) {
                return SvgElement::parse(m);
            }
            let tag = o
                .get("t")
                .or_else(|| o.get("tag"))
                .or_else(|| o.get("type"))
                .and_then(Value::as_str)?;
            let mut el = SvgElement::new(tag);
            if let Some(Value::Object(attrs)) = o
                .get("a")
                .or_else(|| o.get("attributes"))
                .or_else(|| o.get("props"))
            {
                for (k, v) in attrs {
                    let s = match v {
                        Value::String(s) => s.clone(),
                        Value::Number(n) => n.to_string(),
                        Value::Bool(b) => b.to_string(),
                        _ => continue,
                    };
                    el.attributes.insert(k.clone(), s);
                }
            }
            if let Some(Value::Array(children)) = o.get("c").or_else(|| o.get("children")) {
                el.children = children
                    .iter()
                    .filter_map(|c| from_value(c, markup))
                    .collect();
            }
            Some(el)
        }
        _ => None,
    }
}
