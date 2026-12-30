#!/bin/bash
# Writes sizes.txt: every file of the game, plain and as sent by a normal web server (gzip) (not preview.jpg: it is only for link previews, a player never downloads it)
cd "$(dirname "$0")/.." || exit 1
{ echo "Size of the game, in bytes (gzip: about what a phone downloads; the font is already compressed)"; echo
  printf '%-14s %9s %9s\n' file plain gzip; t=0; z=0
  for f in game/*; do case "$f" in *.txt|*.jpg) continue;; esac; a=$(wc -c < "$f" | tr -d ' '); b=$(gzip -9c "$f" | wc -c | tr -d ' '); case "$f" in *.woff2) b=$a;; esac; printf '%-14s %9s %9s\n' "${f#game/}" "$a" "$b"; t=$((t+a)); z=$((z+b)); done
  printf '%-14s %9s %9s\n' "whole page" $t $z; } | tee sizes.txt
