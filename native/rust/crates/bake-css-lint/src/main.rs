//! The native build gate for CSS (fail closed). `bake build` hands it the app's stylesheets:
//!
//! stdin `[{file, line, css}]` or `{sources, target, androidMinSdk}`; stdout the diagnostics
//! (`[{file, line, column, kind, id, message}]`, see [`bake_css::lint_cli`]). Every rule in
//! `bake_css::RULES` that holds on the target is a build error.
//!
//! `--supported-features`: the support data the docs are generated from (tools/native-support.ts).
//! `--font-faces`: the `@font-face` rules of a stylesheet (stdin), as the bundle's `fonts` entries.
//! `--version`: what the tool was built for (`@bake-native/core`'s compat.json), checked by `bake`.

use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    error::Error,
    io::{self, Read},
};

/// The version table this checkout builds for: the tool reports it so `bake` refuses a linter built
/// from another release (packages/core/src/compat.ts).
const COMPAT: &str = include_str!("../../../../../packages/core/compat.json");

/// Inline formatting contexts are laid out by the core (bake-core `inline`).
const SUPPORTS_INLINE_FORMATTING_CONTEXT: bool = true;

fn version() -> Result<Value, Box<dyn Error>> {
    let table: Value = serde_json::from_str(COMPAT)?;
    Ok(json!({
        "tool": "bake-css-lint",
        "version": table["@bake-native/core"],
        "schemaDigest": table["schemaDigest"],
        "batchDigest": table["batchDigest"],
    }))
}

/// The support data: CSS rules, properties and their accepted keywords per target.
fn supported_features() -> Value {
    let targets = bake_css::NATIVE_TARGETS;
    let keywords: BTreeMap<&str, BTreeMap<&str, Vec<&str>>> = bake_css::keyword_properties()
        .into_iter()
        .map(|p| (p, targets.iter().map(|&t| (t, bake_css::accepted_values(p, Some(t)))).collect()))
        .collect();
    json!({
        "properties": bake_css::supported_properties(),
        "ignoredHints": bake_css::IGNORED_HINTS,
        "inlineFormattingContext": SUPPORTS_INLINE_FORMATTING_CONTEXT,
        "rules": bake_css::RULES.iter().map(|r| json!({
            "id": r.id, "what": r.what, "why": r.why, "instead": r.instead,
            "targets": bake_css::rule_targets(r.id),
        })).collect::<Vec<_>>(),
        "targets": targets,
        "keywords": keywords,
    })
}

/// The `@font-face` rules native registers from a stylesheet: the descriptors for hosts, and `css`
/// (the canonical body every host parses with `bake_css::parse_font_face`).
fn font_faces(css: &str) -> Value {
    use bake_css::{FontFaceStyle, FontSource};
    let sheet = bake_css::StyleSheet::new(css);
    Value::Array(
        sheet
            .font_faces
            .iter()
            .map(|f| {
                json!({
                    "family": f.family,
                    "sources": f.sources.iter().map(|s| match s {
                        FontSource::Url { url, format } => json!({ "url": url, "format": format.as_str() }),
                        FontSource::Local(name) => json!({ "local": name }),
                    }).collect::<Vec<_>>(),
                    "weight": [f.weight.0, f.weight.1],
                    "style": match f.style {
                        FontFaceStyle::Normal => json!("normal"),
                        FontFaceStyle::Italic => json!("italic"),
                        FontFaceStyle::Oblique(a, b) => json!(["oblique", a, b]),
                    },
                    "stretch": [f.stretch.0, f.stretch.1],
                    "unicodeRange": f.unicode_range.iter().map(|(a, b)| json!([a, b])).collect::<Vec<_>>(),
                    "display": f.display.as_str(),
                    "css": f.to_css(),
                })
            })
            .collect(),
    )
}

/// The diagnostics for one build input (see the module docs).
fn lint(input: &str) -> Result<String, Box<dyn Error>> {
    let data: Value = serde_json::from_str(input)?;
    if data.is_array() {
        return Ok(bake_css::lint_cli(input)?);
    }
    let target = data["target"].as_str().or(data["preview"]["target"].as_str());
    // `androidMinSdk`: the app's Android minSdk (bake.config.ts `android: { minSdk }`).
    let min_sdk = data["androidMinSdk"]
        .as_u64()
        .map_or(bake_css::ANDROID_DEFAULT_MIN_SDK, |v| v.min(u32::MAX as u64) as u32);
    let sources = if data["sources"].is_null() { json!([]) } else { data["sources"].clone() };
    Ok(bake_css::lint_cli_min_sdk(&sources.to_string(), target, min_sdk)?)
}

fn run() -> Result<(), Box<dyn Error>> {
    match std::env::args().nth(1).as_deref() {
        Some("--version") => {
            println!("{}", version()?);
            return Ok(());
        }
        Some("--supported-features") => {
            println!("{}", supported_features());
            return Ok(());
        }
        Some("--font-faces") => {
            let mut css = String::new();
            io::stdin().read_to_string(&mut css)?;
            println!("{}", font_faces(&css));
            return Ok(());
        }
        Some(other) => return Err(format!("unknown argument {other}").into()),
        None => {}
    }
    let mut input = String::new();
    io::stdin().read_to_string(&mut input)?;
    println!("{}", lint(&input)?);
    Ok(())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("bake-css-lint: {e}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(target: &str, css: &str) -> Vec<String> {
        let input = json!({ "target": target, "sources": [{ "file": "a.css", "line": 1, "css": css }] });
        let out: Value = serde_json::from_str(&lint(&input.to_string()).unwrap()).unwrap();
        out.as_array().unwrap().iter().map(|d| d["id"].as_str().unwrap().to_owned()).collect()
    }

    #[test]
    fn unsupported_css_fails_closed_on_every_native_target() {
        for target in bake_css::NATIVE_TARGETS {
            assert_eq!(ids(target, ".a { display: table }"), ["css-display-table"], "{target}");
            assert_eq!(ids(target, "html:has(> svg) { color: red }"), ["css-pseudo-never"], "{target}");
            assert!(ids(target, ".a:has(> svg) { color: red }").is_empty(), "{target}");
            assert_eq!(ids(target, ".a { cursor: wait }"), ["css-cursor"], "{target}");
            assert!(ids(target, ".a { cursor: not-allowed }").is_empty(), "{target}");
            assert!(ids(target, ".a { display: flex; color: red }").is_empty(), "{target}");
            // Web-only rules behind the native gate are left to the web.
            assert!(ids(target, "@supports not (-bake-native: true) { .a { display: table } }").is_empty(), "{target}");
        }
    }

    #[test]
    fn version_reports_the_compat_table() {
        let v = version().unwrap();
        assert!(v["version"].is_string());
        assert!(v["schemaDigest"].as_str().unwrap().starts_with("0x"));
        assert!(v["batchDigest"].as_str().unwrap().starts_with("0x"));
    }

    #[test]
    fn supported_features_lists_every_rule() {
        let f = supported_features();
        assert_eq!(f["rules"].as_array().unwrap().len(), bake_css::RULES.len());
    }
}
