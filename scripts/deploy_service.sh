#!/usr/bin/env bash
# Release one image: register a task definition pinned to its digest, update the
# service, and wait until that exact revision is the one running.
# Usage: CLUSTER=... SERVICE=... FAMILY=... deploy_service.sh <repository>@sha256:<digest>
# Output never contains ARNs or the account ID, because pipeline logs are public.
set -euo pipefail

image="${1:-}"
[[ "$image" =~ @sha256:[0-9a-f]{3,}$ ]] || { echo "Refusing: the image must be pinned by digest" >&2; exit 1; }
: "${CLUSTER:?}" "${SERVICE:?}" "${FAMILY:?}"

# The newest revision carries the settings Terraform last applied; only the image changes.
current="$(aws ecs describe-task-definition --task-definition "$FAMILY" --query taskDefinition --output json)"
definition="$(jq --arg image "$image" '
  .containerDefinitions |= map(if .name == "app" then .image = $image else . end)
  | {family, taskRoleArn, executionRoleArn, networkMode, containerDefinitions, volumes,
     placementConstraints, requiresCompatibilities, cpu, memory, runtimePlatform, ephemeralStorage}
  | with_entries(select(.value != null))' <<< "$current")"

revision="$(aws ecs register-task-definition --cli-input-json "$definition" \
  --tags key=Project,value="$FAMILY" \
  --query taskDefinition.taskDefinitionArn --output text)"
echo "Registered task definition revision ${revision##*:}"

aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" \
  --task-definition "$revision" --desired-count 1 --query 'service.status' --output text > /dev/null

"$(dirname "$0")/wait_rollout.sh" "$revision" 1
