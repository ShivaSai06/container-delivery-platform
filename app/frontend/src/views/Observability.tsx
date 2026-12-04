import type { Reading } from "../api";
import { Panel, Readings, Sparkline } from "../components";
import { CLOUDWATCH, CLOUDWATCH_WINDOW, docUrl } from "../data";
import { NA, ago, mib, percent } from "../format";

function series(history: Reading[], pick: (reading: Reading) => number | null | undefined): number[] {
  return history.map(pick).filter((value): value is number => typeof value === "number");
}

export function Observability({ history }: { history: Reading[] }) {
  const latest = history.at(-1) ?? null;
  const requests = latest?.runtime?.requests ?? null;
  const jvm = latest?.runtime?.jvm ?? null;
  const task = latest?.runtime?.task ?? null;
  const total = requests ? requests.status2xx + requests.status3xx + requests.status4xx + requests.status5xx : 0;
  const ms = (value: number | null | undefined) => (value == null ? "Not enough requests yet" : `${value} ms`);

  const classes = requests
    ? [
        { name: "2xx", count: requests.status2xx, tone: "ok" },
        { name: "3xx", count: requests.status3xx, tone: "idle" },
        { name: "4xx", count: requests.status4xx, tone: "warn" },
        { name: "5xx", count: requests.status5xx, tone: "fail" },
      ]
    : [];

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Observability</p>
        <h1>What the task reports, and what CloudWatch recorded</h1>
        <p className="lead">
          Live figures come from this one process and reset when it restarts. CloudWatch figures cover every request through
          the load balancer, but reading them needs AWS credentials, so they are a dated snapshot rather than a live feed.
        </p>
      </div>

      <div className="grid-3">
        <Panel title="Requests (RED)" source="live" note={requests ? `since the task started, ${ago(requests.since, latest?.at ?? new Date())}` : undefined}>
          <p className="big">{requests ? requests.requests : NA}</p>
          <p className="caption">requests served, excluding health probes but including this page's own polling</p>
          <div className="bars" role="img" aria-label={classes.map((c) => `${c.name}: ${c.count}`).join(", ") || "no data"}>
            {classes.map((c) => (
              <div key={c.name} className={`bar bar-${c.tone}`}>
                <span className="bar-name">{c.name}</span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${total ? Math.round((c.count / total) * 100) : 0}%` }} /></span>
                <span className="bar-count">{c.count} · {percent(c.count, total)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Latency" source="live" note={requests ? `last ${requests.latencySamples} requests` : undefined}>
          <Readings rows={[["p50", ms(requests?.latencyP50Ms)], ["p95", ms(requests?.latencyP95Ms)], ["max", ms(requests?.latencyMaxMs)]]} />
          <div className="spark-row">
            <Sparkline label="p95 latency" values={series(history, (r) => r.runtime?.requests.latencyP95Ms)} />
            <span className="caption">p95, sampled by this browser every 15 s</span>
          </div>
        </Panel>

        <Panel title="Resources (USE)" source="live">
          <Readings
            rows={[
              ["Container memory", task?.memoryUsedBytes != null ? `${mib(task.memoryUsedBytes)} · ${percent(task.memoryUsedBytes, task.memoryLimitBytes)}` : NA],
              ["JVM heap", jvm ? `${mib(jvm.heapUsedBytes)} · ${percent(jvm.heapUsedBytes, jvm.heapMaxBytes)}` : NA],
              ["Threads", jvm ? String(jvm.threads) : NA],
              ["CPU utilisation", "Not collected live"],
            ]}
          />
          <div className="spark-row">
            <Sparkline label="heap used" values={series(history, (r) => r.runtime?.jvm.heapUsedBytes)} />
            <span className="caption">heap, sampled by this browser</span>
          </div>
        </Panel>
      </div>

      <div className="grid-2">
        <Panel title="Probes seen by the task" source="live">
          <Readings
            rows={[
              ["/health probes", requests ? String(requests.healthProbes) : NA],
              ["/ready probes", requests ? String(requests.readyProbes) : NA],
              ["Last /ready probe", requests?.lastReadyProbe ? ago(requests.lastReadyProbe, latest?.at ?? new Date()) : NA],
            ]}
          />
          <p className="note">The ECS container check calls /health every 15 s; the load balancer calls /ready every 15 s from each zone it uses.</p>
        </Panel>

        <Panel title="Not collected here" source="explanation">
          <Readings
            rows={[
              ["Target health state", "Not collected: needs elasticloadbalancing:DescribeTargetHealth"],
              ["Task restarts", "Not collected: visible in ECS service events"],
              ["Deployment events", "Recorded in Releases; live in the GitHub Actions history"],
              ["CPU utilisation", "Not collected live: CloudWatch only (below)"],
            ]}
          />
          <p className="note">Giving this public page AWS read permissions was rejected on purpose. See <a href={docUrl("docs/adr/0006-serve-the-interface-from-the-service.md")}>ADR 0006</a>.</p>
        </Panel>
      </div>

      <Panel title="CloudWatch dashboard reading" source="recorded" note={`${CLOUDWATCH_WINDOW} · source: CloudWatch dashboard container-delivery-platform`}>
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Metric</th><th scope="col">Reading</th></tr></thead>
            <tbody>
              {CLOUDWATCH.map((metric) => (
                <tr key={metric.name}><th scope="row">{metric.name}</th><td>{metric.value}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">The window included two releases, a rollback, a roll forward and two deliberate stops. The 5xx answers came from the load balancer while no task was running.</p>
      </Panel>
    </div>
  );
}
