"""Workflows must be pinned, least-privileged and consistent with the IAM trust
policies in the bootstrap template."""

import pathlib
import re
import subprocess
import sys
import unittest

import yaml

from cfn import load_template

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIRECTORY = ROOT / ".github/workflows"
EXPECTED = {
    "validate.yml", "terraform-plan.yml", "terraform-apply.yml", "terraform-destroy.yml",
    "deliver.yml", "rollback.yml", "start.yml", "stop.yml",
}


def load(path):
    workflow = yaml.safe_load(path.read_text(encoding="utf-8"))
    # YAML 1.1 reads the key "on" as the boolean True.
    workflow["on"] = workflow.pop(True, workflow.get("on"))
    return workflow


class WorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workflows = {p.name: load(p) for p in sorted(DIRECTORY.glob("*.yml"))}
        parameters = load_template()["Parameters"]
        cls.infra = parameters["InfraEnvironmentName"]["Default"]
        cls.production = parameters["ProductionEnvironmentName"]["Default"]

    def jobs(self):
        for name, workflow in self.workflows.items():
            for job_id, job in workflow["jobs"].items():
                yield name, job_id, job

    def steps(self):
        for name, job_id, job in self.jobs():
            for step in job.get("steps", []):
                yield name, job_id, job, step

    def runs(self, name):
        return " ".join(s.get("run", "") for n, _, _, s in self.steps() if n == name)

    def test_all_workflows_exist(self):
        self.assertEqual(set(self.workflows), EXPECTED)

    def test_third_party_actions_are_pinned_to_commit_shas(self):
        for name, job_id, _, step in self.steps():
            uses = step.get("uses")
            if uses and not uses.startswith("./"):
                with self.subTest(workflow=name, job=job_id, uses=uses):
                    self.assertRegex(uses, r"@[0-9a-f]{40}$")

    def test_default_token_is_read_only(self):
        for name, workflow in self.workflows.items():
            with self.subTest(workflow=name):
                self.assertEqual(workflow["permissions"], {"contents": "read"})

    def test_no_long_lived_aws_keys(self):
        for path in DIRECTORY.glob("*.yml"):
            with self.subTest(workflow=path.name):
                self.assertNotRegex(path.read_text(), r"(?i)aws-access-key-id|aws_secret_access_key|AKIA[0-9A-Z]{16}")

    def test_each_role_is_used_only_where_its_trust_policy_allows(self):
        allowed = {"AWS_PLAN_ROLE_ARN": None, "AWS_APPLY_ROLE_ARN": self.infra, "AWS_DEPLOY_ROLE_ARN": self.production}
        seen = set()
        for name, job_id, job, step in self.steps():
            if "configure-aws-credentials" not in step.get("uses", ""):
                continue
            with self.subTest(workflow=name, job=job_id):
                secret = re.fullmatch(r"\$\{\{ secrets\.(\w+) \}\}", step["with"]["role-to-assume"])[1]
                seen.add(secret)
                self.assertEqual(job.get("environment"), allowed[secret])
                self.assertEqual(job["permissions"].get("id-token"), "write")
                self.assertIs(step["with"]["mask-aws-account-id"], True)
        self.assertEqual(seen, set(allowed))

    def test_jobs_that_change_aws_run_only_from_main(self):
        for name, job_id, job in self.jobs():
            if job.get("environment") in (self.infra, self.production):
                with self.subTest(workflow=name, job=job_id):
                    self.assertIn("github.ref == 'refs/heads/main'", job["if"])
                    self.assertIn("vars.DEPLOY_ENABLED == 'true'", job["if"])

    def test_untrusted_expressions_never_reach_a_shell(self):
        for name, job_id, _, step in self.steps():
            with self.subTest(workflow=name, job=job_id, step=step.get("name")):
                self.assertNotRegex(step.get("run", ""), r"\$\{\{\s*(inputs|github\.event|github\.head_ref)")

    def test_the_image_published_is_the_image_that_was_scanned(self):
        validate = self.runs("validate.yml")
        self.assertLess(validate.index("docker build"), validate.index("smoke_container.sh"))
        self.assertLess(validate.index("smoke_container.sh"), validate.index("trivy\" image"))
        self.assertLess(validate.index("trivy\" image"), validate.index("docker save"))
        deliver = self.runs("deliver.yml")
        self.assertIn("docker load", deliver)
        self.assertNotIn("docker build", deliver)
        self.assertEqual(self.workflows["deliver.yml"]["jobs"]["release"]["needs"], "validate")

    def test_the_scan_fails_the_build_on_serious_findings(self):
        self.assertRegex(self.runs("validate.yml"), r"--severity HIGH,CRITICAL[\s\\]+--ignore-unfixed --exit-code 1")

    def test_every_release_is_verified_and_its_logs_read(self):
        for name in ("deliver.yml", "rollback.yml"):
            with self.subTest(workflow=name):
                runs = self.runs(name)
                self.assertLess(runs.index("deploy_service.sh"), runs.index("verify_app.py"))
                self.assertIn("show_logs.sh", runs)

    def test_nothing_builds_for_the_wrong_architecture(self):
        self.assertEqual(self.workflows["validate.yml"]["jobs"]["image"]["runs-on"], "ubuntu-24.04-arm")

    def test_pull_requests_from_forks_get_no_plan(self):
        condition = self.workflows["terraform-plan.yml"]["jobs"]["plan"]["if"]
        self.assertIn("github.event.pull_request.head.repo.full_name == github.repository", condition)

    def test_destroy_is_manual_confirmed_and_approved(self):
        workflow = self.workflows["terraform-destroy.yml"]
        self.assertEqual(list(workflow["on"]), ["workflow_dispatch"])
        self.assertTrue(workflow["on"]["workflow_dispatch"]["inputs"]["confirm"]["required"])
        self.assertIn("confirm", workflow["jobs"]["destroy"]["needs"])
        self.assertEqual(workflow["jobs"]["destroy"]["environment"], self.infra)

    def test_scripts_called_by_workflows_exist(self):
        for name, _, _, step in self.steps():
            for script in re.findall(r"scripts/\w+\.(?:sh|py)", step.get("run", "")):
                with self.subTest(workflow=name, script=script):
                    self.assertTrue((ROOT / script).is_file())

    def test_one_terraform_version_everywhere(self):
        floor = re.search(r'required_version = ">= ([\d.]+),', (ROOT / "infra/terraform/versions.tf").read_text())[1]
        versions = {s["with"]["terraform_version"] for *_, s in self.steps() if "setup-terraform" in s.get("uses", "")}
        self.assertEqual(versions, {floor})

    def test_the_version_script_reads_the_project_version(self):
        result = subprocess.run(
            [sys.executable, str(ROOT / "scripts/pom_version.py"), str(ROOT / "app/pom.xml")],
            capture_output=True, text=True, check=True)
        self.assertRegex(result.stdout.strip(), r"^\d+\.\d+\.\d+$")


if __name__ == "__main__":
    unittest.main()
