#!/bin/bash
# Runs the tests against drip.py. Optional argument: only checks whose name contains it.
cd "$(dirname "$0")" || exit 1
now=$(date +%s); start=$(cat .run/start); n=$(( $(cat .run/builds) + 1 )); min=$(( (now - start) / 60 ))
if [ $n -gt 40 ] || [ $min -ge 45 ]; then echo "LIMIT REACHED ($((n-1)) test runs, $min minutes). Stop now and report."; exit 99; fi
echo $n > .run/builds; mkdir -p .run/hist; cp drip.py ".run/hist/test-$n.py"
node test-python.mjs "$@" > .run/test.txt 2>&1; rc=$?
printf '%s\ttest\t%s\t%s\n' $((now - start)) "$(tail -1 .run/test.txt | tr '\t' ' ')" "${1:-all}" >> .run/log.tsv
cat .run/test.txt; echo "[test run $n of 40, minute $min of 45]"; exit $rc
