#!/usr/bin/env bash
# Publish an image under its Git commit SHA and print the reference pinned by
# digest on the last line. Tags are immutable: a commit that was already
# published is reused, never overwritten.
# Usage: REPOSITORY=... push_image.sh <local image> <commit sha>
set -euo pipefail

local_image="${1:-}"
commit="${2:-}"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || { echo "Refusing: a full commit SHA is required" >&2; exit 1; }
: "${REPOSITORY:?}"

uri="$(aws ecr describe-repositories --repository-names "$REPOSITORY" \
  --query 'repositories[0].repositoryUri' --output text)"

digest_of() {
  aws ecr describe-images --repository-name "$REPOSITORY" --image-ids imageTag="$commit" \
    --query 'imageDetails[0].imageDigest' --output text
}

if digest="$(digest_of 2>/dev/null)"; then
  echo "Image for $commit is already published; reusing it" >&2
else
  aws ecr get-login-password | docker login --username AWS --password-stdin "${uri%%/*}" >&2
  docker tag "$local_image" "$uri:$commit" >&2
  docker push "$uri:$commit" >&2
  digest="$(digest_of)"
fi

echo "$uri@$digest"
