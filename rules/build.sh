#!/bin/bash
# Compiles the Blood rules into game/drip.wasm and runs all checks on that file.
set -e; cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:/opt/homebrew/opt/lld/bin:$PATH" BLOOD_CC=/opt/homebrew/opt/llvm/bin/clang
blood build drip --target wasm32-unknown-unknown --emit cdylib -o ../game/drip.wasm --db "${TMPDIR:-/tmp}/drip-store"
node test.mjs ../game/drip.wasm
