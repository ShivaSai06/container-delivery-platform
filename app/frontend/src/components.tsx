import type { ReactNode } from "react";

export type Source = "live" | "recorded" | "explanation" | "simulation";

const SOURCE_TEXT: Record<Source, string> = {
  live: "Live",
  recorded: "Recorded",
  explanation: "Explanation",
  simulation: "Simulation",
};

/** Says where a panel's content comes from. Every panel carries one. */
export function Prov({ source, note }: { source: Source; note?: string }) {
  return (
    <span className={`prov prov-${source}`} title={note}>
      {SOURCE_TEXT[source]}
      {note ? <span className="prov-note"> · {note}</span> : null}
    </span>
  );
}

export type Tone = "ok" | "warn" | "fail" | "idle";

/** A status with its meaning in words, never colour alone. */
export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Panel({
  title,
  source,
  note,
  children,
  className = "",
  actions,
}: {
  title: string;
  source: Source;
  note?: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <section className={`panel ${className}`} aria-label={title}>
      <header className="panel-head">
        <h2>{title}</h2>
        <div className="panel-tools">
          {actions}
          <Prov source={source} note={note} />
        </div>
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function Readings({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="readings">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A small line chart of values this browser has collected. Hidden from screen readers; the number is shown beside it. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const width = 160;
  const height = 36;
  if (values.length < 2) {
    return <span className="spark-empty">collecting samples…</span>;
  }
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values
    .map((value, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - 3 - ((value - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" data-label={label}>
      <polyline points={points} fill="none" strokeWidth="1.5" />
    </svg>
  );
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
