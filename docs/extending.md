# Extending the platform

**Add an endpoint.** Write the integration test in `ApiIntegrationTest`, add the controller method, run
`mvn verify`, bump the version in `pom.xml`, open a pull request. Merging releases it.

**Add a view to the interface.** Add a component in `app/frontend/src/views`, a route in `VIEWS` in `App.tsx` and
a test in `src/test`. Label every panel with its source (live, recorded, explanation, simulation). Data that needs
AWS credentials stays out: show "Not collected" instead ([ADR 0006](adr/0006-serve-the-interface-from-the-service.md)).

**Add configuration.** Put an environment variable in the task definition in `ecs.tf`. For secrets, use Systems
Manager Parameter Store with `secrets` in the container definition and grant the execution role read access.
Never put secrets in the image or in `environment`.

**Add an AWS call from the application.** Add a policy to the `TaskRole` in the bootstrap stack, limited to the
exact resource. Review the change set.

**Run two tasks.** Change the pipeline's desired count in `deploy_service.sh` and `service_count.sh`, which
deliberately allow only 0 or 1 today. The subnets already span two zones.

**Add an alarm.** An `aws_cloudwatch_metric_alarm` on `HTTPCode_Target_5XX_Count` or `HealthyHostCount` with an
SNS email topic; add the matching permissions to the apply role.

**Add a database.** Put it in private subnets with its own security group that admits only the task group.
