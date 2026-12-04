# Destroy safely

**Not exercised.** The destroy workflow has never been run against this platform. Treat this as a reviewed plan,
not a proven procedure, and read the plan output before approving.

## Before

1. Save evidence you want to keep: workflow logs expire, and the log group and dashboard are deleted.
2. Confirm you are destroying this project only. The workflow's Terraform state covers only
   `container-delivery-platform` resources.

## Steps

The full list, with commands, is in [cleanup](../cleanup.md). In short:

1. Delete the `app` CNAME first, so no name points at a load balancer you no longer own.
2. `gh workflow run terraform-destroy.yml -f confirm="destroy container-delivery-platform"` and approve `infra`.
   **Read the plan**: it must list only this project's resources. ECR images are deleted with the repository.
3. Delete the ACM validation CNAME.
4. `gh variable set DEPLOY_ENABLED --body false`, so no workflow tries to release.

## Leave alone

- The shared GitHub OIDC provider: other projects use it.
- Service-linked roles created by AWS.
- The Terraform state bucket, unless you are certain; it is retained by the bootstrap stack on purpose.

## Check afterwards

No load balancer, ECS cluster, ECR repository or VPC named `container-delivery-platform` in `ap-south-2`. Check
Billing a few days later.
