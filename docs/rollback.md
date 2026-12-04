# Rollback

## Automatic

The deployment circuit breaker watches each rollout. If new tasks keep failing, ECS returns to the last working
revision. With `minimumHealthyPercent` 100, the old task keeps serving meanwhile.

## Manual

```bash
git log --oneline -- app        # find the commit that was good
gh workflow run rollback.yml -f commit=<full 40-character sha>
```

Approve `production`. The workflow releases the **already published** image for that commit, without rebuilding,
and verifies that `/api/info` reports it. Only the ten newest images are kept.

Then revert the bad change on `main`, or the next merge releases it again.

## Infrastructure

Revert in a pull request and apply. Read the plan: some reverts replace resources.

## Remove the custom hostname

Delete the hostname CNAME before destroying the load balancer.
