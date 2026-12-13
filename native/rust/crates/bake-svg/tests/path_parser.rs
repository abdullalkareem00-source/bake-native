mod support;

use bake_svg::{Path, PathCommand, PathParseError, Point, Rect, parse_path, parse_path_partial};
use support::{approx, approx_point, contains, skia_path};

fn bbox(d: &str) -> Rect {
    parse_path(d).unwrap().bounding_box_of_path().unwrap()
}

fn approx_rect(a: Rect, b: Rect, tolerance: f64) -> bool {
    approx(a.min_x(), b.min_x(), tolerance)
        && approx(a.min_y(), b.min_y(), tolerance)
        && approx(a.width, b.width, tolerance)
        && approx(a.height, b.height, tolerance)
}

#[derive(Default)]
struct Counts {
    moves: usize,
    line: usize,
    quad: usize,
    cubic: usize,
    close: usize,
}

fn element_count(path: &Path) -> Counts {
    let mut c = Counts::default();
    for command in path.commands() {
        match command {
            PathCommand::MoveTo(_) => c.moves += 1,
            PathCommand::LineTo(_) => c.line += 1,
            PathCommand::QuadTo { .. } => c.quad += 1,
            PathCommand::CubicTo { .. } => c.cubic += 1,
            PathCommand::ConicTo { .. } => unreachable!("parse_path makes cubic arcs"),
            PathCommand::Close => c.close += 1,
        }
    }
    c
}

#[test]
fn simple_line() {
    assert!(bbox("M0 0L10 20") == Rect::new(0.0, 0.0, 10.0, 20.0));
}

#[test]
fn compact_numbers() {
    // "1.5.5" = 1.5, .5 ; "-1-2" = -1, -2  -> points (1.5,.5) then (0.5,-1.5)
    let p = parse_path("M1.5.5l-1-2").unwrap();
    assert!(approx_rect(
        p.bounding_box_of_path().unwrap(),
        Rect::new(0.5, -1.5, 1.0, 2.0),
        0.01
    ));
    assert!(approx_point(p.current_point(), Point::new(0.5, -1.5), 1e-6));
    // Leading dots and signs with no separators at all.
    assert!(approx_rect(
        bbox("M.5.5L-.5-.5"),
        Rect::new(-0.5, -0.5, 1.0, 1.0),
        0.01
    ));
}

#[test]
fn exponents() {
    // 1e1 = 10, 2E-1 = 0.2, -1e+1 = -10, 5e0 = 5
    let p = parse_path("M1e1 2E-1L-1e+1,5e0").unwrap();
    assert!(approx_rect(
        p.bounding_box_of_path().unwrap(),
        Rect::new(-10.0, 0.2, 20.0, 4.8),
        0.01
    ));
    // Exponent directly followed by another number: "1e2-3" = 100, -3
    assert!(approx_point(
        parse_path("M1e2-3").unwrap().current_point(),
        Point::new(100.0, -3.0),
        1e-6
    ));
}

#[test]
fn implicit_lineto_after_moveto() {
    let abs = parse_path("M0 0 10 0 10 10").unwrap();
    let c = element_count(&abs);
    assert!(c.moves == 1 && c.line == 2);
    assert!(abs.bounding_box_of_path().unwrap() == Rect::new(0.0, 0.0, 10.0, 10.0));

    // Relative moveto repeats as relative lineto.
    let rel = parse_path("m1 1 2 2 3 0").unwrap();
    assert!(element_count(&rel).line == 2);
    assert!(approx_point(
        rel.current_point(),
        Point::new(6.0, 3.0),
        1e-6
    ));
}

#[test]
fn implicit_repeat_of_other_commands() {
    let p = parse_path("M0 0 L1 1 2 0 3 1 h1 1 v1 1").unwrap();
    let c = element_count(&p);
    assert!(c.line == 7);
    assert!(approx_point(p.current_point(), Point::new(5.0, 3.0), 1e-6));
    let q = parse_path("M0 0c1 1 2 1 3 0 1-1 2-1 3 0").unwrap();
    assert!(element_count(&q).cubic == 2);
    assert!(approx_point(q.current_point(), Point::new(6.0, 0.0), 1e-6));
}

#[test]
fn relative_commands_and_close() {
    let p = parse_path("m10 10 h5 v5 h-5 z").unwrap();
    assert!(p.bounding_box_of_path().unwrap() == Rect::new(10.0, 10.0, 5.0, 5.0));
    let c = element_count(&p);
    assert!(c.moves == 1 && c.line == 3 && c.close == 1);
    // Absolute H/V
    assert!(bbox("M1 2H7V9") == Rect::new(1.0, 2.0, 6.0, 7.0));
}

#[test]
fn close_resets_current_point_to_subpath_start() {
    // After z the current point is (10,10), so l0 5 goes to (10,15), not (15,15).
    let p = parse_path("M10 10 l5 0 l0 2 z l0 5").unwrap();
    assert!(approx_point(
        p.current_point(),
        Point::new(10.0, 15.0),
        1e-6
    ));
    assert!(p.bounding_box_of_path().unwrap() == Rect::new(10.0, 10.0, 5.0, 5.0));
    // Relative moveto after z is relative to the subpath start.
    let q = parse_path("M10 10 l5 0 z m1 1").unwrap();
    assert!(approx_point(
        q.current_point(),
        Point::new(11.0, 11.0),
        1e-6
    ));
}

#[test]
fn smooth_cubic_reflects_previous_control_point() {
    // First curve bulges down to y=7.5; S reflects (10,10) about (10,0) -> (10,-10), bulging up to -7.5.
    let p = parse_path("M0 0 C0 10 10 10 10 0 S20 -10 20 0").unwrap();
    assert!(approx_rect(
        p.bounding_box_of_path().unwrap(),
        Rect::new(0.0, -7.5, 20.0, 15.0),
        0.01
    ));
    // Relative s
    let q = parse_path("M0 0 c0 10 10 10 10 0 s10 -10 10 0").unwrap();
    assert!(approx_rect(
        q.bounding_box_of_path().unwrap(),
        Rect::new(0.0, -7.5, 20.0, 15.0),
        0.01
    ));
}

#[test]
fn smooth_cubic_without_previous_curve_uses_current_point() {
    // S after L: first control = current point (0,0); (0,0)->(10,0) with c2 (10,10): max y = 4.44
    let p = parse_path("M0 0 L0 0 S10 10 10 0").unwrap();
    let b = p.bounding_box_of_path().unwrap();
    assert!(approx(b.max_y(), 40.0 / 9.0, 0.01));
}

#[test]
fn smooth_quadratic() {
    // Q control (5,10) -> peak y=5; T reflects to (15,-10) -> trough y=-5
    let p = parse_path("M0 0 Q5 10 10 0 T20 0").unwrap();
    assert!(approx_rect(
        p.bounding_box_of_path().unwrap(),
        Rect::new(0.0, -5.0, 20.0, 10.0),
        0.01
    ));
    // Chained relative t: t10 0 again reflects (15,-10) about (20,0) -> (25,10)
    let q = parse_path("M0 0 q5 10 10 0 t10 0 t10 0").unwrap();
    assert!(approx_rect(
        q.bounding_box_of_path().unwrap(),
        Rect::new(0.0, -5.0, 30.0, 10.0),
        0.01
    ));
    // T without preceding Q: control = current point -> straight line
    assert!(approx_rect(
        bbox("M0 0 T10 0"),
        Rect::new(0.0, 0.0, 10.0, 0.0),
        0.01
    ));
}

#[test]
fn arc_sweep_flag() {
    // Semicircle radius 5 from (0,0) to (10,0). sweep=1 (positive angle, clockwise on y-down screens)
    // goes over the top (negative y).
    assert!(approx_rect(
        bbox("M0 0 A5 5 0 0 1 10 0"),
        Rect::new(0.0, -5.0, 10.0, 5.0),
        0.02
    ));
    assert!(approx_rect(
        bbox("M0 0 A5 5 0 0 0 10 0"),
        Rect::new(0.0, 0.0, 10.0, 5.0),
        0.02
    ));
}

#[test]
fn arc_large_arc_flag() {
    // r=10, chord 10: small arc sagitta = 10 - sqrt(75) = 1.34, large arc = 10 + sqrt(75) = 18.66
    let small = bbox("M0 0 A10 10 0 0 0 10 0");
    let large = bbox("M0 0 A10 10 0 1 0 10 0");
    assert!(approx(small.height, 10.0 - 75.0_f64.sqrt(), 0.02));
    assert!(approx(large.height, 10.0 + 75.0_f64.sqrt(), 0.02));
    assert!(approx(large.width, 20.0, 0.02));
    // Large arc is split into multiple <= 90° cubic segments.
    assert!(element_count(&parse_path("M0 0 A10 10 0 1 0 10 0").unwrap()).cubic >= 3);
}

#[test]
fn compact_arc_flags() {
    // Flags are single characters: "0010" = large 0, sweep 0, x 10.
    let compact = bbox("M0 0a5 5 0 0010 0");
    assert!(approx_rect(compact, Rect::new(0.0, 0.0, 10.0, 5.0), 0.02));
    let compact2 = bbox("M0 0a5,5,0,1,1,10,0");
    assert!(approx_rect(compact2, Rect::new(0.0, -5.0, 10.0, 5.0), 0.02));
    let compact3 = bbox("M0 0a5 5 0 1110 0");
    assert!(approx_rect(compact3, Rect::new(0.0, -5.0, 10.0, 5.0), 0.02));
}

#[test]
fn arc_radii_scaled_up_when_too_small() {
    assert!(approx_rect(
        bbox("M0 0 A1 1 0 0 1 10 0"),
        Rect::new(0.0, -5.0, 10.0, 5.0),
        0.02
    ));
}

#[test]
fn arc_degenerate_cases() {
    // Zero radius -> straight line
    let line = parse_path("M0 0 A0 5 0 0 1 10 0").unwrap();
    assert!(element_count(&line).line == 1 && element_count(&line).cubic == 0);
    // Endpoint equals current point -> omitted
    let none = parse_path("M3 3 A5 5 0 0 1 3 3").unwrap();
    assert!(element_count(&none).cubic == 0);
}

#[test]
fn full_circle_from_two_arcs() {
    let p = parse_path("M0 0 A5 5 0 1 1 10 0 A5 5 0 1 1 0 0Z").unwrap();
    assert!(approx_rect(
        p.bounding_box_of_path().unwrap(),
        Rect::new(0.0, -5.0, 10.0, 10.0),
        0.02
    ));
    assert!(contains(&skia_path(&p).unwrap(), Point::new(5.0, 0.0)));
    assert!(!contains(&skia_path(&p).unwrap(), Point::new(9.5, 4.5)));
}

#[test]
fn rotated_elliptical_arc() {
    // Ellipse rx=10 ry=5 rotated 90°: major axis vertical; endpoints (0,0) and (0,20) -> center (0,10).
    let p = parse_path("M0 0 A10 5 90 1 1 0 20 A10 5 90 1 1 0 0").unwrap();
    assert!(approx_rect(
        p.bounding_box_of_path().unwrap(),
        Rect::new(-5.0, 0.0, 10.0, 20.0),
        0.02
    ));
}

#[test]
fn errors() {
    assert_eq!(parse_path("L10 10"), Err(PathParseError::MissingMoveTo));
    assert!(parse_path("M0 0 L10").is_err());
    assert!(parse_path("M0 0 X 10").is_err());
    assert!(parse_path("M0 0 A5 5 0 2 0 10 0").is_err());
    assert!(parse_path("").unwrap().is_empty());
    assert!(parse_path("  \n ").unwrap().is_empty());
    // Partial parse renders up to the error.
    let partial = parse_path_partial("M0 0 L10 0 L10 10 L5");
    assert!(partial.bounding_box_of_path().unwrap() == Rect::new(0.0, 0.0, 10.0, 10.0));
}

#[test]
fn octane_logo_paths_parse() {
    let logo = support::make_logo();
    let a = parse_path(logo.children[0].attribute("d").unwrap()).unwrap();
    let b = parse_path(logo.children[1].attribute("d").unwrap()).unwrap();
    let union = a
        .bounding_box_of_path()
        .unwrap()
        .union(b.bounding_box_of_path().unwrap());
    // The tight (curve-extrema) bounds of the artwork; the mark sits inside the 84x108 viewBox,
    // touching the left, top and bottom edges. (Control points extend to x = -3.3, so `boundingBox`
    // would be wider — we deliberately use `boundingBoxOfPath`.)
    assert!(
        (union.min_x()).abs() <= 1.0
            && (union.min_y()).abs() <= 1.0
            && (union.max_y() - 108.0).abs() <= 1.0
    );
    assert!((union.max_x() - 81.0).abs() <= 1.0); // measured tight width is 81, not 84
    assert!(Rect::new(-1.0, -1.0, 86.0, 110.0).union(union) == Rect::new(-1.0, -1.0, 86.0, 110.0));
    assert!(
        b.bounding_box_of_path().unwrap().min_x() > 15.0
            && b.bounding_box_of_path().unwrap().max_y() < 92.0
    );
    assert!(element_count(&a).close == 1 && element_count(&b).close == 1);
}

#[test]
fn consecutive_moves_and_closes_match_core_graphics() {
    let path = parse_path("M100 100 M1 2 L4 5 Z Z M0 0").unwrap();
    assert_eq!(
        path.commands(),
        &[
            PathCommand::MoveTo(Point::new(1.0, 2.0)),
            PathCommand::LineTo(Point::new(4.0, 5.0)),
            PathCommand::Close,
            PathCommand::MoveTo(Point::ZERO),
        ],
    );
    assert_eq!(
        path.bounding_box_of_path(),
        Some(Rect::new(0.0, 0.0, 4.0, 5.0))
    );
    assert_eq!(parse_path("").unwrap().bounding_box_of_path(), None);
}
