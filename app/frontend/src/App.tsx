import { useCallback, useEffect, useRef, useState } from "react";
import { readService, type Reading } from "./api";
import { Pill } from "./components";
import { utc } from "./format";
import { Overview } from "./views/Overview";
import { Releases } from "./views/Releases";
import { Pipeline } from "./views/Pipeline";
import { Container } from "./views/Container";
import { Observability } from "./views/Observability";
import { Architecture } from "./views/Architecture";

export const VIEWS = [
  { id: "overview", name: "Overview" },
  { id: "releases", name: "Releases" },
  { id: "pipeline", name: "Pipeline" },
  { id: "container", name: "Container" },
  { id: "observability", name: "Observability" },
  { id: "architecture", name: "Architecture" },
] as const;

export type ViewId = (typeof VIEWS)[number]["id"];

const POLL_MS = 15000;
const HISTORY = 40;

function viewFromHash(): ViewId {
  const id = window.location.hash.replace(/^#\/?/, "");
  return (VIEWS.find((view) => view.id === id)?.id ?? "overview") as ViewId;
}

/** Polls the service while the tab is visible. Keeps the last readings for small charts. */
function usePolling() {
  const [history, setHistory] = useState<Reading[]>([]);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    try {
      const reading = await readService(current.signal);
      setHistory((previous) => [...previous, reading].slice(-HISTORY));
    } finally {
      if (controller.current === current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    if (paused) return () => window.clearTimeout(first);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [paused, refresh]);

  useEffect(() => () => controller.current?.abort(), []);

  return { history, latest: history.at(-1) ?? null, loading, paused, setPaused, refresh };
}

function overallTone(reading: Reading | null) {
  if (!reading) return { tone: "idle" as const, text: "Connecting" };
  if (reading.health?.up && reading.ready?.up) return { tone: "ok" as const, text: "Serving" };
  if (reading.health?.up) return { tone: "warn" as const, text: "Not ready" };
  return { tone: "fail" as const, text: "Not answering" };
}

export function App() {
  const [view, setView] = useState<ViewId>(viewFromHash);
  const { history, latest, loading, paused, setPaused, refresh } = usePolling();
  const status = overallTone(latest);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    const name = VIEWS.find((v) => v.id === view)?.name ?? "Overview";
    document.title = `${name} · Container Delivery Control Plane`;
  }, [view]);

  return (
    <div className="shell">
      <a className="skip" href="#content">Skip to content</a>
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">CD</span>
          <span>
            <strong>Container Delivery Control Plane</strong>
            <small>app.ju25.uk · delivery-service</small>
          </span>
        </div>
        <div className="top-status" aria-live="polite">
          <Pill tone={status.tone}>{status.text}</Pill>
          <span className="stamp">{latest ? `read ${utc(latest.at)}` : "first reading…"}</span>
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading} aria-busy={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" className="btn ghost" aria-pressed={!paused} onClick={() => setPaused((p) => !p)}>
            {paused ? "Auto-refresh off" : "Auto-refresh 15 s"}
          </button>
        </div>
        <nav aria-label="Views" className="tabs">
          {VIEWS.map((item) => (
            <a key={item.id} href={`#/${item.id}`} aria-current={item.id === view ? "page" : undefined}>
              {item.name}
            </a>
          ))}
        </nav>
      </header>

      <main id="content" tabIndex={-1}>
        {view === "overview" && <Overview reading={latest} />}
        {view === "releases" && <Releases reading={latest} />}
        {view === "pipeline" && <Pipeline />}
        {view === "container" && <Container reading={latest} />}
        {view === "observability" && <Observability history={history} />}
        {view === "architecture" && <Architecture />}
      </main>

      <footer className="foot">
        <p>
          Read-only by design: nothing here can stop, start, deploy or roll back the service. Those actions run only in
          approved GitHub Actions workflows.
        </p>
        <p>
          <a href="https://projects.ju25.uk/">Portfolio</a> · <a href="https://projects.ju25.uk/projects/container-delivery.html">Case study</a> ·{" "}
          <a href="https://github.com/ShivaSai06/container-delivery-platform">Source</a> · <a href="/api/info">/api/info</a> ·{" "}
          <a href="/api/runtime">/api/runtime</a> · <a href="/health">/health</a> · <a href="/ready">/ready</a>
        </p>
      </footer>
    </div>
  );
}
