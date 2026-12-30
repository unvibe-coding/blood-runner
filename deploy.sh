#!/bin/bash
# Puts game/ online at play.brixus365.com/blood-runner (needs wrangler, logged in to Cloudflare).
set -e; cd "$(dirname "$0")"
mkdir -p .site; rsync -a --delete game/ .site/blood-runner/
echo '/ /blood-runner/ 302' > .site/_redirects
wrangler deploy "$@"
