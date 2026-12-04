variable "project_name" {
  description = "Name of every resource and value of the Project tag. Must match ProjectName in the bootstrap stack."
  type        = string
  default     = "container-delivery-platform"

  validation {
    # Load balancer and target group names are limited to 32 characters.
    condition     = can(regex("^[a-z][a-z0-9-]{1,30}[a-z0-9]$", var.project_name))
    error_message = "project_name must be 3-32 characters: lowercase letters, digits and hyphens."
  }
}

variable "aws_region" {
  description = "Region for everything."
  type        = string
  default     = "ap-south-2"
}

variable "domain_name" {
  description = "Public hostname of the service, for example app.example.com. Its DNS is managed outside AWS."
  type        = string

  validation {
    condition     = can(regex("^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}$", var.domain_name))
    error_message = "domain_name must be a plain lowercase hostname."
  }
}

variable "vpc_cidr" {
  description = "Address range of the dedicated VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "task_cpu" {
  description = "Fargate CPU units. 256 is a quarter of a vCPU."
  type        = number
  default     = 256
}

variable "task_memory" {
  description = "Fargate memory in MiB. Raise only if measurements call for it."
  type        = number
  default     = 512
}

variable "log_retention_days" {
  description = "How long CloudWatch keeps application logs."
  type        = number
  default     = 7
}

variable "allowed_origin" {
  description = "The one website allowed to read /health and /api/info from a browser."
  type        = string
  default     = "https://projects.ju25.uk"
}
