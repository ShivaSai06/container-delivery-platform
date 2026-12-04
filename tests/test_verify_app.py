"""The live verification must fail loudly when the deployment is not what it claims."""

import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))

import verify_app  # noqa: E402

COMMIT = "0123456789abcdef"
PAGE = '<!doctype html><div id="root"></div>'
PAGE_HEADERS = {"content-type": "text/html;charset=UTF-8", "content-security-policy": "default-src 'none'; script-src 'self'"}
SECURITY = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "strict-transport-security": "max-age=31536000",
}


def fake(overrides=None):
    pages = {
        "https://app.example.com/health": (200, SECURITY, '{"status":"UP"}'),
        "https://app.example.com/ready": (200, SECURITY, '{"status":"UP"}'),
        "https://app.example.com/api/info": (200, SECURITY, '{"version":"1.0.0","commit":"%s"}' % COMMIT),
        "https://app.example.com/does-not-exist": (404, SECURITY, "{}"),
        "https://app.example.com/": (200, PAGE_HEADERS, PAGE),
        "http://app.example.com/health": (301, {"location": "https://app.example.com:443/health"}, ""),
        **(overrides or {}),
    }
    return lambda url, accept=None: pages[url]


def failures(fetch, url="https://app.example.com", commit=COMMIT, version="1.0.0"):
    return [name for name, ok, _ in verify_app.run_checks(url, commit, version, fetch) if not ok]


class VerifyAppTests(unittest.TestCase):
    def test_a_healthy_deployment_passes(self):
        self.assertEqual(failures(fake()), [])

    def test_the_wrong_commit_fails(self):
        self.assertEqual(failures(fake(), commit="ffff"), ["info"])

    def test_the_wrong_version_fails(self):
        self.assertEqual(failures(fake(), version="2.0.0"), ["info"])

    def test_an_unready_service_fails(self):
        broken = fake({"https://app.example.com/ready": (503, {}, '{"status":"DOWN"}')})
        self.assertEqual(failures(broken), ["ready"])

    def test_http_that_is_not_redirected_fails(self):
        broken = fake({"http://app.example.com/health": (200, {}, "")})
        self.assertEqual(failures(broken), ["http-redirects"])

    def test_missing_security_headers_fail(self):
        broken = fake({"https://app.example.com/api/info": (200, {}, '{"version":"1.0.0","commit":"%s"}' % COMMIT)})
        self.assertEqual(failures(broken), ["security-headers"])

    def test_a_missing_interface_fails(self):
        broken = fake({"https://app.example.com/": (200, {"content-type": "application/json"}, '{"service":"x"}')})
        self.assertEqual(failures(broken), ["interface"])

    def test_an_interface_allowing_inline_script_fails(self):
        loose = {**PAGE_HEADERS, "content-security-policy": "script-src 'self' 'unsafe-inline'"}
        self.assertEqual(failures(fake({"https://app.example.com/": (200, loose, PAGE)})), ["interface"])

    def test_connection_errors_are_reported_not_raised(self):
        def refuse(url, accept=None):
            raise OSError("refused")

        self.assertIn("health", failures(refuse))

    def test_local_http_address_skips_the_redirect_check(self):
        pages = {
            f"http://127.0.0.1:8080{path}": fake()(f"https://app.example.com{path}")
            for path in ("/health", "/ready", "/api/info", "/does-not-exist", "/")
        }
        names = [n for n, _, _ in verify_app.run_checks("http://127.0.0.1:8080", COMMIT, "1.0.0", lambda url, accept=None: pages[url])]
        self.assertNotIn("http-redirects", names)


if __name__ == "__main__":
    unittest.main()
