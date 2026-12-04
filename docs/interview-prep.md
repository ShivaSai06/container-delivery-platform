# Interview questions and answers

**Walk me through a release.**
Tests, an ARM build, a smoke test that mimics Fargate, a scan, an approval, a push tagged with the commit, a task
definition pinned to the digest, a service update, then a wait for that exact revision, live checks and logs.

**Why deploy by digest when the tag is immutable?**
A digest names the bytes. It stays correct even if someone changes the repository's tag settings or deletes and
re-pushes a tag.

**Task role against execution role?**
ECS uses the execution role to pull the image and write logs. The application's code gets the task role. This
application needs no AWS access, so its task role is empty.

**What does the circuit breaker do, and why is it not enough?**
It reverts a rollout whose tasks keep failing. It cannot tell that a healthy-looking build is the wrong one, and
the service ends up "stable" either way, so the pipeline also checks the revision and the reported commit.

**Health against readiness?**
Health asks whether to restart the process; readiness asks whether to send it traffic. Restarting a service
because a dependency is briefly down makes things worse.

**How is zero downtime achieved with one task?**
`minimumHealthyPercent` 100 and `maximumPercent` 200: the new task starts and passes health checks before the
old one drains.

**Why no NAT gateway?**
It costs more than everything else here. The task has a public IP for outbound traffic and a security group that
admits only the load balancer.

**Why ARM64?**
About 44 percent cheaper per hour than x86 for this size, and GitHub offers ARM runners, so there is no emulation.

**Why Terraform ignores the task definition?**
Two owners of one field fight. Terraform owns the shape of the service, the pipeline owns what runs in it.

**How would you debug a task that keeps restarting?**
Service events, the stopped task's reason and exit code, its log stream, then target health.

**How do you keep AWS keys out of CI?**
OIDC: GitHub signs a token naming the repository and environment, and STS returns temporary credentials.

**What would you change for production?**
Two or more tasks, autoscaling, alarms, private subnets, WAF, access logs, a staging environment and
independent reviewers.
