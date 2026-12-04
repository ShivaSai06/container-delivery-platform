// Recorded evidence, copied from docs/evidence/README.md. Nothing here is live.
// Times are UTC on 4 December 2026. Run links are public GitHub Actions logs.

export const REPO = "https://github.com/ShivaSai06/container-delivery-platform";
export const RECORDED_ON = "4 Dec 2026";

export const run = (id: string) => `${REPO}/actions/runs/${id}`;
export const commitUrl = (sha: string) => `${REPO}/commit/${sha}`;
export const docUrl = (path: string) => `${REPO}/blob/main/${path}`;

export type Outcome = "success" | "failed" | "rolled-back";

export interface DeploymentEvent {
  id: string;
  time: string;
  kind: "release" | "rollback" | "roll-forward" | "stop" | "start" | "drill";
  version: string | null;
  commit: string | null;
  digest: string | null;
  outcome: Outcome;
  runId: string | null;
  summary: string;
  detail: string;
}

const DIGEST_100 = "sha256:255703a987a37418ceb0f938f46fda35c53bda953018b669463e83c0b8ca2766";
const DIGEST_110 = "sha256:81530c310c58a71801e813bbf89578cdf1f9187d4a04ca81c04e44941e170eb1";
const COMMIT_100 = "c51f66aa1ebd3d741522ad6043aa1114ec9b13d9";
const COMMIT_110 = "82d482e456e0748a570bb78a9cfdcc674dbed42b";

export const EVENTS: DeploymentEvent[] = [
  {
    id: "drill", time: "07:23 to 07:35", kind: "drill", version: null, commit: null, digest: null,
    outcome: "rolled-back", runId: null,
    summary: "Broken revision rolled back automatically",
    detail: "A copy of the task definition with its entry point changed to `java -version` was released from a workstation. Every task exited at once. The deployment circuit breaker rolled the service back to revision 5 after at least two failed tasks, about 11.5 minutes later. 66 of 66 readiness probes succeeded throughout, because the old task kept serving.",
  },
  {
    id: "start", time: "07:21", kind: "start", version: "1.1.0", commit: COMMIT_110, digest: DIGEST_110,
    outcome: "success", runId: "47288582362",
    summary: "Started: 1 task, /ready 200",
    detail: "The start workflow set the desired count to 1 and waited until the readiness endpoint answered 200 through the load balancer.",
  },
  {
    id: "stop", time: "07:20", kind: "stop", version: "1.1.0", commit: COMMIT_110, digest: DIGEST_110,
    outcome: "success", runId: "47288436545",
    summary: "Stopped: 0 tasks, /ready 503",
    detail: "The stop workflow set the desired count to 0 and confirmed that the load balancer answered 503. An earlier stop at 07:11 also stopped the service, but its check was faulty and the run failed; the check was fixed.",
  },
  {
    id: "forward", time: "07:08", kind: "roll-forward", version: "1.1.0", commit: COMMIT_110, digest: DIGEST_110,
    outcome: "success", runId: "47286815391",
    summary: "Rolled forward to 1.1.0",
    detail: "The rollback workflow was given the 1.1.0 commit. The image already in ECR was released by digest again; nothing was rebuilt.",
  },
  {
    id: "rollback", time: "07:04", kind: "rollback", version: "1.0.0", commit: COMMIT_100, digest: DIGEST_100,
    outcome: "success", runId: "47286330112",
    summary: "Rolled back to 1.0.0",
    detail: "An approved run released the 1.0.0 image by digest. Verification confirmed that /api/info reported commit c51f66a.",
  },
  {
    id: "r110", time: "06:58", kind: "release", version: "1.1.0", commit: COMMIT_110, digest: DIGEST_110,
    outcome: "success", runId: "47285487434",
    summary: "Release 1.1.0",
    detail: "Added the Java runtime to /api/info. Tested, built on ARM64, smoke tested, scanned, approved, pushed and released by digest, then verified by commit.",
  },
  {
    id: "r100", time: "06:49", kind: "release", version: "1.0.0", commit: COMMIT_100, digest: DIGEST_100,
    outcome: "success", runId: "47284392162",
    summary: "Release 1.0.0, the first",
    detail: "The first release, after a validation run at 06:35 that failed correctly on image-scan and ShellCheck findings. The ECR scan of this image completed with no findings.",
  },
];

export interface Stage {
  id: string;
  name: string;
  job: string;
  what: string;
  why: string;
  fails: string;
  handling: string;
}

export const STAGES: Stage[] = [
  {
    id: "source", name: "Source", job: "pull request → main",
    what: "A pull request runs the Validate workflow. Merging a change under app/ starts the Deliver workflow on main.",
    why: "Only reviewed, tested commits can become releases; the commit SHA becomes the image tag.",
    fails: "A change that skips review, or a workflow edited to do something else.",
    handling: "Actions are pinned to commit SHAs, the default token is read-only, and actionlint and Checkov check the workflows.",
  },
  {
    id: "tests", name: "Tests", job: "validate.yml → app, frontend",
    what: "mvn verify runs unit and integration tests against a real embedded server. The interface is linted, type-checked, tested and built.",
    why: "Catches broken behaviour before any image exists.",
    fails: "A failing test, a type error, a lint finding.",
    handling: "The workflow stops; nothing is built or published.",
  },
  {
    id: "build", name: "Docker build", job: "validate.yml → image (ubuntu-24.04-arm)",
    what: "A three-stage Dockerfile builds the interface, the jar and the runtime image natively on ARM64, with the commit baked in.",
    why: "The same architecture as the Fargate task, without emulation, so the smoke test is meaningful.",
    fails: "A compile error, or base images that cannot be pulled.",
    handling: "The run fails. Base images are pinned by digest, so a build cannot change silently.",
  },
  {
    id: "smoke", name: "Smoke test", job: "scripts/smoke_container.sh",
    what: "The image runs with a read-only root filesystem, as a non-root user, at 0.25 CPU and 512 MB. Health, readiness and info must answer.",
    why: "Proves the container starts under the same restrictions as production.",
    fails: "The application writes outside /tmp, runs as root, or starts too slowly.",
    handling: "The run fails with the container logs printed.",
  },
  {
    id: "scan", name: "Image scan", job: "Trivy, HIGH and CRITICAL",
    what: "Trivy scans the image for vulnerabilities that have a fix, and for secrets.",
    why: "A known, fixable vulnerability should never reach production.",
    fails: "A finding. The first real validation run failed here on 4 December.",
    handling: "The run fails. The fix was to apply OS package updates in the image.",
  },
  {
    id: "ecr", name: "ECR", job: "deliver.yml → release (production approval)",
    what: "After approval of the production environment, the saved, scanned image is pushed with the commit SHA as an immutable tag.",
    why: "The exact bytes that were scanned are the ones published; no rebuild happens.",
    fails: "No approval, an OIDC trust mismatch, or a tag that already exists.",
    handling: "Nothing reaches AWS without approval. ECR refuses to overwrite a tag.",
  },
  {
    id: "ecs", name: "ECS deployment", job: "scripts/deploy_service.sh",
    what: "A new task definition revision is registered, pinned to repository@sha256:digest, and the service rolls to it.",
    why: "A digest cannot be moved, so the running image is provable.",
    fails: "Tasks crash, fail their health check or never become ready.",
    handling: "The circuit breaker rolls back. The script fails the run if a different revision ends up primary.",
  },
  {
    id: "verify", name: "Health verification", job: "scripts/verify_app.py",
    what: "From the internet: /health and /ready are UP, /api/info reports the expected version and commit, headers are present, an unknown path returns 404, HTTP redirects.",
    why: "A green deployment is not proof. The right commit answering on the public address is.",
    fails: "The old version is still answering, or a check fails.",
    handling: "Checks are retried ten times, then the run fails and CloudWatch logs are printed.",
  },
];

export interface MetricRecord {
  name: string;
  value: string;
}

export const CLOUDWATCH_WINDOW = "4 Dec 2026, 06:00 to 08:00 UTC";
export const CLOUDWATCH: MetricRecord[] = [
  { name: "CPU utilisation, average and maximum", value: "4.6% and 99.7%" },
  { name: "Memory utilisation, average and maximum", value: "19.0% and 22.7%" },
  { name: "Requests through the load balancer", value: "237" },
  { name: "Target response time, p95", value: "0.065 s" },
  { name: "5xx returned by the service", value: "none recorded" },
  { name: "5xx returned by the load balancer", value: "24, while the service was deliberately stopped" },
];
