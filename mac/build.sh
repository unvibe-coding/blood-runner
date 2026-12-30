#!/bin/bash
# Builds "mac/build/Blood Runner.app": one native program, all of it written in Blood. Add --dev for a quick build.
set -e; cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH" BLOOD_CC=/opt/homebrew/opt/llvm/bin/clang
cp ../rules/src/drip.blood src/drip.blood # the same rules file as the web version (Blood reads no links, so it is copied for each build)
app="build/Blood Runner.app/Contents"; mkdir -p "$app/MacOS" "$app/Resources"
blood build bloodrunner.main "$@" -o "$app/MacOS/blood-runner" --db "${BLOOD_STORE:-${TMPDIR:-/tmp}/bloodrunner-store}"
cp Info.plist "$app/"; cp ../game/Geist.woff2 ../game/Geist-LICENSE.txt "$app/Resources/"; [ ! -f icon.icns ] || cp icon.icns "$app/Resources/"
codesign --force --sign - "build/Blood Runner.app" # signed for this Mac only
ls -l "$app/MacOS/blood-runner"
