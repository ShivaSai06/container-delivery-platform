#!/usr/bin/env python3
"""Check a running copy of the service from the outside. Needs no AWS access.

Usage: verify_app.py --url https://app.example.com --commit <sha> --version 1.0.0
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch(url, accept="application/json"):
    """Return (status, lower-cased headers, body) without following redirects."""
    opener = urllib.request.build_opener(_NoRedirect)
    request = urllib.request.Request(url, headers={"User-Agent": "deployment-smoke-test", "Accept": accept})
    try:
        response = opener.open(request, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        headers = {k.lower(): v for k, v in response.headers.items()}
        return response.getcode(), headers, response.read(100_000).decode("utf-8", "replace")


def run_checks(url, commit, version, fetch=fetch):
    """Return a list of (check name, passed, detail)."""
    parts = urllib.parse.urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}"

    def up(path):
        def check():
            status, _, body = fetch(base + path)
            return status == 200 and json.loads(body).get("status") == "UP", f"status {status}"
        return check

    def info():
        status, _, body = fetch(base + "/api/info")
        found = json.loads(body) if status == 200 else {}
        ok = found.get("commit") == commit and found.get("version") == version
        return ok, f"version {found.get('version')}, commit {found.get('commit')}"

    def security_headers():
        headers = fetch(base + "/api/info")[1]
        required = ["x-content-type-options", "x-frame-options"]
        if parts.scheme == "https":
            required.append("strict-transport-security")
        missing = [name for name in required if name not in headers]
        return not missing, "missing: " + ", ".join(missing) if missing else "present"

    def interface():
        # A browser asking for the root gets the operations page, under a policy
        # that allows no inline script; API clients still get JSON (checked by info).
        status, headers, body = fetch(base + "/", "text/html")
        policy = headers.get("content-security-policy", "")
        ok = (
            status == 200
            and headers.get("content-type", "").startswith("text/html")
            and 'id="root"' in body
            and "script-src 'self'" in policy
            and "unsafe-inline" not in policy
        )
        return ok, f"status {status}, {headers.get('content-type', 'no content type')}"

    def unknown_path():
        status = fetch(base + "/does-not-exist")[0]
        return status == 404, f"status {status}"

    def http_redirects():
        status, headers, _ = fetch(f"http://{parts.netloc}/health")
        location = headers.get("location", "")
        return status in (301, 302) and location.startswith("https://"), f"status {status}"

    checks = [
        ("health", up("/health")),
        ("ready", up("/ready")),
        ("info", info),
        ("security-headers", security_headers),
        ("interface", interface),
        ("unknown-path-404", unknown_path),
    ]
    if parts.scheme == "https":
        checks.append(("http-redirects", http_redirects))

    results = []
    for name, check in checks:
        try:
            ok, detail = check()
        except (OSError, ValueError) as error:
            ok, detail = False, f"{type(error).__name__}: {error}"
        results.append((name, ok, detail))
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--attempts", type=int, default=10)
    parser.add_argument("--delay", type=int, default=10)
    args = parser.parse_args()

    for attempt in range(1, args.attempts + 1):
        results = run_checks(args.url, args.commit, args.version)
        if all(ok for _, ok, _ in results) or attempt == args.attempts:
            break
        time.sleep(args.delay)

    for name, ok, detail in results:
        print(f"{'PASS' if ok else 'FAIL'}  {name:18}  {detail}")
    sys.exit(0 if all(ok for _, ok, _ in results) else 1)


if __name__ == "__main__":
    main()
