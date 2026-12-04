#!/usr/bin/env bash
# Wait until the service has finished moving to the wanted task count.
# With a revision, also require that revision: the circuit breaker can leave the
# service "stable" on the previous one, which must count as a failed release.
# Usage: CLUSTER=... SERVICE=... wait_rollout.sh <task definition ARN or ""> <count>
set -euo pipefail

wanted="$1"
count="$2"
: "${CLUSTER:?}" "${SERVICE:?}"

for ((attempt = 1; attempt <= ${POLL_LIMIT:-60}; attempt++)); do
  read -r definition state running <<< "$(aws ecs describe-services \
    --cluster "$CLUSTER" --services "$SERVICE" \
    --query "services[0].[deployments[?status=='PRIMARY']|[0].taskDefinition, deployments[?status=='PRIMARY']|[0].rolloutState, runningCount]" \
    --output text)"

  if [ -n "$wanted" ] && [ "$definition" != "$wanted" ]; then
    echo "Release failed: ECS rolled back to revision ${definition##*:}" >&2
    exit 1
  fi
  if [ "$state" = "FAILED" ]; then
    echo "Release failed: ECS reports the rollout as FAILED" >&2
    exit 1
  fi
  if [ "$state" = "COMPLETED" ] && [ "$running" = "$count" ]; then
    echo "Service is stable on revision ${definition##*:} with $running running task(s)"
    exit 0
  fi
  echo "Waiting: rollout $state, running $running of $count"
  sleep "${POLL_SECONDS:-15}"
done

echo "Release did not finish in time" >&2
exit 1
