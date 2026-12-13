# Vendored taffy 0.16.1 (BakeNative)

Pristine copy of the crates.io package `taffy 0.16.1`
(https://github.com/DioxusLabs/taffy),
plus its MIT `LICENSE`. It is wired in through `[patch.crates-io]` in
`native/rust/Cargo.toml`, and `bake-core` pins `taffy = "=0.16.1"`, so the version must stay 0.16.1.

Local patches are listed in [`BAKE-PATCHES.md`](BAKE-PATCHES.md). Each one is a separate commit on
top of the pristine import, so `git log -p -- native/rust/vendor/taffy` is the upstream diff.
Drop this directory (and the `[patch.crates-io]` entry) once a taffy release contains the fixes.

Plan for the upstream fixes, patch by patch (numbers as in `BAKE-PATCHES.md`):
- Patch 6 (one cache entry for min- and max-content available heights): drop it entirely when a
  taffy release contains upstream #1407 (same change).
- Patch 1 (fit-content width of a single-line row flex container): drop it when a release contains
  upstream #1298. The fit-content width is what multiplies the size requests in deep trees, so if
  #1298 is released before #1407, keep patch 6 until #1407 is released too.
- Patches 2, 3 and 4 are BakeNative hooks; this plan does not cover them or patches 5, 7 and 8.
