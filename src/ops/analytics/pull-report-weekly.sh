#!/usr/bin/env bash
# Weekly pull: the same pull as pull-report.sh, but the reports end at the box's last midnight.
# The weekly runner allows no extra argument, so this one-liner adds the switch. No server details here.
# It takes no arguments: any argument (even --dry-run) stops here, so nothing reaches the server.
[ "$#" -eq 0 ] || { echo "usage: pull-report-weekly.sh (takes no arguments; it runs the real weekly pull)" >&2; exit 2; }
exec bash "$(dirname "${BASH_SOURCE[0]}")/pull-report.sh" --to-midnight
