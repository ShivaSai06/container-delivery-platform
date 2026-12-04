# Automated Container Delivery Platform on AWS

A small Java service that goes from a Git commit to Amazon ECS Fargate through a pipeline that tests it, scans
it, releases it by image digest, proves which commit is running, and can put the previous one back.
No AWS access keys are stored anywhere.

**Live:** <https://app.ju25.uk/api/info> · **Evidence:** [docs/evidence](docs/evidence/README.md)

> This is a cost-conscious demonstration, **not** a highly available production design: one task, one
> region. The AWS account is a time-limited Free plan, so the link may stop working after January 2027, and
> the service may be stopped between demonstrations.

## Architecture

```mermaid
flowchart TB
    dev(["Developer"]) -->|"push"| gha["GitHub Actions<br/>test, build, scan"]
    gha -->|"OIDC role"| ecr[("Amazon ECR<br/>immutable tags")]
    gha -->|"new task definition"| ecs["ECS service on Fargate<br/>1 task, ARM64"]
    user(["Visitor"]) -->|"HTTPS 443"| alb["Application Load Balancer<br/>ACM certificate"]
    alb -->|"HTTP 8080"| ecs
    ecr -.->|"pull by digest"| ecs
    ecs -->|"JSON logs"| cw["CloudWatch<br/>logs, metrics, dashboard"]
```

**Request flow.** `app.ju25.uk` is a DNS-only CNAME at Cloudflare to the load balancer. The load balancer ends
TLS (HTTP is redirected) and forwards to the task on port 8080. The task's security group accepts traffic from
the load balancer only.

**Delivery flow.** Merge to `main` → tests → image built on an ARM runner → run exactly as Fargate runs it →
vulnerability scan → approval of the `production` environment → that same image pushed to ECR under the commit
SHA → new task definition pinned to its digest → wait until that revision is the one running → verify the live
endpoints and read the logs.

## The service

| Endpoint | Answers |
|---|---|
| `/health` | `{"status":"UP"}`: should this process stay alive |
| `/ready` | `{"status":"UP"}`: should it receive traffic (503 while it should not) |
| `/api/info` | name, version, Git commit, Java runtime, start time |
| `/` | a list of the above |

## Technologies

Java 21, Spring Boot, Maven, JUnit · Docker (multi-stage, non-root) · Amazon ECR, ECS Fargate (ARM64),
Application Load Balancer, ACM, VPC, CloudWatch, IAM with OIDC · Terraform, CloudFormation · GitHub Actions,
Trivy, Checkov, gitleaks, TFLint, actionlint, ShellCheck · Cloudflare DNS

## Repository layout

| Path | Contents |
|---|---|
| `app/` | Service source, tests and Dockerfile |
| `infra/terraform/` | Network, load balancer, registry, ECS, logs, dashboard, tests |
| `infra/bootstrap/` | CloudFormation: state bucket and five IAM roles |
| `scripts/` | Release, rollout check, start/stop, logs, smoke test, live verification |
| `tests/` | Python tests for scripts, workflows and IAM design |
| `.github/workflows/` | Validate, plan, apply, destroy, deliver, rollback, start, stop |
| `docs/` | Design, operations, evidence |

## Deploy it yourself

1. Deploy the [bootstrap stack](docs/bootstrap.md).
2. Set the variables and secrets, then run Terraform apply and add the DNS records ([deployment](docs/deployment.md)).
3. Run **Deliver**. The service goes from zero tasks to one.

## Operate it

| Task | How |
|---|---|
| Release | merge a change under `app/`, approve `production` |
| Roll back | `gh workflow run rollback.yml -f commit=<full sha>` |
| Stop (no Fargate charge) | `gh workflow run stop.yml` |
| Start | `gh workflow run start.yml` |
| Destroy | [cleanup](docs/cleanup.md): the load balancer bills even while stopped |

## Check it locally

Needs Java 21, Maven, Terraform 1.16, Python 3.13+ and `jq`. No Docker and no AWS account.

```bash
(cd app && mvn verify)
python3 -m venv .venv && . .venv/bin/activate && pip install -r tests/requirements.txt
python -m unittest discover -s tests
(cd infra/terraform && terraform init -backend=false && terraform test)
```

## Security, testing and cost in brief

- **Security:** non-root, read-only, capability-free container; task reachable only through the load balancer;
  immutable tags; separate plan, apply and deploy roles; the application's own role has no permissions.
  See [security](docs/security.md).
- **Testing:** JUnit unit and integration tests, script and workflow tests, mocked `terraform test`, container
  smoke test, image scan, then checks against the live service. See [CI/CD](docs/ci-cd.md).
- **Cost:** about USD 34 a month running, USD 25 stopped, mostly the load balancer. See [cost](docs/cost.md).

## Documentation

[Architecture](docs/architecture.md) · [Security](docs/security.md) · [Bootstrap](docs/bootstrap.md) ·
[Deployment](docs/deployment.md) · [CI/CD](docs/ci-cd.md) · [Rollback](docs/rollback.md) ·
[Troubleshooting](docs/troubleshooting.md) · [Cost](docs/cost.md) · [Cleanup](docs/cleanup.md) ·
[Limitations](docs/limitations.md) · [Extending](docs/extending.md) · [Interview questions](docs/interview-prep.md)
