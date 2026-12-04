resource "aws_ecr_repository" "app" {
  #checkov:skip=CKV_AWS_136:AES256 is used; a customer KMS key adds cost for an image built from public source
  name                 = var.project_name
  image_tag_mutability = "IMMUTABLE"
  # Teardown is deliberate and confirmed; images can be rebuilt from Git.
  force_delete = true

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the ten newest images, enough to roll back"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}
