#!/bin/bash
# The language's own guide: ./guide.sh   or   ./guide.sh TOPIC   (./guide.sh list shows the topics)
cd "$(dirname "$0")" || exit 1
printf '%s\tguide\t%s\t-\n' $(( $(date +%s) - $(cat .run/start) )) "${*:-start}" >> .run/log.tsv
exec "$HOME/.blood/bin/blood" guide "$@"
