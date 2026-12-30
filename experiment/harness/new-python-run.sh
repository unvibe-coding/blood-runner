#!/bin/bash
# new-python-run.sh FOLDER     a fresh folder for the Python comparison, same spec and tests
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; dir="$1"; mkdir -p "$dir/.run"; cp "$here"/../python/{bridge.py,test-python.mjs,drip.py,test.sh} "$dir/"; cp "$here"/../starter/{SPEC.md,test.mjs} "$dir/"
echo 0 > "$dir/.run/builds"; : > "$dir/.run/log.tsv"; date +%s > "$dir/.run/start"; shasum -a 256 "$dir/SPEC.md" "$dir/test.mjs"
