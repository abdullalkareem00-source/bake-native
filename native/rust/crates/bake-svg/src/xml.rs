use std::{borrow::Cow, collections::HashMap};

use crate::SvgElement;

pub(crate) fn parse(input: &str) -> Option<SvgElement> {
    let mut dtd = Dtd::default();
    let mut p = Cursor(input.strip_prefix('\u{feff}').unwrap_or(input));
    let (encoding, standalone) = p.declaration()?;
    // The Swift entry point also supplies UTF-8 bytes, even when the XML declares another encoding.
    let input = decode(p.0, encoding)?;
    let input = normalize_lines(&input);
    if !input.chars().all(valid_character) {
        return None;
    }
    let mut p = Cursor(&input);
    p.misc()?;
    if p.take("<!DOCTYPE") {
        dtd.doctype(&mut p, standalone)?;
        p.misc()?;
    }
    let mut nodes = dtd.content(&mut p, true, &mut 0, 0)?;
    p.misc()?;
    if p.0.is_empty() { nodes.pop() } else { None }
}

fn decode<'a>(input: &'a str, encoding: Option<&str>) -> Option<Cow<'a, str>> {
    match encoding.map(str::to_ascii_lowercase).as_deref() {
        None | Some("utf-8" | "utf8") => Some(Cow::Borrowed(input)),
        Some("us-ascii" | "ascii") => input.is_ascii().then_some(Cow::Borrowed(input)),
        Some("iso-8859-1" | "iso8859-1" | "latin1") => {
            Some(Cow::Owned(input.bytes().map(char::from).collect()))
        }
        _ => None,
    }
}

fn normalize_lines(s: &str) -> Cow<'_, str> {
    if s.contains('\r') {
        Cow::Owned(s.replace("\r\n", "\n").replace('\r', "\n"))
    } else {
        Cow::Borrowed(s)
    }
}

#[derive(Clone, Copy)]
struct Cursor<'a>(&'a str);

impl<'a> Cursor<'a> {
    fn take(&mut self, prefix: &str) -> bool {
        if let Some(rest) = self.0.strip_prefix(prefix) {
            self.0 = rest;
            true
        } else {
            false
        }
    }

    fn space(&mut self) -> bool {
        let old = self.0;
        self.0 = old.trim_start_matches([' ', '\n', '\r', '\t']);
        self.0.len() != old.len()
    }

    fn require_space(&mut self) -> Option<()> {
        self.space().then_some(())
    }

    fn until(&mut self, end: &str) -> Option<&'a str> {
        let (part, rest) = self.0.split_once(end)?;
        self.0 = rest;
        Some(part)
    }

    fn name(&mut self) -> Option<&'a str> {
        self.token(name_start)
    }

    fn token(&mut self, first: fn(char) -> bool) -> Option<&'a str> {
        let mut chars = self.0.char_indices();
        if !first(chars.next()?.1) {
            return None;
        }
        let end = chars
            .find(|&(_, c)| !name_char(c))
            .map_or(self.0.len(), |(i, _)| i);
        let (name, rest) = self.0.split_at(end);
        self.0 = rest;
        Some(name)
    }

    fn quoted(&mut self) -> Option<&'a str> {
        let quote = match self.0.as_bytes().first()? {
            b'\'' => "'",
            b'"' => "\"",
            _ => return None,
        };
        self.take(quote);
        self.until(quote)
    }

    fn assignment(&mut self) -> Option<&'a str> {
        self.space();
        self.take("=").then_some(())?;
        self.space();
        self.quoted()
    }

    fn comment(&mut self) -> Option<()> {
        let text = self.until("--")?;
        (!text.ends_with('-') && self.take(">")).then_some(())
    }

    fn instruction(&mut self) -> Option<()> {
        let name = self.name()?;
        if name.eq_ignore_ascii_case("xml") {
            return None;
        }
        if !self.take("?>") {
            self.require_space()?;
            self.until("?>")?;
        }
        Some(())
    }

    fn misc(&mut self) -> Option<()> {
        loop {
            self.space();
            if self.take("<!--") {
                self.comment()?;
            } else if self.take("<?") {
                self.instruction()?;
            } else {
                return Some(());
            }
        }
    }

    fn declaration(&mut self) -> Option<(Option<&'a str>, bool)> {
        let mut p = *self;
        if !p.take("<?xml") || !p.space() {
            return Some((None, false));
        }
        p.take("version").then_some(())?;
        let version = p.assignment()?.strip_prefix("1.")?;
        if version.is_empty() || !version.bytes().all(|c| c.is_ascii_digit()) {
            return None;
        }
        let mut encoding = None;
        let mut spaced = p.space();
        if spaced && p.take("encoding") {
            let name = p.assignment()?;
            let mut bytes = name.bytes();
            if !bytes.next()?.is_ascii_alphabetic()
                || !bytes.all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'_' | b'-'))
            {
                return None;
            }
            encoding = Some(name);
            spaced = p.space();
        }
        let standalone = if spaced && p.take("standalone") {
            let value = p.assignment()?;
            p.space();
            match value {
                "yes" => true,
                "no" => false,
                _ => return None,
            }
        } else {
            false
        };
        p.take("?>").then_some(())?;
        *self = p;
        Some((encoding, standalone))
    }

    fn external_id(&mut self, public_only: bool) -> Option<()> {
        if self.take("SYSTEM") {
            self.require_space()?;
            self.quoted()?;
        } else {
            self.take("PUBLIC").then_some(())?;
            self.require_space()?;
            let public = self.quoted()?;
            if !public
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || " \n\r-'()+,./:=?;!*#@$_%".contains(c))
            {
                return None;
            }
            if !public_only {
                self.require_space()?;
                self.quoted()?;
            }
        }
        Some(())
    }
}

fn name_start(c: char) -> bool {
    matches!(c, ':' | 'A'..='Z' | '_' | 'a'..='z' | '\u{c0}'..='\u{d6}' |
        '\u{d8}'..='\u{f6}' | '\u{f8}'..='\u{2ff}' | '\u{370}'..='\u{37d}' |
        '\u{37f}'..='\u{1fff}' | '\u{200c}'..='\u{200d}' | '\u{2070}'..='\u{218f}' |
        '\u{2c00}'..='\u{2fef}' | '\u{3001}'..='\u{d7ff}' | '\u{f900}'..='\u{fdcf}' |
        '\u{fdf0}'..='\u{fffd}' | '\u{10000}'..='\u{effff}')
}

fn name_char(c: char) -> bool {
    name_start(c)
        || matches!(c, '-' | '.' | '0'..='9' | '\u{b7}' | '\u{0300}'..='\u{036f}' | '\u{203f}'..='\u{2040}')
}

fn valid_character(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\r' | '\u{20}'..='\u{d7ff}' | '\u{e000}'..='\u{fffd}' | '\u{10000}'..='\u{10ffff}')
}

fn character_reference(s: &str) -> Option<char> {
    let s = s.strip_prefix('#')?;
    let (digits, radix) = s.strip_prefix('x').map_or((s, 10), |digits| (digits, 16));
    if digits.is_empty() || !digits.chars().all(|c| c.is_digit(radix)) {
        return None;
    }
    char::from_u32(u32::from_str_radix(digits.trim_start_matches('0'), radix).unwrap_or(0))
        .filter(|&c| valid_character(c))
}

fn predefined(name: &str) -> Option<char> {
    Some(match name {
        "lt" => '<',
        "gt" => '>',
        "amp" => '&',
        "apos" => '\'',
        "quot" => '"',
        _ => return None,
    })
}

fn reference<'a>(p: &mut Cursor<'a>) -> Option<&'a str> {
    let name = p.until(";")?;
    if name.starts_with('#') {
        character_reference(name)?;
    } else {
        let mut name_cursor = Cursor(name);
        name_cursor.name()?;
        if !name_cursor.0.is_empty() {
            return None;
        }
    }
    Some(name)
}

enum Entity {
    Internal(String),
    External,
    Unparsed,
}

struct Attribute {
    tokenized: bool,
    default: Option<String>,
}

#[derive(Default)]
struct Dtd {
    entities: HashMap<String, Entity>,
    attributes: HashMap<String, HashMap<String, Attribute>>,
    external_subset: bool,
}

impl Dtd {
    fn doctype(&mut self, p: &mut Cursor<'_>, standalone: bool) -> Option<()> {
        p.require_space()?;
        p.name()?;
        let spaced = p.space();
        if spaced && (p.0.starts_with("SYSTEM") || p.0.starts_with("PUBLIC")) {
            p.external_id(false)?;
            self.external_subset = !standalone;
            p.space();
        }
        if p.take("[") {
            self.subset(p)?;
            p.take("]").then_some(())?;
            p.space();
        }
        p.take(">").then_some(())
    }

    fn subset(&mut self, p: &mut Cursor<'_>) -> Option<()> {
        loop {
            p.misc()?;
            if p.take("<!ENTITY") {
                p.require_space()?;
                let parameter = p.take("%");
                if parameter {
                    p.require_space()?;
                }
                let name = p.name()?;
                p.require_space()?;
                let entity = if let Some(raw) = p.quoted() {
                    Entity::Internal(entity_value(raw)?)
                } else {
                    p.external_id(false)?;
                    if !parameter && p.space() && p.take("NDATA") {
                        p.require_space()?;
                        p.name()?;
                        Entity::Unparsed
                    } else {
                        Entity::External
                    }
                };
                p.space();
                p.take(">").then_some(())?;
                if !parameter {
                    self.entities.entry(name.to_owned()).or_insert(entity);
                }
            } else if p.take("<!ATTLIST") {
                self.attlist(p)?;
            } else if p.take("<!ELEMENT") {
                p.require_space()?;
                p.name()?;
                p.require_space()?;
                if !p.take("EMPTY") && !p.take("ANY") {
                    model(p, 0)?;
                }
                p.space();
                p.take(">").then_some(())?;
            } else if p.take("<!NOTATION") {
                p.require_space()?;
                p.name()?;
                p.require_space()?;
                let mut external = *p;
                if external.external_id(false).is_some() {
                    *p = external;
                } else {
                    p.external_id(true)?;
                }
                p.space();
                p.take(">").then_some(())?;
            } else if p.0.starts_with('%') {
                // Foundation does not resolve parameter entities in the internal subset.
                return None;
            } else {
                return Some(());
            }
        }
    }

    fn attlist(&mut self, p: &mut Cursor<'_>) -> Option<()> {
        p.require_space()?;
        let tag = p.name()?;
        loop {
            let spaced = p.space();
            if p.take(">") {
                return Some(());
            }
            spaced.then_some(())?;
            let name = p.name()?;
            p.require_space()?;
            let tokenized = if p.take("CDATA") {
                false
            } else {
                let notation = p.take("NOTATION");
                if notation {
                    p.require_space()?;
                }
                if p.take("(") {
                    p.space();
                    let first = if notation { name_start } else { name_char };
                    p.token(first)?;
                    p.space();
                    while p.take("|") {
                        p.space();
                        p.token(first)?;
                        p.space();
                    }
                    p.take(")").then_some(())?;
                } else if notation
                    || !matches!(
                        p.name()?,
                        "ID" | "IDREF" | "IDREFS" | "ENTITY" | "ENTITIES" | "NMTOKEN" | "NMTOKENS"
                    )
                {
                    return None;
                }
                true
            };
            p.require_space()?;
            let default = if p.take("#IMPLIED") || p.take("#REQUIRED") {
                None
            } else {
                if p.take("#FIXED") {
                    p.require_space()?;
                }
                let mut value = self.attribute_value(p.quoted()?, &mut 0, 0)?;
                normalize_tokenized(&mut value, tokenized);
                Some(value)
            };
            self.attributes
                .entry(tag.to_owned())
                .or_default()
                .entry(name.to_owned())
                .or_insert(Attribute { tokenized, default });
        }
    }

    fn content(
        &self,
        p: &mut Cursor<'_>,
        one_root: bool,
        expanded: &mut usize,
        depth: usize,
    ) -> Option<Vec<SvgElement>> {
        let mut nodes = Vec::new();
        let mut stack: Vec<SvgElement> = Vec::new();
        while !p.0.is_empty() {
            let node = if stack.is_empty() && one_root && !p.0.starts_with('<') {
                return None;
            } else if p.take("<!--") {
                p.comment()?;
                continue;
            } else if p.take("<?") {
                p.instruction()?;
                continue;
            } else if p.take("<![CDATA[") {
                if stack.is_empty() && one_root {
                    return None;
                }
                let data = p.until("]]>")?;
                push_text(&mut stack, data);
                continue;
            } else if p.take("</") {
                let el = stack.pop()?;
                if p.name()? != el.tag {
                    return None;
                }
                p.space();
                p.take(">").then_some(())?;
                el
            } else if p.take("<") {
                // Foundation's limit includes self-closing elements.
                if stack.len() >= 257 {
                    return None;
                }
                let (el, closed) = self.start_tag(p, expanded)?;
                if !closed {
                    stack.push(el);
                    continue;
                }
                el
            } else if p.take("&") {
                let name = reference(p)?;
                if let Some(c) = character_reference(name).or_else(|| predefined(name)) {
                    push_text(&mut stack, c.encode_utf8(&mut [0; 4]));
                }
                if character_reference(name).is_none()
                    && predefined(name).is_none()
                    && let Some(raw) = self.replacement(name, false)?
                {
                    expansion(raw, expanded, depth)?;
                    let children = self.content(&mut Cursor(raw), false, expanded, depth + 1)?;
                    if let Some(parent) = stack.last_mut() {
                        parent.children.extend(children);
                    } else {
                        nodes.extend(children);
                    }
                }
                continue;
            } else {
                let end = p.0.find(['<', '&']).unwrap_or(p.0.len());
                if p.0[..end].contains("]]>") {
                    return None;
                }
                push_text(&mut stack, &p.0[..end]);
                p.0 = &p.0[end..];
                continue;
            };
            if let Some(parent) = stack.last_mut() {
                parent.children.push(node);
            } else {
                nodes.push(node);
                if one_root {
                    break;
                }
            }
        }
        if stack.is_empty() {
            for n in &mut nodes {
                drop_blank_text(n);
            }
            Some(nodes)
        } else {
            None
        }
    }

    fn start_tag(&self, p: &mut Cursor<'_>, expanded: &mut usize) -> Option<(SvgElement, bool)> {
        let mut el = SvgElement::new(p.name()?);
        let attributes = self.attributes.get(&el.tag);
        let closed = loop {
            let spaced = p.space();
            if p.take("/>") {
                break true;
            }
            if p.take(">") {
                break false;
            }
            spaced.then_some(())?;
            let attr = p.name()?;
            let mut value = self.attribute_value(p.assignment()?, expanded, 0)?;
            normalize_tokenized(
                &mut value,
                attributes
                    .and_then(|a| a.get(attr))
                    .is_some_and(|a| a.tokenized),
            );
            if keep_attribute(attr, &value)
                && el.attributes.insert(attr.to_owned(), value).is_some()
            {
                return None;
            }
        };
        if let Some(attributes) = attributes {
            for (name, attr) in attributes {
                if let Some(default) = &attr.default
                    && keep_attribute(name, default)
                {
                    el.attributes
                        .entry(name.clone())
                        .or_insert_with(|| default.clone());
                }
            }
        }
        Some((el, closed))
    }

    fn replacement(&self, name: &str, attribute: bool) -> Option<Option<&str>> {
        match self.entities.get(name) {
            Some(Entity::Internal(value)) => Some(Some(value)),
            Some(Entity::External) if !attribute => Some(None),
            None if self.external_subset => Some(None),
            _ => None,
        }
    }

    fn attribute_value(&self, raw: &str, expanded: &mut usize, depth: usize) -> Option<String> {
        let mut out = String::new();
        let mut p = Cursor(raw);
        while !p.0.is_empty() {
            if p.take("&") {
                let name = reference(&mut p)?;
                if let Some(c) = character_reference(name).or_else(|| predefined(name)) {
                    out.push(c);
                } else if let Some(raw) = self.replacement(name, true)? {
                    expansion(raw, expanded, depth)?;
                    out.push_str(&self.attribute_value(raw, expanded, depth + 1)?);
                }
            } else {
                let c = p.0.chars().next()?;
                p.0 = &p.0[c.len_utf8()..];
                out.push(match c {
                    '<' => return None,
                    '\t' | '\n' | '\r' => ' ',
                    c => c,
                });
            }
        }
        Some(out)
    }
}

fn keep_attribute(name: &str, value: &str) -> bool {
    const XML: &str = "http://www.w3.org/XML/1998/namespace";
    const XMLNS: &str = "http://www.w3.org/2000/xmlns/";
    if let Some(prefix) = name.strip_prefix("xmlns:") {
        !matches!(prefix, "xml" | "xmlns") && !matches!(value, "" | XML | XMLNS)
    } else {
        name != "xmlns" || !matches!(value, XML | XMLNS)
    }
}

fn normalize_tokenized(value: &mut String, tokenized: bool) {
    if tokenized {
        *value = value
            .split(' ')
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(" ");
    }
}

fn entity_value(raw: &str) -> Option<String> {
    let mut p = Cursor(raw);
    let mut value = String::new();
    while !p.0.is_empty() {
        let end = p.0.find(['%', '&']).unwrap_or(p.0.len());
        value.push_str(&p.0[..end]);
        p.0 = &p.0[end..];
        if p.take("%") {
            return None;
        }
        if p.take("&") {
            let name = reference(&mut p)?;
            if let Some(c) = character_reference(name) {
                value.push(c);
            } else {
                value.push('&');
                value.push_str(name);
                value.push(';');
            }
        }
    }
    Some(value)
}

fn expansion(raw: &str, total: &mut usize, depth: usize) -> Option<()> {
    *total = total.saturating_add(raw.len() + 1);
    (depth < 20 && *total <= 1_048_576).then_some(())
}

fn model(p: &mut Cursor<'_>, depth: usize) -> Option<()> {
    if depth >= 256 || !p.take("(") {
        return None;
    }
    p.space();
    if p.take("#PCDATA") {
        p.space();
        let mut names = false;
        while p.take("|") {
            p.space();
            p.name()?;
            p.space();
            names = true;
        }
        p.take(")").then_some(())?;
        let repeat = p.take("*");
        return (!names || repeat).then_some(());
    }
    let mut separator = None;
    loop {
        if p.0.starts_with('(') {
            model(p, depth + 1)?;
        } else {
            p.name()?;
            if !p.take("?") && !p.take("*") {
                p.take("+");
            }
        }
        p.space();
        if p.take(")") {
            break;
        }
        let next = if p.take(",") {
            ','
        } else if p.take("|") {
            '|'
        } else {
            return None;
        };
        if separator
            .replace(next)
            .is_some_and(|previous| previous != next)
        {
            return None;
        }
        p.space();
    }
    if !p.take("?") && !p.take("*") {
        p.take("+");
    }
    Some(())
}

/// Appends character data to the open element (merged with a preceding text node).
fn push_text(stack: &mut [SvgElement], data: &str) {
    let Some(parent) = stack.last_mut() else { return };
    if data.is_empty() {
        return;
    }
    if let Some(last) = parent.children.last_mut()
        && last.is_text()
    {
        last.attributes.get_mut("data").unwrap().push_str(data);
        return;
    }
    parent.children.push(SvgElement::text_node(data));
}

/// Removes whitespace-only text outside `<text>` / `<tspan>` (it never draws).
fn drop_blank_text(el: &mut SvgElement) {
    let keep = matches!(el.local_name().as_str(), "text" | "tspan");
    if !keep {
        el.children.retain(|c| !(c.is_text() && c.text_content().trim().is_empty()));
    }
    for c in &mut el.children {
        drop_blank_text(c);
    }
}
