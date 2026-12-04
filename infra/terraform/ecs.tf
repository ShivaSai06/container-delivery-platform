# The roles are created by the bootstrap stack, so the pipeline never needs
# permission to create roles.
data "aws_caller_identity" "current" {}

locals {
  role_prefix = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:role/${var.project_name}"
  log_group   = "/ecs/${var.project_name}"
}

resource "aws_cloudwatch_log_group" "app" {
  #checkov:skip=CKV_AWS_158:Default encryption is enough for access logs of a demo service
  #checkov:skip=CKV_AWS_338:Short retention is a deliberate cost choice
  name              = local.log_group
  retention_in_days = var.log_retention_days
}

resource "aws_ecs_cluster" "main" {
  #checkov:skip=CKV_AWS_65:Container Insights is billed per metric; the free service metrics are used
  name = var.project_name
}

resource "aws_ecs_task_definition" "app" {
  family                   = var.project_name
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.task_cpu
  memory                   = var.task_memory
  execution_role_arn       = "${local.role_prefix}-task-execution"
  task_role_arn            = "${local.role_prefix}-task"

  runtime_platform {
    cpu_architecture        = "ARM64"
    operating_system_family = "LINUX"
  }

  # Writable scratch space for an otherwise read-only container.
  volume {
    name = "tmp"
  }

  container_definitions = jsonencode([{
    name      = "app"
    essential = true
    # A placeholder. The pipeline registers new revisions pinned to a digest.
    image                  = "${aws_ecr_repository.app.repository_url}:unreleased"
    user                   = "10001"
    readonlyRootFilesystem = true
    linuxParameters        = { capabilities = { add = [], drop = ["ALL"] } }
    stopTimeout            = 30
    portMappings           = [{ containerPort = 8080, hostPort = 8080, protocol = "tcp" }]
    systemControls         = []
    volumesFrom            = []
    mountPoints            = [{ sourceVolume = "tmp", containerPath = "/tmp" }]
    environment            = [{ name = "APP_ALLOWED_ORIGIN", value = var.allowed_origin }]
    healthCheck = {
      command     = ["CMD-SHELL", "wget -qO /dev/null http://127.0.0.1:8080/health || exit 1"]
      interval    = 15
      timeout     = 5
      retries     = 3
      startPeriod = 180
    }
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = local.log_group
        "awslogs-region"        = var.aws_region
        "awslogs-stream-prefix" = "app"
      }
    }
  }])
}

resource "aws_ecs_service" "app" {
  #checkov:skip=CKV_AWS_333:A public IP replaces a NAT gateway; the security group admits only the load balancer
  name            = var.project_name
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.app.arn
  launch_type     = "FARGATE"
  # Nothing runs until the first release.
  desired_count                      = 0
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200
  health_check_grace_period_seconds  = 180

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.task.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.app.arn
    container_name   = "app"
    container_port   = 8080
  }

  # Releases, rollbacks, start and stop belong to the pipeline.
  lifecycle {
    ignore_changes = [task_definition, desired_count]
  }

  depends_on = [aws_lb_listener.https, aws_cloudwatch_log_group.app]
}
