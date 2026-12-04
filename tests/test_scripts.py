"""Run the pipeline scripts against a fake `aws` command that only records calls."""

import json
import os
import pathlib
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
NEW = "arn:aws:ecs:ap-south-2:111111111111:task-definition/container-delivery-platform:8"
OLD = "arn:aws:ecs:ap-south-2:111111111111:task-definition/container-delivery-platform:7"
IMAGE = "111111111111.dkr.ecr.ap-south-2.amazonaws.com/container-delivery-platform@sha256:" + "a" * 64
COMMIT = "0123456789abcdef0123456789abcdef01234567"
CURRENT = {
    "family": "container-delivery-platform", "revision": 7, "status": "ACTIVE",
    "taskDefinitionArn": OLD, "requiresAttributes": [], "compatibilities": ["FARGATE"],
    "executionRoleArn": "arn:aws:iam::111111111111:role/exec", "networkMode": "awsvpc",
    "cpu": "256", "memory": "512", "requiresCompatibilities": ["FARGATE"],
    "containerDefinitions": [{"name": "app", "image": "old", "essential": True}],
    "volumes": [{"name": "tmp"}],
}
FAKE_AWS = """#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAKE/calls"
case "$1 $2" in
  "ecs describe-task-definition") cat "$FAKE/current.json" ;;
  "ecs register-task-definition")
    while [ $# -gt 0 ]; do [ "$1" = --cli-input-json ] && printf '%s' "$2" > "$FAKE/registered.json"; shift; done
    echo "$FAKE_NEW" ;;
  "ecs update-service") echo ok ;;
  "ecs describe-services") echo "$FAKE_ROLLOUT" ;;
  "ecs list-tasks") echo "$FAKE_TASK" ;;
  "logs get-log-events") printf '%s\\n' "$FAKE_LOGS" ;;
  "ecr describe-images")
    if [ -n "$FAKE_DIGEST" ] || [ -f "$FAKE/pushed" ]; then echo "sha256:abc"; else
      echo "ImageNotFoundException" >&2; exit 254; fi ;;
  "ecr describe-repositories") echo "111111111111.dkr.ecr.ap-south-2.amazonaws.com/container-delivery-platform" ;;
  "ecr get-login-password") echo token ;;
esac
"""
FAKE_CURL = """#!/usr/bin/env bash
count=$(($(cat "$FAKE/curl_count" 2>/dev/null || echo 0) + 1))
echo "$count" > "$FAKE/curl_count"
read -r -a answers <<< "$FAKE_STATUSES"
last=$((${#answers[@]} - 1))
printf '%s' "${answers[$((count - 1))]:-${answers[$last]}}"
"""
FAKE_DOCKER = """#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >> "$FAKE/calls"
[ "$1" = push ] && touch "$FAKE/pushed"
exit 0
"""


class ScriptTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = pathlib.Path(self.tmp.name)
        for name, body in (("aws", FAKE_AWS), ("docker", FAKE_DOCKER), ("curl", FAKE_CURL)):
            (self.dir / name).write_text(body)
            (self.dir / name).chmod(0o755)
        (self.dir / "current.json").write_text(json.dumps(CURRENT))

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, name, *args, **env):
        environment = {
            "PATH": f"{self.dir}{os.pathsep}{os.environ['PATH']}",
            "FAKE": str(self.dir), "FAKE_NEW": NEW, "FAKE_ROLLOUT": f"{NEW}\tCOMPLETED\t1",
            "FAKE_TASK": "arn:aws:ecs:ap-south-2:111111111111:task/c/taskid123",
            "FAKE_LOGS": "Started DeliveryApplication in 40 seconds", "FAKE_DIGEST": "",
            "CLUSTER": "c", "SERVICE": "s", "FAMILY": "container-delivery-platform",
            "LOG_GROUP": "/ecs/x", "REPOSITORY": "container-delivery-platform",
            "POLL_SECONDS": "0", "POLL_LIMIT": "3",
            **env,
        }
        return subprocess.run(
            ["bash", str(ROOT / "scripts" / name), *args],
            env=environment, capture_output=True, text=True, timeout=30,
        )

    def calls(self):
        path = self.dir / "calls"
        return path.read_text().splitlines() if path.exists() else []

    def test_release_registers_the_image_by_digest_and_keeps_the_rest(self):
        result = self.run_script("deploy_service.sh", IMAGE)

        self.assertEqual(result.returncode, 0, result.stderr)
        registered = json.loads((self.dir / "registered.json").read_text())
        self.assertEqual(registered["containerDefinitions"][0]["image"], IMAGE)
        self.assertEqual(registered["volumes"], [{"name": "tmp"}])
        self.assertEqual(registered["cpu"], "256")
        for generated in ("revision", "status", "taskDefinitionArn", "compatibilities", "requiresAttributes"):
            self.assertNotIn(generated, registered)
        self.assertTrue(any("update-service" in c and "--desired-count 1" in c and NEW in c for c in self.calls()))

    def test_release_never_prints_account_identifiers(self):
        result = self.run_script("deploy_service.sh", IMAGE)
        self.assertNotIn("111111111111", result.stdout + result.stderr)

    def test_release_refuses_an_image_that_is_not_pinned_by_digest(self):
        result = self.run_script("deploy_service.sh", "repo/image:latest")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.calls(), [])

    def test_release_fails_when_ecs_rolls_back(self):
        result = self.run_script("deploy_service.sh", IMAGE, FAKE_ROLLOUT=f"{OLD}\tIN_PROGRESS\t1")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("rolled back", result.stderr)

    def test_release_fails_when_the_rollout_fails(self):
        result = self.run_script("deploy_service.sh", IMAGE, FAKE_ROLLOUT=f"{NEW}\tFAILED\t0")
        self.assertNotEqual(result.returncode, 0)

    def test_release_fails_when_the_rollout_never_finishes(self):
        result = self.run_script("deploy_service.sh", IMAGE, FAKE_ROLLOUT=f"{NEW}\tIN_PROGRESS\t0")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("did not finish", result.stderr)

    def test_stop_waits_until_nothing_is_running(self):
        result = self.run_script("service_count.sh", "0", FAKE_ROLLOUT=f"{NEW}\tCOMPLETED\t0")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(any("--desired-count 0" in c for c in self.calls()))

    def test_stop_fails_if_a_task_keeps_running(self):
        self.assertNotEqual(self.run_script("service_count.sh", "0").returncode, 0)

    def test_start_waits_for_a_running_task(self):
        result = self.run_script("service_count.sh", "1")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_only_zero_or_one_task_is_accepted(self):
        for value in ("2", "", "-1", "1; rm -rf /"):
            with self.subTest(value=value):
                self.assertNotEqual(self.run_script("service_count.sh", value).returncode, 0)
        self.assertEqual(self.calls(), [])

    def test_expected_status_is_retried_until_it_appears(self):
        result = self.run_script("expect_status.sh", "https://x/ready", "503", FAKE_STATUSES="200 200 503")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("503", result.stdout)

    def test_expected_status_gives_up(self):
        result = self.run_script("expect_status.sh", "https://x/ready", "503", FAKE_STATUSES="200")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("200", result.stdout + result.stderr)

    def test_logs_are_read_from_the_running_task(self):
        result = self.run_script("show_logs.sh")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Started DeliveryApplication", result.stdout)
        self.assertTrue(any("--log-stream-name app/app/taskid123" in c for c in self.calls()))

    def test_logs_check_fails_without_a_startup_line(self):
        self.assertNotEqual(self.run_script("show_logs.sh", FAKE_LOGS="nothing useful").returncode, 0)

    def test_push_uploads_a_new_commit(self):
        result = self.run_script("push_image.sh", "local:build", COMMIT)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(any(c.startswith("docker push") and c.endswith(f":{COMMIT}") for c in self.calls()))
        self.assertTrue(result.stdout.strip().endswith("container-delivery-platform@sha256:abc"))

    def test_push_reuses_an_image_already_published_for_the_commit(self):
        result = self.run_script("push_image.sh", "local:build", COMMIT, FAKE_DIGEST="yes")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(any(c.startswith("docker push") for c in self.calls()))

    def test_push_requires_a_full_commit_sha(self):
        self.assertNotEqual(self.run_script("push_image.sh", "local:build", "latest").returncode, 0)
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
