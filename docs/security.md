# Security design

## Traffic

Only the load balancer is reachable from the internet. The task has a public IP so it can reach ECR and
CloudWatch without a NAT gateway, but its security group accepts port 8080 from the load balancer's group only.
Outbound is limited to HTTPS. TLS uses the `ELBSecurityPolicy-TLS13-1-2-2021-06` policy and HTTP only redirects.
The hop from the load balancer to the task is plain HTTP inside the VPC.

## Container

| Control | Where |
|---|---|
| Base images pinned by digest; OS packages patched at build | `app/Dockerfile` |
| Runtime image has a JRE only, no compiler or build tool | multi-stage build |
| Runs as UID 10001 | Dockerfile and task definition |
| Read-only root filesystem; only `/tmp` is writable | task definition |
| All Linux capabilities dropped | task definition |
| No HIGH or CRITICAL vulnerability that has a fix | Trivy gate |
| Same image that was scanned is published | artifact passed between jobs |

The scan ignores vulnerabilities that have no fix yet.

## Application

Only `GET` is served. Health responses carry no detail. Responses set `nosniff`, frame denial, a referrer policy,
a permissions policy and HSTS. API responses carry a deny-all content policy and `no-store`.

The operations interface has its own content policy: scripts and styles from the same origin only, no inline
script, no framing, no form submission, `connect-src 'self'`. Hashed assets are cached for a year; the page itself
is `no-store`. `scripts/verify_app.py` fails a release if the page is served without that policy.

`/api/runtime` reads the ECS task metadata endpoint, which needs no IAM permission, and drops any value that looks
like an ARN or account number before returning it. The interface offers no write action: start, stop, release and
rollback exist only as approved workflows. Cross-origin reads of `/health` and `/api/info` are allowed for
`https://projects.ju25.uk` only. Everything else in `/api/info` (version, commit, Java version) is public on
purpose for demonstration; a real service might withhold the runtime version.

## Pipeline identity

Short-lived OIDC credentials. Trust policies pin the audience and exact subjects, including the owner and
repository numeric IDs.

| Role | Assumable by | Can |
|---|---|---|
| plan | pull requests; jobs on `main` without an environment | read state and configuration |
| apply | `infra` environment | manage this project's network, load balancer, registry, ECS, logs, certificate |
| deploy | `production` environment | push images, register task definitions, update this one service, read its logs |
| task execution | ECS | pull this repository's images, write this log group |
| task | the application | **nothing** |

The pipeline can pass only the two task roles, only to ECS. It cannot create or change any role.

## Permissions that could not be fully scoped

| Permission | Limit applied | What remains |
|---|---|---|
| `ec2:Describe*`, `elasticloadbalancing:Describe*` | read only | account-wide visibility |
| EC2 create actions | require the `Project` request tag | none for existing resources |
| EC2 change actions | require the `Project` resource tag | the apply role could tag only at creation |
| `ecs:RegisterTaskDefinition`, `Deregister...` | `PassRole` limits which roles | any family name can be registered |
| `ecs:DescribeTaskDefinition`, `logs:DescribeLogGroups`, `ecr:GetAuthorizationToken` | read or sign-in only | resource `*` |
| `acm:RequestCertificate` | requires the `Project` request tag | AWS gives no resource-level control |

IAM Access Analyzer reported no findings for the deployed policies. The first apply and the releases,
rollbacks, start and stop succeeded with these permissions; destroy has not been run.

## Public repository precautions

Role ARNs are secrets and the account ID is masked in logs. Terraform outputs and script output contain no ARNs.
State and plans are never uploaded. Forks get no credentials. Actions are pinned to commit SHAs and downloaded
tools are checksum-verified.

## Not included

WAF, rate limiting, load balancer access logs, VPC flow logs, GuardDuty, image signing and an SBOM.
