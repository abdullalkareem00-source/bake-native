#!/usr/bin/env bash
# A GPUI executable already links Rust std and its allocator. Make the SDK's
# Rust symbols private to the archive while keeping its public C ABI intact.
set -euo pipefail
export LC_ALL=C
lib=$(realpath "$1")
llvm=$(realpath "$2")
mkdir "$3"
cd "$3"
symbols() {
  # Use the actual native symbol tables, ignoring any newer LLVM bitcode
  # embedded alongside machine code in rustc's compiler_builtins objects.
  "$llvm/llvm-nm" --no-llvm-bc --defined-only --extern-only --just-symbol-name "$lib" | sort -u
}
symbols > before
case "$lib" in
  *.lib)
    rust='^(__imp_)?(_R|_ZN|__rust|rust_)'
    prefix=bake_fmt_
    "$llvm/llvm-readobj" --file-headers "$lib" > headers
    grep -q '^Format: COFF-x86-64' headers
    ;;
  *.a)
    rust='^_(_R|_ZN|__rust|rust_)'
    prefix=_bake_fmt
    ;;
  *) exit 1 ;;
esac
awk -v re="$rust" -v prefix="$prefix" '$0 ~ re { print $0, prefix $0 }' before > rename
test -s rename
if [[ $lib == *.lib ]]; then
  # Replacing only rustc object members preserves MSVC import records, including
  # duplicate DLL member names. Whole-archive objcopy rejects these records.
  "$llvm/llvm-ar" t "$lib" | grep -E '^[a-zA-Z0-9_.-]+\.rcgu\.o$' > members
  mapfile -t objects < members
  "$llvm/llvm-ar" x "$lib" "${objects[@]}"
  for obj in "${objects[@]}"; do
    "$llvm/llvm-objcopy" --redefine-syms=rename "$obj"
  done
  "$llvm/llvm-ar" rDs "$lib" "${objects[@]}"
else
  "$llvm/llvm-objcopy" --redefine-syms=rename "$lib"
fi
symbols > after
if grep -E "$rust" after; then
  echo "Unisolated Rust symbols in $lib" >&2
  exit 1
fi
grep -E '^_?formatjs_' before > exports.before
grep -E '^_?formatjs_' after > exports.after
diff -u exports.before exports.after
