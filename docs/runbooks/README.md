# Runbooks

Step-by-step procedures for operating the service. Each one says when it was last **actually exercised**, with the
run that proves it. A runbook that has never been run says so.

Region: `ap-south-2`. Cluster and service: `container-delivery-platform`. Log group:
`/ecs/container-delivery-platform`. Workflows that change AWS need `production` (or `infra`) approval.

| Runbook | Use when | Last exercised |
|---|---|---|
| [Failed deployment](failed-deployment.md) | `deliver.yml` failed | 4 Dec 2026: a scan failure (run 47282490657) and an ECS rollback drill |
| [Task fails to start or keeps restarting](task-failures.md) | ECS events show stopped tasks, or the load balancer answers 503 | 4 Dec 2026: rollback drill with a task that exits at once |
| [Rollback and roll forward](rollback-and-roll-forward.md) | A release is bad, or a rollback must be undone | 4 Dec 2026: runs 47286330112 and 47286815391 |
| [Stop and start](stop-and-start.md) | Save cost, or bring the service back | 4 Dec 2026: runs 47288436545 and 47288582362 |
| [Logs and metrics](logs-and-metrics.md) | Something looks wrong and you need evidence | 4 Dec 2026: log and dashboard readings in [evidence](../evidence/README.md) |
| [AWS access failures](access-failures.md) | OIDC role assumption or ECR authentication fails | Not exercised as an incident; trust conditions are covered by tests |
| [Destroy safely](destroy-safely.md) | Remove the platform | **Not exercised** |

Also: [troubleshooting](../troubleshooting.md) lists problems hit while building this, with their fixes.
