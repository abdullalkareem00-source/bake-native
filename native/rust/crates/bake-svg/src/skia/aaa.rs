//! Skia's analytic anti-aliasing (`SkScan_AAAPath.cpp`) with its edges (`SkAnalyticEdge`) and
//! edge builder (`SkEdgeBuilder`), fixed point as Skia computes it.

use super::geometry;
use super::{FillType, Pt, Seg, SkPath};

type Fixed = i32;
const ONE: Fixed = 1 << 16;
const HALF: Fixed = 1 << 15;
const MAX_S32: i32 = i32::MAX;
const MIN_S32: i32 = -i32::MAX;
const ACCURACY: i32 = 2;

// ------------------------------------------------------------------ fixed point

fn pin64(x: i64) -> i32 {
    if x < MIN_S32 as i64 {
        MIN_S32
    } else if x > MAX_S32 as i64 {
        MAX_S32
    } else {
        x as i32
    }
}
fn sat_add(a: i32, b: i32) -> i32 {
    pin64(a as i64 + b as i64)
}
fn sat_sub(a: i32, b: i32) -> i32 {
    pin64(a as i64 - b as i64)
}
fn fixed_mul(a: Fixed, b: Fixed) -> Fixed {
    ((a as i64 * b as i64) >> 16) as i32
}
fn fixed_div(n: i32, d: i32) -> Fixed {
    pin64(((n as i64) << 16) / d as i64)
}
fn fdot6_to_fixed(x: i32) -> Fixed {
    (x as u32).wrapping_shl(10) as i32
}
fn fixed_to_fdot6(x: Fixed) -> i32 {
    x >> 10
}
fn fdot6_div(a: i32, b: i32) -> Fixed {
    if a as i16 as i32 == a { ((a as u32).wrapping_shl(16) as i32).wrapping_div(b) } else { fixed_div(a, b) }
}
fn fdot6_round(x: i32) -> i32 {
    x.wrapping_add(32) >> 6
}
fn round_to_int(x: Fixed) -> i32 {
    x.wrapping_add(HALF) >> 16
}
fn ceil_to_int(x: Fixed) -> i32 {
    x.wrapping_add(ONE - 1) >> 16
}
fn floor_to_int(x: Fixed) -> i32 {
    x >> 16
}
fn round_to_fixed(x: Fixed) -> Fixed {
    (x.wrapping_add(HALF) as u32 & 0xFFFF_0000) as i32
}
fn ceil_to_fixed(x: Fixed) -> Fixed {
    (x.wrapping_add(ONE - 1) as u32 & 0xFFFF_0000) as i32
}
fn floor_to_fixed(x: Fixed) -> Fixed {
    (x as u32 & 0xFFFF_0000) as i32
}
fn int_to_fixed(n: i32) -> Fixed {
    (n as u32).wrapping_shl(16) as i32
}
fn snap_y(y: Fixed) -> Fixed {
    ((y as u32).wrapping_add((ONE >> (ACCURACY + 1)) as u32) >> (16 - ACCURACY) << (16 - ACCURACY)) as i32
}
/// `SkScalarToFDot6(x * 4)` / `int(x * 256)`: truncation toward zero.
fn to_fdot6_x4(v: f32) -> i32 {
    (v * 4.0 * 64.0) as i32
}

#[rustfmt::skip]
static INVERSE: [i32; 1025] = [
    -4096, -4100, -4104, -4108, -4112, -4116, -4120, -4124, -4128, -4132, -4136,
    -4140, -4144, -4148, -4152, -4156, -4161, -4165, -4169, -4173, -4177, -4181,
    -4185, -4190, -4194, -4198, -4202, -4206, -4211, -4215, -4219, -4223, -4228,
    -4232, -4236, -4240, -4245, -4249, -4253, -4258, -4262, -4266, -4271, -4275,
    -4279, -4284, -4288, -4293, -4297, -4301, -4306, -4310, -4315, -4319, -4324,
    -4328, -4332, -4337, -4341, -4346, -4350, -4355, -4359, -4364, -4369, -4373,
    -4378, -4382, -4387, -4391, -4396, -4401, -4405, -4410, -4415, -4419, -4424,
    -4429, -4433, -4438, -4443, -4447, -4452, -4457, -4462, -4466, -4471, -4476,
    -4481, -4485, -4490, -4495, -4500, -4505, -4510, -4514, -4519, -4524, -4529,
    -4534, -4539, -4544, -4549, -4554, -4559, -4563, -4568, -4573, -4578, -4583,
    -4588, -4593, -4599, -4604, -4609, -4614, -4619, -4624, -4629, -4634, -4639,
    -4644, -4650, -4655, -4660, -4665, -4670, -4675, -4681, -4686, -4691, -4696,
    -4702, -4707, -4712, -4718, -4723, -4728, -4733, -4739, -4744, -4750, -4755,
    -4760, -4766, -4771, -4777, -4782, -4788, -4793, -4798, -4804, -4809, -4815,
    -4821, -4826, -4832, -4837, -4843, -4848, -4854, -4860, -4865, -4871, -4877,
    -4882, -4888, -4894, -4899, -4905, -4911, -4917, -4922, -4928, -4934, -4940,
    -4946, -4951, -4957, -4963, -4969, -4975, -4981, -4987, -4993, -4999, -5005,
    -5011, -5017, -5023, -5029, -5035, -5041, -5047, -5053, -5059, -5065, -5071,
    -5077, -5084, -5090, -5096, -5102, -5108, -5115, -5121, -5127, -5133, -5140,
    -5146, -5152, -5159, -5165, -5171, -5178, -5184, -5190, -5197, -5203, -5210,
    -5216, -5223, -5229, -5236, -5242, -5249, -5256, -5262, -5269, -5275, -5282,
    -5289, -5295, -5302, -5309, -5315, -5322, -5329, -5336, -5343, -5349, -5356,
    -5363, -5370, -5377, -5384, -5391, -5398, -5405, -5412, -5418, -5426, -5433,
    -5440, -5447, -5454, -5461, -5468, -5475, -5482, -5489, -5497, -5504, -5511,
    -5518, -5526, -5533, -5540, -5548, -5555, -5562, -5570, -5577, -5584, -5592,
    -5599, -5607, -5614, -5622, -5629, -5637, -5645, -5652, -5660, -5667, -5675,
    -5683, -5691, -5698, -5706, -5714, -5722, -5729, -5737, -5745, -5753, -5761,
    -5769, -5777, -5785, -5793, -5801, -5809, -5817, -5825, -5833, -5841, -5849,
    -5857, -5866, -5874, -5882, -5890, -5899, -5907, -5915, -5924, -5932, -5940,
    -5949, -5957, -5966, -5974, -5983, -5991, -6000, -6009, -6017, -6026, -6034,
    -6043, -6052, -6061, -6069, -6078, -6087, -6096, -6105, -6114, -6123, -6132,
    -6141, -6150, -6159, -6168, -6177, -6186, -6195, -6204, -6213, -6223, -6232,
    -6241, -6250, -6260, -6269, -6278, -6288, -6297, -6307, -6316, -6326, -6335,
    -6345, -6355, -6364, -6374, -6384, -6393, -6403, -6413, -6423, -6432, -6442,
    -6452, -6462, -6472, -6482, -6492, -6502, -6512, -6523, -6533, -6543, -6553,
    -6563, -6574, -6584, -6594, -6605, -6615, -6626, -6636, -6647, -6657, -6668,
    -6678, -6689, -6700, -6710, -6721, -6732, -6743, -6754, -6765, -6775, -6786,
    -6797, -6808, -6820, -6831, -6842, -6853, -6864, -6875, -6887, -6898, -6909,
    -6921, -6932, -6944, -6955, -6967, -6978, -6990, -7002, -7013, -7025, -7037,
    -7049, -7061, -7073, -7084, -7096, -7108, -7121, -7133, -7145, -7157, -7169,
    -7182, -7194, -7206, -7219, -7231, -7244, -7256, -7269, -7281, -7294, -7307,
    -7319, -7332, -7345, -7358, -7371, -7384, -7397, -7410, -7423, -7436, -7449,
    -7463, -7476, -7489, -7503, -7516, -7530, -7543, -7557, -7570, -7584, -7598,
    -7612, -7626, -7639, -7653, -7667, -7681, -7695, -7710, -7724, -7738, -7752,
    -7767, -7781, -7796, -7810, -7825, -7839, -7854, -7869, -7884, -7898, -7913,
    -7928, -7943, -7958, -7973, -7989, -8004, -8019, -8035, -8050, -8065, -8081,
    -8097, -8112, -8128, -8144, -8160, -8176, -8192, -8208, -8224, -8240, -8256,
    -8272, -8289, -8305, -8322, -8338, -8355, -8371, -8388, -8405, -8422, -8439,
    -8456, -8473, -8490, -8507, -8525, -8542, -8559, -8577, -8594, -8612, -8630,
    -8648, -8665, -8683, -8701, -8719, -8738, -8756, -8774, -8793, -8811, -8830,
    -8848, -8867, -8886, -8905, -8924, -8943, -8962, -8981, -9000, -9020, -9039,
    -9058, -9078, -9098, -9118, -9137, -9157, -9177, -9198, -9218, -9238, -9258,
    -9279, -9300, -9320, -9341, -9362, -9383, -9404, -9425, -9446, -9467, -9489,
    -9510, -9532, -9554, -9576, -9597, -9619, -9642, -9664, -9686, -9709, -9731,
    -9754, -9776, -9799, -9822, -9845, -9868, -9892, -9915, -9939, -9962, -9986,
    -10010, -10034, -10058, -10082, -10106, -10131, -10155, -10180, -10205, -10230,
    -10255, -10280, -10305, -10330, -10356, -10381, -10407, -10433, -10459, -10485,
    -10512, -10538, -10564, -10591, -10618, -10645, -10672, -10699, -10727, -10754,
    -10782, -10810, -10837, -10866, -10894, -10922, -10951, -10979, -11008, -11037,
    -11066, -11096, -11125, -11155, -11184, -11214, -11244, -11275, -11305, -11335,
    -11366, -11397, -11428, -11459, -11491, -11522, -11554, -11586, -11618, -11650,
    -11683, -11715, -11748, -11781, -11814, -11848, -11881, -11915, -11949, -11983,
    -12018, -12052, -12087, -12122, -12157, -12192, -12228, -12264, -12300, -12336,
    -12372, -12409, -12446, -12483, -12520, -12557, -12595, -12633, -12671, -12710,
    -12748, -12787, -12826, -12865, -12905, -12945, -12985, -13025, -13066, -13107,
    -13148, -13189, -13231, -13273, -13315, -13357, -13400, -13443, -13486, -13530,
    -13573, -13617, -13662, -13706, -13751, -13797, -13842, -13888, -13934, -13981,
    -14027, -14074, -14122, -14169, -14217, -14266, -14315, -14364, -14413, -14463,
    -14513, -14563, -14614, -14665, -14716, -14768, -14820, -14873, -14926, -14979,
    -15033, -15087, -15141, -15196, -15252, -15307, -15363, -15420, -15477, -15534,
    -15592, -15650, -15709, -15768, -15827, -15887, -15947, -16008, -16070, -16131,
    -16194, -16256, -16320, -16384, -16448, -16513, -16578, -16644, -16710, -16777,
    -16844, -16912, -16980, -17050, -17119, -17189, -17260, -17331, -17403, -17476,
    -17549, -17623, -17697, -17772, -17848, -17924, -18001, -18078, -18157, -18236,
    -18315, -18396, -18477, -18558, -18641, -18724, -18808, -18893, -18978, -19065,
    -19152, -19239, -19328, -19418, -19508, -19599, -19691, -19784, -19878, -19972,
    -20068, -20164, -20262, -20360, -20460, -20560, -20661, -20763, -20867, -20971,
    -21076, -21183, -21290, -21399, -21509, -21620, -21732, -21845, -21959, -22075,
    -22192, -22310, -22429, -22550, -22671, -22795, -22919, -23045, -23172, -23301,
    -23431, -23563, -23696, -23831, -23967, -24105, -24244, -24385, -24528, -24672,
    -24818, -24966, -25115, -25266, -25420, -25575, -25731, -25890, -26051, -26214,
    -26379, -26546, -26715, -26886, -27060, -27235, -27413, -27594, -27776, -27962,
    -28149, -28339, -28532, -28728, -28926, -29127, -29330, -29537, -29746, -29959,
    -30174, -30393, -30615, -30840, -31068, -31300, -31536, -31775, -32017, -32263,
    -32513, -32768, -33026, -33288, -33554, -33825, -34100, -34379, -34663, -34952,
    -35246, -35544, -35848, -36157, -36472, -36792, -37117, -37449, -37786, -38130,
    -38479, -38836, -39199, -39568, -39945, -40329, -40721, -41120, -41527, -41943,
    -42366, -42799, -43240, -43690, -44150, -44620, -45100, -45590, -46091, -46603,
    -47127, -47662, -48210, -48770, -49344, -49932, -50533, -51150, -51781, -52428,
    -53092, -53773, -54471, -55188, -55924, -56679, -57456, -58254, -59074, -59918,
    -60787, -61680, -62601, -63550, -64527, -65536, -66576, -67650, -68759, -69905,
    -71089, -72315, -73584, -74898, -76260, -77672, -79137, -80659, -82241, -83886,
    -85598, -87381, -89240, -91180, -93206, -95325, -97541, -99864, -102300,
    -104857, -107546, -110376, -113359, -116508, -119837, -123361, -127100, -131072,
    -135300, -139810, -144631, -149796, -155344, -161319, -167772, -174762, -182361,
    -190650, -199728, -209715, -220752, -233016, -246723, -262144, -279620, -299593,
    -322638, -349525, -381300, -419430, -466033, -524288, -599186, -699050, -838860,
    -1048576, -1398101, -2097152, -4194304, 0
];
const INV_SIZE: i32 = 1024;

fn quick_inverse(x: i32) -> Fixed {
    if x > 0 { -INVERSE[(INV_SIZE - x) as usize] } else { INVERSE[(INV_SIZE + x) as usize] }
}

fn quick_div(a: i32, b: i32) -> Fixed {
    const MIN_BITS: i32 = 3;
    const MAX_ABS_A: i32 = 1 << (31 - (22 - MIN_BITS));
    let abs_a = a.wrapping_abs();
    let abs_b = b.wrapping_abs();
    if abs_b >= (1 << MIN_BITS) && abs_b < INV_SIZE && abs_a < MAX_ABS_A {
        return a.wrapping_mul(quick_inverse(b)) >> 6;
    }
    fdot6_div(a, b)
}

// ------------------------------------------------------------------ edges

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum EdgeType {
    Line,
    Quad,
    Cubic,
}

const NONE: usize = usize::MAX;

#[derive(Clone, Copy, Debug)]
struct Edge {
    next: usize,
    prev: usize,
    x: Fixed,
    dx: Fixed,
    upper_x: Fixed,
    y: Fixed,
    upper_y: Fixed,
    lower_y: Fixed,
    dy: Fixed,
    edge_type: EdgeType,
    curve_count: i8,
    curve_shift: u8,
    winding: i8,
    // quadratic
    qx: Fixed,
    qy: Fixed,
    qdx: Fixed,
    qdy: Fixed,
    qddx: Fixed,
    qddy: Fixed,
    qlast_x: Fixed,
    qlast_y: Fixed,
    snapped_x: Fixed,
    snapped_y: Fixed,
    // cubic
    cx: Fixed,
    cy: Fixed,
    cdx: Fixed,
    cdy: Fixed,
    cddx: Fixed,
    cddy: Fixed,
    cdddx: Fixed,
    cdddy: Fixed,
    clast_x: Fixed,
    clast_y: Fixed,
    to_fixed_shift: u8,
}

impl Default for Edge {
    fn default() -> Self {
        Self {
            next: NONE,
            prev: NONE,
            x: 0,
            dx: 0,
            upper_x: 0,
            y: 0,
            upper_y: 0,
            lower_y: 0,
            dy: 0,
            edge_type: EdgeType::Line,
            curve_count: 0,
            curve_shift: 0,
            winding: 1,
            qx: 0,
            qy: 0,
            qdx: 0,
            qdy: 0,
            qddx: 0,
            qddy: 0,
            qlast_x: 0,
            qlast_y: 0,
            snapped_x: 0,
            snapped_y: 0,
            cx: 0,
            cy: 0,
            cdx: 0,
            cdy: 0,
            cddx: 0,
            cddy: 0,
            cdddx: 0,
            cdddy: 0,
            clast_x: 0,
            clast_y: 0,
            to_fixed_shift: 0,
        }
    }
}

fn cheap_distance(dx: i32, dy: i32) -> i32 {
    let dx = dx.wrapping_abs();
    let dy = dy.wrapping_abs();
    if dx > dy { dx + (dy >> 1) } else { dy + (dx >> 1) }
}

fn diff_to_shift(dx: i32, dy: i32, shift_aa: i32) -> i32 {
    let mut dist = cheap_distance(dx, dy);
    dist = (dist + (1 << (2 + shift_aa))) >> (3 + shift_aa);
    (32 - (dist as u32).leading_zeros() as i32) >> 1
}

fn cubic_delta_from_line(a: i32, b: i32, c: i32, d: i32) -> i32 {
    let one_third = (a.wrapping_mul(8).wrapping_sub(b.wrapping_mul(15)).wrapping_add(6i32.wrapping_mul(c)).wrapping_add(d)).wrapping_mul(19) >> 9;
    let two_third = (a.wrapping_add(6i32.wrapping_mul(b)).wrapping_sub(c.wrapping_mul(15)).wrapping_add(d.wrapping_mul(8))).wrapping_mul(19) >> 9;
    one_third.wrapping_abs().max(two_third.wrapping_abs())
}

const MAX_COEFF_SHIFT: i32 = 6;

impl Edge {
    fn go_y(&mut self, y: Fixed) {
        if y == self.y.wrapping_add(ONE) {
            self.x = sat_add(self.x, self.dx);
            self.y = y;
        } else if y != self.y {
            self.x = pin64(self.upper_x as i64 + ((self.dx as i64 * (y as i64 - self.upper_y as i64)) >> 16));
            self.y = y;
        }
    }

    fn go_y_shift(&mut self, y: Fixed, y_shift: i32) {
        self.y = y;
        self.x = sat_add(self.x, self.dx >> y_shift);
    }

    fn set_line(&mut self, p0: Pt, p1: Pt) -> bool {
        let mut x0 = fdot6_to_fixed(to_fdot6_x4(p0.x)) >> ACCURACY;
        let mut y0 = snap_y(fdot6_to_fixed(to_fdot6_x4(p0.y)) >> ACCURACY);
        let mut x1 = fdot6_to_fixed(to_fdot6_x4(p1.x)) >> ACCURACY;
        let mut y1 = snap_y(fdot6_to_fixed(to_fdot6_x4(p1.y)) >> ACCURACY);
        let mut winding = 1;
        if y0 > y1 {
            core::mem::swap(&mut x0, &mut x1);
            core::mem::swap(&mut y0, &mut y1);
            winding = -1;
        }
        let dy = fixed_to_fdot6(y1.wrapping_sub(y0));
        if dy == 0 {
            return false;
        }
        let dx = fixed_to_fdot6(x1.wrapping_sub(x0));
        let slope = quick_div(dx, dy);
        let abs_slope = slope.wrapping_abs();
        self.x = x0;
        self.dx = slope;
        self.upper_x = x0;
        self.y = y0;
        self.upper_y = y0;
        self.lower_y = y1;
        self.dy = if dx == 0 || slope == 0 {
            MAX_S32
        } else if abs_slope < INV_SIZE {
            quick_inverse(abs_slope)
        } else {
            quick_div(dy, dx).wrapping_abs()
        };
        self.edge_type = EdgeType::Line;
        self.curve_count = 0;
        self.winding = winding;
        self.curve_shift = 0;
        true
    }

    fn update_line(&mut self, mut x0: Fixed, mut y0: Fixed, mut x1: Fixed, mut y1: Fixed, slope: Fixed) -> bool {
        if y0 > y1 {
            core::mem::swap(&mut x0, &mut x1);
            core::mem::swap(&mut y0, &mut y1);
            self.winding = -self.winding;
        }
        let dx = fixed_to_fdot6(x1.wrapping_sub(x0));
        let dy = fixed_to_fdot6(y1.wrapping_sub(y0));
        if dy == 0 {
            return false;
        }
        let abs_slope = fixed_to_fdot6(slope).wrapping_abs();
        self.x = x0;
        self.dx = slope;
        self.upper_x = x0;
        self.y = y0;
        self.upper_y = y0;
        self.lower_y = y1;
        self.dy = if dx == 0 || slope == 0 {
            MAX_S32
        } else if abs_slope < INV_SIZE {
            quick_inverse(abs_slope)
        } else {
            quick_div(dy, dx).wrapping_abs()
        };
        true
    }

    fn update(&mut self) -> bool {
        if self.curve_count < 0 {
            self.update_cubic()
        } else if self.curve_count > 0 {
            self.update_quadratic()
        } else {
            false
        }
    }

    fn set_quadratic(&mut self, pts: &[Pt; 3]) -> bool {
        let shift = ACCURACY;
        let scale = (1 << (shift + 6)) as f32;
        let mut x0 = (pts[0].x * scale) as i32;
        let mut y0 = (pts[0].y * scale) as i32;
        let x1 = (pts[1].x * scale) as i32;
        let y1 = (pts[1].y * scale) as i32;
        let mut x2 = (pts[2].x * scale) as i32;
        let mut y2 = (pts[2].y * scale) as i32;
        let mut winding = 1;
        if y0 > y2 {
            core::mem::swap(&mut x0, &mut x2);
            core::mem::swap(&mut y0, &mut y2);
            winding = -1;
        }
        let top = fdot6_round(y0);
        let bot = fdot6_round(y2);
        if top == bot {
            return false;
        }
        let mut shift = {
            let dx = (x1.wrapping_shl(1).wrapping_sub(x0).wrapping_sub(x2)) >> 2;
            let dy = (y1.wrapping_shl(1).wrapping_sub(y0).wrapping_sub(y2)) >> 2;
            diff_to_shift(dx, dy, shift)
        };
        if shift == 0 {
            shift = 1;
        } else if shift > MAX_COEFF_SHIFT {
            shift = MAX_COEFF_SHIFT;
        }
        self.winding = winding;
        self.edge_type = EdgeType::Quad;
        self.curve_count = (1i32 << shift) as i8;
        self.curve_shift = (shift - 1) as u8;
        let div2 = |v: i32| (v as u32).wrapping_shl(16 - 6 - 1) as i32;
        let mut a = div2(x0.wrapping_sub(x1).wrapping_sub(x1).wrapping_add(x2));
        let mut b = fdot6_to_fixed(x1.wrapping_sub(x0));
        self.qx = fdot6_to_fixed(x0);
        self.qdx = b.wrapping_add(a >> shift);
        self.qddx = a >> (shift - 1);
        a = div2(y0.wrapping_sub(y1).wrapping_sub(y1).wrapping_add(y2));
        b = fdot6_to_fixed(y1.wrapping_sub(y0));
        self.qy = fdot6_to_fixed(y0);
        self.qdy = b.wrapping_add(a >> shift);
        self.qddy = a >> (shift - 1);
        self.qlast_x = fdot6_to_fixed(x2);
        self.qlast_y = fdot6_to_fixed(y2);
        // setQuadratic
        self.qx >>= ACCURACY;
        self.qy >>= ACCURACY;
        self.qdx >>= ACCURACY;
        self.qdy >>= ACCURACY;
        self.qddx >>= ACCURACY;
        self.qddy >>= ACCURACY;
        self.qlast_x >>= ACCURACY;
        self.qlast_y >>= ACCURACY;
        self.qy = snap_y(self.qy);
        self.qlast_y = snap_y(self.qlast_y);
        self.snapped_x = self.qx;
        self.snapped_y = self.qy;
        self.update_quadratic()
    }

    fn update_quadratic(&mut self) -> bool {
        let mut success = false;
        let mut count = self.curve_count as i32;
        let mut oldx = self.qx;
        let mut oldy = self.qy;
        let mut dx = self.qdx;
        let mut dy = self.qdy;
        let (mut newx, mut newy, mut new_sx, mut new_sy);
        let shift = self.curve_shift as i32;
        loop {
            let slope;
            count -= 1;
            if count > 0 {
                newx = oldx.wrapping_add(dx >> shift);
                newy = oldy.wrapping_add(dy >> shift);
                if (dy >> shift).wrapping_abs() >= ONE * 2 && ((dy.wrapping_abs() as i64) << 6) > dx.wrapping_abs() as i64 {
                    let diff_y = fixed_to_fdot6(newy.wrapping_sub(self.snapped_y));
                    slope = if diff_y != 0 { quick_div(fixed_to_fdot6(newx.wrapping_sub(self.snapped_x)), diff_y) } else { MAX_S32 };
                    new_sy = self.qlast_y.min(round_to_fixed(newy));
                    new_sx = newx.wrapping_sub(fixed_mul(slope, newy.wrapping_sub(new_sy)));
                } else {
                    new_sy = self.qlast_y.min(snap_y(newy));
                    new_sx = newx;
                    let diff_y = fixed_to_fdot6(new_sy.wrapping_sub(self.snapped_y));
                    slope = if diff_y != 0 { quick_div(fixed_to_fdot6(newx.wrapping_sub(self.snapped_x)), diff_y) } else { MAX_S32 };
                }
                dx = dx.wrapping_add(self.qddx);
                dy = dy.wrapping_add(self.qddy);
            } else {
                newx = self.qlast_x;
                newy = self.qlast_y;
                new_sy = newy;
                new_sx = newx;
                let diff_y = fixed_to_fdot6(newy.wrapping_sub(self.snapped_y));
                slope = if diff_y != 0 { quick_div(fixed_to_fdot6(newx.wrapping_sub(self.snapped_x)), diff_y) } else { MAX_S32 };
            }
            if slope < MAX_S32 {
                success = self.update_line(self.snapped_x, self.snapped_y, new_sx, new_sy, slope);
            }
            oldx = newx;
            oldy = newy;
            // The C++ loop writes fSnapped* after; keep them per iteration as it does.
            if !(count > 0 && !success) {
                break;
            }
            // Skia only updates fSnappedX/Y after the loop, so the next iteration compares
            // against the same snapped start.
        }
        self.qx = newx;
        self.qy = newy;
        self.qdx = dx;
        self.qdy = dy;
        self.snapped_x = new_sx;
        self.snapped_y = new_sy;
        self.curve_count = count as i8;
        success
    }

    fn keep_continuous_quad(&mut self) {
        self.snapped_x = self.x;
        self.snapped_y = self.y;
    }

    fn set_cubic(&mut self, pts: &[Pt; 4]) -> bool {
        let shift_in = ACCURACY;
        let scale = (1 << (shift_in + 6)) as f32;
        let mut x0 = (pts[0].x * scale) as i32;
        let mut y0 = (pts[0].y * scale) as i32;
        let mut x1 = (pts[1].x * scale) as i32;
        let mut y1 = (pts[1].y * scale) as i32;
        let mut x2 = (pts[2].x * scale) as i32;
        let mut y2 = (pts[2].y * scale) as i32;
        let mut x3 = (pts[3].x * scale) as i32;
        let mut y3 = (pts[3].y * scale) as i32;
        let mut winding = 1;
        if y0 > y3 {
            core::mem::swap(&mut x0, &mut x3);
            core::mem::swap(&mut x1, &mut x2);
            core::mem::swap(&mut y0, &mut y3);
            core::mem::swap(&mut y1, &mut y2);
            winding = -1;
        }
        let top = fdot6_round(y0);
        let bot = fdot6_round(y3);
        if top == bot {
            return false;
        }
        let mut shift = {
            let dx = cubic_delta_from_line(x0, x1, x2, x3);
            let dy = cubic_delta_from_line(y0, y1, y2, y3);
            diff_to_shift(dx, dy, 2) + 1
        };
        if shift > MAX_COEFF_SHIFT {
            shift = MAX_COEFF_SHIFT;
        }
        let mut up_shift = 6;
        let mut down_shift = shift + up_shift - 10;
        if down_shift < 0 {
            down_shift = 0;
            up_shift = 10 - shift;
        }
        self.winding = winding;
        self.edge_type = EdgeType::Cubic;
        self.curve_count = ((-1i32) << shift) as i8;
        self.curve_shift = shift as u8;
        self.to_fixed_shift = down_shift as u8;
        let up = |v: i32| (v as u32).wrapping_shl(up_shift as u32) as i32;
        let coeffs = |p0: i32, p1: i32, p2: i32, p3: i32| {
            let b = up(3i32.wrapping_mul(p1.wrapping_sub(p0)));
            let c = up(3i32.wrapping_mul(p0.wrapping_sub(p1).wrapping_sub(p1).wrapping_add(p2)));
            let d = up(p3.wrapping_add(3i32.wrapping_mul(p1.wrapping_sub(p2))).wrapping_sub(p0));
            let cd = b.wrapping_add(c >> shift).wrapping_add(d >> (2 * shift));
            let cdd = (2i64 * c as i64 + ((3i64 * d as i64) >> (shift - 1))) as i32;
            let cddd = ((3i64 * d as i64) >> (shift - 1)) as i32;
            (fdot6_to_fixed(p0), cd, cdd, cddd)
        };
        let (cx, cdx, cddx, cdddx) = coeffs(x0, x1, x2, x3);
        let (cy, cdy, cddy, cdddy) = coeffs(y0, y1, y2, y3);
        self.cx = cx;
        self.cdx = cdx;
        self.cddx = cddx;
        self.cdddx = cdddx;
        self.cy = cy;
        self.cdy = cdy;
        self.cddy = cddy;
        self.cdddy = cdddy;
        self.clast_x = fdot6_to_fixed(x3);
        self.clast_y = fdot6_to_fixed(y3);
        // setCubic
        self.cx >>= ACCURACY;
        self.cy >>= ACCURACY;
        self.cdx >>= ACCURACY;
        self.cdy >>= ACCURACY;
        self.cddx >>= ACCURACY;
        self.cddy >>= ACCURACY;
        self.cdddx >>= ACCURACY;
        self.cdddy >>= ACCURACY;
        self.clast_x >>= ACCURACY;
        self.clast_y >>= ACCURACY;
        self.cy = snap_y(self.cy);
        self.snapped_y = self.cy;
        self.clast_y = snap_y(self.clast_y);
        self.update_cubic()
    }

    fn update_cubic(&mut self) -> bool {
        let mut success;
        let mut count = self.curve_count as i32;
        let mut oldx = self.cx;
        let mut oldy = self.cy;
        let (mut newx, mut newy);
        let ddshift = self.curve_shift as i32;
        let dshift = self.to_fixed_shift as i32;
        loop {
            count += 1;
            if count < 0 {
                newx = oldx.wrapping_add(self.cdx >> dshift);
                self.cdx = self.cdx.wrapping_add(self.cddx >> ddshift);
                self.cddx = self.cddx.wrapping_add(self.cdddx);
                newy = oldy.wrapping_add(self.cdy >> dshift);
                self.cdy = self.cdy.wrapping_add(self.cddy >> ddshift);
                self.cddy = self.cddy.wrapping_add(self.cdddy);
            } else {
                newx = self.clast_x;
                newy = self.clast_y;
            }
            if newy < oldy {
                newy = oldy;
            }
            let mut new_sy = snap_y(newy);
            if self.clast_y < new_sy {
                new_sy = self.clast_y;
                count = 0;
            }
            let slope = if fixed_to_fdot6(new_sy.wrapping_sub(self.snapped_y)) == 0 {
                MAX_S32
            } else {
                fdot6_div(fixed_to_fdot6(newx.wrapping_sub(oldx)), fixed_to_fdot6(new_sy.wrapping_sub(self.snapped_y)))
            };
            success = self.update_line(oldx, self.snapped_y, newx, new_sy, slope);
            oldx = newx;
            oldy = newy;
            self.snapped_y = new_sy;
            if !(count < 0 && !success) {
                break;
            }
        }
        self.cx = newx;
        self.cy = newy;
        self.curve_count = count as i8;
        success
    }

    fn keep_continuous_cubic(&mut self) {
        self.cx = self.x;
        self.snapped_y = self.y;
    }
}

// ------------------------------------------------------------------ edge builder

enum EdgeSeg {
    Line(Pt),
    Quad(Pt, Pt),
    Conic(Pt, Pt, f32),
    Cubic(Pt, Pt, Pt),
}

/// `SkPathEdgeIter`: every segment with its start, contours closed by a line, given to `each`
/// in path order.
fn edge_iter(path: &SkPath, mut each: impl FnMut(Pt, EdgeSeg)) {
    let mut needs_close = false;
    let mut move_pt = Pt::default();
    let mut last = Pt::default();
    for seg in path.segs() {
        match seg {
            Seg::Move(p) => {
                if needs_close {
                    each(last, EdgeSeg::Line(move_pt));
                    needs_close = false;
                }
                move_pt = p;
                last = p;
            }
            Seg::Close => {
                if needs_close {
                    each(last, EdgeSeg::Line(move_pt));
                    needs_close = false;
                }
            }
            Seg::Line(a, p) => {
                each(a, EdgeSeg::Line(p));
                last = p;
                needs_close = true;
            }
            Seg::Quad(q) => {
                each(q[0], EdgeSeg::Quad(q[1], q[2]));
                last = q[2];
                needs_close = true;
            }
            Seg::Conic(q, w) => {
                each(q[0], EdgeSeg::Conic(q[1], q[2], w));
                last = q[2];
                needs_close = true;
            }
            Seg::Cubic(c) => {
                each(c[0], EdgeSeg::Cubic(c[1], c[2], c[3]));
                last = c[3];
                needs_close = true;
            }
        }
    }
    if needs_close {
        each(last, EdgeSeg::Line(move_pt));
    }
}

struct Builder {
    list: Vec<Edge>,
    can_cull_to_the_right: bool,
}

enum Combine {
    No,
    Partial,
    Total,
}

impl Builder {
    fn combine_vertical(can_cull_to_the_right: bool, edge: &Edge, last: &mut Edge) -> Combine {
        let approx = |a: Fixed, b: Fixed| (a.wrapping_sub(b)).wrapping_abs() < 0x100;
        if last.edge_type != EdgeType::Line || last.dx != 0 || edge.x != last.x {
            return Combine::No;
        }
        if edge.winding == last.winding {
            if edge.lower_y == last.upper_y {
                last.upper_y = edge.upper_y;
                last.y = last.upper_y;
                return Combine::Partial;
            }
            if approx(edge.upper_y, last.lower_y) {
                last.lower_y = edge.lower_y;
                return Combine::Partial;
            }
            return Combine::No;
        }
        if !can_cull_to_the_right {
            return Combine::No;
        }
        if approx(edge.upper_y, last.upper_y) {
            if approx(edge.lower_y, last.lower_y) {
                return Combine::Total;
            }
            if edge.lower_y < last.lower_y {
                last.upper_y = edge.lower_y;
                last.y = last.upper_y;
                return Combine::Partial;
            }
            last.upper_y = last.lower_y;
            last.y = last.upper_y;
            last.lower_y = edge.lower_y;
            last.winding = edge.winding;
            return Combine::Partial;
        }
        if approx(edge.lower_y, last.lower_y) {
            if edge.upper_y > last.upper_y {
                last.lower_y = edge.upper_y;
                return Combine::Partial;
            }
            last.lower_y = last.upper_y;
            last.upper_y = edge.upper_y;
            last.y = last.upper_y;
            last.winding = edge.winding;
            return Combine::Partial;
        }
        Combine::No
    }

    /// A new edge set up in place at the end of the list, and kept when `set` takes it.
    fn add(&mut self, set: impl FnOnce(&mut Edge) -> bool) {
        self.list.push(Edge::default());
        if !set(self.list.last_mut().expect("just pushed")) {
            self.list.pop();
        }
    }

    fn add_line(&mut self, a: Pt, b: Pt) {
        let n = self.list.len();
        self.list.push(Edge::default());
        let (before, new) = self.list.split_at_mut(n);
        let e = &mut new[0];
        if !e.set_line(a, b) {
            self.list.pop();
            return;
        }
        // A vertical line next to a vertical line: one edge for both, or none.
        let vertical = e.dx == 0 && e.edge_type == EdgeType::Line;
        let Some(last) = before.last_mut().filter(|_| vertical) else { return };
        match Self::combine_vertical(self.can_cull_to_the_right, e, last) {
            Combine::Total => self.list.truncate(n - 1),
            Combine::Partial => self.list.truncate(n),
            Combine::No => {}
        }
    }

    fn add_quad(&mut self, q: &[Pt; 3]) {
        self.add(|e| e.set_quadratic(q));
    }

    fn add_cubic(&mut self, c: &[Pt; 4]) {
        self.add(|e| e.set_cubic(c));
    }

    /// `buildEdges(path, clip)` with `SkEdgeClipper::ClipPath` (`SkPathEdgeIter`). `quads` and
    /// `clipped` are storage for one segment's pieces (what they hold is dropped).
    fn build_clipped(path: &SkPath, convex: bool, clip: Rect, list: Vec<Edge>, quads: &mut Vec<Pt>, clipped: &mut Vec<Clipped>) -> Vec<Edge> {
        let mut b = Builder { list, can_cull_to_the_right: !convex };
        clipped.clear();
        let mut ec = EdgeClipper { out: clipped, cull_right: !convex };
        edge_iter(path, |a, seg| {
            match seg {
                EdgeSeg::Line(p) => {
                    // A line inside the clip is what the clipper would return.
                    if inside(a, clip) && inside(p, clip) {
                        b.add_line(a, p);
                        return;
                    }
                    let pts = clip_line([a, p], clip, !convex);
                    for w in pts.as_slice().windows(2) {
                        b.add_line(w[0], w[1]);
                    }
                    return;
                }
                EdgeSeg::Quad(c, p) => ec.clip_quad([a, c, p], clip),
                EdgeSeg::Conic(c, p, w) => {
                    geometry::conic_to_quads([a, c, p], w, 0.25, quads);
                    let mut i = 0;
                    while i + 2 < quads.len() {
                        ec.clip_quad([quads[i], quads[i + 1], quads[i + 2]], clip);
                        i += 2;
                    }
                }
                EdgeSeg::Cubic(c1, c2, p) => ec.clip_cubic([a, c1, c2, p], clip),
            }
            for e in ec.out.drain(..) {
                match e {
                    Clipped::Line(p, q) => b.add_line(p, q),
                    Clipped::Quad(q) => b.add_quad(&q),
                    Clipped::Cubic(c) => b.add_cubic(&c),
                }
            }
        });
        b.list
    }

    /// `buildEdges(path, nullptr)` (no clip), with `SkPathEdgeIter`. `quads` is storage for one
    /// conic's quads (what it holds is dropped).
    fn build(path: &SkPath, convex: bool, list: Vec<Edge>, quads: &mut Vec<Pt>) -> Vec<Edge> {
        let mut b = Builder { list, can_cull_to_the_right: !convex };
        let handle_quad = |b: &mut Builder, q: &[Pt; 3]| {
            let (mono, n) = geometry::chop_quad_at_y_extrema(q);
            for m in &mono[..n] {
                b.add_quad(m);
            }
        };
        let mut needs_close = false;
        let mut move_pt = Pt::default();
        let mut last = Pt::default();
        for seg in path.segs() {
            match seg {
                Seg::Move(p) => {
                    if needs_close {
                        b.add_line(last, move_pt);
                        needs_close = false;
                    }
                    move_pt = p;
                    last = p;
                }
                Seg::Close => {
                    if needs_close {
                        b.add_line(last, move_pt);
                        needs_close = false;
                    }
                }
                Seg::Line(a, p) => {
                    b.add_line(a, p);
                    last = p;
                    needs_close = true;
                }
                Seg::Quad(q) => {
                    handle_quad(&mut b, &q);
                    last = q[2];
                    needs_close = true;
                }
                Seg::Conic(q, w) => {
                    geometry::conic_to_quads(q, w, 0.25, quads);
                    let mut i = 0;
                    while i + 2 < quads.len() {
                        handle_quad(&mut b, &[quads[i], quads[i + 1], quads[i + 2]]);
                        i += 2;
                    }
                    last = q[2];
                    needs_close = true;
                }
                Seg::Cubic(c) => {
                    for m in geometry::chop_cubic_at_y_extrema(&c) {
                        b.add_cubic(&m);
                    }
                    last = c[3];
                    needs_close = true;
                }
            }
        }
        if needs_close {
            b.add_line(last, move_pt);
        }
        b.list
    }
}

// ------------------------------------------------------------------ SkEdgeClipper / SkLineClipper

type Rect = (f32, f32, f32, f32);

enum Clipped {
    Line(Pt, Pt),
    Quad([Pt; 3]),
    Cubic([Pt; 4]),
}

fn pin_unsorted(v: f64, mut a: f64, mut b: f64) -> f64 {
    if b < a {
        core::mem::swap(&mut a, &mut b);
    }
    if v < a {
        a
    } else if v > b {
        b
    } else {
        v
    }
}

fn sect_with_horizontal(src: [Pt; 2], y: f32) -> f32 {
    let dy = src[1].y - src[0].y;
    if dy.abs() <= super::NEARLY_ZERO {
        return super::midpoint(src[0].x, src[1].x);
    }
    let (x0, y0, x1, y1) = (src[0].x as f64, src[0].y as f64, src[1].x as f64, src[1].y as f64);
    let r = x0 + (y as f64 - y0) * (x1 - x0) / (y1 - y0);
    pin_unsorted(r, x0, x1) as f32
}

fn sect_with_vertical(src: [Pt; 2], x: f32) -> f32 {
    let dx = src[1].x - src[0].x;
    if dx.abs() <= super::NEARLY_ZERO {
        return super::midpoint(src[0].y, src[1].y);
    }
    let (x0, y0, x1, y1) = (src[0].x as f64, src[0].y as f64, src[1].x as f64, src[1].y as f64);
    (y0 + (x as f64 - x0) * (y1 - y0) / (x1 - x0)) as f32
}

fn sect_clamp_with_vertical(src: [Pt; 2], x: f32) -> f32 {
    let y = sect_with_vertical(src, x);
    let (mut a, mut b) = (src[0].y, src[1].y);
    if b < a {
        core::mem::swap(&mut a, &mut b);
    }
    if y < a {
        a
    } else if y > b {
        b
    } else {
        y
    }
}

/// The points [`clip_line`] returns: at most four, held inline (a clipped path calls it for
/// every line, and a stroke's outline is hundreds of lines).
#[derive(Clone, Copy, Default)]
struct LinePts {
    pts: [Pt; 4],
    len: usize,
}

impl LinePts {
    fn of(pts: &[Pt]) -> Self {
        let mut out = Self::default();
        out.pts[..pts.len()].copy_from_slice(pts);
        out.len = pts.len();
        out
    }

    fn push(&mut self, p: Pt) {
        self.pts[self.len] = p;
        self.len += 1;
    }

    fn reversed(mut self) -> Self {
        self.pts[..self.len].reverse();
        self
    }

    fn as_slice(&self) -> &[Pt] {
        &self.pts[..self.len]
    }
}

/// `p` is inside `clip`, off its edges.
#[inline]
fn inside(p: Pt, clip: Rect) -> bool {
    clip.0 < p.x && p.x < clip.2 && clip.1 < p.y && p.y < clip.3
}

/// `SkLineClipper::ClipLine`: the polyline points (count - 1 lines).
fn clip_line(pts: [Pt; 2], clip: Rect, cull_right: bool) -> LinePts {
    let (i0, i1) = if pts[0].y < pts[1].y { (0, 1) } else { (1, 0) };
    if pts[i1].y <= clip.1 || pts[i0].y >= clip.3 {
        return LinePts::default();
    }
    let mut tmp = pts;
    if pts[i0].y < clip.1 {
        tmp[i0] = Pt::new(sect_with_horizontal(pts, clip.1), clip.1);
    }
    if tmp[i1].y > clip.3 {
        tmp[i1] = Pt::new(sect_with_horizontal(pts, clip.3), clip.3);
    }
    let (i0, i1, mut reverse) = if pts[0].x < pts[1].x { (0, 1, false) } else { (1, 0, true) };
    let result: LinePts;
    if tmp[i1].x <= clip.0 {
        tmp[0].x = clip.0;
        tmp[1].x = clip.0;
        result = LinePts::of(&tmp);
        reverse = false;
    } else if tmp[i0].x >= clip.2 {
        if cull_right {
            return LinePts::default();
        }
        tmp[0].x = clip.2;
        tmp[1].x = clip.2;
        result = LinePts::of(&tmp);
        reverse = false;
    } else {
        let mut r = LinePts::default();
        if tmp[i0].x < clip.0 {
            r.push(Pt::new(clip.0, tmp[i0].y));
            r.push(Pt::new(clip.0, sect_clamp_with_vertical(tmp, clip.0)));
        } else {
            r.push(tmp[i0]);
        }
        if tmp[i1].x > clip.2 {
            r.push(Pt::new(clip.2, sect_clamp_with_vertical(tmp, clip.2)));
            r.push(Pt::new(clip.2, tmp[i1].y));
        } else {
            r.push(tmp[i1]);
        }
        result = r;
    }
    if reverse { result.reversed() } else { result }
}

fn chop_mono_quad_at(c0: f32, c1: f32, c2: f32, target: f32) -> Option<f32> {
    let a = c0 - c1 - c1 + c2;
    let b = 2.0 * (c1 - c0);
    let c = c0 - target;
    let (roots, n) = geometry::unit_quad_roots(a, b, c);
    (n > 0).then_some(roots[0])
}

struct EdgeClipper<'a> {
    out: &'a mut Vec<Clipped>,
    cull_right: bool,
}

impl EdgeClipper<'_> {
    fn vline(&mut self, x: f32, mut y0: f32, mut y1: f32, reverse: bool) {
        if reverse {
            core::mem::swap(&mut y0, &mut y1);
        }
        self.out.push(Clipped::Line(Pt::new(x, y0), Pt::new(x, y1)));
    }

    fn quad(&mut self, p: [Pt; 3], reverse: bool) {
        self.out.push(Clipped::Quad(if reverse { [p[2], p[1], p[0]] } else { p }));
    }

    fn cubic(&mut self, p: [Pt; 4], reverse: bool) {
        self.out.push(Clipped::Cubic(if reverse { [p[3], p[2], p[1], p[0]] } else { p }));
    }

    fn clip_mono_quad(&mut self, src: [Pt; 3], clip: Rect) {
        let mut reverse = src[0].y > src[2].y;
        let mut pts = if reverse { [src[2], src[1], src[0]] } else { src };
        if pts[2].y <= clip.1 || pts[0].y >= clip.3 {
            return;
        }
        // chop_quad_in_Y
        if pts[0].y < clip.1 {
            if let Some(t) = chop_mono_quad_at(pts[0].y, pts[1].y, pts[2].y, clip.1) {
                let mut tmp = geometry::chop_quad_at(&pts, t);
                tmp[2].y = clip.1;
                if tmp[3].y < clip.1 {
                    tmp[3].y = clip.1;
                }
                pts[0] = tmp[2];
                pts[1] = tmp[3];
            } else {
                for p in &mut pts {
                    if p.y < clip.1 {
                        p.y = clip.1;
                    }
                }
            }
        }
        if pts[2].y > clip.3 {
            if let Some(t) = chop_mono_quad_at(pts[0].y, pts[1].y, pts[2].y, clip.3) {
                let mut tmp = geometry::chop_quad_at(&pts, t);
                if tmp[1].y > clip.3 {
                    tmp[1].y = clip.3;
                }
                tmp[2].y = clip.3;
                pts[1] = tmp[1];
                pts[2] = tmp[2];
            } else {
                for p in &mut pts {
                    if p.y > clip.3 {
                        p.y = clip.3;
                    }
                }
            }
        }
        if pts[0].x > pts[2].x {
            pts.swap(0, 2);
            reverse = !reverse;
        }
        if pts[2].x <= clip.0 {
            return self.vline(clip.0, pts[0].y, pts[2].y, reverse);
        }
        if pts[0].x >= clip.2 {
            if !self.cull_right {
                self.vline(clip.2, pts[0].y, pts[2].y, reverse);
            }
            return;
        }
        if pts[0].x < clip.0 {
            if let Some(t) = chop_mono_quad_at(pts[0].x, pts[1].x, pts[2].x, clip.0) {
                let mut tmp = geometry::chop_quad_at(&pts, t);
                self.vline(clip.0, tmp[0].y, tmp[2].y, reverse);
                tmp[2].x = clip.0;
                if tmp[3].x < clip.0 {
                    tmp[3].x = clip.0;
                }
                pts[0] = tmp[2];
                pts[1] = tmp[3];
            } else {
                return self.vline(clip.0, pts[0].y, pts[2].y, reverse);
            }
        }
        if pts[2].x > clip.2 {
            if let Some(t) = chop_mono_quad_at(pts[0].x, pts[1].x, pts[2].x, clip.2) {
                let mut tmp = geometry::chop_quad_at(&pts, t);
                if tmp[1].x > clip.2 {
                    tmp[1].x = clip.2;
                }
                tmp[2].x = clip.2;
                self.quad([tmp[0], tmp[1], tmp[2]], reverse);
                self.vline(clip.2, tmp[2].y, tmp[4].y, reverse);
            } else {
                pts[1].x = pts[1].x.min(clip.2);
                pts[2].x = pts[2].x.min(clip.2);
                self.quad(pts, reverse);
            }
        } else {
            self.quad(pts, reverse);
        }
    }

    fn clip_quad(&mut self, src: [Pt; 3], clip: Rect) {
        let top = src[0].y.min(src[1].y).min(src[2].y);
        let bot = src[0].y.max(src[1].y).max(src[2].y);
        if top >= clip.3 || bot <= clip.1 {
            return;
        }
        let (in_y, ny) = geometry::chop_quad_at_y_extrema(&src);
        for my in &in_y[..ny] {
            let (in_x, nx) = geometry::chop_quad_at_x_extrema(my);
            for mx in &in_x[..nx] {
                self.clip_mono_quad(*mx, clip);
            }
        }
    }

    fn clip_mono_cubic(&mut self, src: [Pt; 4], clip: Rect) {
        let mut reverse = src[0].y > src[3].y;
        let mut pts = if reverse { [src[3], src[2], src[1], src[0]] } else { src };
        if pts[3].y <= clip.1 || pts[0].y >= clip.3 {
            return;
        }
        // chop_cubic_in_Y
        if pts[0].y < clip.1 {
            let mut tmp = chop_mono_cubic_at(&pts, clip.1, true);
            if tmp[3].y < clip.1 && tmp[4].y < clip.1 && tmp[5].y < clip.1 {
                let t2 = [tmp[3], tmp[4], tmp[5], tmp[6]];
                tmp = chop_mono_cubic_at(&t2, clip.1, true);
            }
            tmp[3].y = clip.1;
            if tmp[4].y < clip.1 {
                tmp[4].y = clip.1;
            }
            pts[0] = tmp[3];
            pts[1] = tmp[4];
            pts[2] = tmp[5];
        }
        if pts[3].y > clip.3 {
            let mut tmp = chop_mono_cubic_at(&pts, clip.3, true);
            tmp[3].y = clip.3;
            if tmp[2].y > clip.3 {
                tmp[2].y = clip.3;
            }
            pts[1] = tmp[1];
            pts[2] = tmp[2];
            pts[3] = tmp[3];
        }
        if pts[0].x > pts[3].x {
            pts.swap(0, 3);
            pts.swap(1, 2);
            reverse = !reverse;
        }
        if pts[3].x <= clip.0 {
            return self.vline(clip.0, pts[0].y, pts[3].y, reverse);
        }
        if pts[0].x >= clip.2 {
            if !self.cull_right {
                self.vline(clip.2, pts[0].y, pts[3].y, reverse);
            }
            return;
        }
        if pts[0].x < clip.0 {
            let mut tmp = chop_mono_cubic_at(&pts, clip.0, false);
            self.vline(clip.0, tmp[0].y, tmp[3].y, reverse);
            tmp[3].x = clip.0;
            if tmp[4].x < clip.0 {
                tmp[4].x = clip.0;
            }
            pts[0] = tmp[3];
            pts[1] = tmp[4];
            pts[2] = tmp[5];
        }
        if pts[3].x > clip.2 {
            let mut tmp = chop_mono_cubic_at(&pts, clip.2, false);
            tmp[3].x = clip.2;
            if tmp[2].x > clip.2 {
                tmp[2].x = clip.2;
            }
            self.cubic([tmp[0], tmp[1], tmp[2], tmp[3]], reverse);
            self.vline(clip.2, tmp[3].y, tmp[6].y, reverse);
        } else {
            self.cubic(pts, reverse);
        }
    }

    fn clip_cubic(&mut self, src: [Pt; 4], clip: Rect) {
        let top = src.iter().map(|p| p.y).fold(f32::INFINITY, f32::min);
        let bot = src.iter().map(|p| p.y).fold(f32::NEG_INFINITY, f32::max);
        if !(bot > clip.1 && top < clip.3) {
            return;
        }
        for my in geometry::chop_cubic_at_y_extrema(&src) {
            for mx in geometry::chop_cubic_at_x_extrema(&my) {
                self.clip_mono_cubic(mx, clip);
            }
        }
    }
}

/// `SkChopMonoCubicAtY` / `AtX`: the cubic split where it crosses `v` (a double precision root
/// and subdivision, as `SkCubics` / `SkBezierCubic::Subdivide`), else at `mono_cubic_closestT`.
/// Only reached when a curve crosses the clip, which the parity sets do not do.
fn chop_mono_cubic_at(src: &[Pt; 4], v: f32, y_dir: bool) -> [Pt; 7] {
    let c = |p: Pt| if y_dir { p.y as f64 } else { p.x as f64 };
    let (p0, p1, p2, p3) = (c(src[0]), c(src[1]), c(src[2]), c(src[3]));
    let eval = |t: f64| {
        let u = 1.0 - t;
        u * u * u * p0 + 3.0 * u * u * t * p1 + 3.0 * u * t * t * p2 + t * t * t * p3
    };
    let target = v as f64;
    let (mut lo, mut hi) = (0.0f64, 1.0f64);
    let increasing = p3 >= p0;
    for _ in 0..100 {
        let mid = 0.5 * (lo + hi);
        if (eval(mid) < target) == increasing {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    let t = 0.5 * (lo + hi);
    if (eval(t) - target).abs() < 0.00001 {
        let d = |a: Pt, b: Pt| (a.x as f64 + (b.x as f64 - a.x as f64) * t, a.y as f64 + (b.y as f64 - a.y as f64) * t);
        let lerp = |a: (f64, f64), b: (f64, f64)| (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t);
        let ab = d(src[0], src[1]);
        let bc = d(src[1], src[2]);
        let cd = d(src[2], src[3]);
        let abc = lerp(ab, bc);
        let bcd = lerp(bc, cd);
        let abcd = lerp(abc, bcd);
        let f = |p: (f64, f64)| Pt::new(p.0 as f32, p.1 as f32);
        return [src[0], f(ab), f(abc), f(abcd), f(bcd), f(cd), src[3]];
    }
    let s = [p0 as f32, p1 as f32, p2 as f32, p3 as f32];
    let mut tt = 0.5f32;
    let mut best = 0.5f32;
    let mut step = 0.25f32;
    let d0 = s[0];
    let a = s[3] + 3.0 * (s[1] - s[2]) - d0;
    let b = 3.0 * (s[2] - s[1] - s[1] + d0);
    let cc = 3.0 * (s[1] - d0);
    let x = v - d0;
    let mut closest = f32::MAX;
    loop {
        let loc = ((a * tt + b) * tt + cc) * tt;
        let dist = (loc - x).abs();
        if closest > dist {
            closest = dist;
            best = tt;
        }
        let last = tt;
        tt += if loc < x { step } else { -step };
        step *= 0.5;
        if !(closest > 0.25 && last != tt) {
            break;
        }
    }
    geometry::chop_cubic_at(src, best)
}

// ------------------------------------------------------------------ the destination

/// Coverage of the drawn path over the canvas (union of every blit, like successive
/// source-over blends of one color).
pub(crate) struct Target<'a> {
    pub data: &'a mut [u8],
    pub width: i32,
    /// The device position of `data`'s first pixel.
    pub origin: (i32, i32),
    /// The device clip (l, t, r, b) blits are limited to (within `data`).
    pub clip: (i32, i32, i32, i32),
    /// Per row of `data`, the x range (in `data`'s columns, lo..hi, empty when lo >= hi) this
    /// fill wrote, when the caller wants it (to touch only those pixels afterwards).
    pub touched: Option<&'a mut [(u32, u32)]>,
}

impl Target<'_> {
    fn blend(&mut self, x: i32, y: i32, a: u8) {
        if a == 0 || x < self.clip.0 || x >= self.clip.2 || y < self.clip.1 || y >= self.clip.3 {
            return;
        }
        let (col, row) = (x - self.origin.0, y - self.origin.1);
        let i = (row * self.width + col) as usize;
        let d = self.data[i] as u32;
        let a = a as u32;
        self.data[i] = (a + d - (a * d + 127) / 255) as u8;
        if let Some(t) = self.touched.as_deref_mut() {
            let r = &mut t[row as usize];
            r.0 = r.0.min(col as u32);
            r.1 = r.1.max(col as u32 + 1);
        }
    }
    /// The part of row `y` from `x`, `len` pixels long, that the clip keeps: its first index in
    /// `data`, the column of that pixel, and the range of the `len` pixels it is.
    #[inline]
    fn span(&self, x: i32, y: i32, len: usize) -> Option<(usize, u32, core::ops::Range<usize>)> {
        if y < self.clip.1 || y >= self.clip.3 {
            return None;
        }
        let len = len.min(i32::MAX as usize) as i64;
        let from = (self.clip.0 as i64 - x as i64).clamp(0, len);
        let to = (self.clip.2 as i64 - x as i64).clamp(from, len);
        if from >= to {
            return None;
        }
        let col = x as i64 + from - self.origin.0 as i64;
        let first = (y - self.origin.1) as i64 * self.width as i64 + col;
        Some((first as usize, col as u32, from as usize..to as usize))
    }

    /// Row `y` was written in columns `lo..hi` of `data`.
    #[inline]
    fn touch(&mut self, y: i32, lo: u32, hi: u32) {
        if let Some(t) = self.touched.as_deref_mut() {
            let r = &mut t[(y - self.origin.1) as usize];
            r.0 = r.0.min(lo);
            r.1 = r.1.max(hi);
        }
    }

    /// [`Target::blend`] of every alpha of `alphas`, the first at `x`.
    fn blend_h(&mut self, x: i32, y: i32, alphas: &[u8]) {
        let Some((first, col, part)) = self.span(x, y, alphas.len()) else { return };
        let alphas = &alphas[part];
        // The columns that take an alpha other than 0, which writes nothing.
        let (mut lo, mut hi) = (usize::MAX, 0);
        for (i, (d, a)) in self.data[first..first + alphas.len()].iter_mut().zip(alphas).enumerate() {
            if *a != 0 {
                let (a, v) = (*a as u32, *d as u32);
                *d = (a + v - (a * v + 127) / 255) as u8;
                lo = lo.min(i);
                hi = i + 1;
            }
        }
        if lo < hi {
            self.touch(y, col + lo as u32, col + hi as u32);
        }
    }

    /// The run blitter's row: [`Target::blend`] of every alpha of `alphas`, the first at `x`,
    /// each within 8 of nothing or of everything taken as that. `alphas` is zero afterwards.
    fn blend_run(&mut self, x: i32, y: i32, alphas: &mut [u8]) {
        if let Some((first, col, part)) = self.span(x, y, alphas.len()) {
            let run = &alphas[part];
            let data = &mut self.data[first..first + run.len()];
            let (mut lo, mut hi) = (usize::MAX, 0);
            let (runs, run_rest) = run.as_chunks::<8>();
            let (datas, data_rest) = data.as_chunks_mut::<8>();
            // Eight pixels at a time: empty stretches (a stroke's two sides) are skipped, and
            // where the destination is still clear (nearly always: the first coverage of the
            // pixel, which the union keeps) the alphas are stored as they are.
            for (k, (r, d)) in runs.iter().zip(datas.iter_mut()).enumerate() {
                let a = u64::from_le_bytes(*r);
                if a == 0 {
                    continue;
                }
                let kept = alphas_at_least_8(a);
                if kept == 0 {
                    continue;
                }
                lo = lo.min(8 * k + kept.trailing_zeros() as usize / 8);
                hi = 8 * k + 8 - kept.leading_zeros() as usize / 8;
                if u64::from_le_bytes(*d) == 0 {
                    *d = ((a & kept) | alphas_above_247(a)).to_le_bytes();
                } else {
                    for (d, a) in d.iter_mut().zip(r) {
                        blend_run_pixel(d, *a);
                    }
                }
            }
            let base = runs.len() * 8;
            for (i, (d, a)) in data_rest.iter_mut().zip(run_rest).enumerate() {
                if *a >= 8 {
                    blend_run_pixel(d, *a);
                    lo = lo.min(base + i);
                    hi = base + i + 1;
                }
            }
            if lo < hi {
                self.touch(y, col + lo as u32, col + hi as u32);
            }
        }
        alphas.fill(0);
    }

    fn blit_h(&mut self, x: i32, y: i32, w: i32) {
        // Full coverage over anything is full coverage.
        let Some((first, col, part)) = self.span(x, y, w.max(0) as usize) else { return };
        self.data[first..first + part.len()].fill(255);
        self.touch(y, col, col + part.len() as u32);
    }
    fn blit_v(&mut self, x: i32, y: i32, h: i32, a: u8) {
        for j in 0..h.max(0) {
            self.blend(x, y + j, a);
        }
    }
    fn blit_rect(&mut self, x: i32, y: i32, w: i32, h: i32) {
        for j in 0..h.max(0) {
            self.blit_h(x, y + j, w);
        }
    }
    /// `SkBlitter::blitAntiRect`.
    fn blit_anti_rect(&mut self, x: i32, y: i32, w: i32, h: i32, la: u8, ra: u8) {
        let mut x = x;
        if la > 0 {
            self.blit_v(x, y, h, la);
        }
        x += 1;
        if w > 0 {
            self.blit_rect(x, y, w, h);
            x += w;
        }
        if ra > 0 {
            self.blit_v(x, y, h, ra);
        }
    }
}

/// The run blitter's alpha `a` over the coverage `d`: alphas below 8 are nothing, above 247
/// everything.
#[inline]
fn blend_run_pixel(d: &mut u8, a: u8) {
    if a >= 8 {
        let a = if a > 247 { 255 } else { a };
        let v = *d as u32;
        *d = if v == 0 { a } else { (a as u32 + v - (a as u32 * v + 127) / 255) as u8 };
    }
}

const LOW7: u64 = 0x7f7f_7f7f_7f7f_7f7f;
const HIGH: u64 = 0x8080_8080_8080_8080;
const TOP5: u64 = 0xf8f8_f8f8_f8f8_f8f8;

/// 0xff in each byte of `v` that is not 0, 0 in the others.
#[inline]
fn nonzero_bytes(v: u64) -> u64 {
    (((((v & LOW7) + LOW7) | v) & HIGH) >> 7) * 0xff
}

/// 0xff in each byte of eight alphas that is 8 or more, 0 in the others.
#[inline]
fn alphas_at_least_8(a: u64) -> u64 {
    nonzero_bytes(a & TOP5)
}

/// 0xff in each byte of eight alphas that is above 247, 0 in the others.
#[inline]
fn alphas_above_247(a: u64) -> u64 {
    !nonzero_bytes((a & TOP5) ^ TOP5)
}

/// `CatchOverflow(a + d)`, the sum less one when it passes 255 (256 is 255), in a byte: the
/// same bits as `(s - (s >> 8)) as u8` of the sum `s`, and a loop of it stays in bytes.
#[inline]
fn add_alpha(a: &mut u8, d: u8) {
    let (sum, over) = a.overflowing_add(d);
    *a = sum.wrapping_sub(over as u8);
}
/// The sum, 255 at most.
#[inline]
fn safely_add_alpha(a: &mut u8, d: u8) {
    *a = a.saturating_add(d);
}

/// What the walkers add coverage to: the mask over a small path's bounds or the run blitter's
/// row. Each walker is made for one of them, so a blit is a direct call.
trait Blitter {
    /// `MaskAdditiveBlitter`; the others are run blitters.
    const MASK: bool;
    /// Adds `d` to the mask at `x, y` (the mask blitter only).
    fn mask_add(&mut self, _x: i32, _y: i32, _d: u8, _safe: bool) {}
    /// Sets the mask at `x, y` (the mask blitter only).
    fn mask_set(&mut self, _x: i32, _y: i32, _v: u8) {}
    /// Blits the row collected so far (the run blitter only).
    fn flush(&mut self) {}
    fn flush_if_y_changed(&mut self, y: Fixed, next_y: Fixed) {
        if !Self::MASK && floor_to_int(y) != floor_to_int(next_y) {
            self.flush();
        }
    }
    /// `blitAntiH(x, y, alpha)` (one pixel, additive).
    fn anti_h1(&mut self, x: i32, y: i32, alpha: u8);
    /// `blitAntiH(x, y, width, alpha)` (additive).
    fn anti_hn(&mut self, x: i32, y: i32, w: i32, alpha: u8);
    /// `blitAntiH(x, y, antialias[], len)` (additive).
    fn anti_h_arr(&mut self, x: i32, y: i32, aa: &[u8]);
    // The "real blitter" (`getRealBlitter()`): the mask itself for the mask blitter (which sets
    // values), the destination otherwise.
    fn real_v(&mut self, x: i32, y: i32, h: i32, a: u8);
    fn real_h(&mut self, x: i32, y: i32, w: i32);
    fn real_anti_rect(&mut self, x: i32, y: i32, w: i32, h: i32, la: u8, ra: u8);
    fn real_anti_h(&mut self, _x: i32, _y: i32, _alphas: &[u8]) {}
    fn real_anti_h2(&mut self, _x: i32, _y: i32, _a1: u8, _a2: u8) {}
}

/// `MaskAdditiveBlitter`: alphas collected in a mask over the path bounds, blitted at the end.
struct MaskBlitter<'t, 'a> {
    target: &'t mut Target<'a>,
    mask: Vec<u8>,
    left: i32,
    top: i32,
    width: i32,
    height: i32,
}

impl MaskBlitter<'_, '_> {
    fn index(&self, x: i32, y: i32) -> Option<usize> {
        // Skia's mask is `width` bytes a row with one spare byte before the first and after the
        // last row: a write one pixel left or right of a row lands in the neighbouring row, as
        // in Skia.
        let i = 1 + (y - self.top) * self.width + (x - self.left);
        (i >= 0 && i < self.width * self.height + 2).then_some(i as usize)
    }

    /// Blits the mask, and returns its storage.
    fn finish(self) -> Vec<u8> {
        let MaskBlitter { target, mask, left, top, width, height } = self;
        for y in 0..height {
            for x in 0..width {
                let a = mask[(1 + y * width + x) as usize];
                target.blend(left + x, top + y, a);
            }
        }
        mask
    }
}

impl Blitter for MaskBlitter<'_, '_> {
    const MASK: bool = true;

    fn mask_add(&mut self, x: i32, y: i32, d: u8, safe: bool) {
        if let Some(i) = self.index(x, y) {
            if safe { safely_add_alpha(&mut self.mask[i], d) } else { add_alpha(&mut self.mask[i], d) }
        }
    }

    fn mask_set(&mut self, x: i32, y: i32, v: u8) {
        if let Some(i) = self.index(x, y) {
            self.mask[i] = v;
        }
    }

    fn anti_h1(&mut self, x: i32, y: i32, alpha: u8) {
        self.mask_add(x, y, alpha, false);
    }

    fn anti_hn(&mut self, x: i32, y: i32, w: i32, alpha: u8) {
        for i in 0..w {
            self.mask_add(x + i, y, alpha, false);
        }
    }

    fn anti_h_arr(&mut self, _x: i32, _y: i32, _aa: &[u8]) {}

    fn real_v(&mut self, x: i32, y: i32, h: i32, a: u8) {
        if a == 0 {
            return;
        }
        for j in 0..h {
            self.mask_set(x, y + j, a);
        }
    }

    fn real_h(&mut self, x: i32, y: i32, w: i32) {
        for i in 0..w {
            self.mask_set(x + i, y, 255);
        }
    }

    fn real_anti_rect(&mut self, x: i32, y: i32, w: i32, h: i32, la: u8, ra: u8) {
        // MaskAdditiveBlitter::blitAntiRect: blitV, blitV, blitRect (set).
        self.real_v(x, y, h, la);
        self.real_v(x + 1 + w, y, h, ra);
        for j in 0..h {
            for i in 0..w {
                self.mask_set(x + 1 + i, y + j, 255);
            }
        }
    }
}

/// `RunBasedAdditiveBlitter` (`safe`: `SafeRLEAdditiveBlitter`): one row of alphas, blitted
/// when the walk leaves it.
struct RunBlitter<'t, 'a> {
    target: &'t mut Target<'a>,
    row: Vec<u8>,
    /// The part of `row` an edge touched (lo..hi, empty when lo >= hi).
    dirty: (usize, usize),
    left: i32,
    width: i32,
    top: i32,
    cur_y: i32,
    safe: bool,
}

impl RunBlitter<'_, '_> {
    #[inline]
    fn check_y(&mut self, y: i32) {
        if y != self.cur_y {
            self.flush();
            self.cur_y = y;
        }
    }

    /// Blits what is left, and returns the row's storage.
    fn finish(mut self) -> Vec<u8> {
        self.flush();
        self.row
    }
}

impl Blitter for RunBlitter<'_, '_> {
    const MASK: bool = false;

    fn flush(&mut self) {
        if self.cur_y >= self.top {
            // Only the part of the row an edge touched: the rest is 0, which blends nothing.
            let (lo, hi) = self.dirty;
            if lo < hi {
                self.target.blend_run(self.left + lo as i32, self.cur_y, &mut self.row[lo..hi]);
                self.dirty = (usize::MAX, 0);
            }
            self.cur_y = self.top - 1;
        }
    }

    fn anti_h1(&mut self, x: i32, y: i32, alpha: u8) {
        self.check_y(y);
        // The row is the blitter's width long.
        if let Some(v) = self.row.get_mut((x as i64 - self.left as i64) as usize) {
            if self.safe { safely_add_alpha(v, alpha) } else { add_alpha(v, alpha) }
            let x = (x - self.left) as usize;
            widen(&mut self.dirty, x, x + 1);
        }
    }

    fn anti_hn(&mut self, x: i32, y: i32, w: i32, alpha: u8) {
        self.check_y(y);
        let mut x = x - self.left;
        let mut w = w;
        if x < 0 {
            w += x;
            x = 0;
        }
        w = w.min(self.width - x);
        if w <= 0 {
            return;
        }
        let run = &mut self.row[x as usize..(x + w) as usize];
        if self.safe {
            run.iter_mut().for_each(|v| safely_add_alpha(v, alpha));
        } else {
            run.iter_mut().for_each(|v| add_alpha(v, alpha));
        }
        widen(&mut self.dirty, x as usize, (x + w) as usize);
    }

    fn anti_h_arr(&mut self, x: i32, y: i32, aa: &[u8]) {
        self.check_y(y);
        let mut x = x - self.left;
        let mut aa = aa;
        if x < 0 {
            let skip = (-x) as usize;
            if skip >= aa.len() {
                return;
            }
            aa = &aa[skip..];
            x = 0;
        }
        let len = (aa.len() as i32).min(self.width - x);
        if len <= 0 {
            return;
        }
        let run = self.row[x as usize..(x + len) as usize].iter_mut().zip(aa);
        if self.safe {
            run.for_each(|(v, a)| safely_add_alpha(v, *a));
        } else {
            run.for_each(|(v, a)| add_alpha(v, *a));
        }
        widen(&mut self.dirty, x as usize, (x + len) as usize);
    }

    fn real_v(&mut self, x: i32, y: i32, h: i32, a: u8) {
        self.target.blit_v(x, y, h, a);
    }

    fn real_h(&mut self, x: i32, y: i32, w: i32) {
        self.target.blit_h(x, y, w);
    }

    fn real_anti_rect(&mut self, x: i32, y: i32, w: i32, h: i32, la: u8, ra: u8) {
        self.target.blit_anti_rect(x, y, w, h, la, ra);
    }

    fn real_anti_h(&mut self, x: i32, y: i32, alphas: &[u8]) {
        self.target.blend_h(x, y, alphas);
    }

    fn real_anti_h2(&mut self, x: i32, y: i32, a1: u8, a2: u8) {
        self.target.blend(x, y, a1);
        self.target.blend(x + 1, y, a2);
    }
}

// ------------------------------------------------------------------ alpha math

fn trapezoid_to_alpha(l1: Fixed, l2: Fixed) -> u8 {
    let area = (l1 + l2) / 2;
    (area >> 8) as u8
}

fn partial_triangle_to_alpha(a: Fixed, b: Fixed) -> u8 {
    let area = (a >> 11).wrapping_mul(a >> 11).wrapping_mul(b >> 11);
    ((area >> 8) & 0xFF) as u8
}

fn partial_alpha_fixed(alpha: u8, partial_height: Fixed) -> u8 {
    round_to_int((alpha as i32).wrapping_mul(partial_height)) as u8
}

fn partial_alpha(alpha: u8, full: u8) -> u8 {
    ((alpha as i32 * full as i32) >> 8) as u8
}

fn fixed_to_alpha(f: Fixed) -> u8 {
    partial_alpha_fixed(0xFF, f)
}

fn approximate_intersection(mut l1: Fixed, mut r1: Fixed, mut l2: Fixed, mut r2: Fixed) -> Fixed {
    if l1 > r1 {
        core::mem::swap(&mut l1, &mut r1);
    }
    if l2 > r2 {
        core::mem::swap(&mut l2, &mut r2);
    }
    (l1.max(l2) + r1.min(r2)) / 2
}

fn compute_alpha_above_line(alphas: &mut [u8], l: Fixed, r: Fixed, dy: Fixed, full: u8) {
    let rr = ceil_to_int(r);
    if rr == 0 {
        return;
    } else if rr == 1 {
        alphas[0] = partial_alpha((((rr << 17) - l - r) >> 9) as u8, full);
    } else {
        let first = ONE - l;
        let last = r - ((rr - 1) << 16);
        let first_h = fixed_mul(first, dy);
        alphas[0] = (fixed_mul(first, first_h) >> 9) as u8;
        let mut alpha16 = sat_add(first_h, dy >> 1);
        for i in 1..(rr - 1) as usize {
            alphas[i] = (alpha16 >> 8) as u8;
            alpha16 = sat_add(alpha16, dy);
        }
        alphas[(rr - 1) as usize] = (full as i32 - partial_triangle_to_alpha(last, dy) as i32) as u8;
    }
}

fn compute_alpha_below_line(alphas: &mut [u8], l: Fixed, r: Fixed, dy: Fixed, full: u8) {
    let rr = ceil_to_int(r);
    if rr == 0 {
        return;
    } else if rr == 1 {
        alphas[0] = partial_alpha(trapezoid_to_alpha(l, r), full);
    } else {
        let first = ONE - l;
        let last = r - ((rr - 1) << 16);
        let last_h = fixed_mul(last, dy);
        alphas[(rr - 1) as usize] = (fixed_mul(last, last_h) >> 9) as u8;
        let mut alpha16 = sat_add(last_h, dy >> 1);
        let mut i = rr - 2;
        while i > 0 {
            alphas[i as usize] = ((alpha16 >> 8) & 0xFF) as u8;
            alpha16 = sat_add(alpha16, dy);
            i -= 1;
        }
        alphas[0] = (full as i32 - partial_triangle_to_alpha(first, dy) as i32) as u8;
    }
}

#[allow(clippy::too_many_arguments)]
fn blit_single_alpha<B: Blitter>(b: &mut B, y: i32, x: i32, alpha: u8, full: u8, no_real: bool) {
    if B::MASK {
        if full == 0xFF && !no_real {
            b.mask_set(x, y, alpha);
        } else {
            b.mask_add(x, y, partial_alpha(alpha, full), true);
        }
    } else if full == 0xFF && !no_real {
        b.real_v(x, y, 1, alpha);
    } else {
        b.anti_h1(x, y, partial_alpha(alpha, full));
    }
}

#[allow(clippy::too_many_arguments)]
fn blit_two_alphas<B: Blitter>(b: &mut B, y: i32, x: i32, a1: u8, a2: u8, full: u8, no_real: bool) {
    if B::MASK {
        b.mask_add(x, y, a1, true);
        b.mask_add(x + 1, y, a2, true);
    } else if full == 0xFF && !no_real {
        b.real_anti_h2(x, y, a1, a2);
    } else {
        b.anti_h1(x, y, a1);
        b.anti_h1(x + 1, y, a2);
    }
}

fn blit_full_alpha<B: Blitter>(b: &mut B, y: i32, x: i32, len: i32, full: u8, no_real: bool) {
    if B::MASK {
        for i in 0..len {
            b.mask_add(x + i, y, full, true);
        }
    } else if full == 0xFF && !no_real {
        b.real_h(x, y, len);
    } else {
        b.anti_hn(x, y, len, full);
    }
}

#[allow(clippy::too_many_arguments)]
fn blit_aaa_trapezoid_row<B: Blitter>(b: &mut B, y: i32, ul: Fixed, ur: Fixed, ll: Fixed, lr: Fixed, l_dy: Fixed, r_dy: Fixed, full: u8, no_real: bool) {
    let l = floor_to_int(ul);
    let r = ceil_to_int(lr);
    let len = r - l;
    if len == 1 {
        let alpha = trapezoid_to_alpha(ur - ul, lr - ll);
        blit_single_alpha(b, y, l, alpha, full, no_real);
        return;
    }
    if len <= 0 {
        return;
    }
    let n = len as usize;
    // `kQuickLen`: a row this short keeps its alphas on the stack.
    const QUICK: usize = 31;
    let mut quick = ([full; QUICK + 1], [0u8; QUICK + 2]);
    let mut long: (Vec<u8>, Vec<u8>);
    let (alphas, temp): (&mut [u8], &mut [u8]) = if n <= QUICK {
        (&mut quick.0[..n + 1], &mut quick.1[..n + 2])
    } else {
        long = (vec![full; n + 1], vec![0u8; n + 2]);
        (&mut long.0, &mut long.1)
    };
    let u_l = floor_to_int(ul);
    let l_l = ceil_to_int(ll);
    if u_l + 2 == l_l {
        let first = int_to_fixed(u_l) + ONE - ul;
        let second = ll - ul - first;
        let a1 = (full as i32 - partial_triangle_to_alpha(first, l_dy) as i32) as u8;
        let a2 = partial_triangle_to_alpha(second, l_dy);
        alphas[0] = if alphas[0] > a1 { alphas[0] - a1 } else { 0 };
        alphas[1] = if alphas[1] > a2 { alphas[1] - a2 } else { 0 };
    } else {
        let off = (u_l - l) as usize;
        compute_alpha_below_line(&mut temp[off..], ul - int_to_fixed(u_l), ll - int_to_fixed(u_l), l_dy, full);
        for i in u_l..l_l {
            let k = (i - l) as usize;
            if k < n {
                alphas[k] = if alphas[k] > temp[k] { alphas[k] - temp[k] } else { 0 };
            }
        }
    }
    let u_r = floor_to_int(ur);
    let l_r = ceil_to_int(lr);
    if u_r + 2 == l_r {
        let first = int_to_fixed(u_r) + ONE - ur;
        let second = lr - ur - first;
        let a1 = partial_triangle_to_alpha(first, r_dy);
        let a2 = (full as i32 - partial_triangle_to_alpha(second, r_dy) as i32) as u8;
        alphas[n - 2] = if alphas[n - 2] > a1 { alphas[n - 2] - a1 } else { 0 };
        alphas[n - 1] = if alphas[n - 1] > a2 { alphas[n - 1] - a2 } else { 0 };
    } else {
        let off = (u_r - l) as usize;
        temp.iter_mut().for_each(|t| *t = 0);
        compute_alpha_above_line(&mut temp[off..], ur - int_to_fixed(u_r), lr - int_to_fixed(u_r), r_dy, full);
        for i in u_r..l_r {
            let k = (i - l) as usize;
            if k < n {
                alphas[k] = if alphas[k] > temp[k] { alphas[k] - temp[k] } else { 0 };
            }
        }
    }
    if B::MASK {
        for i in 0..n {
            b.mask_add(l + i as i32, y, alphas[i], true);
        }
    } else if full == 0xFF && !no_real {
        b.real_anti_h(l, y, &alphas[..n]);
    } else {
        b.anti_h_arr(l, y, &alphas[..n]);
    }
}

#[allow(clippy::too_many_arguments)]
fn blit_trapezoid_row<B: Blitter>(b: &mut B, y: i32, mut ul: Fixed, mut ur: Fixed, mut ll: Fixed, mut lr: Fixed, l_dy: Fixed, r_dy: Fixed, full: u8, no_real: bool) {
    if ul > ur {
        return;
    }
    if ll > lr {
        let v = approximate_intersection(ul, ll, ur, lr);
        ll = v;
        lr = v;
    }
    if ul == ur && ll == lr {
        return;
    }
    if ul > ll {
        core::mem::swap(&mut ul, &mut ll);
    }
    if ur > lr {
        core::mem::swap(&mut ur, &mut lr);
    }
    let join_left = ceil_to_fixed(ll);
    let join_rite = floor_to_fixed(ur);
    if join_left <= join_rite {
        if ul < join_left {
            let len = ceil_to_int(join_left - ul);
            if len == 1 {
                let alpha = trapezoid_to_alpha(join_left - ul, join_left - ll);
                blit_single_alpha(b, y, ul >> 16, alpha, full, no_real);
            } else if len == 2 {
                let first = join_left - ONE - ul;
                let second = ll - ul - first;
                let a1 = partial_triangle_to_alpha(first, l_dy);
                let a2 = (full as i32 - partial_triangle_to_alpha(second, l_dy) as i32) as u8;
                blit_two_alphas(b, y, ul >> 16, a1, a2, full, no_real);
            } else {
                blit_aaa_trapezoid_row(b, y, ul, join_left, ll, join_left, l_dy, MAX_S32, full, no_real);
            }
        }
        if join_left < join_rite {
            blit_full_alpha(b, y, floor_to_int(join_left), floor_to_int(join_rite - join_left), full, no_real);
        }
        if lr > join_rite {
            let len = ceil_to_int(lr - join_rite);
            if len == 1 {
                let alpha = trapezoid_to_alpha(ur - join_rite, lr - join_rite);
                blit_single_alpha(b, y, join_rite >> 16, alpha, full, no_real);
            } else if len == 2 {
                let first = join_rite + ONE - ur;
                let second = lr - ur - first;
                let a1 = (full as i32 - partial_triangle_to_alpha(first, r_dy) as i32) as u8;
                let a2 = partial_triangle_to_alpha(second, r_dy);
                blit_two_alphas(b, y, join_rite >> 16, a1, a2, full, no_real);
            } else {
                blit_aaa_trapezoid_row(b, y, join_rite, ur, join_rite, lr, MAX_S32, r_dy, full, no_real);
            }
        }
    } else {
        blit_aaa_trapezoid_row(b, y, ul, ur, ll, lr, l_dy, r_dy, full, no_real);
    }
}

// ------------------------------------------------------------------ edge list

struct List {
    e: Vec<Edge>,
}

const HEAD: usize = 0;
const TAIL: usize = 1;

impl List {
    fn remove(&mut self, i: usize) {
        let (p, n) = (self.e[i].prev, self.e[i].next);
        self.e[p].next = n;
        self.e[n].prev = p;
    }
    fn insert_after(&mut self, i: usize, after: usize) {
        let an = self.e[after].next;
        self.e[i].prev = after;
        self.e[i].next = an;
        self.e[an].prev = i;
        self.e[after].next = i;
    }
    fn backward_insert_based_on_x(&mut self, i: usize) {
        let x = self.e[i].x;
        let mut prev = self.e[i].prev;
        while self.e[prev].prev != NONE && self.e[prev].x > x {
            prev = self.e[prev].prev;
        }
        if self.e[prev].next != i {
            self.remove(i);
            self.insert_after(i, prev);
        }
    }
    fn backward_insert_start(&self, mut prev: usize, x: Fixed) -> usize {
        while self.e[prev].prev != NONE && self.e[prev].x > x {
            prev = self.e[prev].prev;
        }
        prev
    }
}

fn update_next_next_y(y: Fixed, next_y: Fixed, nny: &mut Fixed) {
    if y > next_y && y < *nny {
        *nny = y;
    }
}

fn check_intersection(l: &List, i: usize, next_y: Fixed, nny: &mut Fixed) {
    let p = l.e[i].prev;
    if l.e[p].prev != NONE && l.e[p].x.wrapping_add(l.e[p].dx) > l.e[i].x.wrapping_add(l.e[i].dx) {
        *nny = next_y + (ONE >> ACCURACY);
    }
}

fn check_intersection_fwd(l: &List, i: usize, next_y: Fixed, nny: &mut Fixed) {
    let n = l.e[i].next;
    if l.e[n].next != NONE && l.e[i].x.wrapping_add(l.e[i].dx) > l.e[n].x.wrapping_add(l.e[n].dx) {
        *nny = next_y + (ONE >> ACCURACY);
    }
}

fn insert_new_edges(l: &mut List, mut new_edge: usize, y: Fixed, nny: &mut Fixed) {
    if l.e[new_edge].upper_y > y {
        update_next_next_y(l.e[new_edge].upper_y, y, nny);
        return;
    }
    let prev = l.e[new_edge].prev;
    if l.e[prev].x <= l.e[new_edge].x {
        while l.e[new_edge].upper_y <= y {
            check_intersection(l, new_edge, y, nny);
            update_next_next_y(l.e[new_edge].lower_y, y, nny);
            new_edge = l.e[new_edge].next;
        }
        update_next_next_y(l.e[new_edge].upper_y, y, nny);
        return;
    }
    let mut start = l.backward_insert_start(prev, l.e[new_edge].x);
    loop {
        let next = l.e[new_edge].next;
        let mut goto_next = false;
        loop {
            if l.e[start].next == new_edge {
                goto_next = true;
                break;
            }
            let after = l.e[start].next;
            if l.e[after].x >= l.e[new_edge].x {
                break;
            }
            start = after;
        }
        if !goto_next {
            l.remove(new_edge);
            l.insert_after(new_edge, start);
        }
        check_intersection(l, new_edge, y, nny);
        check_intersection_fwd(l, new_edge, y, nny);
        update_next_next_y(l.e[new_edge].lower_y, y, nny);
        start = new_edge;
        new_edge = next;
        if l.e[new_edge].upper_y > y {
            break;
        }
    }
    update_next_next_y(l.e[new_edge].upper_y, y, nny);
}

fn edges_too_close(l: &List, prev: usize, next: usize, lower_y: Fixed) -> bool {
    next != NONE && prev != NONE && l.e[next].upper_y < lower_y && l.e[prev].x.wrapping_add(ONE) >= l.e[next].x.wrapping_sub(l.e[next].dx.wrapping_abs())
}

fn edges_too_close_rite(prev_rite: i32, ul: Fixed, ll: Fixed) -> bool {
    prev_rite > floor_to_int(ul) || prev_rite > floor_to_int(ll)
}

fn is_smooth_enough_one(l: &List, this: usize, next: usize) -> bool {
    let t = &l.e[this];
    if t.curve_count < 0 {
        let dd = t.curve_shift as i32;
        return (t.cdx.wrapping_abs() >> 1) >= (t.cddx.wrapping_abs() >> dd)
            && (t.cdy.wrapping_abs() >> 1) >= (t.cddy.wrapping_abs() >> dd)
            && (t.cdy.wrapping_sub(t.cddy >> dd) >> t.to_fixed_shift) >= ONE;
    } else if t.curve_count > 0 {
        return (t.qdx.wrapping_abs() >> 1) >= t.qddx.wrapping_abs()
            && (t.qdy.wrapping_abs() >> 1) >= t.qddy.wrapping_abs()
            && (t.qdy.wrapping_sub(t.qddy) >> t.curve_shift) >= ONE;
    }
    let n = &l.e[next];
    sat_sub(n.dx, t.dx).wrapping_abs() <= ONE && n.lower_y.wrapping_sub(n.upper_y) >= ONE
}

fn is_smooth_enough(l: &List, left: usize, rite: usize, curr: usize, stop_y: i32) -> bool {
    if l.e[curr].upper_y >= (stop_y as u32).wrapping_shl(16) as i32 {
        return false;
    }
    if l.e[left].lower_y.wrapping_add(ONE) < l.e[rite].lower_y {
        return is_smooth_enough_one(l, left, curr);
    } else if l.e[left].lower_y > l.e[rite].lower_y.wrapping_add(ONE) {
        return is_smooth_enough_one(l, rite, curr);
    }
    let mut curr = curr;
    let mut next_curr = l.e[curr].next;
    if l.e[next_curr].upper_y >= stop_y.wrapping_shl(16) {
        return false;
    }
    if l.e[next_curr].upper_x < l.e[curr].upper_x {
        core::mem::swap(&mut curr, &mut next_curr);
    }
    is_smooth_enough_one(l, left, curr) && is_smooth_enough_one(l, rite, next_curr)
}

fn update_edge(l: &mut List, i: usize) -> bool {
    l.e[i].update()
}

#[allow(clippy::too_many_arguments)]
fn walk_convex_edges<B: Blitter>(l: &mut List, b: &mut B, _start_y: i32, stop_y: i32, left_bound: Fixed, rite_bound: Fixed) {
    let mut left_e = l.e[HEAD].next;
    let mut rite_e = l.e[left_e].next;
    let mut curr_e = l.e[rite_e].next;
    let mut y = l.e[left_e].upper_y.max(l.e[rite_e].upper_y);
    loop {
        while l.e[left_e].lower_y <= y || l.e[rite_e].lower_y <= y {
            while l.e[left_e].lower_y <= y {
                if !update_edge(l, left_e) {
                    if floor_to_int(l.e[curr_e].upper_y) >= stop_y {
                        return;
                    }
                    left_e = curr_e;
                    curr_e = l.e[curr_e].next;
                }
            }
            while l.e[rite_e].lower_y <= y {
                if !update_edge(l, rite_e) {
                    if floor_to_int(l.e[curr_e].upper_y) >= stop_y {
                        return;
                    }
                    rite_e = curr_e;
                    curr_e = l.e[curr_e].next;
                }
            }
            let prev_y = y;
            y = y.max(l.e[left_e].upper_y).max(l.e[rite_e].upper_y);
            b.flush_if_y_changed(prev_y, y);
        }
        if floor_to_int(y) >= stop_y {
            break;
        }
        l.e[left_e].go_y(y);
        l.e[rite_e].go_y(y);
        if l.e[left_e].x > l.e[rite_e].x || (l.e[left_e].x == l.e[rite_e].x && l.e[left_e].dx > l.e[rite_e].dx) {
            core::mem::swap(&mut left_e, &mut rite_e);
        }
        let mut local_bot = l.e[left_e].lower_y.min(l.e[rite_e].lower_y);
        if is_smooth_enough(l, left_e, rite_e, curr_e, stop_y) {
            local_bot = ceil_to_fixed(local_bot);
        }
        local_bot = local_bot.min(int_to_fixed(stop_y));
        let mut left = l.e[left_e].x.clamp(left_bound, rite_bound.max(left_bound));
        let d_left = l.e[left_e].dx;
        let mut rite = l.e[rite_e].x.clamp(left_bound, rite_bound.max(left_bound));
        let d_rite = l.e[rite_e].dx;
        if (d_left | d_rite) == 0 {
            let full_left = ceil_to_int(left);
            let full_rite = floor_to_int(rite);
            let mut partial_left = int_to_fixed(full_left) - left;
            let mut partial_rite = rite - int_to_fixed(full_rite);
            let full_top = ceil_to_int(y);
            let full_bot = floor_to_int(local_bot);
            let mut partial_top = int_to_fixed(full_top) - y;
            let mut partial_bot = local_bot - int_to_fixed(full_bot);
            if full_top > full_bot {
                partial_top -= ONE - partial_bot;
                partial_bot = 0;
            }
            let _ = (&mut partial_left, &mut partial_rite);
            if full_rite >= full_left {
                if partial_top > 0 {
                    if partial_left > 0 {
                        b.anti_h1(full_left - 1, full_top - 1, fixed_to_alpha(fixed_mul(partial_top, partial_left)));
                    }
                    b.anti_hn(full_left, full_top - 1, full_rite - full_left, fixed_to_alpha(partial_top));
                    if partial_rite > 0 {
                        b.anti_h1(full_rite, full_top - 1, fixed_to_alpha(fixed_mul(partial_top, partial_rite)));
                    }
                    b.flush_if_y_changed(y, y + partial_top);
                }
                if full_bot > full_top && (full_rite > full_left || fixed_to_alpha(partial_left) > 0 || fixed_to_alpha(partial_rite) > 0) {
                    b.real_anti_rect(full_left - 1, full_top, full_rite - full_left, full_bot - full_top, fixed_to_alpha(partial_left), fixed_to_alpha(partial_rite));
                }
                if partial_bot > 0 {
                    if partial_left > 0 {
                        b.anti_h1(full_left - 1, full_bot, fixed_to_alpha(fixed_mul(partial_bot, partial_left)));
                    }
                    b.anti_hn(full_left, full_bot, full_rite - full_left, fixed_to_alpha(partial_bot));
                    if partial_rite > 0 {
                        b.anti_h1(full_rite, full_bot, fixed_to_alpha(fixed_mul(partial_bot, partial_rite)));
                    }
                }
            } else {
                let width = rite - left;
                if width > 0 {
                    if partial_top > 0 {
                        b.anti_hn(full_left - 1, full_top - 1, 1, fixed_to_alpha(fixed_mul(partial_top, width)));
                        b.flush_if_y_changed(y, y + partial_top);
                    }
                    if full_bot > full_top {
                        b.real_v(full_left - 1, full_top, full_bot - full_top, fixed_to_alpha(width));
                    }
                    if partial_bot > 0 {
                        b.anti_hn(full_left - 1, full_bot, 1, fixed_to_alpha(fixed_mul(partial_bot, width)));
                    }
                }
            }
            y = local_bot;
        } else {
            const SNAP_DIGIT: Fixed = ONE >> 4;
            const SNAP_HALF: Fixed = SNAP_DIGIT >> 1;
            const SNAP_MASK: Fixed = -1 ^ (SNAP_DIGIT - 1);
            left += SNAP_HALF;
            rite += SNAP_HALF;
            let min_x = left_bound + SNAP_HALF;
            let max_x = rite_bound + SNAP_HALF;
            let clampx = |v: Fixed| v.max(min_x).min(max_x.max(min_x));
            let mut count = ceil_to_int(local_bot) - floor_to_int(y);
            let l_dy = l.e[left_e].dy;
            let r_dy = l.e[rite_e].dy;
            if count > 1 {
                if (y as u32 & 0xFFFF_0000) as i32 != y {
                    count -= 1;
                    let next_y = ceil_to_fixed(y + 1);
                    let d_y = next_y - y;
                    let next_left = clampx(sat_add(left, fixed_mul(d_left, d_y)));
                    let next_rite = clampx(sat_add(rite, fixed_mul(d_rite, d_y)));
                    blit_trapezoid_row(b, y >> 16, left & SNAP_MASK, rite & SNAP_MASK, next_left & SNAP_MASK, next_rite & SNAP_MASK, l_dy, r_dy, partial_alpha_fixed(0xFF, d_y), false);
                    b.flush_if_y_changed(y, next_y);
                    left = next_left;
                    rite = next_rite;
                    y = next_y;
                }
                while count > 1 {
                    count -= 1;
                    let next_y = y + ONE;
                    let next_left = clampx(sat_add(left, d_left));
                    let next_rite = clampx(sat_add(rite, d_rite));
                    blit_trapezoid_row(b, y >> 16, left & SNAP_MASK, rite & SNAP_MASK, next_left & SNAP_MASK, next_rite & SNAP_MASK, l_dy, r_dy, 0xFF, false);
                    b.flush_if_y_changed(y, next_y);
                    left = next_left;
                    rite = next_rite;
                    y = next_y;
                }
            }
            let d_y = local_bot - y;
            let next_left = clampx(sat_add(left, fixed_mul(d_left, d_y)));
            let next_rite = clampx(sat_add(rite, fixed_mul(d_rite, d_y)));
            blit_trapezoid_row(b, y >> 16, left & SNAP_MASK, rite & SNAP_MASK, next_left & SNAP_MASK, next_rite & SNAP_MASK, l_dy, r_dy, partial_alpha_fixed(0xFF, d_y), false);
            b.flush_if_y_changed(y, local_bot);
            left = next_left;
            rite = next_rite;
            y = local_bot;
            left -= SNAP_HALF;
            rite -= SNAP_HALF;
        }
        l.e[left_e].x = left;
        l.e[rite_e].x = rite;
        l.e[left_e].y = y;
        l.e[rite_e].y = y;
    }
}

#[allow(clippy::too_many_arguments)]
fn walk_edges<B: Blitter>(l: &mut List, fill: FillType, b: &mut B, start_y: i32, stop_y: i32, left_clip: Fixed, right_clip: Fixed, skip_intersect: bool) {
    l.e[HEAD].x = left_clip;
    l.e[HEAD].upper_x = left_clip;
    l.e[TAIL].x = right_clip;
    l.e[TAIL].upper_x = right_clip;
    let first = l.e[HEAD].next;
    let mut y = l.e[first].upper_y.max(int_to_fixed(start_y));
    let mut nny = MAX_S32;
    {
        let mut e = l.e[HEAD].next;
        while l.e[e].upper_y <= y {
            l.e[e].go_y(y);
            update_next_next_y(l.e[e].lower_y, y, &mut nny);
            e = l.e[e].next;
        }
        update_next_next_y(l.e[e].upper_y, y, &mut nny);
    }
    let winding_mask = if fill == FillType::EvenOdd { 1 } else { -1 };
    loop {
        let mut w = 0i32;
        let mut in_interval = false;
        let mut prev_x = l.e[HEAD].x;
        let mut next_y = nny.min(ceil_to_fixed(y + 1));
        let mut curr_e = l.e[HEAD].next;
        let mut left_e = HEAD;
        let mut left = left_clip;
        let mut left_dy = 0;
        let mut prev_rite = floor_to_int(left_clip);
        nny = MAX_S32;
        let mut y_shift = 0;
        if (next_y - y) & (ONE >> 2) != 0 {
            y_shift = 2;
            next_y = y + (ONE >> 2);
        } else if (next_y - y) & (ONE >> 1) != 0 {
            y_shift = 1;
        }
        let full = fixed_to_alpha(next_y - y);
        let no_real_base = false;
        while l.e[curr_e].upper_y <= y {
            w += l.e[curr_e].winding as i32;
            let prev_in = in_interval;
            in_interval = (w & winding_mask) != 0;
            let is_left = in_interval && !prev_in;
            let is_rite = !in_interval && prev_in;
            if is_rite {
                let mut rite = l.e[curr_e].x;
                l.e[curr_e].go_y_shift(next_y, y_shift);
                let next_left = left_clip.max(l.e[left_e].x);
                rite = right_clip.min(rite);
                let next_rite = right_clip.min(l.e[curr_e].x);
                let cn = l.e[curr_e].next;
                let no_real = no_real_base || (full == 0xFF && (edges_too_close_rite(prev_rite, left, l.e[left_e].x) || edges_too_close(l, curr_e, cn, next_y)));
                blit_trapezoid_row(b, y >> 16, left, rite, next_left, next_rite, left_dy, l.e[curr_e].dy, full, no_real);
                prev_rite = ceil_to_int(rite.max(l.e[curr_e].x));
            } else {
                if is_left {
                    left = l.e[curr_e].x.max(left_clip);
                    left_dy = l.e[curr_e].dy;
                    left_e = curr_e;
                }
                l.e[curr_e].go_y_shift(next_y, y_shift);
            }
            let next = l.e[curr_e].next;
            while l.e[curr_e].lower_y <= next_y {
                if l.e[curr_e].curve_count < 0 {
                    l.e[curr_e].keep_continuous_cubic();
                    if !l.e[curr_e].update_cubic() {
                        break;
                    }
                } else if l.e[curr_e].curve_count > 0 {
                    l.e[curr_e].keep_continuous_quad();
                    if !l.e[curr_e].update_quadratic() {
                        break;
                    }
                } else {
                    break;
                }
            }
            if l.e[curr_e].lower_y <= next_y {
                l.remove(curr_e);
            } else {
                update_next_next_y(l.e[curr_e].lower_y, next_y, &mut nny);
                let new_x = l.e[curr_e].x;
                if new_x < prev_x {
                    l.backward_insert_based_on_x(curr_e);
                } else {
                    prev_x = new_x;
                }
                if !skip_intersect {
                    check_intersection(l, curr_e, next_y, &mut nny);
                }
            }
            curr_e = next;
        }
        if in_interval {
            let lp = l.e[left_e].prev;
            let no_real = no_real_base || (full == 0xFF && edges_too_close(l, lp, left_e, next_y));
            let nl = left_clip.max(l.e[left_e].x);
            blit_trapezoid_row(b, y >> 16, left, right_clip, nl, right_clip, left_dy, 0, full, no_real);
        }
        y = next_y;
        if y >= int_to_fixed(stop_y) {
            break;
        }
        insert_new_edges(l, curr_e, y, &mut nny);
    }
}

/// `SkScan::AntiFillPath` for a device-space path under a rectangular clip (`target.clip`):
/// adds the path's coverage to `target`.
pub(crate) fn fill_path(path: &SkPath, target: &mut Target) {
    let Some((bl, bt, br, bb)) = path.bounds() else { return };
    // safeRoundOut
    let ir = (bl.floor() as i32, bt.floor() as i32, br.ceil() as i32, bb.ceil() as i32);
    if ir.0 >= ir.2 || ir.1 >= ir.3 {
        return;
    }
    let clip = target.clip;
    let clipped = (ir.0.max(clip.0), ir.1.max(clip.1), ir.2.min(clip.2), ir.3.min(clip.3));
    if clipped.0 >= clipped.2 || clipped.1 >= clipped.3 {
        return;
    }
    let convex = path.known_convex || path.compute_convex();
    // AAAFillPath
    let w = ir.2 - ir.0;
    let h = ir.3 - ir.1;
    let can_mask = w <= 32 && ((w + 3) & !3) as i64 * h as i64 <= 1024;
    if can_mask {
        if let Some(rect) = fat_rect(path, clip) {
            blit_fat_anti_rect(target, rect);
            return;
        }
        let mut kept = KEPT.take();
        let mut mask = core::mem::take(&mut kept.coverage);
        mask.clear();
        mask.resize((w * h + 2) as usize, 0);
        let mut b = MaskBlitter { target, mask, left: ir.0, top: ir.1, width: w, height: h };
        fill(path, clip, &mut b, ir, convex, &mut kept);
        kept.coverage = b.finish();
        kept.keep();
    } else {
        let left = clipped.0;
        let width = clipped.2 - clipped.0;
        let top = clipped.1;
        let mut kept = KEPT.take();
        let mut row = core::mem::take(&mut kept.coverage);
        row.clear();
        row.resize(width as usize, 0);
        let mut b = RunBlitter { target, row, dirty: (usize::MAX, 0), left, width, top, cur_y: top - 1, safe: !convex };
        fill(path, clip, &mut b, ir, convex, &mut kept);
        kept.coverage = b.finish();
        kept.keep();
    }
}

/// Most edges, and most bytes of a blitter's row or mask, a thread keeps storage for between
/// fills.
const KEPT_EDGES: usize = 4096;
const KEPT_COVERAGE: usize = 16 << 10;

/// The storage of the last fill on this thread, all of it empty. A stroke's outline is hundreds
/// of edges and a fill made a dozen lists for them and their pieces: without it every fill
/// grows, copies and frees them again.
struct Kept {
    /// The path's edges as built, and the sorted list the walkers go through.
    built: Vec<Edge>,
    listed: Vec<Edge>,
    /// The built edges' sort keys, each with its edge's place in `built`.
    order: Vec<u128>,
    /// One conic's quads, and what the clipper made of one segment.
    quads: Vec<Pt>,
    clipped: Vec<Clipped>,
    /// The blitter's row or mask.
    coverage: Vec<u8>,
}

impl Kept {
    const fn new() -> Self {
        Kept { built: Vec::new(), listed: Vec::new(), order: Vec::new(), quads: Vec::new(), clipped: Vec::new(), coverage: Vec::new() }
    }

    /// Back to the thread for its next fill, unless this fill was a large one.
    fn keep(mut self) {
        self.built.clear();
        self.listed.clear();
        self.order.clear();
        self.quads.clear();
        self.clipped.clear();
        self.coverage.clear();
        if self.built.capacity() <= KEPT_EDGES && self.listed.capacity() <= KEPT_EDGES + 2 && self.order.capacity() <= KEPT_EDGES && self.coverage.capacity() <= KEPT_COVERAGE {
            KEPT.set(self);
        }
    }
}

impl Default for Kept {
    fn default() -> Self {
        Kept::new()
    }
}

thread_local! {
    static KEPT: std::cell::Cell<Kept> = const { std::cell::Cell::new(Kept::new()) };
}

/// `SkScan::AAAFillPath`'s walk of `path`'s edges into `b`, with the storage in `kept`.
#[allow(clippy::too_many_arguments)]
fn fill(path: &SkPath, clip: (i32, i32, i32, i32), b: &mut impl Blitter, ir: (i32, i32, i32, i32), convex: bool, kept: &mut Kept) {
    let contained = clip.0 <= ir.0 && clip.1 <= ir.1 && clip.2 >= ir.2 && clip.3 >= ir.3;
    let built = core::mem::take(&mut kept.built);
    let edges = if contained {
        Builder::build(path, convex, built, &mut kept.quads)
    } else {
        Builder::build_clipped(path, convex, (clip.0 as f32, clip.1 as f32, clip.2 as f32, clip.3 as f32), built, &mut kept.quads, &mut kept.clipped)
    };
    let mut list = List { e: core::mem::take(&mut kept.listed) };
    walk(path, clip, b, ir, convex, contained, &edges, &mut kept.order, &mut list);
    kept.built = edges;
    kept.listed = list.e;
}

/// Adds `edges` to `list` by upper y, then x, then slope, equal edges in path order: the place
/// in the path is the last part of the key, so no two keys are equal. An edge is large and a
/// stroke's outline has hundreds: the keys are sorted (in `order`, storage for them) and each
/// edge copied once.
fn sort_into(edges: &[Edge], order: &mut Vec<u128>, list: &mut List) {
    order.clear();
    order.extend(edges.iter().enumerate().map(|(i, e)| sort_key(e.upper_y, e.x, e.dx, i as u32)));
    order.sort_unstable();
    list.e.extend(order.iter().map(|key| edges[*key as u32 as usize]));
}

/// `(upper_y, x, dx, place)` as one number that orders the same: signed values with the sign bit
/// flipped compare as unsigned ones.
#[inline]
fn sort_key(upper_y: Fixed, x: Fixed, dx: Fixed, place: u32) -> u128 {
    let biased = |v: Fixed| (v as u32 ^ 0x8000_0000) as u128;
    biased(upper_y) << 96 | biased(x) << 64 | biased(dx) << 32 | place as u128
}

/// Sorts `edges` into `list` (empty) and walks them. `order` is storage for the sort.
#[allow(clippy::too_many_arguments)]
fn walk<B: Blitter>(path: &SkPath, clip: (i32, i32, i32, i32), b: &mut B, ir: (i32, i32, i32, i32), convex: bool, contained: bool, edges: &[Edge], order: &mut Vec<u128>, list: &mut List) {
    let count = edges.len();
    if count == 0 {
        return;
    }
    list.e.reserve(count + 2);
    list.e.push(Edge::default());
    list.e.push(Edge::default());
    sort_into(edges, order, list);
    let n = list.e.len();
    for i in 2..n {
        list.e[i].prev = if i == 2 { HEAD } else { i - 1 };
        list.e[i].next = if i + 1 == n { TAIL } else { i + 1 };
    }
    {
        let h = &mut list.e[HEAD];
        h.prev = NONE;
        h.next = 2;
        h.upper_y = MIN_S32;
        h.lower_y = MIN_S32;
        h.x = MIN_S32;
        h.dx = 0;
        h.dy = MAX_S32;
        h.upper_x = MIN_S32;
    }
    {
        let t = &mut list.e[TAIL];
        t.prev = n - 1;
        t.next = NONE;
        t.upper_y = MAX_S32;
        t.lower_y = MAX_S32;
        t.x = MAX_S32;
        t.dx = 0;
        t.dy = MAX_S32;
        t.upper_x = MAX_S32;
    }
    let (mut start_y, mut stop_y) = (ir.1, ir.3);
    if !contained {
        start_y = start_y.max(clip.1);
        stop_y = stop_y.min(clip.3);
    }
    let mut left_bound = int_to_fixed(clip.0);
    let mut right_bound = int_to_fixed(clip.2);
    if B::MASK {
        left_bound = left_bound.max(int_to_fixed(ir.0));
        right_bound = right_bound.min(int_to_fixed(ir.2));
    }
    if convex && count >= 2 {
        walk_convex_edges(list, b, start_y, stop_y, left_bound, right_bound);
    } else {
        let skip_intersect = path.pts.len() > ((stop_y - start_y) * 2) as usize;
        walk_edges(list, path.fill, b, start_y, stop_y, left_bound, right_bound, skip_intersect);
    }
}

/// `try_blit_fat_anti_rect`: a rect path at least 3 px wide (after the clip).
fn fat_rect(path: &SkPath, clip: (i32, i32, i32, i32)) -> Option<(f32, f32, f32, f32)> {
    let (r, _, _) = path.is_rect()?;
    let (l, t, rr, b) = (r.0.max(clip.0 as f32), r.1.max(clip.1 as f32), r.2.min(clip.2 as f32), r.3.min(clip.3 as f32));
    if !(l < rr && t < b) {
        return None;
    }
    if (rr.ceil() as i32) - (l.floor() as i32) < 3 {
        return None;
    }
    Some((l, t, rr, b))
}

fn scalar_to_alpha(a: f32) -> u8 {
    let alpha = (a * 255.0) as u8;
    if alpha > 247 { 255 } else if alpha < 8 { 0 } else { alpha }
}

/// `SkBlitter::blitFatAntiRect`.
fn blit_fat_anti_rect(t: &mut Target, (l, top, r, b): (f32, f32, f32, f32)) {
    let bl = l.floor() as i32;
    let bt = top.floor() as i32;
    let br = r.ceil() as i32;
    let bb = b.ceil() as i32;
    let bw = br - bl;
    let bh = bb - bt;
    if bh == 0 {
        return;
    }
    let partial_l = (bl + 1) as f32 - l;
    let partial_r = r - (br - 1) as f32;
    let mut partial_t = (bt + 1) as f32 - top;
    let partial_b = b - (bb - 1) as f32;
    if bh == 1 {
        partial_t = b - top;
    }
    let row = |t: &mut Target, y: i32, p: f32| {
        t.blend(bl, y, scalar_to_alpha(partial_l * p));
        let mid = scalar_to_alpha(p);
        for x in bl + 1..br - 1 {
            t.blend(x, y, mid);
        }
        t.blend(br - 1, y, scalar_to_alpha(partial_r * p));
    };
    row(t, bt, partial_t);
    if bh > 2 {
        t.blit_anti_rect(bl, bt + 1, bw - 2, bh - 2, scalar_to_alpha(partial_l), scalar_to_alpha(partial_r));
    }
    if bh > 1 {
        row(t, bb - 1, partial_b);
    }
}


/// Grows a row's touched range `(lo, hi)` (empty when lo >= hi) to cover `a..b`.
#[inline]
fn widen(dirty: &mut (usize, usize), a: usize, b: usize) {
    dirty.0 = dirty.0.min(a);
    dirty.1 = dirty.1.max(b);
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The byte forms of the two sums are Skia's, for every pair of alphas.
    #[test]
    fn alpha_sums_in_bytes_are_skias() {
        for a in 0..=255u8 {
            for d in 0..=255u8 {
                let sum = a as i32 + d as i32;
                let (mut caught, mut safe) = (a, a);
                add_alpha(&mut caught, d);
                safely_add_alpha(&mut safe, d);
                // CatchOverflow, SkTMin(0xFF, a + d)
                assert_eq!(caught, (sum - (sum >> 8)) as u8, "{a} + {d}");
                assert_eq!(safe, sum.min(255) as u8, "{a} + {d}");
            }
        }
    }

    /// A canvas 23 x 7 at (-5, 3) with a clip inside it, some of it covered already.
    struct Canvas {
        data: Vec<u8>,
        touched: Vec<(u32, u32)>,
    }

    const WIDTH: i32 = 23;
    const HEIGHT: i32 = 7;
    const ORIGIN: (i32, i32) = (-5, 3);
    const CLIP: (i32, i32, i32, i32) = (-3, 4, 15, 9);

    impl Canvas {
        fn new(seed: &mut u32) -> Self {
            let data = (0..WIDTH * HEIGHT).map(|_| if next(seed) % 3 == 0 { next(seed) as u8 } else { 0 }).collect();
            Canvas { data, touched: vec![(u32::MAX, 0); HEIGHT as usize] }
        }

        fn target(&mut self) -> Target<'_> {
            Target { data: &mut self.data, width: WIDTH, origin: ORIGIN, clip: CLIP, touched: Some(&mut self.touched) }
        }
    }

    fn next(seed: &mut u32) -> u32 {
        *seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        *seed >> 8
    }

    /// The row forms write what a pixel at a time writes: the same coverage, the same columns
    /// reported as written, in rows and columns on both sides of the clip.
    #[test]
    fn a_row_blends_as_its_pixels_do() {
        let mut seed = 7u32;
        for round in 0..4000 {
            let mut by_row = Canvas::new(&mut seed);
            let mut by_pixel = Canvas { data: by_row.data.clone(), touched: by_row.touched.clone() };
            let x = ORIGIN.0 - 4 + (next(&mut seed) % 30) as i32;
            let y = ORIGIN.1 - 2 + (next(&mut seed) % 11) as i32;
            let len = (next(&mut seed) % 40) as usize;
            // Zeros, alphas near both ends (which a run takes as nothing or everything), the rest.
            let alphas: Vec<u8> = (0..len)
                .map(|_| match next(&mut seed) % 5 {
                    0 => 0,
                    1 => (next(&mut seed) % 9) as u8,
                    2 => 246 + (next(&mut seed) % 10) as u8,
                    _ => next(&mut seed) as u8,
                })
                .collect();
            match round % 3 {
                0 => {
                    by_row.target().blend_h(x, y, &alphas);
                    for (i, a) in alphas.iter().enumerate() {
                        by_pixel.target().blend(x + i as i32, y, *a);
                    }
                }
                1 => {
                    let mut run = alphas.clone();
                    by_row.target().blend_run(x, y, &mut run);
                    assert!(run.iter().all(|a| *a == 0), "a run is zero once it is blended");
                    for (i, a) in alphas.iter().enumerate() {
                        let a = if *a > 247 { 255 } else if *a < 8 { 0 } else { *a };
                        by_pixel.target().blend(x + i as i32, y, a);
                    }
                }
                _ => {
                    let w = len as i32 - 3;
                    by_row.target().blit_h(x, y, w);
                    for i in 0..w.max(0) {
                        by_pixel.target().blend(x + i, y, 255);
                    }
                }
            }
            assert_eq!(by_row.data, by_pixel.data, "round {round}: x {x} y {y} alphas {alphas:?}");
            assert_eq!(by_row.touched, by_pixel.touched, "round {round}: x {x} y {y} alphas {alphas:?}");
        }
    }

    /// Edges are walked by upper y, x and slope, and equal ones in the order the path gave.
    #[test]
    fn equal_edges_keep_the_paths_order() {
        // Many edges, few values: most have an equal, and a sort that is free to reorder
        // equals does so at this size.
        let mut seed = 11u32;
        let mut value = || (next(&mut seed) % 5) as Fixed - 2;
        let edges: Vec<Edge> = (0..500).map(|_| Edge { upper_y: value(), x: value(), dx: value(), ..Edge::default() }).collect();
        // `lower_y` tells the edges apart here; it is no part of the order.
        let edges: Vec<Edge> = edges.iter().enumerate().map(|(i, e)| Edge { lower_y: i as Fixed, ..*e }).collect();
        let mut expected = edges.clone();
        expected.sort_by_key(|e| (e.upper_y, e.x, e.dx));
        let mut order = Vec::new();
        let mut list = List { e: Vec::new() };
        sort_into(&edges, &mut order, &mut list);
        let places = |edges: &[Edge]| edges.iter().map(|e| e.lower_y).collect::<Vec<_>>();
        assert_eq!(places(&list.e), places(&expected));
    }

    /// The sort key orders as the tuple, signs and extremes included.
    #[test]
    fn sort_keys_order_as_their_parts() {
        let values = [Fixed::MIN, Fixed::MIN + 1, -65536, -1, 0, 1, 65536, Fixed::MAX - 1, Fixed::MAX];
        let mut keys = Vec::new();
        for &y in &values {
            for &x in &values {
                for &dx in &values {
                    for place in [0, 1, u32::MAX] {
                        keys.push(((y, x, dx, place), sort_key(y, x, dx, place)));
                    }
                }
            }
        }
        for a in &keys {
            for b in &keys {
                assert_eq!(a.0.cmp(&b.0), a.1.cmp(&b.1), "{:?} {:?}", a.0, b.0);
            }
        }
    }

    /// The run blitter's row blends as it did one pixel at a time: alphas below 8 add
    /// nothing, above 247 everything, over clear and over covered pixels, through the clip.
    #[test]
    fn run_rows_blend_as_one_pixel_at_a_time() {
        let mut seed = 7u32;
        for len in [1usize, 7, 8, 9, 15, 16, 17, 40, 63] {
            for x in [-3i32, 0, 5] {
                for density in [1u32, 2, 4] {
                    let alphas: Vec<u8> = (0..len).map(|_| if next(&mut seed) % density == 0 { next(&mut seed) as u8 } else { 0 }).collect();
                    let width = 48;
                    let before: Vec<u8> = (0..width).map(|_| if next(&mut seed) % 3 == 0 { next(&mut seed) as u8 } else { 0 }).collect();
                    let mut data = before.clone();
                    let mut touched = vec![(u32::MAX, 0u32); 1];
                    let mut target = Target { data: &mut data, width: width as i32, origin: (0, 0), clip: (0, 0, 40, 1), touched: Some(&mut touched) };
                    let mut row = alphas.clone();
                    target.blend_run(x, 0, &mut row);
                    assert!(row.iter().all(|a| *a == 0));
                    let mut expected = before.clone();
                    let mut range = (u32::MAX, 0u32);
                    for (i, a) in alphas.iter().enumerate() {
                        let col = x + i as i32;
                        if !(0..40).contains(&col) || *a < 8 {
                            continue;
                        }
                        let a = if *a > 247 { 255 } else { *a } as u32;
                        let v = expected[col as usize] as u32;
                        expected[col as usize] = (a + v - (a * v + 127) / 255) as u8;
                        range = (range.0.min(col as u32), range.1.max(col as u32 + 1));
                    }
                    assert_eq!(data, expected, "len {len} x {x}");
                    assert_eq!(touched[0], range, "len {len} x {x}");
                }
            }
        }
    }

    /// Over clear pixels eight alphas are stored at once: the ones below 8 drop, the ones above
    /// 247 become 255, and the rest stay as they are.
    #[test]
    fn run_rows_store_eight_alphas_over_clear_pixels() {
        let mut seed = 3u32;
        for _ in 0..200 {
            let alphas: Vec<u8> = (0..24)
                .map(|_| match next(&mut seed) % 4 {
                    0 => (next(&mut seed) % 8) as u8,
                    1 => 248 + (next(&mut seed) % 8) as u8,
                    2 => 0,
                    _ => next(&mut seed) as u8,
                })
                .collect();
            let mut data = vec![0u8; 24];
            let mut target = Target { data: &mut data, width: 24, origin: (0, 0), clip: (0, 0, 24, 1), touched: None };
            target.blend_run(0, 0, &mut alphas.clone());
            let expected: Vec<u8> = alphas.iter().map(|&a| if a < 8 { 0 } else if a > 247 { 255 } else { a }).collect();
            assert_eq!(data, expected, "{alphas:?}");
        }
    }
}
