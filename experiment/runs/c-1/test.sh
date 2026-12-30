#!/bin/bash
# Runs the tests. Optional argument: only checks whose name contains it.
cd "$(dirname "$0")" || exit 1
now=$(date +%s); start=$(cat .run/start); min=$(( (now - start) / 60 ))
if [ $min -ge 45 ]; then echo "LIMIT REACHED ($min minutes). Stop now and report."; exit 99; fi
[ -f drip-native ] || { echo "no drip-native: build first"; exit 1; }
perl -e 'alarm 300; exec @ARGV' node test-native.mjs "$@" > .run/test.txt 2>&1; rc=$?
printf '%s\ttest\t%s\t%s\n' $((now - start)) "$(tail -1 .run/test.txt | tr '\t' ' ')" "${1:-all}" >> .run/log.tsv
cat .run/test.txt; exit $rc
