#!/usr/bin/env bash
# Print the newest log lines of the running task and require the startup message.
# Usage: CLUSTER=... SERVICE=... LOG_GROUP=... show_logs.sh
set -euo pipefail

: "${CLUSTER:?}" "${SERVICE:?}" "${LOG_GROUP:?}"

task="$(aws ecs list-tasks --cluster "$CLUSTER" --service-name "$SERVICE" \
  --desired-status RUNNING --query 'taskArns[0]' --output text)"
if [ -z "$task" ] || [ "$task" = "None" ]; then
  echo "No running task" >&2
  exit 1
fi

lines="$(aws logs get-log-events --log-group-name "$LOG_GROUP" \
  --log-stream-name "app/app/${task##*/}" --start-from-head --limit 200 \
  --query 'events[].message' --output text)"

# Tabs separate events in text output.
tr '\t' '\n' <<< "$lines" | tail -n 40
grep -q "Started DeliveryApplication" <<< "$lines" || { echo "Startup message not found in the logs" >&2; exit 1; }
