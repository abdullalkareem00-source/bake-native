//! Bitmaps the shared rasterizer drew, kept by everything that decides their pixels (feature
//! `raster`): [`rasterize_into_cached`]. A list rebinds a row's view to another item and back, and
//! each time the view draws its inline SVG again, e.g. a chart. With the same source and
//! inputs the pixels are the same, so the second draw copies them back from here.
//!
//! A bitmap is kept packed: the runs of pixels that are not transparent, and for those pixels
//! either their alpha and a table from alpha to pixel (a shape in one colour, a chart's stroke:
//! about a quarter of the bytes) or their RGBA. The whole cache stays within a byte budget
//! ([`set_raster_cache_budget`], [`DEFAULT_RASTER_CACHE_BYTES`]); the least recently used bitmap
//! goes first. A hit writes the same bytes the rasterizer wrote.

use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::{LazyLock, Mutex, MutexGuard};

use crate::{Size, SvgElement, SvgRgba, Transform};

/// The default budget: about 700 charts of a list row (96 x 32 px at 3x), 4 MiB.
pub const DEFAULT_RASTER_CACHE_BYTES: usize = 4 << 20;

/// Largest bitmap kept, in pixels (1024 x 1024): a larger one is drawn every time.
const MAX_PIXELS: u64 = 1 << 20;

/// Transparent gaps of at most this many pixels stay inside a run (a gap costs a byte per pixel
/// in the alpha form, a new run two or three).
const MERGE_GAP: usize = 4;

/// What the cache holds and has done since the process started.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct RasterCacheStats {
    pub budget: usize,
    /// Bytes held: packed pixels, keys and the bookkeeping of each entry.
    pub bytes: usize,
    pub entries: usize,
    pub hits: u64,
    pub misses: u64,
}

/// [`crate::rasterize_into`] through the process-wide cache. `source` is what `svg` was parsed
/// from (a node's aux), and identifies it: equal sources parse to equal trees. `svg` is called
/// only on a miss, so a host that parses per draw skips the parse on a hit. A tree with text is
/// drawn every time (its glyphs come from the installed text backend, outside the key).
#[allow(clippy::too_many_arguments)]
pub fn rasterize_into_cached<E: std::borrow::Borrow<SvgElement>>(
    source: &[u8],
    svg: impl FnOnce() -> Option<E>,
    size: Size,
    width: u32,
    height: u32,
    transform: Transform,
    current_color: SvgRgba,
    device_origin: (i32, i32),
    out: &mut [u8],
) -> bool {
    rasterize_into_cached_while(source, svg, size, width, height, transform, current_color, device_origin, out, || true)
}

/// Like [rasterize_into_cached], but does not finish obsolete speculative work. A cancelled
/// call can leave a partial buffer. Its caller must discard the buffer when this returns false.
#[allow(clippy::too_many_arguments)]
pub fn rasterize_into_cached_while<E: std::borrow::Borrow<SvgElement>>(
    source: &[u8],
    svg: impl FnOnce() -> Option<E>,
    size: Size,
    width: u32,
    height: u32,
    transform: Transform,
    current_color: SvgRgba,
    device_origin: (i32, i32),
    out: &mut [u8],
    mut active: impl FnMut() -> bool,
) -> bool {
    if !active() {
        return false;
    }
    let params = Params::new(size, width, height, transform, current_color, device_origin);
    let len = width as usize * height as usize * 4;
    let wanted = !source.is_empty() && width > 0 && height > 0 && (width as u64 * height as u64) <= MAX_PIXELS && out.len() >= len;
    let hash = wanted.then(|| key_hash(source, &params));
    let mut keep = false;
    if let Some(hash) = hash {
        let mut cache = global();
        if cache.budget > 0 && cache.copy_into(hash, source, &params, &mut out[..len]) {
            return true;
        }
        keep = cache.budget > 0;
    }
    let Some(el) = svg() else { return false };
    let el = el.borrow();
    if !active() || !crate::rasterize_into(el, size, width, height, transform, current_color, device_origin, out) || !active() {
        return false;
    }
    if let Some(hash) = hash
        && keep
        && !has_text(el)
    {
        // Packed outside the lock: the first screen draws its bitmaps on several threads.
        let packed = Packed::pack(&out[..len]);
        if !active() {
            return false;
        }
        let mut cache = global();
        cache.misses += 1;
        cache.insert(hash, source, params, packed);
    }
    true
}

/// Sets the cache's byte budget (0 keeps nothing) and drops what no longer fits.
pub fn set_raster_cache_budget(bytes: usize) {
    let mut cache = global();
    cache.budget = bytes;
    cache.trim();
}

pub fn raster_cache_stats() -> RasterCacheStats {
    global().stats()
}

static CACHE: LazyLock<Mutex<RasterCache>> = LazyLock::new(|| Mutex::new(RasterCache::new(DEFAULT_RASTER_CACHE_BYTES)));

fn global() -> MutexGuard<'static, RasterCache> {
    CACHE.lock().unwrap_or_else(|e| e.into_inner())
}

fn has_text(el: &SvgElement) -> bool {
    el.local_tag_is("text") || el.local_tag_is("tspan") || el.local_tag_is("textPath") || el.children.iter().any(has_text)
}

/// The rasterizer's inputs besides the tree, bit for bit.
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
struct Params {
    floats: [u64; 12],
    width: u32,
    height: u32,
    origin: (i32, i32),
}

impl Params {
    fn new(size: Size, width: u32, height: u32, t: Transform, c: SvgRgba, origin: (i32, i32)) -> Self {
        let f = [size.width, size.height, t.a, t.b, t.c, t.d, t.tx, t.ty, c.r, c.g, c.b, c.a];
        Self { floats: f.map(f64::to_bits), width, height, origin }
    }
}

fn key_hash(source: &[u8], params: &Params) -> u64 {
    let mut h = std::hash::DefaultHasher::new();
    source.hash(&mut h);
    params.hash(&mut h);
    h.finish()
}

struct Entry {
    source: Box<[u8]>,
    params: Params,
    packed: Packed,
    bytes: usize,
    used: u64,
}

/// The cache itself; the process has one ([`rasterize_into_cached`]).
struct RasterCache {
    budget: usize,
    bytes: usize,
    entries: usize,
    hits: u64,
    misses: u64,
    clock: u64,
    /// By key hash; a bucket holds the rare keys whose hashes collide, each compared in full.
    map: HashMap<u64, Vec<Entry>>,
}

impl RasterCache {
    fn new(budget: usize) -> Self {
        Self { budget, bytes: 0, entries: 0, hits: 0, misses: 0, clock: 0, map: HashMap::new() }
    }

    fn stats(&self) -> RasterCacheStats {
        RasterCacheStats { budget: self.budget, bytes: self.bytes, entries: self.entries, hits: self.hits, misses: self.misses }
    }

    /// Writes the kept bitmap for this key into `out` (zero on entry). False: none kept.
    fn copy_into(&mut self, hash: u64, source: &[u8], params: &Params, out: &mut [u8]) -> bool {
        self.clock += 1;
        let clock = self.clock;
        let Some(e) = self.map.get_mut(&hash).and_then(|b| b.iter_mut().find(|e| e.params == *params && *e.source == *source)) else {
            return false;
        };
        e.used = clock;
        e.packed.unpack(out);
        self.hits += 1;
        true
    }

    /// Keeps `packed` for this key, unless the key is kept already (two threads drew it).
    fn insert(&mut self, hash: u64, source: &[u8], params: Params, packed: Packed) {
        let bucket = self.map.entry(hash).or_default();
        if bucket.iter().any(|e| e.params == params && *e.source == *source) {
            return;
        }
        let bytes = packed.bytes() + source.len() + std::mem::size_of::<Entry>() + 16;
        // One bitmap may take at most an eighth of the budget, so it cannot empty the cache.
        if bytes > self.budget / 8 {
            if bucket.is_empty() {
                self.map.remove(&hash);
            }
            return;
        }
        self.clock += 1;
        bucket.push(Entry { source: source.into(), params, packed, bytes, used: self.clock });
        self.bytes += bytes;
        self.entries += 1;
        self.trim();
    }

    /// Drops least recently used bitmaps until the cache fits its budget.
    fn trim(&mut self) {
        while self.bytes > self.budget {
            let Some((&hash, i)) = self
                .map
                .iter()
                .flat_map(|(h, b)| b.iter().enumerate().map(move |(i, e)| ((h, i), e.used)))
                .min_by_key(|&(_, used)| used)
                .map(|(k, _)| k)
            else {
                break;
            };
            let bucket = self.map.get_mut(&hash).expect("found above");
            let e = bucket.swap_remove(i);
            if bucket.is_empty() {
                self.map.remove(&hash);
            }
            self.bytes -= e.bytes;
            self.entries -= 1;
        }
    }
}

/// A premultiplied RGBA bitmap without its transparent pixels.
struct Packed {
    /// Per run, LEB128: transparent pixels since the previous run's end, then the run's length.
    runs: Vec<u8>,
    pixels: Pixels,
}

enum Pixels {
    /// Every pixel with the same alpha has the same RGBA: one byte per pixel and the table.
    Alpha { table: Box<[u32; 256]>, alpha: Vec<u8> },
    Rgba(Vec<u8>),
}

impl Packed {
    fn pack(data: &[u8]) -> Self {
        let (px, _) = data.as_chunks::<4>();
        let n = px.len();
        // Runs of pixels that are not all zero, with gaps of up to MERGE_GAP zeros inside, each
        // pixel's alpha written as the walk goes (pixels as little-endian words: alpha is the
        // top byte). Alpha alone gives the pixels while each alpha has one pixel value and alpha
        // 0 none but zero, which the merged gaps are.
        let mut spans: Vec<(usize, usize)> = Vec::new();
        let mut alpha = vec![0u8; n];
        let mut count = 0;
        let mut table = [0u32; 256];
        let mut by_alpha = true;
        let mut i = 0;
        while let Some(start) = first_opaque(data, i) {
            i = start;
            let end = loop {
                // The pixels up to the next zero, then the zeros after them.
                let len = px[i..].iter().position(|p| *p == [0; 4]).unwrap_or(n - i);
                let mut bad = false;
                for (dst, &p) in alpha[count..count + len].iter_mut().zip(&px[i..i + len]) {
                    let p = u32::from_le_bytes(p);
                    let a = (p >> 24) as usize;
                    let t = table[a];
                    bad |= (a == 0) | ((t != 0) & (t != p));
                    table[a] = p;
                    *dst = a as u8;
                }
                by_alpha &= !bad;
                count += len;
                i += len;
                let end = i;
                let zeros = px[i..n.min(i + MERGE_GAP + 1)].iter().take_while(|p| **p == [0; 4]).count();
                if zeros > MERGE_GAP || i + zeros == n {
                    break end;
                }
                // A pixel within the gap: the zeros between join the run.
                count += zeros;
                i += zeros;
            };
            spans.push((start, end));
            i = end;
        }
        let mut runs = Vec::with_capacity(spans.len() * 3);
        let mut prev = 0;
        for &(s, e) in &spans {
            leb128(&mut runs, s - prev);
            leb128(&mut runs, e - s);
            prev = e;
        }
        runs.shrink_to_fit();
        let pixels = if by_alpha {
            alpha.truncate(count);
            alpha.shrink_to_fit();
            Pixels::Alpha { table: Box::new(table), alpha }
        } else {
            let mut rgba = Vec::with_capacity(count * 4);
            for &(s, e) in &spans {
                rgba.extend_from_slice(&data[4 * s..4 * e]);
            }
            Pixels::Rgba(rgba)
        };
        Self { runs, pixels }
    }

    fn bytes(&self) -> usize {
        self.runs.capacity()
            + match &self.pixels {
                Pixels::Alpha { alpha, .. } => alpha.capacity() + 256 * 4,
                Pixels::Rgba(rgba) => rgba.capacity(),
            }
    }

    /// Writes the bitmap into `out`, which is transparent on entry.
    fn unpack(&self, out: &mut [u8]) {
        let mut r = 0;
        let mut at = 0;
        let mut src = 0;
        while r < self.runs.len() {
            let gap = read_leb128(&self.runs, &mut r);
            let len = read_leb128(&self.runs, &mut r);
            at += gap;
            let dst = &mut out[4 * at..4 * (at + len)];
            match &self.pixels {
                Pixels::Alpha { table, alpha } => {
                    for (d, &a) in dst.chunks_exact_mut(4).zip(&alpha[src..src + len]) {
                        d.copy_from_slice(&table[a as usize].to_le_bytes());
                    }
                }
                Pixels::Rgba(rgba) => dst.copy_from_slice(&rgba[4 * src..4 * (src + len)]),
            }
            at += len;
            src += len;
        }
    }
}

/// The first pixel at or after `from` that is not all zero. Most of a chart is transparent:
/// 128-byte blocks of zeros are skipped first (an OR the compiler vectorizes), then words.
fn first_opaque(data: &[u8], from: usize) -> Option<usize> {
    let word = |w: &[u8]| u64::from_ne_bytes(w.try_into().expect("8 bytes"));
    let mut at = 4 * from;
    let mut blocks = data[at..].chunks_exact(128);
    let skipped = blocks.len();
    at += 128 * blocks.position(|b| b.chunks_exact(8).map(word).fold(0, |a, w| a | w) != 0).unwrap_or(skipped);
    at += 8 * data[at..].chunks_exact(8).position(|w| word(w) != 0).unwrap_or((data.len() - at) / 8);
    data[at..].chunks_exact(4).position(|p| p != [0; 4]).map(|k| at / 4 + k)
}

fn leb128(out: &mut Vec<u8>, mut v: usize) {
    loop {
        let b = (v & 0x7f) as u8;
        v >>= 7;
        if v == 0 {
            out.push(b);
            return;
        }
        out.push(b | 0x80);
    }
}

fn read_leb128(data: &[u8], at: &mut usize) -> usize {
    let mut v = 0;
    let mut shift = 0;
    loop {
        let b = data[*at];
        *at += 1;
        v |= ((b & 0x7f) as usize) << shift;
        if b & 0x80 == 0 {
            return v;
        }
        shift += 7;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chart(points: &str, stroke: &str) -> SvgElement {
        let mut svg = SvgElement::new("svg");
        svg.attributes.insert("viewBox".into(), "0 0 96 32".into());
        svg.attributes.insert("fill".into(), "none".into());
        let mut line = SvgElement::new("polyline");
        for (k, v) in [("points", points), ("stroke", stroke), ("stroke-width", "1.5"), ("stroke-linejoin", "round"), ("stroke-linecap", "round")] {
            line.attributes.insert(k.into(), v.into());
        }
        svg.children.push(line);
        svg
    }

    const POINTS: &str = "0,30 12,4 24,20 36,10.5 48,28 60,2 72,16 84,8 96,24";

    fn draw(el: &SvgElement, scale: f64, color: SvgRgba) -> Vec<u8> {
        let (w, h) = ((96.0 * scale).ceil() as u32, (32.0 * scale).ceil() as u32);
        let mut out = vec![0u8; (w * h * 4) as usize];
        assert!(crate::rasterize_into(el, Size::new(96.0, 32.0), w, h, Transform::scale(scale, scale), color, (0, 0), &mut out));
        out
    }

    fn params(scale: f64, color: SvgRgba) -> Params {
        let (w, h) = ((96.0 * scale).ceil() as u32, (32.0 * scale).ceil() as u32);
        Params::new(Size::new(96.0, 32.0), w, h, Transform::scale(scale, scale), color, (0, 0))
    }

    fn lookup(cache: &mut RasterCache, source: &[u8], p: &Params) -> Option<Vec<u8>> {
        let mut out = vec![0u8; p.width as usize * p.height as usize * 4];
        cache.copy_into(key_hash(source, p), source, p, &mut out).then_some(out)
    }

    const BLACK: SvgRgba = SvgRgba { r: 0.0, g: 0.0, b: 0.0, a: 1.0 };

    /// Packing and unpacking gives back every byte: one-colour strokes (the alpha form), several
    /// colours and gradients (RGBA), empty bitmaps, a pixel at either end.
    #[test]
    fn packing_round_trips() {
        let mut cases = vec![draw(&chart(POINTS, "#16a34a"), 3.0, BLACK), draw(&chart(POINTS, "currentColor"), 2.0, SvgRgba::new(0.2, 0.4, 0.6, 0.5))];
        let mut two = draw(&chart(POINTS, "#dc2626"), 3.0, BLACK);
        let blue = draw(&chart("0,2 96,30", "blue"), 3.0, BLACK);
        for (d, s) in two.iter_mut().zip(&blue) {
            *d = (*d).max(*s);
        }
        cases.push(two);
        cases.push(vec![0; 40 * 4]);
        let mut ends = vec![0u8; 33 * 4];
        ends[..4].copy_from_slice(&[1, 2, 3, 4]);
        ends[32 * 4..].copy_from_slice(&[5, 6, 7, 8]);
        cases.push(ends);
        // Alpha 0 with colour (not premultiplied) next to a gap: kept as it is.
        let mut odd = vec![0u8; 9 * 4];
        odd[4..8].copy_from_slice(&[9, 9, 9, 0]);
        odd[12..16].copy_from_slice(&[1, 1, 1, 1]);
        cases.push(odd);
        let mut forms = Vec::new();
        for data in &cases {
            let p = Packed::pack(data);
            forms.push(matches!(p.pixels, Pixels::Alpha { .. }));
            let mut out = vec![0u8; data.len()];
            p.unpack(&mut out);
            assert!(out == *data);
        }
        // A translucent colour rounds to more than one pixel value per alpha: RGBA.
        assert_eq!(forms, [true, false, false, true, true, false]);
    }

    /// The runs are those of a walk over every pixel: spans of pixels that are not all zero,
    /// joined across gaps of up to MERGE_GAP zeros, on lengths that are not a multiple of the
    /// eight pixels the search steps over.
    #[test]
    fn runs_match_a_pixel_walk() {
        let mut seed = 0x2545_f491_4f6c_dd1du64;
        let mut next = move || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            seed
        };
        for len in [0, 1, 7, 8, 9, 63, 64, 65, 288, 1001] {
            for density in [1, 3, 10, 40] {
                let data: Vec<u8> = (0..len).flat_map(|_| if next() % 100 < density { [0, 0, 0, (next() % 255 + 1) as u8] } else { [0; 4] }).collect();
                let mut walk = Vec::new();
                let mut i = 0;
                let set = |i: usize| data[4 * i..4 * i + 4] != [0; 4];
                while i < len {
                    if !set(i) {
                        i += 1;
                        continue;
                    }
                    let start = i;
                    let mut end = i + 1;
                    let mut j = end;
                    while j < len && j - end <= MERGE_GAP {
                        if set(j) {
                            end = j + 1;
                        }
                        j += 1;
                    }
                    walk.push((start, end));
                    i = end;
                }
                let mut runs = Vec::new();
                let mut prev = 0;
                for &(s, e) in &walk {
                    leb128(&mut runs, s - prev);
                    leb128(&mut runs, e - s);
                    prev = e;
                }
                let p = Packed::pack(&data);
                assert_eq!(p.runs, runs, "{len} pixels, {density}%");
                let mut out = vec![0u8; data.len()];
                p.unpack(&mut out);
                assert!(out == data);
            }
        }
    }

    /// A one-colour chart packs to well under a third of its bitmap.
    #[test]
    fn a_chart_packs_small() {
        let data = draw(&chart(POINTS, "#16a34a"), 3.0, BLACK);
        let p = Packed::pack(&data);
        assert!(p.bytes() * 3 < data.len(), "{} of {}", p.bytes(), data.len());
    }

    /// A hit writes the bytes the rasterizer drew; any input that changes pixels misses.
    #[test]
    fn hits_return_the_drawn_bytes_and_inputs_miss() {
        let mut cache = RasterCache::new(DEFAULT_RASTER_CACHE_BYTES);
        let source = POINTS.as_bytes();
        let p = params(3.0, BLACK);
        let drawn = draw(&chart(POINTS, "#16a34a"), 3.0, BLACK);
        assert!(lookup(&mut cache, source, &p).is_none());
        cache.insert(key_hash(source, &p), source, p, Packed::pack(&drawn));
        assert!(lookup(&mut cache, source, &p).unwrap() == drawn);
        assert_eq!(cache.hits, 1);

        let other = |f: &dyn Fn(&mut Params)| {
            let mut q = p;
            f(&mut q);
            q
        };
        let misses = [
            other(&|q| q.floats[0] = 95.0f64.to_bits()),                    // box width
            other(&|q| q.floats[1] = 33.0f64.to_bits()),                    // box height
            other(&|q| q.floats[2] = 2.0f64.to_bits()),                     // scale
            other(&|q| q.floats[3] = 0.1f64.to_bits()),                     // skew
            other(&|q| q.floats[6] = 0.5f64.to_bits()),                     // pixel phase
            other(&|q| q.floats[7] = 0.25f64.to_bits()),                    // pixel phase
            other(&|q| q.floats[8] = 1.0f64.to_bits()),                     // currentColor
            other(&|q| q.floats[11] = 0.5f64.to_bits()),                    // currentColor alpha
            other(&|q| q.width += 1),                                       // bitmap size
            other(&|q| q.height += 1),
            other(&|q| q.origin = (1, 0)),                                  // device origin
            other(&|q| q.floats[6] = (-0.0f64).to_bits()),                  // even -0 is another key
        ];
        for q in &misses {
            assert!(lookup(&mut cache, source, q).is_none());
        }
        // Another source: other points, another stroke colour or width.
        for s in ["0,30 12,4 24,20 36,10.5 48,28 60,2 72,16 84,8 96,25", "#dc2626", "1.75"] {
            assert!(lookup(&mut cache, s.as_bytes(), &p).is_none());
        }
        assert_eq!(cache.hits, 1);
    }

    /// The cache stays within its budget, drops the least recently used bitmap first, and refuses
    /// one larger than an eighth of the budget.
    #[test]
    fn eviction_keeps_the_budget() {
        let drawn = draw(&chart(POINTS, "#16a34a"), 3.0, BLACK);
        let one = Packed::pack(&drawn).bytes() + 16 + std::mem::size_of::<Entry>() + 16;
        let mut cache = RasterCache::new(one * 10);
        let p = params(3.0, BLACK);
        let sources: Vec<String> = (0..30).map(|i| format!("{i:016}")).collect();
        let put = |cache: &mut RasterCache, s: &String| cache.insert(key_hash(s.as_bytes(), &p), s.as_bytes(), p, Packed::pack(&drawn));
        for s in &sources[..10] {
            put(&mut cache, s);
        }
        assert_eq!((cache.entries, cache.bytes), (10, one * 10));
        // Shown again, the first outlives the second, which is now the least recently used.
        assert!(lookup(&mut cache, sources[0].as_bytes(), &p).is_some());
        put(&mut cache, &sources[10]);
        assert_eq!(cache.entries, 10);
        assert!(lookup(&mut cache, sources[1].as_bytes(), &p).is_none());
        assert!(lookup(&mut cache, sources[0].as_bytes(), &p).is_some());
        for s in &sources[11..] {
            put(&mut cache, s);
            assert!(cache.bytes <= cache.budget);
        }
        assert_eq!(cache.entries, 10);
        for (i, s) in sources.iter().enumerate() {
            assert_eq!(lookup(&mut cache, s.as_bytes(), &p).is_some(), i >= 20, "{i}");
        }

        // A smaller budget drops the oldest at once.
        cache.budget = one * 9;
        cache.trim();
        assert!(cache.bytes <= cache.budget && cache.entries == 9);
        // A bitmap over an eighth of the budget is not kept.
        let big = vec![7u8; 128 * 128 * 4];
        cache.insert(1, b"big", p, Packed::pack(&big));
        assert!(!cache.map.contains_key(&1));
        cache.budget = 0;
        cache.trim();
        assert_eq!((cache.bytes, cache.entries), (0, 0));
    }

    #[test]
    fn abandoned_worker_does_not_publish_pixels_before_main_rasterizes() {
        let el = chart(POINTS, "#2563eb");
        let source = b"abandoned_worker_does_not_publish_pixels_before_main_rasterizes";
        let (w, h) = (288u32, 96u32);
        let t = Transform::scale(3.0, 3.0);
        let size = Size::new(96.0, 32.0);
        let cancelled = std::cell::Cell::new(false);
        let mut worker = vec![0; (w * h * 4) as usize];
        assert!(!rasterize_into_cached_while(
            source, || { cancelled.set(true); Some(&el) }, size, w, h, t, BLACK, (0, 0), &mut worker, || !cancelled.get(),
        ));
        assert!(worker.iter().all(|b| *b == 0), "cancellation before drawing leaves the buffer untouched");

        let mut main = vec![0; worker.len()];
        let mut parsed = false;
        assert!(rasterize_into_cached(
            source, || { parsed = true; Some(&el) }, size, w, h, t, BLACK, (0, 0), &mut main,
        ));
        assert!(parsed, "the cancelled attempt did not cache an image");
        assert_eq!(main, draw(&el, 3.0, BLACK));
    }

    /// Through the process-wide cache: the second draw is a hit with the first draw's bytes, a
    /// tree with text is never kept, and a failed draw writes nothing.
    #[test]
    fn rasterize_into_cached_hits_with_the_same_bytes() {
        let el = chart(POINTS, "#2563eb");
        let source = b"rasterize_into_cached_hits_with_the_same_bytes";
        let (w, h) = (288u32, 96u32);
        let t = Transform::scale(3.0, 3.0);
        let run = |parse: &mut bool| {
            let mut out = vec![0u8; (w * h * 4) as usize];
            assert!(rasterize_into_cached(source, || { *parse = true; Some(&el) }, Size::new(96.0, 32.0), w, h, t, BLACK, (0, 0), &mut out));
            out
        };
        let (mut first_parse, mut second_parse) = (false, false);
        let first = run(&mut first_parse);
        let second = run(&mut second_parse);
        assert!(first_parse && !second_parse, "the second draw is a hit");
        assert!(first == second && first == draw(&el, 3.0, BLACK));

        let mut text = SvgElement::new("svg");
        text.children.push(SvgElement::new("text"));
        assert!(has_text(&text));
        assert!(!has_text(&el));
        let mut out = vec![0u8; 16];
        assert!(!rasterize_into_cached(b"nothing", || None::<SvgElement>, Size::new(2.0, 2.0), 2, 2, Transform::scale(1.0, 1.0), BLACK, (0, 0), &mut out));
    }
}
