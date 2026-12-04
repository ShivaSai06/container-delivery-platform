# 0003. Put an Application Load Balancer in front of the task

Status: Accepted. Recorded 4 December 2026.

## Context

A Fargate task gets a new IP address on every release, restart and rollback. The first plan used the task's
public IP with no load balancer. That address cannot carry a DNS name or a certificate, and every release would
break clients.

## Decision

An internet-facing Application Load Balancer with:

- an ACM certificate for `app.ju25.uk`, TLS policy `ELBSecurityPolicy-TLS13-1-2-2021-06` (TLS 1.2 and 1.3);
- an HTTP listener that only redirects to HTTPS;
- a target group that health-checks `/ready` every 15 s (2 passes to receive traffic, 3 failures to stop) and
  waits 20 s to drain a deregistered task.

## Consequences

- One stable name, HTTPS with a free certificate, and releases without downtime: the old task serves until the
  new one passes `/ready`.
- The biggest cost: about USD 25 a month **even with the service stopped** (the load balancer hours and its two
  public IPv4 addresses). See [cost](../cost.md).
- Traffic from the load balancer to the task is plain HTTP inside the VPC. Recorded in
  [limitations](../limitations.md).

## Rejected

- **Public IP only.** About USD 9 a month, but no stable name, no HTTPS and clients must find the new address.
- **API Gateway with a VPC link and service discovery.** Cheaper at low traffic, but more moving parts.
- **CloudFront in front of the load balancer.** Useful later for caching and WAF; not needed for an API.
