# Testing

Every layer is tested before anything reaches AWS, and the running service is checked again after each release.

| Layer | Tool | What it proves | Where |
|---|---|---|---|
| Service | JUnit, Spring MockMvc | endpoints, status codes, headers and content policies, content negotiation at `/`, metadata sanitising (no ARNs or account numbers), latency percentiles | `app/src/test` |
| Interface | Vitest, Testing Library | formatting refuses to invent values, partial failures are shown as such, health is split by layer, no privileged action is offered, the simulation is labelled and stops at the scan | `app/frontend/src/test` |
| Interface quality | ESLint, TypeScript strict | hook rules, type safety | `app/frontend` |
| Image | `scripts/smoke_container.sh` | the image runs as Fargate runs it (0.25 CPU, 512 MiB, read-only, non-root, no capabilities) and passes `verify_app.py` and Docker's health check | CI, `validate.yml` |
| Image security | Trivy | no fixable HIGH or CRITICAL vulnerability, no secrets | CI |
| Infrastructure | `terraform test` with a mocked provider, TFLint, Checkov | resource settings, tags, policies | `infra/terraform/tests` |
| IAM and workflows | Python `unittest`, cfn-lint, actionlint | trust subjects, least privilege, pinned actions, approvals | `tests/` |
| Live | `scripts/verify_app.py` | `/health`, `/ready`, the expected version and commit, security headers, the interface under its content policy, 404, HTTP redirect | after every release and rollback (start checks `/ready` only) |

## Run locally

```bash
(cd app/frontend && npm ci && npm run lint && npm run typecheck && npm test && npm run build)
(cd app && mvn verify)
python3 -m venv .venv && . .venv/bin/activate && pip install -r tests/requirements.txt
python -m unittest discover -s tests
(cd infra/terraform && terraform init -backend=false && terraform test)
docker build --tag app:local app && bash scripts/smoke_container.sh app:local <40-char sha> <version>
```

The smoke test publishes port 8080 on 127.0.0.1, so stop anything else using it first.

## Browser checks done by hand

For the interface, on 4 December 2026, against a local build: no console errors under the content policy, no
horizontal overflow at 390 px on any view, and an automated accessibility audit with no findings after two fixes
(a landmark for the no-script message, and a valid role for the architecture diagram).

## Not tested

Load, the loss of an availability zone, the destroy workflow, and browsers other than Chromium.
