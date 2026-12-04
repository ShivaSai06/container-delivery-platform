# 0004. Run one task

Status: Accepted. Recorded 4 December 2026.

## Context

The goal is a complete, safe path from commit to running container and back. High availability is an explicit
non-goal ([architecture](../architecture.md)), and every running task costs money.

## Decision

One task. Terraform creates the service with a desired count of 0 and leaves the count to the pipeline; a release
or the Start workflow sets it to 1. Deployments use `minimumHealthyPercent = 100` and `maximumPercent = 200`: ECS starts the
new task next to the old one and stops the old one only after the new one is healthy.

## Consequences

- Releases and rollbacks have no downtime, because they overlap old and new tasks. This was observed in the
  automatic rollback drill: 66 `/ready` probes succeeded and none failed while ECS rolled back.
- **No redundancy:** if the one task fails, the service is down until ECS replaces it. If its availability zone
  fails, the same.
- Counters on the interface (requests, latency) describe one process. With more tasks they would describe
  whichever task answered.

## Rejected

- **Two tasks across two zones.** The right production choice and a one-line change; it doubles the task cost.
- **Autoscaling.** Nothing to scale for at this traffic.
