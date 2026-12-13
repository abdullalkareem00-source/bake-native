#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
pnpm exec bake package desktop --target mac --viewport 640x480__LINK_BAKENATIVE__
