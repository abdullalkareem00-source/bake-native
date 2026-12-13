use bake_host_gpui::{ViewDefinition, gpui::{div, ParentElement}};

pub fn definition() -> ViewDefinition {
    ViewDefinition::new("__NAME__", |props, _events| {
        div().child(props["text"].as_str().unwrap_or_default().to_owned())
    })
}
