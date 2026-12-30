#!/bin/bash
# new-native-run.sh FOLDER c|rust     a fresh folder for the C or Rust comparison, same spec and tests
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; dir="$1"; mkdir -p "$dir/.run"; cp "$here/../native/$2"/* "$here/../native/test-native.mjs" "$dir/"; cp "$here"/../starter/{SPEC.md,test.mjs} "$dir/"
echo 0 > "$dir/.run/builds"; : > "$dir/.run/log.tsv"; date +%s > "$dir/.run/start"; shasum -a 256 "$dir/SPEC.md" "$dir/test.mjs"
