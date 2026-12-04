"""Repository hygiene: required documents, working relative links, and nothing that identifies an AWS account or leaks a credential."""

import json
import pathlib
import re
import subprocess
import unittest

from cfn import load_template

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOCS = [
    "README.md", "docs/architecture.md", "docs/bootstrap.md", "docs/deployment.md",
    "docs/security.md", "docs/ci-cd.md", "docs/troubleshooting.md", "docs/rollback.md",
    "docs/cost.md", "docs/cleanup.md", "docs/limitations.md", "docs/extending.md", "docs/interview-prep.md",
    "docs/evidence/README.md",
]
# 111111111111 and 123456789012 are documentation placeholders.
PLACEHOLDER_IDS = {"111111111111", "123456789012"}


def repository_files():
    """Tracked and untracked files, minus everything .gitignore excludes."""
    listing = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        cwd=ROOT, capture_output=True, text=True, check=True,
    ).stdout.splitlines()
    return [ROOT / name for name in listing if (ROOT / name).is_file()]


class RepositoryTests(unittest.TestCase):
    def test_required_documents_exist(self):
        for name in DOCS:
            with self.subTest(document=name):
                self.assertTrue((ROOT / name).is_file())

    def test_relative_markdown_links_resolve(self):
        for path in repository_files():
            if path.suffix != ".md":
                continue
            for target in re.findall(r"\]\(([^)\s]+)\)", path.read_text(encoding="utf-8")):
                if re.match(r"[a-z]+:|#", target):
                    continue
                with self.subTest(file=str(path.relative_to(ROOT)), link=target):
                    self.assertTrue((path.parent / target.split("#")[0]).exists())

    def test_example_parameters_match_the_bootstrap_template(self):
        template = load_template()
        example = json.loads((ROOT / "infra/bootstrap/parameters.example.json").read_text())
        names = {item["ParameterKey"] for item in example}
        required = {name for name, spec in template["Parameters"].items() if "Default" not in spec}
        self.assertLessEqual(required, names)
        self.assertLessEqual(names, set(template["Parameters"]))

    def test_no_account_ids_or_credentials(self):
        for path in repository_files():
            if path.name in {"package-lock.json", ".terraform.lock.hcl"}:
                continue
            body = path.read_text(encoding="utf-8", errors="ignore")
            with self.subTest(file=str(path.relative_to(ROOT))):
                ids = set(re.findall(r"(?<![\w.])\d{12}(?![\w.])", body)) - PLACEHOLDER_IDS
                self.assertEqual(ids, set())
                self.assertNotRegex(body, r"\b(AKIA|ASIA)[0-9A-Z]{16}\b")
                self.assertNotRegex(body, r"-----BEGIN [A-Z ]*PRIVATE KEY-----")

    def test_private_planning_file_is_not_here(self):
        names = {p.name for p in repository_files()}
        self.assertNotIn("portfolio-implementation-plan.md", names)


if __name__ == "__main__":
    unittest.main()
