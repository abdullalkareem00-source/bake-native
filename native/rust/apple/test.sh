#!/bin/sh
# Builds the bake-text static library and runs the CoreText backend tests.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
target=${CARGO_TARGET_DIR:-"$here/../target"}
cargo build --manifest-path "$here/../Cargo.toml" -p bake-text --example bake_text_apple
lib_dir=$(cd "$target/debug/examples" && pwd)
archive="$lib_dir/libbake_text_apple.a"
# SwiftPM does not track the Rust archive as a build input. Include its content hash in
# the library search path so a Rust-only change relinks the CoreText tests.
digest=$(shasum -a 256 "$archive")
BAKE_TEXT_LIB_DIR="$lib_dir/.bake-text-link/${digest%% *}"
mkdir -p "$BAKE_TEXT_LIB_DIR"
ln -sf "$archive" "$BAKE_TEXT_LIB_DIR/libbake_text_apple.a"
export BAKE_TEXT_LIB_DIR
cd "$here"
swift test -Xlinker "-L$BAKE_TEXT_LIB_DIR" "$@"
