# Evidence

Everything here was observed on **4 December 2026** (times UTC) in `ap-south-2`. Run numbers link to public
GitHub Actions logs, which GitHub keeps for a limited time. Account identifiers are left out.

## Pipeline runs

| Time | What | Run | Result |
|---|---|---|---|
| 06:35 | First validation | [47282490657](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47282490657) | **failed**, correctly: image scan and ShellCheck findings |
| 06:37 | After the fixes | [47282812462](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47282812462) | success |
| 06:42 | First Terraform apply: 28 added, 0 changed, 0 destroyed | [47283370951](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47283370951) | success |
| 06:49 | Release 1.0.0 (`c51f66a`) | [47284392162](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47284392162) | success |
| 06:58 | Release 1.1.0 (`82d482e`) | [47285487434](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47285487434) | success |
| 07:04 | Roll back to 1.0.0 | [47286330112](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47286330112) | success |
| 07:08 | Roll forward to 1.1.0 | [47286815391](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47286815391) | success |
| 07:11 | Stop | [47287265630](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47287265630) | **failed**: the service stopped, but the check was faulty |
| 07:12 | Start | [47287393672](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47287393672) | success |
| 07:20 | Stop with the fixed check: 0 tasks, `/ready` 503 | [47288436545](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47288436545) | success |
| 07:21 | Start: 1 task, `/ready` 200 | [47288582362](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47288582362) | success |
| 07:57 | Drift check found a repeated task definition replacement | [47293406783](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47293406783) | 1 to add, 1 to destroy |
| 08:01 | Apply after the fix: 0 added, 0 changed, 0 destroyed | [47293988619](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47293988619) | success |

## Release 1.2.0: the operations interface (18:13 to 18:21)

| What | Run | Result |
|---|---|---|
| Pull request #11 validation | [47394477470](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47394477470) | success: interface checks, image ready after 12 s at 0.25 CPU using 116 MiB, every smoke check including `interface` |
| Release 1.2.0 (`03004c0`), approved `production` | [47395339482](https://github.com/ShivaSai06/container-delivery-platform/actions/runs/47395339482) | success |

Checked from a workstation at 18:21:07 with `verify_app.py`: `health`, `ready`, `info` (1.2.0, `03004c0`),
`security-headers`, `interface`, `unknown-path-404` and `http-redirects` all passed. `/api/runtime` reported
`aws-ecs-fargate`, task definition revision 7, `ap-south-2b`, `RUNNING`, `HEALTHY`, 0.25 vCPU, 512 MiB, `aarch64`,
and contained no ARN and no 12-digit number. A browser showed the interface with no console errors under the
page's content policy.

| Overview | Observability | Mobile |
|---|---|---|
| ![Overview](screenshots/control-plane-overview.png) | ![Observability](screenshots/control-plane-observability.png) | ![Mobile](screenshots/control-plane-mobile.png) |

**Found in the live check:** container memory showed `0.0%` of its limit. On Fargate the container has no limit
of its own and the stats endpoint reports 2^63; the task's 512 MiB is the real limit. Fixed in 1.2.1, which reports
the smaller of the two.

## Automatic rollback drill (run from a workstation, not a workflow)

A copy of the working task definition was registered with its entry point changed to `java -version`, so every
task exited at once, and the service was pointed at it.

| Observation | Value |
|---|---|
| Started | 07:23:48, from revision 5 to broken revision 6 |
| Finished | 07:35:27, revision 5, rollout `COMPLETED` |
| Failed tasks seen | at least 2 before ECS rolled back |
| ECS event | `rolling back to deployment ...` |
| `/ready` probes during the drill | 66 succeeded, 0 failed |
| Afterwards | broken revision deregistered |

Rollback took about 11.5 minutes. The old task served throughout.

## Images in ECR

| Commit tag | Digest | Size |
|---|---|---|
| `c51f66aa1ebd3d741522ad6043aa1114ec9b13d9` | `sha256:255703a987a37418ceb0f938f46fda35c53bda953018b669463e83c0b8ca2766` | 98.8 MB |
| `82d482e456e0748a570bb78a9cfdcc674dbed42b` | `sha256:81530c310c58a71801e813bbf89578cdf1f9187d4a04ca81c04e44941e170eb1` | 98.8 MB |

The ECR scan of the first release completed with no findings.

## Live checks (first release)

`scripts/verify_app.py` passed every check: `/health`, `/ready`, `/api/info` commit and version, security
headers, 404 for an unknown path and HTTP 301 to HTTPS. A TLS 1.1 connection was refused. The certificate was
issued by Amazon for `app.ju25.uk`, valid to 2027-06-20. The target was healthy. Cross-origin reads of
`/api/info` are allowed for `https://projects.ju25.uk` and refused (403) for other origins.

## Resource use

| Measurement | Value |
|---|---|
| Hosted runner at 0.25 CPU: time to ready, memory | 10 s, 108.9 MiB of 512 MiB |
| Fargate application start, from the logs | 12 s on the first release; 22 to 24 s on three later starts |
| `ERROR` entries found in the log group | none |

CloudWatch, 06:00 to 08:00, a period with releases, rollbacks and deliberate stops:

| Measure | Reading |
|---|---|
| Memory, average and maximum | 19.0% and 22.7% |
| CPU, average and maximum | 4.6% and 99.7% |
| Requests through the load balancer | 237 |
| Response time, 95th percentile | 0.065 s |
| 5xx from the service | none recorded |
| 5xx from the load balancer | 24; the service was deliberately stopped twice, and it answers 503 then |

The CloudWatch dashboard is named `container-delivery-platform` (CloudWatch → Dashboards, region
`ap-south-2`). Viewing it needs an AWS sign-in.

## Not tested

The destroy workflow, a load test, and the loss of an availability zone.
