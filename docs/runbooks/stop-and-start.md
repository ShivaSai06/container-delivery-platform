# Stop and start

**Last exercised:** 4 December 2026.

| Time (UTC) | Action | Run | Result |
|---|---|---|---|
| 07:20 | Stop | [47288436545](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47288436545) | 0 tasks, `/ready` through the load balancer returned 503 |
| 07:21 | Start | [47288582362](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47288582362) | 1 task, `/ready` returned 200 |

An earlier stop (run 47287265630) stopped the service but failed its own check; the check was fixed
(`scripts/expect_status.sh`), as recorded in [troubleshooting](../troubleshooting.md).

## Stop

```bash
gh workflow run stop.yml
```

Approve `production`. The service is set to 0 tasks and the workflow waits until the public `/ready` answers 503.

**Stopping saves the task cost only** (about USD 9 a month). The load balancer and its addresses keep charging
about USD 25 a month. To reach near zero, [destroy](destroy-safely.md).

## Start

```bash
gh workflow run start.yml
```

Approve `production`. The count is set to 1 and the workflow waits until `/ready` returns 200 through the load
balancer. The task runs the last released task definition, so the same digest as before.

A release (`deliver.yml`) also starts a stopped service.
