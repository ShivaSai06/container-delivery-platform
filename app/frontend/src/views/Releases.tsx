import { useState } from "react";
import type { Reading } from "../api";
import { ExternalLink, Panel, Pill, Readings, type Tone } from "../components";
import { EVENTS, RECORDED_ON, commitUrl, run, type DeploymentEvent } from "../data";
import { NA, short, shortDigest } from "../format";

const OUTCOME: Record<DeploymentEvent["outcome"], { tone: Tone; text: string }> = {
  success: { tone: "ok", text: "Succeeded" },
  failed: { tone: "fail", text: "Failed" },
  "rolled-back": { tone: "warn", text: "Rolled back by ECS" },
};

const KIND: Record<DeploymentEvent["kind"], string> = {
  release: "Release",
  rollback: "Rollback",
  "roll-forward": "Roll forward",
  stop: "Stop",
  start: "Start",
  drill: "Failure drill",
};

export function Releases({ reading }: { reading: Reading | null }) {
  const [selected, setSelected] = useState<string>("live");
  const info = reading?.info ?? null;
  const digest = reading?.runtime?.task?.imageDigest ?? null;
  const known = info ? EVENTS.find((event) => event.commit === info.commit) : undefined;
  const event = EVENTS.find((item) => item.id === selected);

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Release management</p>
        <h1>Releases and deployment events</h1>
        <p className="lead">
          The top entry is read live from the service. The rest are recorded events from {RECORDED_ON}, each linked to the
          public workflow run that performed it. Rollback re-releases an image that is already in ECR, by digest, so nothing is rebuilt.
        </p>
      </div>

      <div className="split">
        <Panel title="History" source="recorded" note="plus one live entry">
          <ol className="release-list">
            <li>
              <button type="button" aria-pressed={selected === "live"} onClick={() => setSelected("live")}>
                <span className="when">now</span>
                <span className="what">{info ? `Running ${info.version} · ${short(info.commit)}` : "Running release"}</span>
                <Pill tone={info ? "ok" : "idle"}>{info ? "Live" : "Checking"}</Pill>
              </button>
            </li>
            {EVENTS.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
                  <span className="when">{item.time}</span>
                  <span className="what">{item.summary}</span>
                  <Pill tone={OUTCOME[item.outcome].tone}>{KIND[item.kind]}</Pill>
                </button>
              </li>
            ))}
          </ol>
        </Panel>

        {selected === "live" || !event ? (
          <Panel title="Running release" source="live">
            <Readings
              rows={[
                ["Version", info?.version ?? NA],
                ["Commit", info ? <ExternalLink href={commitUrl(info.commit)}>{info.commit}</ExternalLink> : NA],
                ["Image digest", <code key="d">{digest ?? NA}</code>],
                ["Started", info?.startedAt ?? NA],
                ["In recorded history", info ? (known ? `yes: ${known.summary}` : "no: released after the recorded evidence") : NA],
              ]}
            />
            <p className="note">
              The pipeline fails a release unless this commit is the one answering at the public address, so this entry is
              the result of a verified deployment.
            </p>
          </Panel>
        ) : (
          <Panel title={event.summary} source="recorded" note={`${RECORDED_ON}, ${event.time} UTC`}>
            <Readings
              rows={[
                ["Type", KIND[event.kind]],
                ["Result", <Pill key="r" tone={OUTCOME[event.outcome].tone}>{OUTCOME[event.outcome].text}</Pill>],
                ["Version", event.version ?? NA],
                ["Commit", event.commit ? <ExternalLink href={commitUrl(event.commit)}>{short(event.commit, 12)}</ExternalLink> : NA],
                ["Image digest", <code key="d">{shortDigest(event.digest)}</code>],
                ["Workflow run", event.runId ? <ExternalLink href={run(event.runId)}>#{event.runId}</ExternalLink> : "run from a workstation, not a workflow"],
                ["Rollback status", event.kind === "rollback" ? "this was a rollback" : event.kind === "drill" ? "automatic rollback by the circuit breaker" : "not rolled back"],
              ]}
            />
            <p>{event.detail}</p>
          </Panel>
        )}
      </div>
    </div>
  );
}
