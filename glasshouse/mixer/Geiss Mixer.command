#!/bin/sh
# Double-click to open the mixer page. mixer.py has to have been told where the TV is once.
cd "$(dirname "$0")" || exit 1
(sleep 1; open http://localhost:8765) &
exec python3 mixer.py
