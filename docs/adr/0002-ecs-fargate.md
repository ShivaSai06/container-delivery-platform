# 0002. Run on ECS Fargate (ARM64)

Status: Accepted. Recorded 4 December 2026.

## Context

One small Java service has to run in a container, behind health checks, with releases and automatic rollback,
on a personal budget. My day-to-day work is on OpenShift and Kubernetes, so EKS was the obvious first idea.

## Decision

ECS on Fargate, one cluster, one service, task size 0.25 vCPU and 512 MiB, `cpu_architecture = "ARM64"`. The
image is built on an ARM64 GitHub-hosted runner, so no emulation is involved.

## Consequences

- No nodes to patch and no control-plane fee.
- ECS gives the deployment circuit breaker with rollback, and native registration of the task in the load
  balancer's target group.
- ARM64 is cheaper than x86 for the same size: about USD 5.30 a month against 9.47 (see [cost](../cost.md)).
- Fargate hides the host: no node-level debugging, no DaemonSets, and the task metadata endpoint is the only view
  of the runtime.
- Skills shown here are ECS-specific. The Kubernetes equivalent is described in the interview notes, not built.

## Rejected

- **EKS.** About USD 73 a month for the control plane before anything runs, plus nodes or Fargate profiles.
- **ECS on EC2.** Cheaper at scale, but an instance to patch and size for one small task.
- **App Runner.** Simpler, but it hides the deployment mechanics this project exists to show.
