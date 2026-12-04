# Troubleshooting

## Problems actually hit while building this

| What happened | Cause | Fix |
|---|---|---|
| Image scan failed with 9 HIGH findings | The base image predated fixes for BusyBox and OpenSSL | `apk upgrade` in the runtime stage |
| ShellCheck failed the build | `a && b \|\| c` used as if-then-else | rewritten as `if` |
| Stop workflow failed although the task stopped | The runner's `curl` printed no status when `--retry` met `-o /dev/null` | explicit retry loop in `expect_status.sh` |
| A test passed in CI and failed on macOS | macOS ships Bash 3.2, without negative array indexes | portable index in the fake command |
| Dependency update pull requests failed the image scan | Branched before the image fix | comment `@dependabot rebase` |
| A dependency update proposed building with a newer Java | The ignore rules block major runtime moves, not a change of JDK in the build image tag | close it unless you intend to move off Java 21 |
| Every plan wanted to replace the task definition | ECS adds default fields that the configuration left out | state `hostPort`, `systemControls`, `volumesFrom`, `capabilities.add` |

## Where to look

1. The failed workflow step.
2. `gh run view <run> --log`
3. ECS service events: `aws ecs describe-services --cluster container-delivery-platform --services container-delivery-platform --query 'services[0].events[:5]'`
4. Stopped task reason: `aws ecs list-tasks --desired-status STOPPED ...` then `describe-tasks`.
5. Logs: CloudWatch group `/ecs/container-delivery-platform`.
6. Target health in the load balancer's target group.

## Likely failures

| Symptom | Likely cause | What to do |
|---|---|---|
| `CannotPullContainerError` | No route to ECR, or wrong execution role | check public IP, egress rule, role |
| Task stops with exit code 137 | Out of memory | check memory metric, raise to 1024 |
| Health check fails on a new task | Slow start | check logs; the grace period is 180 s |
| `exec format error` | Image built for x86 | build on an ARM runner |
| 503 from the load balancer | No healthy task (stopped, or failing) | run Start, or read events |
| `Release failed: ECS rolled back` | New revision never became healthy | read the stopped task's logs |
| `AccessDenied` in apply | A provider call not in the role | add that one action to `bootstrap.yaml` |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | Subject mismatch | compare IDs and environment name |
| Apply waits at certificate validation | Validation CNAME missing or proxied | add it as DNS only |
