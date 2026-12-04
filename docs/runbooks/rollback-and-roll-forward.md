# Rollback and roll forward

**Last exercised:** 4 December 2026.

| Time (UTC) | Action | Run | Result |
|---|---|---|---|
| 07:04 | Roll back from 1.1.0 to 1.0.0 (`c51f66a`) | [47286330112](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47286330112) | success, `/api/info` reported 1.0.0 |
| 07:08 | Roll forward to 1.1.0 (`82d482e`) | [47286815391](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47286815391) | success, `/api/info` reported 1.1.0 |

## When

- A release passed verification but behaves badly.
- `verify_app.py` failed after the rollout.

ECS's circuit breaker already handles tasks that never become healthy; this runbook is for everything else.

## 1. Choose the commit

```bash
git log --oneline -- app          # the last good commit
```

Only the ten newest images are kept in ECR. Check it exists:

```bash
aws ecr describe-images --region ap-south-2 --repository-name container-delivery-platform \
  --image-ids imageTag=<full-sha> --query 'imageDetails[0].imageDigest'
```

## 2. Run it

```bash
gh workflow run rollback.yml -f commit=<full 40-character sha>
```

Approve `production`. The workflow releases the **existing** image by digest (nothing is rebuilt), waits for
ECS and runs `verify_app.py` against the public address for that commit.

## 3. Confirm

```bash
curl -s https://app.ju25.uk/api/info
```

The interface's Overview and Releases views show the running commit; the Releases view marks a commit that is
not in the recorded history.

## 4. Make it stick

Revert the bad change on `main`. Otherwise the next merge under `app/` releases it again.

## Roll forward

The same workflow with the newer commit. It is the same mechanism: any commit whose image is in ECR.
