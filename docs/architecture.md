# Architecture

The diagram is in the [README](../README.md).

## Goal and non-goals

**Goal:** show a complete, safe path from commit to running container, and back again.

**Not goals:** high availability, autoscaling, a database, authentication, multiple environments.

## Components

| Component | Defined in | Role |
|---|---|---|
| VPC, two public subnets, internet gateway | `network.tf` | Isolated network; no NAT gateway |
| Security groups | `network.tf` | Internet → load balancer (80, 443) → task (8080) |
| Application Load Balancer and ACM certificate | `alb.tf` | Stable HTTPS name; health checks on `/ready` |
| ECR repository | `ecr.tf` | Immutable tags, scan on push, ten images kept |
| Cluster, task definition, service | `ecs.tf` | 0.25 vCPU, 512 MiB, ARM64, circuit breaker with rollback |
| Log group, dashboard | `ecs.tf`, `observability.tf` | Seven days of JSON logs; free service metrics |
| State bucket and roles | `infra/bootstrap/bootstrap.yaml` | Terraform state; what each stage may do |
| Operations interface | `app/frontend`, served by the service | Read-only views of health, releases, pipeline, container, metrics |

## Who owns what

Terraform creates the service with **zero tasks** and a placeholder image, then ignores the service's task
definition and desired count. The pipeline owns releases. This stops a later `terraform apply` from undoing a
release. A release copies the newest task definition and changes only the image, so a Terraform change to CPU,
memory or environment takes effect at the next release.

## Health, in three places

| Checker | Checks | Effect of failure |
|---|---|---|
| Docker/ECS container health check | `/health` | ECS replaces the task |
| Load balancer target group | `/ready` | No traffic is sent to the task |
| Release script | rollout state and revision | The pipeline fails |

## The operations interface

The interface is built in the image, not hosted separately, so a release or rollback moves the API and the
interface together. It reads `/api/info`, `/api/runtime`, `/health` and `/ready` every 15 seconds while the tab is
visible.

| Data | Comes from | Needs AWS permissions |
|---|---|---|
| Version, commit, start time | the application | no |
| Task, revision, zone, health, digest, memory | ECS task metadata endpoint v4, sanitised | no |
| Requests, status classes, latency, probes | measured in the process, in memory | no |
| Release history, CloudWatch readings | recorded on 4 December 2026, linked to public runs | shown as recorded |
| Target health, restarts, CPU utilisation | not collected: would need AWS API access | shown as "Not collected" |

Decision and alternatives: [ADR 0006](adr/0006-serve-the-interface-from-the-service.md).

## Why a load balancer

The first plan gave the task a public IP and no load balancer. That address changes on every release, restart or
rollback, so it cannot carry a DNS name or a certificate.

| | Public IP only | Load balancer (chosen) |
|---|---|---|
| Stable name | no | yes |
| HTTPS | no | yes, free ACM certificate |
| Zero-downtime release | clients must find the new address | yes |
| Monthly, running | about USD 9 | about USD 34 |
| Monthly, stopped | 0 | about USD 25 |

An API Gateway with service discovery would cost less at low traffic but adds a VPC link and more moving parts.

## Sizing

Measured, not guessed: on a quarter CPU the container was ready in about 10 seconds in CI using 109 MiB of the
512 MiB limit, and the application started in 12 to 24 seconds on Fargate. There is no reason to use 1 GB yet.
