#!/bin/bash
# The only way to compile. Counts builds and enforces the limits (40 builds, 45 minutes).
cd "$(dirname "$0")" || exit 1
now=$(date +%s); start=$(cat .run/start); n=$(( $(cat .run/builds) + 1 )); min=$(( (now - start) / 60 ))
if [ $n -gt 40 ] || [ $min -ge 45 ]; then echo "LIMIT REACHED ($((n-1)) builds, $min minutes). Stop now and report."; exit 99; fi
echo $n > .run/builds
rm -f drip-native
/opt/homebrew/opt/llvm/bin/clang -std=c17 -O3 -Wall bridge.c drip.c -o drip-native > .run/out.txt 2>&1; rc=$?
mkdir -p .run/hist && cp drip.* .run/hist/ 2>/dev/null; cp .run/out.txt .run/hist/build-$n.txt; cp drip.c .run/hist/build-$n.src 2>/dev/null
printf '%s\tbuild\t%s\t%s\n' $((now - start)) $n $rc >> .run/log.tsv
cat .run/out.txt; echo "[build $n of 40, minute $min of 45, exit code $rc]"; exit $rc
