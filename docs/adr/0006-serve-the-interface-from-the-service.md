# 0006. Serve a read-only interface from the service, with no AWS credentials

Status: Accepted. 4 December 2026, with version 1.2.0.

## Context

`https://app.ju25.uk/` returned a small JSON document. Visitors, including reviewers, could not see what the
platform does: health, releases, the pipeline, the container and its metrics. The interface had to:

- keep `/health`, `/ready` and `/api/info` exactly as they were;
- show only real data, labelled as live, recorded, explanation or simulation;
- give anonymous visitors no way to stop, start, deploy or roll back anything;
- add no second hosting platform and no new AWS cost.

## Decision

1. **A React and TypeScript single-page application in `app/frontend`, built by Vite in a Node stage of the same
   Dockerfile** and copied into the Spring Boot jar as static resources. One image, one release, one rollback.
2. **Content negotiation at `/`.** A browser (`Accept: text/html`) gets the interface; API clients still get the
   JSON document.
3. **Live data without AWS credentials.**
   - `GET /api/runtime` reports the task's cluster, task definition, zone, health, status, image digest and
     memory, read from the **ECS task metadata endpoint** (`ECS_CONTAINER_METADATA_URI_V4`). That endpoint needs
     no IAM permission. Account numbers and ARNs are stripped before anything is returned.
   - Request counts, status classes and latency percentiles are measured **inside the process**, in memory.
   - The browser keeps the last 40 readings to draw small charts.
4. **Anything else is labelled.** CloudWatch figures and deployment history are a dated record with links to the
   public workflow runs; the pipeline animation is labelled a simulation and calls nothing.
5. **A strict page policy:** `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'`, no
   inline script, `frame-ancestors 'none'`. The API keeps `default-src 'none'`. Hashed assets are cached for a
   year; everything else is `no-store`.

## Consequences

- The task role and the security groups did not change. A vulnerability in the interface cannot reach AWS APIs.
- Live metrics reset when the task restarts and describe one task only ([0004](0004-one-task.md)).
- Target health, task restarts and CPU utilisation are shown as **"Not collected"**, because reading them needs
  AWS API calls.
- The image build gains a Node stage. The runtime image gains only the built files: Node never reaches it.
- `scripts/verify_app.py` now also checks that a browser gets the interface under that policy, after every release.

## Rejected

- **Give the task role read-only ECS, ELB and CloudWatch permissions** to show live target health and metrics.
  It would put AWS credentials behind a public, unauthenticated page for the sake of a display.
- **Host the interface on S3 and CloudFront**, like the static platform. A second deployment and a second
  rollback for one service.
- **Server-side templates (Thymeleaf).** Fewer tools, but the interactive views (release explorer, simulation,
  architecture map) would need client-side code anyway.
