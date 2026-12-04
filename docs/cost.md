# Cost

List prices for `ap-south-2` from the AWS Price List API, December 2026, using 730 hours a month. These are
**estimates**, not a measured bill.

| Item | Price | Running | Stopped (0 tasks) |
|---|---|---|---|
| Application Load Balancer | USD 0.0239/hour, plus capacity units | 17.45 | 17.45 |
| Two public IPv4 addresses of the load balancer | USD 0.005/hour each | 7.30 | 7.30 |
| Fargate ARM64, 0.25 vCPU | USD 0.02383 per vCPU-hour | 4.35 | 0 |
| Fargate ARM64, 0.5 GB | USD 0.00261 per GB-hour | 0.95 | 0 |
| Task public IPv4 | USD 0.005/hour | 3.65 | 0 |
| ECR, logs, dashboard, state | small | under 0.20 | under 0.20 |
| **Per month** | | **about 34** | **about 25** |

For comparison, the same task on x86 would cost about USD 9.47 a month instead of 5.30.

## What keeps charging

**Stopping the service does not stop the load balancer.** To reach near zero, destroy the platform
([cleanup](cleanup.md)); the repository can rebuild it. ECR images, S3 state and logs also remain until removed.

## Free plan note

This account uses credits and has a fixed end date. The running cost fits inside the credits for the
demonstration period. Nothing here changes the billing plan.
