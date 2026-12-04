# CI/CD pipeline

| Workflow | Trigger | AWS role | Approval |
|---|---|---|---|
| `validate.yml` | pull request, manual, called by apply and deliver | none | none |
| `terraform-plan.yml` | pull request touching Terraform, manual, called by apply | plan | none |
| `terraform-apply.yml` | push to `main` touching Terraform, manual | apply | `infra` |
| `terraform-destroy.yml` | manual | apply | typed phrase and `infra` |
| `deliver.yml` | push to `main` touching `app/`, manual | deploy | `production` |
| `rollback.yml` | manual, with a commit SHA | deploy | `production` |
| `start.yml`, `stop.yml` | manual | deploy | `production` |

## Validation jobs

| Job | Does |
|---|---|
| Application tests | `mvn verify`: unit and integration tests |
| Interface checks | `npm ci`, ESLint, TypeScript, Vitest, production build, `npm audit` of runtime dependencies |
| Container image | after both test jobs: build on ARM64 (the interface is built in a Node stage), smoke test, Trivy gate, keep the image |
| Terraform | format, validate, mocked tests, TFLint |
| Security scans | Python tests, cfn-lint, Checkov, gitleaks, actionlint, ShellCheck |

The smoke test runs the image with a quarter CPU, 512 MiB, a read-only root filesystem and no capabilities,
checks every endpoint and requires Docker's health check to pass.

## Release details

- The image is tagged with the commit SHA. Tags are immutable, so a re-run reuses the published image.
- The task definition refers to the image by **digest**, not tag.
- `wait_rollout.sh` succeeds only if the **new** revision completes. If the circuit breaker rolls back, the
  service is healthy but the pipeline fails, which is the intent.
- One concurrency group stops releases, rollbacks, start, stop, apply and destroy from overlapping.
