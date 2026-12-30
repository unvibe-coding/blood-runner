#!/bin/bash
# Opens the game for phones in the same Wi-Fi. Stop with Ctrl+C.
cd "$(dirname "$0")/game" || exit 1
ip=$(ipconfig getifaddr en0 || ipconfig getifaddr en1 || echo localhost)
port=${1:-8080}
echo "On the phone, open:  http://$ip:$port"
echo "On this Mac:         http://localhost:$port"
exec python3 -m http.server "$port" --bind 0.0.0.0
