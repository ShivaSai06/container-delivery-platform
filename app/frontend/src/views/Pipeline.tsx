import { useEffect, useState } from "react";
import { ExternalLink, Panel, Pill } from "../components";
import { REPO, STAGES } from "../data";

type StageState = "waiting" | "running" | "passed" | "failed" | "skipped";

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Steps a pretend commit through the stages. Purely client-side; it never calls AWS or GitHub. */
export function useSimulation(stageCount: number) {
  const [position, setPosition] = useState(-1);
  const [failAt, setFailAt] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const stop = failAt != null && position >= failAt;
    if (stop || position >= stageCount) {
      const done = window.setTimeout(() => setRunning(false), 0);
      return () => window.clearTimeout(done);
    }
    const timer = window.setTimeout(() => setPosition((p) => p + 1), reducedMotion() ? 0 : 700);
    return () => window.clearTimeout(timer);
  }, [running, position, failAt, stageCount]);

  const start = (fail: number | null) => {
    setFailAt(fail);
    setPosition(0);
    setRunning(true);
  };

  const stateOf = (index: number): StageState => {
    if (position < 0) return "waiting";
    if (failAt != null && index === failAt && position >= failAt) return "failed";
    if (failAt != null && index > failAt && position >= failAt) return "skipped";
    if (index < position || (index === position && !running && position >= stageCount)) return "passed";
    if (index === position && running) return "running";
    return index < position ? "passed" : "waiting";
  };

  return { start, stateOf, running, position, failAt };
}

const TONE = { waiting: "idle", running: "warn", passed: "ok", failed: "fail", skipped: "idle" } as const;

export function Pipeline() {
  const [open, setOpen] = useState(STAGES[0]?.id ?? "");
  const sim = useSimulation(STAGES.length);
  const failStage = STAGES.findIndex((stage) => stage.id === "scan");
  const finished = !sim.running && sim.position >= 0;

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Deployment pipeline</p>
        <h1>Source → Tests → Build → Scan → ECR → ECS → Verify</h1>
        <p className="lead">
          The real stages of <ExternalLink href={`${REPO}/blob/main/.github/workflows/deliver.yml`}>deliver.yml</ExternalLink>. Select a stage to see what it does,
          why it exists, what can fail and how failure is handled. The simulation below only animates the order; it does not run anything.
        </p>
      </div>

      <Panel
        title="Follow a commit"
        source="simulation"
        note="nothing is deployed"
        actions={
          <>
            <button type="button" className="btn" onClick={() => sim.start(null)} disabled={sim.running}>Simulate a good commit</button>
            <button type="button" className="btn ghost" onClick={() => sim.start(failStage)} disabled={sim.running}>Simulate a vulnerable image</button>
          </>
        }
      >
        <ol className="stages" aria-live="polite">
          {STAGES.map((stage, index) => {
            const state = sim.stateOf(index);
            return (
              <li key={stage.id} className={`stage stage-${state}`}>
                <button type="button" aria-expanded={open === stage.id} aria-controls={`stage-${stage.id}`} onClick={() => setOpen(stage.id)}>
                  <span className="stage-num">{String(index + 1).padStart(2, "0")}</span>
                  <span className="stage-name">{stage.name}</span>
                  <Pill tone={TONE[state]}>{state}</Pill>
                </button>
              </li>
            );
          })}
        </ol>
        {finished ? (
          <p className="note" role="status">
            {sim.failAt != null
              ? "Simulated result: the scan found a fixable HIGH vulnerability. The run stops, nothing is pushed to ECR and production keeps running the previous digest. This happened for real on 4 December, in run 47282490657."
              : "Simulated result: the new digest is running and verified. In the real pipeline the run fails unless /api/info reports the new commit."}
          </p>
        ) : null}
      </Panel>

      {STAGES.filter((stage) => stage.id === open).map((stage) => (
        <Panel key={stage.id} title={`${stage.name} · ${stage.job}`} source="explanation" className="stage-detail">
          <div id={`stage-${stage.id}`} className="grid-2 tight">
            <div><h3>What happens</h3><p>{stage.what}</p></div>
            <div><h3>Why it exists</h3><p>{stage.why}</p></div>
            <div><h3>What can fail</h3><p>{stage.fails}</p></div>
            <div><h3>How failure is handled</h3><p>{stage.handling}</p></div>
          </div>
        </Panel>
      ))}

      <Panel title="Workflow runs" source="recorded" note="public GitHub Actions logs">
        <ul className="actions-list">
          <li><ExternalLink href={`${REPO}/actions/workflows/deliver.yml`}>All Deliver runs</ExternalLink>: every release since the first, with logs and step summaries.</li>
          <li><ExternalLink href={`${REPO}/actions/runs/47282490657`}>Run 47282490657</ExternalLink>: the first validation, which failed correctly on the scan.</li>
          <li><ExternalLink href={`${REPO}/actions/runs/47285487434`}>Run 47285487434</ExternalLink>: release 1.1.0, end to end.</li>
          <li><ExternalLink href={`${REPO}/actions/workflows/rollback.yml`}>Rollback runs</ExternalLink>: the same mechanism with an earlier commit.</li>
        </ul>
      </Panel>
    </div>
  );
}
