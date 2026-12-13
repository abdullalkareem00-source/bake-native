// Standalone GPUI desktop runner (`bake_desktop` / `bakenative-app`) for macOS and Windows.
//
// The bundle is `--bundle <app.hbc|app.js>` (or the first plain argument), else the `app.hbc` or
// `app.js` of the build directory in `$BAKE_BUNDLE` (how `bake dev` starts this host).
// `--dev-server <host:port>` (else `$BAKE_DEV_SERVER`) connects to `bake dev`, which then sends
// changed stylesheets, JS patches and new builds to this window instead of restarting it.
// `--launch-report <file.json>` writes when the first screen was shown, once it is.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process;
use std::time::Instant;

use bake_host_gpui::{DesktopAppConfig, run_desktop_window};

/// The bundle of a build directory: its `app.hbc`, else its `app.js`.
fn bundle_in(dir: &Path) -> Option<String> {
    ["app.hbc", "app.js"]
        .iter()
        .map(|name| dir.join(name))
        .find(|p| p.is_file())
        .map(|p| p.to_string_lossy().into_owned())
}

fn main() {
    let started = Instant::now();
    let args: Vec<String> = env::args().collect();
    let mut bundle_path = String::new();
    let mut baked_path: Option<String> = None;
    let mut screen: Option<String> = None;
    let mut screen_params: Option<String> = None;
    let mut title = String::from("BakeNative Desktop");
    let mut width = 1024.0f32;
    let mut height = 768.0f32;
    let mut dev_server = env::var("BAKE_DEV_SERVER").ok().filter(|s| !s.trim().is_empty());
    let mut launch_report: Option<PathBuf> = None;

    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--bundle" if i + 1 < args.len() => {
                bundle_path = args[i + 1].clone();
                i += 2;
            }
            "--baked" if i + 1 < args.len() => {
                baked_path = Some(args[i + 1].clone());
                i += 2;
            }
            "--screen" if i + 1 < args.len() => {
                screen = Some(args[i + 1].clone());
                i += 2;
            }
            "--params" if i + 1 < args.len() => {
                screen_params = Some(args[i + 1].clone());
                i += 2;
            }
            "--title" if i + 1 < args.len() => {
                title = args[i + 1].clone();
                i += 2;
            }
            "--width" if i + 1 < args.len() => {
                width = args[i + 1].parse().unwrap_or(1024.0);
                i += 2;
            }
            "--height" if i + 1 < args.len() => {
                height = args[i + 1].parse().unwrap_or(768.0);
                i += 2;
            }
            "--dev-server" if i + 1 < args.len() => {
                dev_server = Some(args[i + 1].clone());
                i += 2;
            }
            "--launch-report" if i + 1 < args.len() => {
                launch_report = Some(PathBuf::from(&args[i + 1]));
                i += 2;
            }
            other if bundle_path.is_empty() && !other.starts_with("--") => {
                bundle_path = other.to_owned();
                i += 1;
            }
            _ => i += 1,
        }
    }

    if bundle_path.is_empty() {
        if let Some(dir) = env::var_os("BAKE_BUNDLE").filter(|d| !d.is_empty()) {
            bundle_path = bundle_in(Path::new(&dir)).unwrap_or_else(|| {
                eprintln!("no app.hbc or app.js in $BAKE_BUNDLE ({})", Path::new(&dir).display());
                process::exit(1);
            });
        }
    }
    if bundle_path.is_empty() {
        eprintln!("usage: bake_desktop --bundle <app.hbc|app.js> [--baked <frame.baked>] [--screen <name>] [--params <json>] [--title <t>] [--width <w>] [--height <h>] [--dev-server <host:port>] [--launch-report <file.json>]\n       (without --bundle: the app.hbc or app.js in $BAKE_BUNDLE)");
        process::exit(2);
    }

    let bundle_bytes = fs::read(&bundle_path).unwrap_or_else(|e| {
        eprintln!("failed to read bundle {bundle_path}: {e}");
        process::exit(1);
    });
    let baked_bytes = baked_path.as_ref().map(|p| {
        fs::read(p).unwrap_or_else(|e| {
            eprintln!("failed to read baked {p}: {e}");
            process::exit(1);
        })
    });

    let bundle_dir = Path::new(&bundle_path)
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(|p| p.to_path_buf());

    // The window opens with the bundle's first screen committed: the baked frame adopted by JS,
    // or the tree JS mounted. `bake dev` reads this to time a launch.
    let snapshot = baked_bytes.is_some();
    let on_window_ready = launch_report.map(|path| {
        Box::new(move |_: &mut bake_host_gpui::gpui::Window, _: &mut bake_host_gpui::gpui::App, _| {
            let ms = started.elapsed().as_secs_f64() * 1000.0;
            let report = format!(
                r#"{{"first_frame_ms":{ms:.3},"hydrated_ms":{ms:.3},"phase":"hydrated","snapshot":{snapshot}}}"#
            );
            if let Err(e) = fs::write(&path, report) {
                eprintln!("failed to write the launch report {}: {e}", path.display());
            }
        }) as Box<dyn FnOnce(&mut bake_host_gpui::gpui::Window, &mut bake_host_gpui::gpui::App, bake_host_gpui::DesktopHostHandle)>
    });

    if let Err(err) = run_desktop_window(DesktopAppConfig {
        title,
        width,
        height,
        bundle_bytes,
        source_url: bundle_path,
        baked_bytes,
        bundle_dir,
        screen,
        screen_params,
        on_window_ready,
        dev_server,
        ..Default::default()
    }) {
        eprintln!("bake_desktop error: {err}");
        process::exit(1);
    }
}
