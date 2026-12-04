# 0001. Deploy by image digest, not tag

Status: Accepted. Recorded 4 December 2026.

## Context

The pipeline builds an image, smoke-tests it and scans it with Trivy before anything is published. The release
must run exactly the bytes that were scanned. A tag is a movable pointer: `latest`, or even a version number, can
be pushed again and point at different content.

## Decision

- The image is tagged with the full commit SHA, and the ECR repository has **immutable tags**, so the tag can
  never be moved.
- The release job pushes the image saved by the validation job (`docker save` → artifact → `docker load`); it does
  not rebuild.
- `scripts/deploy_service.sh` reads the digest ECR returns and writes `repository@sha256:<digest>` into the new
  task definition.
- Rollback (`rollback.yml`) looks up the digest of an earlier commit's image and releases that. Nothing is rebuilt.

## Consequences

- What runs is provable: `/api/runtime` reports the digest from the task metadata, and it matches the ECR record.
- A rollback can only go back to an image still in ECR. The lifecycle policy keeps ten, which bounds how far back.
- Task definitions are less readable: a digest says nothing about the version. The commit tag and `/api/info`
  provide that.

## Rejected

- **Deploy the version tag (`1.1.0`).** Readable, but two builds of one version could differ.
- **Rebuild on release.** `apk upgrade` in the runtime stage makes two builds of one commit differ, so a rebuild
  would not be the image that was scanned.
