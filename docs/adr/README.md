# Architecture decision records

Each record states one decision, the context it was made in, what it costs and what was rejected.

Records 0001 to 0005 were written on 4 December 2026, after the platform was built. They record decisions already
taken in the Terraform and workflows, not plans. Record 0006 was written with the change it describes.

| # | Decision | Status |
|---|---|---|
| [0001](0001-deploy-by-image-digest.md) | Deploy by image digest, not tag | Accepted |
| [0002](0002-ecs-fargate.md) | Run on ECS Fargate (ARM64), not EKS or EC2 | Accepted |
| [0003](0003-application-load-balancer.md) | Put an Application Load Balancer in front of the task | Accepted |
| [0004](0004-one-task.md) | Run one task | Accepted |
| [0005](0005-public-subnets-without-nat.md) | Public subnets without a NAT gateway | Accepted |
| [0006](0006-serve-the-interface-from-the-service.md) | Serve a read-only interface from the service, with no AWS credentials | Accepted |

To change a decision, add a new record that supersedes the old one; do not rewrite history.
