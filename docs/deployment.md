# Deployment

Complete [bootstrap](bootstrap.md) first.

## Infrastructure

1. `gh workflow run terraform-apply.yml`, read the plan, approve `infra`.
2. Apply waits for the certificate. Add the validation CNAME as **DNS only**:

   ```bash
   aws acm list-certificates --region ap-south-2
   aws acm describe-certificate --region ap-south-2 --certificate-arn <arn> \
     --query 'Certificate.DomainValidationOptions[].ResourceRecord'
   ```

3. When it finishes, add a **DNS only** CNAME from your hostname to the load balancer name in the run summary.

Add records only; do not edit existing ones. Keep the validation record so the certificate can renew.

## First and later releases

`gh workflow run deliver.yml`, or merge a change under `app/`. Approve `production`. The job pushes the image,
registers a task definition, sets the service to one task, waits, verifies and prints the logs.

**A release starts a stopped service.** Stop it again afterwards if you do not want it running.

## Check by hand

```bash
python3 scripts/verify_app.py --url https://app.example.com --commit <sha> --version <version>
```

## Change the infrastructure

Pull request → read the plan → merge → approve `infra`. A change to the task definition takes effect at the next
release.
