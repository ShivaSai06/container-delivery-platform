import type { Reading } from "../api";
import { ExternalLink, Panel, Pill, Readings, type Tone } from "../components";
import { EVENTS, RECORDED_ON, commitUrl, run } from "../data";
import { NA, ago, duration, short, shortDigest } from "../format";

interface Check {
  name: string;
  layer: "Application" | "Container" | "Infrastructure" | "Delivery";
  tone: Tone;
  state: string;
  detail: string;
  source: "live" | "recorded";
}

export function healthChecks(reading: Reading | null): Check[] {
  const task = reading?.runtime?.task ?? null;
  const onEcs = reading?.runtime?.environment === "aws-ecs-fargate";
  const requests = reading?.runtime?.requests ?? null;
  const lastProbe = requests?.lastReadyProbe ?? null;
  const probeAge = lastProbe && reading ? (reading.at.getTime() - Date.parse(lastProbe)) / 1000 : null;
  const lastRelease = EVENTS.find((event) => event.kind === "release");

  return [
    {
      name: "Liveness, /health",
      layer: "Application",
      tone: !reading ? "idle" : reading.health?.up ? "ok" : "fail",
      state: !reading ? "Checking" : reading.health ? `${reading.health.up ? "UP" : "DOWN"} (${reading.health.status})` : "No answer",
      detail: "Should this process be restarted? ECS runs the same check inside the container.",
      source: "live",
    },
    {
      name: "Readiness, /ready",
      layer: "Application",
      tone: !reading ? "idle" : reading.ready?.up ? "ok" : "warn",
      state: !reading ? "Checking" : reading.ready ? `${reading.ready.up ? "UP" : "DOWN"} (${reading.ready.status})` : "No answer",
      detail: "Should it receive traffic? The load balancer routes only to targets that pass this.",
      source: "live",
    },
    {
      name: "Container health check",
      layer: "Container",
      tone: !onEcs ? "idle" : task?.containerHealth === "HEALTHY" ? "ok" : "warn",
      state: !onEcs ? "Not on ECS" : (task?.containerHealth ?? NA),
      detail: "Reported by ECS through the task metadata endpoint.",
      source: "live",
    },
    {
      name: "Task status",
      layer: "Infrastructure",
      tone: !onEcs ? "idle" : task?.taskStatus === "RUNNING" ? "ok" : "warn",
      state: !onEcs ? "Not on ECS" : (task?.taskStatus ?? NA),
      detail: task?.containerStartedAt ? `Container started ${ago(task.containerStartedAt, reading?.at ?? new Date())}.` : "From the task metadata endpoint.",
      source: "live",
    },
    {
      name: "Load balancer probing",
      layer: "Infrastructure",
      tone: probeAge == null ? "idle" : probeAge < 60 ? "ok" : "warn",
      state: probeAge == null ? "No probe seen yet" : `last /ready probe ${duration(probeAge)} ago`,
      detail: "Seen from inside the task. The target health state itself needs AWS credentials, so it is not collected here.",
      source: "live",
    },
    {
      name: "Last verified release",
      layer: "Delivery",
      tone: "ok",
      state: lastRelease ? `${lastRelease.version} verified at ${lastRelease.time} UTC` : NA,
      detail: `Recorded evidence from ${RECORDED_ON}. Newer releases appear in the GitHub Actions history.`,
      source: "recorded",
    },
  ];
}

export function Overview({ reading }: { reading: Reading | null }) {
  const info = reading?.info ?? null;
  const runtime = reading?.runtime ?? null;
  const task = runtime?.task ?? null;
  const checks = healthChecks(reading);
  const failed = reading && !info && !runtime;

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Operations overview</p>
        <h1>{info ? `${info.name} ${info.version}` : "delivery-service"}</h1>
        <p className="lead">
          A Java 21 Spring Boot service on ECS Fargate. It was released by image digest through an approved pipeline, and it
          reports exactly what it is running. Everything on this page is read from the service when you open it.
        </p>
        {failed ? (
          <p className="alert" role="alert">
            The service did not answer. It may be stopped between demonstrations; the evidence remains on GitHub.
          </p>
        ) : null}
      </div>

      <div className="grid-2">
        <Panel title="Release running now" source="live">
          <Readings
            rows={[
              ["Service", info?.name ?? (reading ? NA : "…")],
              ["Version", info?.version ?? (reading ? NA : "…")],
              ["Commit", info ? <ExternalLink href={commitUrl(info.commit)}>{short(info.commit)}</ExternalLink> : reading ? NA : "…"],
              ["Image digest", <code key="d">{shortDigest(task?.imageDigest)}</code>],
              ["Runtime", info?.runtime ?? (reading ? NA : "…")],
              ["Started", info ? `${info.startedAt.replace("T", " ").replace("Z", " UTC")} (${ago(info.startedAt, reading?.at ?? new Date())})` : reading ? NA : "…"],
              ["Environment", runtime ? (runtime.environment === "aws-ecs-fargate" ? "production · AWS ECS Fargate" : "local") : reading ? NA : "…"],
            ]}
          />
        </Panel>
        <Panel title="Where it runs" source="live" note="ECS task metadata, sanitised">
          <Readings
            rows={[
              ["Cluster", task?.cluster ?? NA],
              ["Task", task?.taskId ? <code key="t">{task.taskId.slice(0, 12)}…</code> : NA],
              ["Task definition", task?.family && task.revision ? `${task.family}:${task.revision}` : NA],
              ["Launch type and CPU", task ? `${task.launchType ?? NA} · ${runtime?.jvm.architecture ?? NA}` : runtime ? `local · ${runtime.jvm.architecture}` : NA],
              ["Size", task?.cpuVcpu != null && task.memoryMiB != null ? `${task.cpuVcpu} vCPU · ${task.memoryMiB} MiB` : NA],
              ["Region and zone", task?.region ? `${task.region} · ${task.availabilityZone}` : NA],
            ]}
          />
        </Panel>
      </div>

      <Panel title="Health, by layer" source="live" note="one row is recorded">
        <ul className="checks">
          {checks.map((check) => (
            <li key={check.name}>
              <div className="check-head">
                <span className="layer">{check.layer}</span>
                <strong>{check.name}</strong>
              </div>
              <Pill tone={check.tone}>{check.state}</Pill>
              <p>{check.detail}</p>
              {check.source === "recorded" ? <span className="prov prov-recorded">Recorded</span> : null}
            </li>
          ))}
        </ul>
        <p className="note">
          Application health (the process answers) is separate from infrastructure health (ECS and the load balancer
          agree). A healthy process behind a load balancer that is not probing it would still be an outage.
        </p>
      </Panel>

      <Panel title="Safe things you can do here" source="explanation">
        <ul className="actions-list">
          <li><strong>Refresh</strong> the readings, or pause automatic refresh, from the top bar.</li>
          <li><strong>Inspect a release</strong> in <a href="#/releases">Releases</a>, with its digest and the run that shipped it.</li>
          <li><strong>Follow a commit</strong> through the delivery stages in <a href="#/pipeline">Pipeline</a>, as a labelled simulation.</li>
          <li><strong>Read the raw API</strong>: <a href="/api/info">/api/info</a>, <a href="/api/runtime">/api/runtime</a>, <a href="/health">/health</a>, <a href="/ready">/ready</a>.</li>
          <li><strong>Check the evidence</strong>: the <ExternalLink href={run("47285487434")}>1.1.0 release run</ExternalLink> and the rollback drill on GitHub.</li>
        </ul>
      </Panel>
    </div>
  );
}
