# Cleanup

**Deletion is irreversible.** Save any evidence first.

1. Delete the `app` CNAME from DNS, so no record points at a load balancer you no longer own.
2. `gh workflow run terraform-destroy.yml -f confirm="destroy container-delivery-platform"`, approve `infra`.
   This deletes the images too.
3. Delete the `_...app` ACM validation CNAME.
4. `gh variable set DEPLOY_ENABLED --body false`
5. Optional: deregister old task definition revisions (they cost nothing).
6. Optional: `aws cloudformation delete-stack --region ap-south-2 --stack-name container-delivery-platform-bootstrap`.
   The state bucket is retained; empty and delete it in the console if you are sure.

**Leave alone:** the shared GitHub OIDC provider and the service-linked roles.

Check afterwards: no load balancer, ECS cluster, ECR repository or VPC named `container-delivery-platform`, and
review Billing a few days later.
