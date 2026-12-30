#!/bin/bash
# new-run.sh FOLDER without|with     makes a fresh run folder from the frozen starter
set -eu
here="$(cd "$(dirname "$0")" && pwd)"; dir="$1"; mkdir -p "$dir"; cp -R "$here/../starter/." "$dir/"
cp "$here/build.sh" "$here/test.sh" "$dir/"
if [ "$2" = with ]; then cp "$here/guide.sh" "$dir/"; cp "$HOME/.blood/toolchains/v0.0.26/share/skill/SKILL.md" "$dir/BLOOD-SKILL.md"; fi
chmod +x "$dir"/*.sh; mkdir -p "$dir/.run"; echo 0 > "$dir/.run/builds"; : > "$dir/.run/log.tsv"; echo "$2" > "$dir/.run/.setup"
date +%s > "$dir/.run/start"; shasum -a 256 "$dir/SPEC.md" "$dir/test.mjs"
