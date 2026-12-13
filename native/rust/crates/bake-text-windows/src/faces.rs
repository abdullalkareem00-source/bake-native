//! App faces on DirectWrite: each `@font-face` face loaded from its first loadable source
//! into its own custom font collection (scoped to this backend, never installed for the system or
//! other processes):
//!
//! - `url()` TrueType / OpenType: a font file reference to the bundle file;
//! - `url()` WOFF2: unpacked by DirectWrite (`IDWriteFactory5::UnpackFontFile`) into an in-memory
//!   font file (the same sfnt Chromium decodes with OTS);
//! - `local()`: the system font set entry whose full name or PostScript name is the given name.
//!
//! A variable face is instantiated at the used `wght` (the requested weight clamped to the face's
//! `font-weight` range, [`bake_text::faces::used_weight`]); synthesis follows the face's
//! descriptors ([`bake_text::faces::synthetic_bold`] / [`bake_text::faces::synthetic_oblique`]).

use std::path::Path;

use bake_text::faces::{self, FaceSource, FontFace};
use windows::Win32::Graphics::DirectWrite::*;
use windows::core::{Interface, PCWSTR, Result};

use crate::font::{Font, wide};

/// A loaded face file: what every instance of the face is made from.
pub(crate) struct Loaded {
    file: IDWriteFontFile,
    /// The face in its own collection (character coverage, the fallback base).
    font: IDWriteFont,
    collection: IDWriteFontCollection,
    variable: bool,
}

unsafe impl Send for Loaded {}
unsafe impl Sync for Loaded {}

pub(crate) struct Loader {
    factory: IDWriteFactory5,
    memory: IDWriteInMemoryFontFileLoader,
}

unsafe impl Send for Loader {}
unsafe impl Sync for Loader {}

impl Loader {
    pub fn new(factory: &IDWriteFactory5) -> Result<Loader> {
        unsafe {
            let memory = factory.CreateInMemoryFontFileLoader()?;
            factory.RegisterFontFileLoader(&memory)?;
            Ok(Loader { factory: factory.clone(), memory })
        }
    }

    /// The face's first loadable source.
    pub fn load(&self, face: &FontFace) -> Option<Loaded> {
        face.sources.iter().find_map(|s| match s {
            FaceSource::File { path, format } => self.file(path, *format).ok(),
            FaceSource::Local(name) => self.local(name),
        })
    }

    fn file(&self, path: &Path, format: bake_text::faces::FontFormat) -> Result<Loaded> {
        unsafe {
            let base: &IDWriteFactory = &self.factory;
            let file = if format == bake_text::faces::FontFormat::Woff2 {
                let bytes = std::fs::read(path).map_err(|e| windows::core::Error::new(windows::core::HRESULT(0x80070002u32 as i32), e.to_string()))?;
                let stream = self.factory.UnpackFontFile(DWRITE_CONTAINER_TYPE_WOFF2, bytes.as_ptr() as *const _, bytes.len() as u32)?;
                let size = stream.GetFileSize()?;
                let mut fragment = std::ptr::null_mut();
                let mut context = std::ptr::null_mut();
                stream.ReadFileFragment(&mut fragment, 0, size, &mut context)?;
                // No owner: the loader copies the unpacked sfnt.
                let file = self.memory.CreateInMemoryFontFileReference(base, fragment as *const _, size as u32, None);
                stream.ReleaseFileFragment(context);
                file?
            } else {
                let p = wide(&path.to_string_lossy());
                base.CreateFontFileReference(PCWSTR(p.as_ptr()), None)?
            };
            let builder = self.factory.CreateFontSetBuilder()?;
            builder.AddFontFile(&file)?;
            let set = builder.CreateFontSet()?;
            let collection: IDWriteFontCollection = self.factory.CreateFontCollectionFromFontSet(&set)?.cast()?;
            let font = collection.GetFontFamily(0)?.GetFont(0)?;
            let probe: IDWriteFontFace5 = font.cast::<IDWriteFont3>()?.CreateFontFace()?.cast()?;
            let variable = probe.HasVariations().as_bool();
            Ok(Loaded { file, font, collection, variable })
        }
    }

    fn local(&self, name: &str) -> Option<Loaded> {
        unsafe {
            let system = self.factory.GetSystemFontSet().ok()?;
            let value = wide(name);
            let locale = wide("");
            for id in [DWRITE_FONT_PROPERTY_ID_FULL_NAME, DWRITE_FONT_PROPERTY_ID_POSTSCRIPT_NAME] {
                let property = DWRITE_FONT_PROPERTY { propertyId: id, propertyValue: PCWSTR(value.as_ptr()), localeName: PCWSTR(locale.as_ptr()) };
                let Ok(set) = system.GetMatchingFonts2(&[property]) else { continue };
                if set.GetFontCount() == 0 {
                    continue;
                }
                let reference = set.GetFontFaceReference(0).ok()?;
                let file = reference.GetFontFile().ok()?;
                let collection: IDWriteFontCollection = self.factory.CreateFontCollectionFromFontSet(&set).ok()?.cast().ok()?;
                let font = collection.GetFontFamily(0).ok()?.GetFont(0).ok()?;
                let probe: IDWriteFontFace5 = font.cast::<IDWriteFont3>().ok()?.CreateFontFace().ok()?.cast().ok()?;
                let variable = probe.HasVariations().as_bool();
                return Some(Loaded { file, font, collection, variable });
            }
            None
        }
    }

    /// The [`Font`] of an app face for a CSS request of `weight` / `italic`; `key` identifies the
    /// face instance (face order, used weight) for run splitting.
    pub fn instance(&self, loaded: &Loaded, face: &FontFace, weight: i64, italic: bool, family: &str) -> Result<Font> {
        let used = faces::used_weight(face, weight as f32);
        let mut synthetic = DWRITE_FONT_SIMULATIONS_NONE;
        if faces::synthetic_bold(face, weight as f32) {
            synthetic |= DWRITE_FONT_SIMULATIONS_BOLD;
        }
        if faces::synthetic_oblique(face, italic) {
            synthetic |= DWRITE_FONT_SIMULATIONS_OBLIQUE;
        }
        let axes = if loaded.variable { vec![DWRITE_FONT_AXIS_VALUE { axisTag: DWRITE_FONT_AXIS_TAG_WEIGHT, value: used }] } else { Vec::new() };
        let factory6: IDWriteFactory6 = self.factory.cast()?;
        let index = unsafe { loaded.font.cast::<IDWriteFont3>()?.GetFontFaceReference()?.GetFontFaceIndex() };
        let make = |sims: DWRITE_FONT_SIMULATIONS| -> Result<IDWriteFontFace> {
            unsafe { factory6.CreateFontFaceReference(&loaded.file, index, sims, &axes)?.CreateFontFace()?.cast() }
        };
        Font::app(
            loaded.font.clone(),
            loaded.collection.clone(),
            wide(family),
            weight,
            italic,
            synthetic,
            (face.order, used.to_bits()),
            make,
        )
    }
}
