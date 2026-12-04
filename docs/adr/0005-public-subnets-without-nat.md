# 0005. Public subnets without a NAT gateway

Status: Accepted. Recorded 4 December 2026.

## Context

The task needs outbound HTTPS to pull its image from ECR and to send logs to CloudWatch. In private subnets that
requires a NAT gateway (over USD 30 a month plus data at list price, more than the task itself) or several interface VPC
endpoints (roughly USD 7 to 10 a month each, per zone).

## Decision

The task runs in a public subnet with `assign_public_ip = true`. The address is used only for outbound traffic.

- Its security group admits port 8080 **only from the load balancer's security group**.
- Its egress is limited to port 443.
- The task runs as a non-root user with a read-only root filesystem and no Linux capabilities.

## Consequences

- No inbound path to the task except through the load balancer, but the task does have a public address, which
  some policies forbid outright.
- One extra public IPv4 charge (about USD 3.65 a month) while the task runs.
- Egress on 443 to anywhere: a compromised process could call out over HTTPS.

## Rejected

- **Private subnets with a NAT gateway.** The standard pattern; the cost is not justified here.
- **Private subnets with VPC endpoints** for ECR (API and DKR), S3 and CloudWatch Logs. Tighter egress, but four
  endpoints cost more than the task itself.
