# Deliberately no ARNs: they contain the account ID and pipeline logs are public.

output "app_url" {
  description = "Stable public address of the service."
  value       = "https://${var.domain_name}"
}

output "load_balancer_dns_name" {
  description = "Target of the DNS CNAME record."
  value       = aws_lb.app.dns_name
}

output "ecr_repository_name" {
  value = aws_ecr_repository.app.name
}

output "cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "service_name" {
  value = aws_ecs_service.app.name
}

output "log_group_name" {
  value = aws_cloudwatch_log_group.app.name
}
