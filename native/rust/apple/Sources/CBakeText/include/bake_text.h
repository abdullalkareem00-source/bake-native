// bake-text C ABI (native/rust/crates/bake-text/src/ffi.rs). Keep in sync with the Rust side.
//
// A platform text backend fills BakeTextCallbacks and installs it once at startup with
// bake_text_install_callbacks; Rust then shapes, measures and draws through the callbacks while
// line breaking and line boxes stay in Rust. Text is UTF-16 (offsets and lengths in code units).
// Callbacks may run on any thread; pointers passed to them are valid only during the call.
#ifndef BAKE_TEXT_H
#define BAKE_TEXT_H

#include <stddef.h>
#include <stdint.h>

// C linkage when a C++ (or Swift with C++ interop) client includes it.
#ifdef __cplusplus
extern "C" {
#endif

#pragma clang assume_nonnull begin

typedef struct {
  const uint8_t *ptr;  // UTF-8
  size_t len;
} BakeTextStr;

typedef struct {
  const BakeTextStr *families;  // CSS font-family list, priority order
  size_t family_count;
  double font_size;            // px
  double letter_spacing;       // px after every character
  double color[4];             // sRGB r, g, b, a in 0...1
  int32_t font_weight;         // 100...900
  uint8_t italic;
  uint8_t underline;
  uint8_t line_through;
  uint8_t ellipsis;            // 1: the ellipsis the core inserted (text-overflow, line-clamp),
                               // shaped apart from the line as Blink does (in former padding)
  uint8_t no_synthesis;        // font-synthesis: none parts, BAKE_TEXT_NO_*_SYNTHESIS bits (0: auto,
                               // synthetic bold / oblique allowed for @font-face faces)
} BakeTextStyle;

enum { BAKE_TEXT_NO_WEIGHT_SYNTHESIS = 1, BAKE_TEXT_NO_STYLE_SYNTHESIS = 2 };

typedef struct {
  size_t start;   // UTF-16
  size_t length;
  BakeTextStyle style;
} BakeTextRun;

enum { BAKE_TEXT_LINE_HEIGHT_NORMAL = 0, BAKE_TEXT_LINE_HEIGHT_PX = 1, BAKE_TEXT_LINE_HEIGHT_FACTOR = 2 };

typedef struct {
  BakeTextStyle style;        // the block font (line box height, half-leading)
  double line_height;        // px or factor per line_height_kind
  uint8_t line_height_kind;  // BAKE_TEXT_LINE_HEIGHT_*
  uint8_t white_space;       // normal 0, nowrap 1, pre 2, pre-wrap 3, pre-line 4, break-spaces 5
  uint8_t text_align;        // start 0, left 1, center 2, right 3, end 4, justify 5
  uint8_t word_break;        // normal 0, break-all 1, keep-all 2
  uint8_t overflow_wrap;     // normal 0, break-word 1, anywhere 2
  uint8_t direction;         // ltr 0, rtl 1: the paragraph's base direction
} BakeTextBlock;

typedef struct {
  double ascent;
  double descent;             // positive
  double leading;             // line gap
  double normal_line_height;  // CSS line-height: normal (platform rounding policy)
  double space_advance;       // U+0020 advance (tab-size unit)
  double x_height;            // Blink's FontMetrics::XHeight (CSS vertical-align: middle), px, unrounded;
                              // negative: the font has none (layout uses the rounded ascent * 0.56);
                              // 0: not reported (layout uses half the font size)
} BakeTextFontMetrics;

typedef struct {
  size_t start;      // UTF-16 range, trailing whitespace and newline included
  size_t end;
  double width;      // without trailing whitespace
  double x;          // after text-align, in the content box
  double top;        // line box top
  double baseline;   // top + half-leading + ascent
} BakeTextLine;

typedef struct {
  void *_Nullable context;
  void (*font_metrics)(void *_Nullable context, const BakeTextStyle *style, BakeTextFontMetrics *out);
  // Shapes the whole paragraph: writes `length` advances (one per UTF-16 unit, 0 inside a cluster,
  // letter-spacing included); returns the paragraph object for draw and line_width (released by release).
  // base_rtl 1: the paragraph's base direction is right to left (its lines are drawn with it).
  void *_Nullable (*_Nonnull shape)(void *_Nullable context, const uint16_t *text, size_t length, const BakeTextRun *runs,
                                    size_t run_count, double *out_advances, uint8_t base_rtl);
  // Optional (NULL: Rust sums the advances). Typographic width of a tab-free range.
  // The trailing width preserves platform rounding when it agrees with CSS trimming.
  void (*_Nullable line_width)(void *_Nullable context, void *_Nullable paragraph, size_t start, size_t end,
                               double *out_typographic, double *out_trailing_whitespace);
  // Platform line-break iterator opportunities (offsets where a line may start), ascending.
  size_t (*line_breaks)(void *_Nullable context, const uint16_t *text, size_t length, size_t *out, size_t capacity);
  // A line containing tabs is passed as positioned, tab-free segments.
  void (*draw)(void *_Nullable context, void *_Nullable paragraph, const BakeTextLine *lines, size_t line_count,
               double origin_x, double origin_y, void *_Nullable target);
  void (*release)(void *_Nullable context, void *_Nullable paragraph);
} BakeTextCallbacks;

typedef struct BakeTextLayout BakeTextLayout;

void bake_text_install_callbacks(const BakeTextCallbacks *callbacks);

// Null when no backend is installed.
BakeTextLayout *_Nullable bake_text_layout_new(const uint16_t *_Nullable text, size_t length,
                                             const BakeTextRun *_Nullable runs, size_t run_count,
                                             const BakeTextBlock *block);
// Same, through the process-wide text cache: equal text + shaping style (font, size, weight,
// italic, letter-spacing, block line-height / white-space) reuses the shaped paragraph and its
// cached lines; paint (color, decoration) and text-align are per layout.
BakeTextLayout *_Nullable bake_text_layout_new_cached(const uint16_t *_Nullable text, size_t length,
                                                    const BakeTextRun *_Nullable runs, size_t run_count,
                                                    const BakeTextBlock *block);
void bake_text_layout_free(BakeTextLayout *_Nullable layout);
// Whether two layouts share one shaped paragraph (and its line cache).
uint8_t bake_text_layout_shares_shaping(const BakeTextLayout *a, const BakeTextLayout *b);
// max_width not finite (INFINITY / NAN): no wrapping.
void bake_text_layout_measure(const BakeTextLayout *layout, double max_width, double *out_width, double *out_height);
double bake_text_layout_min_content_width(const BakeTextLayout *layout);
double bake_text_layout_line_height(const BakeTextLayout *layout);
// Writes at most `capacity` lines; returns the line count.
size_t bake_text_layout_lines(const BakeTextLayout *layout, double max_width, BakeTextLine *_Nullable out, size_t capacity);
// Draws filling the content box (y down) into target (a CGContextRef for the CoreText backend).
void bake_text_layout_draw(const BakeTextLayout *layout, double x, double y, double width, double height,
                          void *_Nullable target);
double bake_text_line_height(const BakeTextBlock *block);
double bake_text_width(const uint16_t *_Nullable text, size_t length, const BakeTextStyle *style);

// Text work counters (process-wide, always on).
typedef struct {
  uint64_t layouts_created;
  uint64_t shape_calls;
  uint64_t paint_shapes;          // shape calls that only rebuilt a paragraph for new paint
  uint64_t line_breaks;           // line-breaking passes
  uint64_t line_cache_hits;
  uint64_t text_cache_hits;
  uint64_t text_cache_misses;
  uint64_t text_cache_evictions;
  uint64_t paragraphs_released;   // release callbacks
} BakeTextCounters;

void bake_text_counters(BakeTextCounters *out);
void bake_text_counters_reset(void);
// Caches on (nonzero, default) or off (every request shapes / breaks again).
void bake_text_set_caching(uint8_t enabled);
void bake_text_cache_clear(void);
void bake_text_cache_set_limits(size_t max_entries, size_t max_cost);

// @font-face: the app faces of the bundles roots opened (bake-text faces.rs). Matching is the
// core's (CSS Fonts 4, shared by every host); a backend that resolves fonts itself loads the
// faces it is told to, unregistered (never process-wide), and draws each character with the
// first chain entry whose unicode-range includes it and whose font has its glyph.
typedef struct BakeTextFaces BakeTextFaces;

typedef struct {
  int32_t face;               // >= 0: an app face of the snapshot; < 0: style.families[family]
  uint32_t family;
  double weight;              // wght axis value of a variable face
  uint8_t synthetic_bold;     // paint only (Chromium)
  uint8_t synthetic_oblique;  // paint only
} BakeTextFaceEntry;

enum { BAKE_TEXT_FACE_SOURCE_FILE = 0, BAKE_TEXT_FACE_SOURCE_LOCAL = 1 };

// Changes whenever the process's app faces do (0: none yet).
uint64_t bake_text_faces_generation(void);
// Retained snapshot (release with bake_text_faces_release); NULL when no bundle declares faces.
BakeTextFaces *_Nullable bake_text_faces_current(uint64_t *_Nullable out_generation);
void bake_text_faces_release(BakeTextFaces *_Nullable faces);
// Registers a bundle's rule bodies (manifest fonts[].css; roots do this when they open). 1: changed.
uint8_t bake_text_faces_register(BakeTextStr dir, const BakeTextStr *_Nullable bodies, size_t count);
// Entries in chain order (at most capacity written); 0 when the list names no app family.
size_t bake_text_faces_resolve(const BakeTextFaces *_Nullable faces, const BakeTextStyle *style,
                              BakeTextFaceEntry *_Nullable out, size_t capacity);
// Source `index` of `face` (kind: BAKE_TEXT_FACE_SOURCE_*); full UTF-8 length, SIZE_MAX if none.
size_t bake_text_faces_source(const BakeTextFaces *_Nullable faces, size_t face, size_t index,
                             uint8_t *_Nullable out_kind, uint8_t *_Nullable buf, size_t capacity);
// unicode-range as (first, last) pairs: at most capacity pairs written; returns the pair count.
size_t bake_text_faces_ranges(const BakeTextFaces *_Nullable faces, size_t face, uint32_t *_Nullable out, size_t capacity);

#pragma clang assume_nonnull end

#ifdef __cplusplus
}
#endif

#endif
