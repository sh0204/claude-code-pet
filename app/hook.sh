#!/bin/sh
# Claude Code runs this on hook events. It passes the event to the pet on this computer.
# If the pet is closed or no button is pressed it prints nothing, and Claude Code asks as usual.
cfg="$(dirname "$0")/connection.cfg"
[ -f "$cfg" ] || exit 0
curl -q -K "$cfg" --data-binary @- 2>/dev/null
exit 0
