//! Process-wide text work counters (always on: relaxed atomics, one add per event), for inspect,
//! benchmarks and tests. Read with [`counters`]; [`reset_counters`] zeroes them.
//!
//! [`set_caching`] switches both caches off (every request lays out from scratch, like the Swift
//! `TextBlock`), to record "before" numbers against the same scenario.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};

/// A snapshot of the counters.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct TextCounters {
    /// `TextLayout`s created (each one shaped its paragraph once).
    pub layouts_created: u64,
    /// `TextBackend::shape` calls (layouts, paint variants and single-line widths).
    pub shape_calls: u64,
    /// The subset of `shape_calls` that only rebuilt a drawable paragraph for new paint (colour,
    /// decoration) over an existing layout: no line breaking.
    pub paint_shapes: u64,
    /// Line-breaking passes (greedy breaking of a whole paragraph at one width class).
    pub line_breaks: u64,
    /// Line results served from a layout's line cache.
    pub line_cache_hits: u64,
    /// `TextCache` lookups that reused a shaped layout.
    pub text_cache_hits: u64,
    /// `TextCache` lookups that created a layout.
    pub text_cache_misses: u64,
    /// Layouts dropped from a `TextCache` by its budget.
    pub text_cache_evictions: u64,
    /// Backend paragraph handles released through the C ABI `release` callback.
    pub paragraphs_released: u64,
}

impl TextCounters {
    /// `self - earlier`, field by field.
    pub fn since(&self, earlier: &TextCounters) -> TextCounters {
        TextCounters {
            layouts_created: self.layouts_created - earlier.layouts_created,
            shape_calls: self.shape_calls - earlier.shape_calls,
            paint_shapes: self.paint_shapes - earlier.paint_shapes,
            line_breaks: self.line_breaks - earlier.line_breaks,
            line_cache_hits: self.line_cache_hits - earlier.line_cache_hits,
            text_cache_hits: self.text_cache_hits - earlier.text_cache_hits,
            text_cache_misses: self.text_cache_misses - earlier.text_cache_misses,
            text_cache_evictions: self.text_cache_evictions - earlier.text_cache_evictions,
            paragraphs_released: self.paragraphs_released - earlier.paragraphs_released,
        }
    }
}

pub(crate) struct Counter(AtomicU64);

impl Counter {
    const fn new() -> Self {
        Counter(AtomicU64::new(0))
    }
    #[inline]
    pub(crate) fn add(&self) {
        self.0.fetch_add(1, Relaxed);
    }
    fn get(&self) -> u64 {
        self.0.load(Relaxed)
    }
    fn reset(&self) {
        self.0.store(0, Relaxed);
    }
}

pub(crate) static LAYOUTS_CREATED: Counter = Counter::new();
pub(crate) static SHAPE_CALLS: Counter = Counter::new();
pub(crate) static PAINT_SHAPES: Counter = Counter::new();
pub(crate) static LINE_BREAKS: Counter = Counter::new();
pub(crate) static LINE_CACHE_HITS: Counter = Counter::new();
pub(crate) static TEXT_CACHE_HITS: Counter = Counter::new();
pub(crate) static TEXT_CACHE_MISSES: Counter = Counter::new();
pub(crate) static TEXT_CACHE_EVICTIONS: Counter = Counter::new();
pub(crate) static PARAGRAPHS_RELEASED: Counter = Counter::new();

const ALL: [&Counter; 9] = [
    &LAYOUTS_CREATED,
    &SHAPE_CALLS,
    &PAINT_SHAPES,
    &LINE_BREAKS,
    &LINE_CACHE_HITS,
    &TEXT_CACHE_HITS,
    &TEXT_CACHE_MISSES,
    &TEXT_CACHE_EVICTIONS,
    &PARAGRAPHS_RELEASED,
];

/// The current counters.
pub fn counters() -> TextCounters {
    TextCounters {
        layouts_created: LAYOUTS_CREATED.get(),
        shape_calls: SHAPE_CALLS.get(),
        paint_shapes: PAINT_SHAPES.get(),
        line_breaks: LINE_BREAKS.get(),
        line_cache_hits: LINE_CACHE_HITS.get(),
        text_cache_hits: TEXT_CACHE_HITS.get(),
        text_cache_misses: TEXT_CACHE_MISSES.get(),
        text_cache_evictions: TEXT_CACHE_EVICTIONS.get(),
        paragraphs_released: PARAGRAPHS_RELEASED.get(),
    }
}

/// Zeroes every counter.
pub fn reset_counters() {
    ALL.iter().for_each(|c| c.reset());
}

static CACHING: AtomicBool = AtomicBool::new(true);

/// Turns the text cache and the line caches on (default) or off. Off: every `TextCache` lookup
/// lays out from scratch and every line request breaks lines again (the Swift `TextBlock`
/// behavior), for before/after measurements.
pub fn set_caching(enabled: bool) {
    CACHING.store(enabled, Relaxed);
}

/// Whether caching is on.
pub fn caching() -> bool {
    CACHING.load(Relaxed)
}
