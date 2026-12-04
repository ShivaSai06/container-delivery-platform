# Offline tests: the AWS provider is mocked, so nothing is created.

mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["ap-south-2a", "ap-south-2b", "ap-south-2c"] }
  }

  mock_data "aws_caller_identity" {
    defaults = { account_id = "111111111111" }
  }

  mock_resource "aws_acm_certificate" {
    defaults = { arn = "arn:aws:acm:ap-south-2:111111111111:certificate/example" }
  }

  mock_resource "aws_acm_certificate_validation" {
    defaults = { certificate_arn = "arn:aws:acm:ap-south-2:111111111111:certificate/example" }
  }

  mock_resource "aws_lb" {
    defaults = {
      arn        = "arn:aws:elasticloadbalancing:ap-south-2:111111111111:loadbalancer/app/example/1"
      arn_suffix = "app/example/1"
      dns_name   = "example.ap-south-2.elb.amazonaws.com"
    }
  }

  mock_resource "aws_lb_target_group" {
    defaults = {
      arn        = "arn:aws:elasticloadbalancing:ap-south-2:111111111111:targetgroup/example/1"
      arn_suffix = "targetgroup/example/1"
    }
  }

  mock_resource "aws_ecr_repository" {
    defaults = { repository_url = "111111111111.dkr.ecr.ap-south-2.amazonaws.com/container-delivery-platform" }
  }

  mock_resource "aws_ecs_cluster" {
    defaults = { id = "arn:aws:ecs:ap-south-2:111111111111:cluster/container-delivery-platform" }
  }

  mock_resource "aws_ecs_task_definition" {
    defaults = { arn = "arn:aws:ecs:ap-south-2:111111111111:task-definition/container-delivery-platform:1" }
  }
}

variables {
  domain_name = "app.example.com"
}

run "starts_with_nothing_running_and_rolls_back_bad_releases" {
  assert {
    condition     = aws_ecs_service.app.desired_count == 0
    error_message = "Provisioning must not start a task."
  }

  assert {
    condition     = aws_ecs_service.app.deployment_circuit_breaker[0].enable && aws_ecs_service.app.deployment_circuit_breaker[0].rollback
    error_message = "The circuit breaker with rollback must be on."
  }
}

run "uses_a_small_arm64_task_that_is_locked_down" {
  assert {
    condition = (
      aws_ecs_task_definition.app.cpu == "256" &&
      aws_ecs_task_definition.app.memory == "512" &&
      aws_ecs_task_definition.app.runtime_platform[0].cpu_architecture == "ARM64"
    )
    error_message = "The task must be 0.25 vCPU, 512 MiB, ARM64."
  }

  assert {
    condition = alltrue([
      jsondecode(aws_ecs_task_definition.app.container_definitions)[0].user == "10001",
      jsondecode(aws_ecs_task_definition.app.container_definitions)[0].readonlyRootFilesystem,
      contains(jsondecode(aws_ecs_task_definition.app.container_definitions)[0].linuxParameters.capabilities.drop, "ALL"),
    ])
    error_message = "The container must be non-root, read-only and without capabilities."
  }
}

# ECS returns these defaults. Leaving any out makes every plan replace the task definition.
run "states_the_defaults_ecs_would_otherwise_add" {
  assert {
    condition = alltrue([
      jsondecode(aws_ecs_task_definition.app.container_definitions)[0].portMappings[0].hostPort == 8080,
      length(jsondecode(aws_ecs_task_definition.app.container_definitions)[0].linuxParameters.capabilities.add) == 0,
      length(jsondecode(aws_ecs_task_definition.app.container_definitions)[0].systemControls) == 0,
      length(jsondecode(aws_ecs_task_definition.app.container_definitions)[0].volumesFrom) == 0,
    ])
    error_message = "State hostPort, capabilities.add, systemControls and volumesFrom explicitly."
  }
}

run "only_the_load_balancer_reaches_the_task" {
  assert {
    condition = (
      aws_vpc_security_group_ingress_rule.task_from_alb.referenced_security_group_id == aws_security_group.alb.id &&
      aws_vpc_security_group_ingress_rule.task_from_alb.cidr_ipv4 == null &&
      aws_vpc_security_group_ingress_rule.task_from_alb.from_port == 8080
    )
    error_message = "The task must accept port 8080 from the load balancer's group only."
  }
}

run "serves_https_and_redirects_http" {
  assert {
    condition     = aws_lb_listener.https.protocol == "HTTPS" && strcontains(aws_lb_listener.https.ssl_policy, "TLS13")
    error_message = "HTTPS with a modern TLS policy is required."
  }

  assert {
    condition     = aws_lb_listener.http.default_action[0].type == "redirect" && aws_lb_listener.http.default_action[0].redirect[0].protocol == "HTTPS"
    error_message = "HTTP must only redirect."
  }

  assert {
    condition     = output.app_url == "https://app.example.com"
    error_message = "The address must be the stable hostname."
  }
}

run "images_cannot_be_overwritten_and_logs_expire" {
  assert {
    condition     = aws_ecr_repository.app.image_tag_mutability == "IMMUTABLE" && aws_ecr_repository.app.image_scanning_configuration[0].scan_on_push
    error_message = "Tags must be immutable and images scanned on push."
  }

  assert {
    condition     = aws_cloudwatch_log_group.app.retention_in_days == 7
    error_message = "Logs must expire."
  }
}

run "rejects_a_url_as_domain_name" {
  command = plan

  variables {
    domain_name = "https://app.example.com"
  }

  expect_failures = [var.domain_name]
}
