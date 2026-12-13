use bake_svg::SvgElement;

#[test]
fn preserves_attributes_and_children_like_foundation() {
    let svg = SvgElement::parse(
        "\u{feff}<?xml version='1.0'?>\n<!DOCTYPE svg [
            <!ENTITY width '24'>
            <!ENTITY shape '<path d=\"M0 0L1 2\"/>'>
            <!ATTLIST svg class NMTOKENS '  first   second  '>
        ]>
        <p:svg xmlns='urn:svg' xmlns:p='urn:svg' xmlns:empty='' width='&width;'
               test='a\tb\rc\r\nd&#xA;&amp;&lt;&quot;&apos;&gt;'>
            text<!-- a comment --><?node ignored?><![CDATA[<ignored/>]]>&shape;<g/>
        </p:svg><!-- trailing comment -->",
    )
    .unwrap();
    assert_eq!(svg.tag, "p:svg");
    assert_eq!(svg.attribute("xmlns"), Some("urn:svg"));
    assert_eq!(svg.attribute("xmlns:p"), Some("urn:svg"));
    assert_eq!(svg.attribute("xmlns:empty"), None);
    // Defaults are keyed by the original qualified element name.
    assert_eq!(svg.attribute("class"), None);
    assert_eq!(svg.attribute("width"), Some("24"));
    assert_eq!(svg.attribute("test"), Some("a b c d\n&<\"'>"));
    // Character data (text and CDATA) is kept as a text node before the elements.
    assert_eq!(svg.children.len(), 3);
    assert!(svg.children[0].is_text());
    assert_eq!(svg.children[0].text_content().trim(), "text<ignored/>");
    assert_eq!(svg.children[1].tag, "path");
    assert_eq!(svg.children[1].attribute("d"), Some("M0 0L1 2"));
    assert_eq!(svg.children[2].tag, "g");

    let defaulted = SvgElement::parse(
        "<!DOCTYPE svg [<!ATTLIST svg class NMTOKENS '  first   second  '>]><svg/>",
    )
    .unwrap();
    assert_eq!(defaulted.attribute("class"), Some("first second"));
}

#[test]
fn rejects_malformed_documents_like_foundation() {
    for xml in [
        "",
        "<!-- a comment only -->",
        "<svg/><g/>",
        "<svg/>trailing",
        "<svg><g></svg>",
        "<svg width='1' width='2'/>",
        "<svg width='1'height='2'/>",
        "<svg width='&unknown;'/>",
        "<svg>&unknown;</svg>",
        "<svg width='&#0;'/>",
        "<svg width='<x'/>",
        "<svg>]]></svg>",
        "<svg><!-- a--b --></svg>",
        "<svg><![CDATA[unfinished</svg>",
        "<svg>\0</svg>",
        "<?xml version='1.0' encoding='UTF-16'?><svg/>",
        "<?xml version='1.0' standalone='yes'?><!DOCTYPE svg SYSTEM 'svg.dtd'><svg>&unknown;</svg>",
        "<!DOCTYPE svg [<!ENTITY % e '<!ELEMENT svg EMPTY>'>%e;]><svg/>",
        "<!DOCTYPE svg [<!ENTITY a '&a;'>]><svg>&a;</svg>",
    ] {
        assert!(SvgElement::parse(xml).is_none(), "{xml:?}");
    }
}

#[test]
fn leaves_external_entities_unresolved_like_foundation() {
    let svg = SvgElement::parse(
        "<!DOCTYPE svg [<!ENTITY external SYSTEM 'unused.svg'>]><svg>&external;<g/></svg>",
    )
    .unwrap();
    assert_eq!(svg.children.len(), 1);
    assert_eq!(svg.children[0].tag, "g");
    assert!(
        SvgElement::parse(
            "<!DOCTYPE svg [<!ENTITY external SYSTEM 'unused.svg'>]><svg a='&external;'/>"
        )
        .is_none()
    );
    let svg = SvgElement::parse("<!DOCTYPE svg SYSTEM 'svg.dtd'><svg a='&unknown;'/>").unwrap();
    assert_eq!(svg.attribute("a"), Some(""));
}
