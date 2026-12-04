# Partial configuration: the bucket comes from the bootstrap stack and is given
# at init time, so no account-specific value is committed.
#
#   terraform init -backend-config="bucket=<StateBucketName>" -backend-config="region=ap-south-2"
terraform {
  backend "s3" {
    key          = "container-delivery-platform/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}
