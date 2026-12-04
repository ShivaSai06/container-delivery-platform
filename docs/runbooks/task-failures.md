# Task fails to start or keeps restarting

**Last exercised:** 4 December 2026, in the automatic rollback drill: a revision whose entry point was
`java -version` exited at once. ECS stopped at least two tasks, then rolled back to the working revision in about
11.5 minutes, with the old task serving throughout. Details in [evidence](../evidence/README.md).

## Symptoms

- The load balancer answers **503**: no healthy target.
- The interface shows *Not answering*, or *Task status* other than `RUNNING`.
- ECS service events repeat `has started 1 tasks` followed by stopped tasks.

## 1. Read what ECS says

```bash
aws ecs describe-services --region ap-south-2 --cluster container-delivery-platform \
  --services container-delivery-platform \
  --query 'services[0].{desired:desiredCount,running:runningCount,events:events[:5].message}'

aws ecs list-tasks --region ap-south-2 --cluster container-delivery-platform --desired-status STOPPED
aws ecs describe-tasks --region ap-south-2 --cluster container-delivery-platform --tasks <task-arn> \
  --query 'tasks[0].{stopped:stoppedReason,exit:containers[0].exitCode,reason:containers[0].reason}'
```

`desired: 0` means the service was stopped on purpose: see [stop and start](stop-and-start.md).

## 2. Match the reason

| Stopped reason or exit | Cause | Fix |
|---|---|---|
| `CannotPullContainerError` | No route to ECR, or the execution role cannot pull | Check the task has a public IP and egress on 443; check the execution role |
| `Essential container in task exited`, exit 1 | The application failed to start | Read the logs (below) |
| Exit 137, `OutOfMemoryError` | Memory limit reached; the JVM exits by design | Memory graph on the dashboard; raise to 1024 MiB in Terraform |
| `Task failed container health checks` | `/health` did not answer within the 180 s start period | Logs; a slow start on 0.25 vCPU |
| `exec format error` | An x86 image on an ARM64 task | Build on the ARM64 runner, as the pipeline does |

## 3. Read the logs of the stopped task

```bash
aws logs tail /ecs/container-delivery-platform --region ap-south-2 --since 30m
```

## 4. Recover

- If a release caused it, the circuit breaker has normally rolled back already. If not,
  [roll back](rollback-and-roll-forward.md).
- If the service was healthy before and nothing changed, start a fresh task: run `start.yml` (it sets the count
  to 1 and checks `/ready` through the load balancer).
