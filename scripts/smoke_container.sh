#!/usr/bin/env bash
# Run the built image the way Fargate will (quarter CPU, 512 MB, read-only root,
# non-root) and check it before it can be published.
# Usage: smoke_container.sh <image> <commit sha> <version>
set -euo pipefail

image="${1:?image}"
commit="${2:?commit}"
version="${3:?version}"

user="$(docker image inspect --format '{{.Config.User}}' "$image")"
case "$user" in
  "" | root | 0 | 0:*) echo "Image runs as root" >&2; exit 1 ;;
esac
echo "Image user: $user"
echo "Image size: $(docker image inspect --format '{{.Size}}' "$image") bytes"

name="smoke-$$"
trap 'docker logs "$name" 2>&1 | tail -n 30; docker rm -f "$name" > /dev/null 2>&1 || true' EXIT
docker run --detach --name "$name" --cpus 0.25 --memory 512m --read-only --tmpfs /tmp \
  --cap-drop ALL --publish 127.0.0.1:8080:8080 "$image" > /dev/null

start="$(date +%s)"
until curl -sf http://127.0.0.1:8080/ready > /dev/null; do
  [ $(($(date +%s) - start)) -lt 180 ] || { echo "Not ready after 180 seconds" >&2; exit 1; }
  sleep 2
done
echo "Ready after $(($(date +%s) - start)) seconds on 0.25 CPU"

python3 "$(dirname "$0")/verify_app.py" --url http://127.0.0.1:8080 --commit "$commit" --version "$version"

# The container's own health check must agree.
for _ in $(seq 30); do
  health="$(docker inspect --format '{{.State.Health.Status}}' "$name")"
  [ "$health" = "healthy" ] && break
  sleep 3
done
echo "Container health: $health"
echo "Memory in use: $(docker stats --no-stream --format '{{.MemUsage}}' "$name")"
[ "$health" = "healthy" ]
