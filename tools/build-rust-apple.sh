#!/bin/sh
# Builds the Rust core (crate bake-abi, staticlib, with Hermes: the C ABI bake_* + bake_text_* +
# the Hermes bridge bakenative_hermes) for the Apple slices and packs it as
# native/rust/artifacts/BakeNativeRust.xcframework, the binary target BakeNativeKit links (Package.swift).
#
#   tools/build-rust-apple.sh                 ios device + ios simulator + macOS
#   BAKE_RUST_SLICES="ios-sim" tools/build-rust-apple.sh    just the simulator (faster iteration)
#   BAKE_RUST_FEATURES=... tools/build-rust-apple.sh        optional extra bake-abi Cargo features
#
# Only the static library goes into the xcframework: the C declarations come from the header-only
# SwiftPM target CBakeNativeRust (native/rust/apple/Sources/CBakeNativeRust), so no Rust/C symbol
# appears in BakeNativeKit's public interface (as with Hermes).
# Toolchain: rustup targets aarch64-apple-ios, aarch64-apple-ios-sim, aarch64-apple-darwin.
# Hermes: native/hermes/artifacts (pnpm hermes) or BAKE_HERMES_ARTIFACTS.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/.." && pwd)
rust="$repo/native/rust"
: "${CARGO_TARGET_DIR:=$rust/target}"
: "${BAKE_HERMES_ARTIFACTS:=$repo/native/hermes/artifacts}"
: "${BAKE_RUST_SLICES:=ios ios-sim macos}"
: "${BAKE_RUST_PROFILE:=release}"
: "${BAKE_RUST_FEATURES:=}"
export CARGO_TARGET_DIR BAKE_HERMES_ARTIFACTS
out="$rust/artifacts/BakeNativeRust.xcframework"

set --
for slice in $BAKE_RUST_SLICES; do
  case "$slice" in
    ios) target=aarch64-apple-ios ;;
    ios-sim) target=aarch64-apple-ios-sim ;;
    macos) target=aarch64-apple-darwin ;;
    *) echo "unknown slice $slice" >&2; exit 2 ;;
  esac
  # `cargo rustc --crate-type staticlib`: bake-abi is also an rlib (Rust tests and tools link
  # it), and rustc skips LTO when one build emits an rlib too. Built alone, the static library
  # is one fat-LTO object (the release profile's lto = "fat"): every crate and std are
  # optimized and dead-stripped together.
  (cd "$rust" && cargo rustc -q --lib --profile "$BAKE_RUST_PROFILE" -p bake-abi --features "hermes${BAKE_RUST_FEATURES:+,$BAKE_RUST_FEATURES}" --target "$target" \
    --crate-type staticlib)
  dir="$CARGO_TARGET_DIR/$target/$BAKE_RUST_PROFILE"
  # One library name per slice (xcodebuild wants the same file name in every slice).
  set -- "$@" -library "$dir/libbake_abi.a"
done
# A greenfield build and pnpm check can build the same checkout concurrently.
# Finish each framework in isolation and serialize the short replacement step.
mkdir -p "$(dirname "$out")"
work=$(mktemp -d "$rust/artifacts/.apple.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
xcodebuild -create-xcframework "$@" -output "$work/BakeNativeRust.xcframework" >/dev/null
lockf "$out.lock" sh -ec '
  if [ -d "$2" ]; then mv "$2" "$1/previous"; fi
  if ! mv "$1/BakeNativeRust.xcframework" "$2"; then
    if [ -d "$1/previous" ]; then mv "$1/previous" "$2"; fi
    exit 1
  fi
' sh "$work" "$out"
echo "✓ $out ($BAKE_RUST_SLICES${BAKE_RUST_FEATURES:+; features $BAKE_RUST_FEATURES})"
