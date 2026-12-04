import type { Reading } from "../api";
import { ExternalLink, Panel, Readings } from "../components";
import { docUrl } from "../data";
import { NA, mib, shortDigest } from "../format";

const FACTS: { name: string; value: string; why: string; source: string }[] = [
  { name: "Java 21 on Eclipse Temurin JRE", value: "eclipse-temurin:21-jre-alpine, pinned by digest", why: "A long-term-support runtime in a small JRE-only image; OS packages are upgraded at build time.", source: "app/Dockerfile" },
  { name: "Spring Boot 4, layered jar", value: "dependencies, loader and application in separate layers", why: "Releases that only change code reuse the dependency layers.", source: "app/Dockerfile" },
  { name: "Three build stages", value: "Node (interface) → Maven (jar) → JRE (runtime)", why: "Build tools never reach the runtime image, and the interface ships inside the same artefact.", source: "app/Dockerfile" },
  { name: "Non-root user", value: "UID 10001, set in the image and the task definition", why: "A compromised process does not own the container.", source: "infra/terraform/ecs.tf" },
  { name: "Read-only root filesystem", value: "readonlyRootFilesystem = true; only /tmp is writable", why: "Nothing can be dropped into the image at run time.", source: "infra/terraform/ecs.tf" },
  { name: "No Linux capabilities", value: "capabilities drop = [\"ALL\"]", why: "The service needs none of them.", source: "infra/terraform/ecs.tf" },
  { name: "JVM limits", value: "MaxRAMPercentage=60, SerialGC, ExitOnOutOfMemoryError", why: "Fits 512 MiB, and an out-of-memory error ends in a clean restart instead of a zombie process.", source: "app/Dockerfile" },
  { name: "Container health check", value: "wget /health every 15 s, 3 retries, 180 s start period", why: "ECS replaces a process that stops answering.", source: "infra/terraform/ecs.tf" },
  { name: "ECR repository", value: "immutable tags, scan on push", why: "A commit tag can never point at different bytes.", source: "infra/terraform/ecr.tf" },
];

export function Container({ reading }: { reading: Reading | null }) {
  const runtime = reading?.runtime ?? null;
  const task = runtime?.task ?? null;
  const jvm = runtime?.jvm ?? null;

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Container explorer</p>
        <h1>One small, unprivileged, read-only container</h1>
        <p className="lead">
          How the image is built and how ECS runs it. The live panel is read from the running task, the rest comes from the Dockerfile and the Terraform task definition.
        </p>
      </div>

      <div className="grid-2">
        <Panel title="The running container" source="live">
          <Readings
            rows={[
              ["CPU architecture", jvm ? `${jvm.architecture}${jvm.architecture === "aarch64" ? " (ARM64, Graviton)" : ""}` : NA],
              ["Java runtime", jvm?.version ?? NA],
              ["Processors visible to the JVM", jvm ? String(jvm.processors) : NA],
              ["Task size", task?.cpuVcpu != null ? `${task.cpuVcpu} vCPU · ${task.memoryMiB} MiB` : NA],
              ["Container memory", task?.memoryUsedBytes != null ? `${mib(task.memoryUsedBytes)} of ${mib(task.memoryLimitBytes)}` : NA],
              ["JVM heap", jvm ? `${mib(jvm.heapUsedBytes)} of ${mib(jvm.heapMaxBytes)}` : NA],
              ["Image", task?.imageRepository ? `${task.imageRepository}@${shortDigest(task.imageDigest)}` : NA],
              ["Health check status", task?.containerHealth ?? NA],
            ]}
          />
          {runtime?.environment === "local" ? <p className="note">Running locally: task values are not available outside ECS.</p> : null}
        </Panel>

        <Panel title="Task definition (excerpt)" source="explanation" note="infra/terraform/ecs.tf">
          <pre><code>{`requires_compatibilities = ["FARGATE"]
network_mode             = "awsvpc"
cpu                      = 256   # 0.25 vCPU
memory                   = 512
runtime_platform {
  cpu_architecture        = "ARM64"
  operating_system_family = "LINUX"
}
container "app" {
  image                  = "<repository>@sha256:<digest>"
  user                   = "10001"
  readonlyRootFilesystem = true
  capabilities.drop      = ["ALL"]
  mountPoints            = [{ "/tmp" }]
  portMappings           = [{ 8080 }]
  logDriver              = "awslogs"
}`}</code></pre>
        </Panel>
      </div>

      <Panel title="Every setting, and why" source="explanation">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th scope="col">Setting</th><th scope="col">Value</th><th scope="col">Why</th><th scope="col">Defined in</th></tr>
            </thead>
            <tbody>
              {FACTS.map((fact) => (
                <tr key={fact.name}>
                  <th scope="row">{fact.name}</th>
                  <td><code>{fact.value}</code></td>
                  <td>{fact.why}</td>
                  <td><ExternalLink href={docUrl(fact.source)}>{fact.source}</ExternalLink></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
