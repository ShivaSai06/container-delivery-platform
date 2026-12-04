# Uses only the metrics AWS publishes for free.
locals {
  service_dimensions = ["ClusterName", aws_ecs_cluster.main.name, "ServiceName", aws_ecs_service.app.name]
  alb_dimensions     = ["LoadBalancer", aws_lb.app.arn_suffix]

  widgets = [
    { title = "Task CPU (%)", stat = "Average", metrics = [concat(["AWS/ECS", "CPUUtilization"], local.service_dimensions)] },
    { title = "Task memory (%)", stat = "Average", metrics = [concat(["AWS/ECS", "MemoryUtilization"], local.service_dimensions)] },
    { title = "Requests", stat = "Sum", metrics = [concat(["AWS/ApplicationELB", "RequestCount"], local.alb_dimensions)] },
    { title = "5xx responses", stat = "Sum", metrics = [
      concat(["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count"], local.alb_dimensions),
      concat(["AWS/ApplicationELB", "HTTPCode_ELB_5XX_Count"], local.alb_dimensions),
    ] },
    { title = "Response time (s)", stat = "p95", metrics = [concat(["AWS/ApplicationELB", "TargetResponseTime"], local.alb_dimensions)] },
    { title = "Healthy targets", stat = "Minimum", metrics = [
      concat(["AWS/ApplicationELB", "HealthyHostCount", "TargetGroup", aws_lb_target_group.app.arn_suffix], local.alb_dimensions),
    ] },
  ]
}

resource "aws_cloudwatch_dashboard" "app" {
  dashboard_name = var.project_name

  dashboard_body = jsonencode({
    widgets = [
      for i, widget in local.widgets : {
        type   = "metric"
        x      = (i % 2) * 12
        y      = floor(i / 2) * 6
        width  = 12
        height = 6
        properties = {
          title   = widget.title
          region  = var.aws_region
          stat    = widget.stat
          period  = 60
          view    = "timeSeries"
          metrics = widget.metrics
        }
      }
    ]
  })
}
