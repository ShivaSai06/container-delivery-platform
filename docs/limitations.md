# Known limitations

- **Not highly available:** one task. A task failure means a short outage while ECS replaces it.
- No autoscaling, alarms or notifications; the dashboard must be looked at.
- Plain HTTP between the load balancer and the task.
- Task has a public IP (firewalled) instead of private subnets with NAT or endpoints.
- No WAF, rate limiting, access logs or flow logs.
- DNS records are added by hand; Terraform does not manage them.
- One environment, one region; approvals are self-approvals.
- The Trivy gate ignores vulnerabilities with no available fix.
- `apk upgrade` means two builds of one commit may differ; releases are still pinned by digest.
- Only ten images are kept, which bounds how far back a rollback can go.
- The destroy workflow has not been run.

## Next steps

Alarms with notification, two tasks across zones, autoscaling, a staging environment, signed images with an
SBOM, and blue/green releases.
