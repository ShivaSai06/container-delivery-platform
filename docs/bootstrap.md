# Bootstrap

One-time setup. **Every step changes GitHub or AWS: review before running.**

## Prerequisites

- Credentials that may create CloudFormation stacks, S3 buckets and IAM roles.
- The GitHub OIDC provider `token.actions.githubusercontent.com` already in the account.
- The ECS and load balancing service-linked roles. A new account may lack the ECS one:

  ```bash
  aws iam get-role --role-name AWSServiceRoleForECS ||
    aws iam create-service-linked-role --aws-service-name ecs.amazonaws.com
  ```

## 1. Repository and IDs

```bash
gh repo create <owner>/container-delivery-platform --public --source . --remote origin
gh api repos/<owner>/container-delivery-platform --jq '{repo_id: .id, owner_id: .owner.id}'
gh api repos/<owner>/container-delivery-platform/actions/oidc/customization/sub
```

The last command should report the immutable subject format, `repo:OWNER@ID/REPO@ID`.

## 2. Review, then execute

```bash
aws cloudformation deploy --region ap-south-2 --stack-name container-delivery-platform-bootstrap \
  --template-file infra/bootstrap/bootstrap.yaml --capabilities CAPABILITY_NAMED_IAM \
  --no-execute-changeset --parameter-overrides \
  GitHubOwner=<owner> GitHubOwnerId=<id> GitHubRepo=container-delivery-platform GitHubRepoId=<id>
```

Read the change set. A first run shows seven additions: five roles, the state bucket and its policy.
Then run it again without `--no-execute-changeset`.

## 3. GitHub settings

Create environments `infra` and `production` with a required reviewer, both limited to `main`. Protect `main`
with the checks `Application tests`, `Container image`, `Terraform` and `Security scans`.

| Name | Kind | Value |
|---|---|---|
| `AWS_PLAN_ROLE_ARN` | repository secret | stack output |
| `AWS_APPLY_ROLE_ARN` | secret of `infra` | stack output |
| `AWS_DEPLOY_ROLE_ARN` | secret of `production` | stack output |
| `TF_STATE_BUCKET` | repository variable | stack output |
| `DOMAIN_NAME` | repository variable | for example `app.example.com` |
| `DEPLOY_ENABLED` | repository variable | `true` when ready |

Pipe secrets straight from the stack outputs into `gh secret set`, so they are never printed.
