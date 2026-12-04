# Failed deployment

**Last exercised:** 4 December 2026. Run [47282490657](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47282490657)
failed at the image scan (9 HIGH findings) and nothing was published. The ECS failure path was exercised by the
rollback drill in [evidence](../evidence/README.md).

## 1. Find the failed stage

```bash
gh run list --workflow deliver.yml --limit 5
gh run view <run-id>            # which job and step failed
gh run view <run-id> --log-failed
```

## 2. Act on the stage

| Failed in | Production affected? | Do |
|---|---|---|
| Application tests, interface checks | No | Reproduce: `cd app && mvn verify`; `cd app/frontend && npm ci && npm test`. Fix in a pull request. |
| Container image build | No | Build locally: `docker build app`. A digest-pinned base image may have been withdrawn: take the Dependabot update. |
| Smoke test | No | `bash scripts/smoke_container.sh <image> <sha> <version>` prints the container logs. Slow start on 0.25 CPU or a failing `/ready` are the usual causes. |
| Image scan | No | Read the Trivy table. Fixed OS packages: rebuild (the runtime stage runs `apk upgrade`). Java library: update it in `pom.xml`. Never add an ignore rule to get a release out. |
| Push to ECR | No | See [AWS access failures](access-failures.md). A tag that already exists is reused, not overwritten. |
| ECS rollout: `Release failed: ECS rolled back` | **No**: ECS kept the previous task | Continue with [task failures](task-failures.md) for the stopped task's reason. |
| Verification (`verify_app.py`) | **Maybe**: the new task is running | Read which check failed. Wrong commit: the load balancer still routes to the old task, wait and re-run. Anything else: [roll back](rollback-and-roll-forward.md). |

## 3. Confirm

```bash
curl -s https://app.ju25.uk/api/info      # version and commit now serving
```

The release is not done until `verify_app.py` passes for the commit you meant to ship.
