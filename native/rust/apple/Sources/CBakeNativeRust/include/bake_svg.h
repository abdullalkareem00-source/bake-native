// SVG for the Apple host: bake-svg (Rust) parses inline SVG markup and rasterizes it with the
// shared tiny-skia rasterizer (bake_svg_rasterize: the same pixels every platform draws).
// Implemented in native/rust/crates/bake-abi/src/svg.rs; keep in sync.
//
// Host contract: draw with bake_svg_rasterize. The recorded list now carries clip paths,
// masks and gradients (ops 8-13) that a CGContext replay must implement to match, and even then
// draws with CoreGraphics' anti-aliasing instead of Chromium's; <text> needs the text backend's
// glyph outlines (bake_text TextBackend::outline; the CoreText callback backend has none yet, so
// recorded and rasterized SVG text draw nothing on Apple until it does).
#ifndef BAKE_SVG_H
#define BAKE_SVG_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct BakeSvg bake_svg;

/// Parses `len` bytes of UTF-8 aux (the core's {"t","a","c"} element tree). NULL: not one.
bake_svg *bake_svg_parse(const uint8_t *aux, size_t len);
void bake_svg_free(bake_svg *svg);

/// Parses `len` bytes of an SVG document (an image source); `*w` / `*h` receive its
/// natural size in CSS px (as the core lays it out). NULL: not an SVG document. Free with
/// bake_svg_free; record it like a parsed aux tree (at the natural size, then scale).
bake_svg *bake_svg_parse_document(const uint8_t *xml, size_t len, double *w, double *h);
/// Rasterizes `svg` laid out in a w x h box (CSS px) into `width` x `height` premultiplied RGBA8
/// rows (top to bottom, width * 4 bytes each) at `out`. `a b c d tx ty` maps the box's px to
/// device px: the device scale and the box's fractional pixel offset, so the bitmap is drawn at
/// whole device pixels (floor of the box's device origin) without resampling. currentColor is
/// `r g b al` (0...1). Returns false when nothing was written (draw nothing).
bool bake_svg_rasterize(const bake_svg *svg, double w, double h, double a, double b, double c, double d,
                       double tx, double ty, double r, double g, double bl, double al, uint32_t width,
                       uint32_t height, uint8_t *out);
// An inline SVG (from bake_svg_parse) drawn before with the same aux and inputs is copied from
// a process-wide cache of packed bitmaps instead of drawn again, byte for byte the same.

/// Sets the byte budget of that cache (0 keeps nothing); the least recently used goes first.
void bake_svg_raster_cache_set_budget(size_t bytes);
/// The cache's budget, bytes held, entries, hits and misses so far (any pointer may be NULL).
void bake_svg_raster_cache_stats(size_t *budget, size_t *bytes, size_t *entries, uint64_t *hits,
                                 uint64_t *misses);

/// Rasterizes a plain CSS box with the shared rasterizer, the pixels the Windows host draws
/// (Blink's background and border ring, Skia's analytic AA): a w x h box (CSS px) with corner
/// radii `radii[4]` (top-left, top-right, bottom-right, bottom-left), border widths `border[4]`
/// (top, right, bottom, left) in `border_color` over `background` (0xRRGGBBAA, alpha 0: none).
/// `a b c d tx ty` maps the box's px to bitmap px, `ox oy` is the bitmap's top-left pixel in
/// device space. Writes `width` x `height` premultiplied RGBA8 rows to `out`; false: nothing.
bool bake_box_rasterize(double w, double h, const float *radii, const float *border, uint32_t border_color,
                       uint32_t background, double a, double b, double c, double d, double tx, double ty,
                       int32_t ox, int32_t oy, uint32_t width, uint32_t height, uint8_t *out);

/// Records `svg` drawn into a w x h box (top-left origin, y down), currentColor = r g b a (0...1).
/// `*out` receives the command list (owned by `svg`, valid until the next record or free); the
/// return value is its length in doubles, 0 when nothing draws.
///
/// Commands: 0 save | 1 restore | 2 clip x y w h | 3 concat a b c d tx ty | 4 layer opacity |
/// 5 end layer | 6 fill r g b a rule(0 nonzero, 1 even-odd) PATH |
/// 7 stroke r g b a width cap(0 butt,1 round,2 square) join(0 miter,1 round,2 bevel) miter
///   dash_phase dash_count dashes... PATH |
/// 8 clip path rule PATH | 9 begin mask | 10 mask content kind(0 luminance, 1 alpha) | 11 end mask |
/// 12 gradient fill GRADIENT rule PATH | 13 gradient stroke GRADIENT width cap join miter
///   dash_phase dash_count dashes... PATH.
/// PATH: count, then per command 0 x y move | 1 x y line | 2 cx cy x y quad |
///   3 c1x c1y c2x c2y x y cubic | 4 close (arcs, ovals and rounded rects arrive as quads).
/// GRADIENT: 0 x1 y1 x2 y2 (linear) | 1 cx cy r fx fy (radial, focal radius 0), then spread
///   (0 pad, 1 reflect, 2 repeat), the gradient-to-user transform a b c d tx ty, the stop count,
///   per stop offset r g b a.
/// Masks: what is drawn between 9 and 10 is the content, between 10 and 11 the mask, each in its
///   own transparent layer under the clip and transform at 9; the content is composited once,
///   times the mask's coverage (luminance x alpha, or alpha).
size_t bake_svg_record(bake_svg *svg, double w, double h, double r, double g, double b, double a,
                      const double **out);

#ifdef __cplusplus
}
#endif

#endif
