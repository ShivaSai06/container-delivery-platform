"""Security properties of the bootstrap CloudFormation template."""

import re
import unittest

from cfn import actions, as_list, load_template, statements

PIPELINE_ROLES = ("PlanRole", "ApplyRole", "DeployRole")
TASK_ROLES = ("TaskExecutionRole", "TaskRole")
SUBJECT = "repo:${GitHubOwner}@${GitHubOwnerId}/${GitHubRepo}@${GitHubRepoId}:"


class BootstrapTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.template = load_template()
        cls.resources = cls.template["Resources"]

    def trust(self, role):
        document = self.resources[role]["Properties"]["AssumeRolePolicyDocument"]
        self.assertEqual(len(document["Statement"]), 1)
        return document["Statement"][0]

    def subjects(self, role):
        condition = self.trust(role)["Condition"]
        self.assertEqual(list(condition), ["StringEquals"], "no wildcard matching")
        values = as_list(condition["StringEquals"]["token.actions.githubusercontent.com:sub"])
        return {v["Fn::Sub"] for v in values}

    def all_statements(self):
        for role in PIPELINE_ROLES + TASK_ROLES:
            if "Policies" in self.resources[role]["Properties"]:
                for statement in statements(self.resources[role]):
                    yield role, statement

    def test_exactly_the_five_roles(self):
        roles = {n for n, r in self.resources.items() if r["Type"] == "AWS::IAM::Role"}
        self.assertEqual(roles, set(PIPELINE_ROLES + TASK_ROLES))

    def test_shared_oidc_provider_is_referenced_not_created(self):
        self.assertNotIn("AWS::IAM::OIDCProvider", {r["Type"] for r in self.resources.values()})
        for role in PIPELINE_ROLES:
            principal = self.trust(role)["Principal"]["Federated"]["Fn::Sub"]
            self.assertTrue(principal.endswith(":oidc-provider/token.actions.githubusercontent.com"))

    def test_pipeline_roles_trust_only_their_own_subjects(self):
        self.assertEqual(self.subjects("PlanRole"), {SUBJECT + "pull_request", SUBJECT + "ref:refs/heads/${MainBranch}"})
        self.assertEqual(self.subjects("ApplyRole"), {SUBJECT + "environment:${InfraEnvironmentName}"})
        self.assertEqual(self.subjects("DeployRole"), {SUBJECT + "environment:${ProductionEnvironmentName}"})
        for role in PIPELINE_ROLES:
            equals = self.trust(role)["Condition"]["StringEquals"]
            self.assertEqual(equals["token.actions.githubusercontent.com:aud"], "sts.amazonaws.com")

    def test_task_roles_are_for_ecs_in_this_account_only(self):
        for role in TASK_ROLES:
            with self.subTest(role=role):
                self.assertEqual(self.trust(role)["Principal"], {"Service": "ecs-tasks.amazonaws.com"})
                self.assertIn("aws:SourceAccount", self.trust(role)["Condition"]["StringEquals"])

    def test_the_application_has_no_aws_permissions(self):
        properties = self.resources["TaskRole"]["Properties"]
        self.assertNotIn("Policies", properties)
        self.assertNotIn("ManagedPolicyArns", properties)

    def test_no_role_can_manage_iam_or_use_service_wildcards(self):
        for role, statement in self.all_statements():
            for action in as_list(statement["Action"]):
                with self.subTest(role=role, action=action):
                    service, _, name = action.partition(":")
                    if service == "iam":
                        self.assertEqual(action, "iam:PassRole")
                    self.assertNotIn(service, {"sts", "organizations"})
                    self.assertNotIn(name, {"*", "Put*", "Delete*", "Create*", "Update*"})

    def test_pass_role_is_limited_to_the_task_roles_and_ecs(self):
        found = 0
        for role, statement in self.all_statements():
            if "iam:PassRole" in as_list(statement["Action"]):
                found += 1
                with self.subTest(role=role):
                    self.assertEqual(
                        [r["Fn::GetAtt"] for r in statement["Resource"]],
                        ["TaskExecutionRole.Arn", "TaskRole.Arn"])
                    self.assertEqual(
                        statement["Condition"], {"StringEquals": {"iam:PassedToService": "ecs-tasks.amazonaws.com"}})
        self.assertEqual(found, 2)

    def test_plan_role_is_read_only(self):
        for action in actions(self.resources["PlanRole"]):
            with self.subTest(action=action):
                self.assertRegex(action.partition(":")[2], r"^(Get|List|Describe)")

    def test_deploy_role_cannot_change_infrastructure(self):
        allowed = {"ecr", "ecs", "iam", "logs"}
        for action in actions(self.resources["DeployRole"]):
            with self.subTest(action=action):
                self.assertIn(action.partition(":")[0], allowed)
                self.assertNotRegex(action, r":(Delete|CreateCluster|CreateService|CreateRepository|RunTask)")

    def test_network_changes_require_the_project_tag(self):
        for statement in statements(self.resources["ApplyRole"]):
            changing = [a for a in as_list(statement["Action"])
                        if a.startswith("ec2:") and not a.startswith("ec2:Describe")]
            if changing:
                with self.subTest(sid=statement["Sid"]):
                    self.assertRegex(str(statement.get("Condition")), r"aws:(Request|Resource)Tag/Project|ec2:CreateAction")

    def test_state_bucket_is_private_versioned_encrypted_and_kept(self):
        bucket = self.resources["StateBucket"]
        properties = bucket["Properties"]
        self.assertEqual(bucket["DeletionPolicy"], "Retain")
        self.assertEqual(properties["VersioningConfiguration"]["Status"], "Enabled")
        self.assertEqual(len(properties["PublicAccessBlockConfiguration"]), 4)
        self.assertTrue(all(properties["PublicAccessBlockConfiguration"].values()))
        encryption = properties["BucketEncryption"]["ServerSideEncryptionConfiguration"][0]
        self.assertEqual(encryption["ServerSideEncryptionByDefault"]["SSEAlgorithm"], "AES256")

    def test_no_account_id_is_written_in_the_template(self):
        self.assertIsNone(re.search(r"(?<!\d)\d{12}(?!\d)", str(self.template)))


if __name__ == "__main__":
    unittest.main()
