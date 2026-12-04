# AWS access failures (OIDC and ECR)

**Last exercised:** not as an incident. The trust conditions are checked by `tests/test_bootstrap.py` on every
pull request (`test_pipeline_roles_trust_only_their_own_subjects`).

## `Not authorized to perform sts:AssumeRoleWithWebIdentity`

The role trusts GitHub's OIDC provider only for this repository and a specific environment or event.

1. Which role and which job? The error is in the `configure-aws-credentials` step.
2. Check the repository still issues the **immutable** subject format, `repo:OWNER@ID/REPO@ID:...`, which the
   trust policies expect. If someone reset the customisation, every role is refused:

   ```bash
   gh api repos/ShivaSai06/container-delivery-platform/actions/oidc/customization/sub
   ```

3. Compare the job with the role it assumes:

   | Role | Trusted subject ends with |
   |---|---|
   | deploy | `:environment:production` |
   | apply | `:environment:infra` |
   | plan | `:pull_request` or `:ref:refs/heads/main` |

   A job without `environment: production` gets a different subject and is refused. That is the intent.
4. Check the role ARN secrets (`AWS_DEPLOY_ROLE_ARN` and the others) match the bootstrap stack outputs:

   ```bash
   aws cloudformation describe-stacks --region ap-south-2 \
     --stack-name container-delivery-platform-bootstrap --query 'Stacks[0].Outputs'
   ```

**Do not** widen the trust to `repo:...:*` to make it pass, and do not edit the shared OIDC provider: other
projects use it.

## ECR authentication or push fails

| Error | Cause | Fix |
|---|---|---|
| `no basic auth credentials` | `amazon-ecr-login` did not run, or ran for another region | check the step and `AWS_REGION` |
| `AccessDeniedException` on `PutImage` | The deploy role may push only to this repository | check `REPOSITORY` in `deliver.yml` |
| `tag invalid: The image tag ... already exists` | Tags are immutable | expected on a re-run; the workflow reuses the published image |

## `AccessDenied` during `terraform apply`

The apply role lists its actions explicitly. Add the **one** missing action to `infra/bootstrap/bootstrap.yaml`,
update the stack, and re-run. Do not attach a managed administrator policy.
