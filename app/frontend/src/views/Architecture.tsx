import { useState } from "react";
import { ExternalLink, Panel } from "../components";
import { docUrl } from "../data";

interface Node {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  text: string;
  boundary: string;
  source: string;
}

const NODES: Node[] = [
  { id: "user", label: "Visitor", sub: "HTTPS", x: 20, y: 30, text: "Reaches app.ju25.uk through a DNS-only Cloudflare record that points at the load balancer.", boundary: "Public internet.", source: "docs/deployment.md" },
  { id: "alb", label: "Load balancer", sub: "443 · TLS 1.2/1.3", x: 200, y: 30, text: "Ends TLS with an ACM certificate, redirects HTTP to HTTPS and forwards only to targets that pass /ready.", boundary: "Security group: 80 and 443 from anywhere; out only to the task on 8080.", source: "infra/terraform/alb.tf" },
  { id: "task", label: "Fargate task", sub: "ARM64 · 8080", x: 380, y: 30, text: "One task in a public subnet with a public IP, used only for outbound HTTPS. There is no NAT gateway.", boundary: "Security group: 8080 only from the load balancer's group; out only on 443.", source: "infra/terraform/network.tf" },
  { id: "ecr", label: "ECR", sub: "immutable", x: 380, y: 150, text: "The task pulls its image by digest through the execution role.", boundary: "The execution role may pull from this repository and write logs, nothing else.", source: "infra/terraform/ecr.tf" },
  { id: "logs", label: "CloudWatch", sub: "logs · metrics", x: 560, y: 90, text: "ECS-format structured logs, kept for 7 days, and a dashboard of free metrics.", boundary: "Logs contain no request bodies or secrets.", source: "infra/terraform/observability.tf" },
  { id: "gha", label: "GitHub Actions", sub: "OIDC", x: 20, y: 150, text: "Tests, builds, scans and, after approval, releases. It assumes the deploy role with a short-lived token.", boundary: "Trust is pinned to this repository and the production environment.", source: ".github/workflows/deliver.yml" },
  { id: "iam", label: "Deploy role", sub: "least privilege", x: 200, y: 150, text: "Can push to one ECR repository, register this task family, update this service and pass the two task roles.", boundary: "Cannot create roles or change the network; Terraform's apply role does that, after a separate approval.", source: "infra/bootstrap/bootstrap.yaml" },
];

const EDGES: [string, string][] = [["user", "alb"], ["alb", "task"], ["task", "logs"], ["ecr", "task"], ["gha", "iam"], ["iam", "ecr"]];

const RELIABILITY = [
  { name: "Health", text: "/health answers whether the process should be restarted. ECS checks it every 15 s inside the container and replaces the task after 3 failures, allowing 180 s to start." },
  { name: "Readiness", text: "/ready answers whether it should receive traffic. The load balancer needs 2 passes to send traffic and 3 failures to stop. A shutting-down task reports 503 first, so in-flight requests drain." },
  { name: "Deployment verification", text: "After ECS reports the rollout complete, verify_app.py checks the public address for the expected version and commit. A green deployment that serves the old code fails the run." },
  { name: "Automatic rollback", text: "The deployment circuit breaker stops a release whose tasks keep failing and returns to the last working revision. Drilled on 4 December: about 11.5 minutes, the old task serving throughout." },
  { name: "Roll-forward", text: "The rollback workflow accepts any earlier commit whose image is in ECR. Rolling forward is the same action with a newer commit; nothing is rebuilt." },
  { name: "Recovery", text: "Stop and start workflows set the desired count and check /ready through the load balancer. Terraform state can be recovered from the versioned state bucket." },
];

export function Architecture() {
  const [selected, setSelected] = useState("task");
  const node = NODES.find((n) => n.id === selected) ?? NODES[0]!;
  const position = (id: string) => NODES.find((n) => n.id === id)!;

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Architecture and reliability</p>
        <h1>Network boundaries, identities and recovery</h1>
        <p className="lead">Select a component to see what it does and which boundary it enforces. The diagram reflects the Terraform in this repository.</p>
      </div>

      <div className="split">
        <Panel title="System" source="explanation">
          <div role="group" aria-label="Architecture diagram: select a component">
          <svg className="arch" viewBox="0 0 700 220">
            {EDGES.map(([from, to]) => {
              const a = position(from);
              const b = position(to);
              const on = from === selected || to === selected;
              return (
                <line key={`${from}-${to}`} className={on ? "edge on" : "edge"} x1={a.x + 60} y1={a.y + 22} x2={b.x + 60} y2={b.y + 22} />
              );
            })}
            {NODES.map((n) => (
              <g
                key={n.id}
                className={n.id === selected ? "node on" : "node"}
                role="button"
                tabIndex={0}
                aria-pressed={n.id === selected}
                aria-label={n.label}
                onClick={() => setSelected(n.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelected(n.id);
                  }
                }}
              >
                <rect x={n.x} y={n.y} width="120" height="44" rx="5" />
                <text x={n.x + 10} y={n.y + 19}>{n.label}</text>
                <text className="sub" x={n.x + 10} y={n.y + 34}>{n.sub}</text>
              </g>
            ))}
          </svg>
          </div>
        </Panel>
        <Panel title={node.label} source="explanation">
          <p>{node.text}</p>
          <h3 className="mini">Security boundary</h3>
          <p className="boundary">{node.boundary}</p>
          <p className="note">Defined in <ExternalLink href={docUrl(node.source)}>{node.source}</ExternalLink></p>
        </Panel>
      </div>

      <Panel title="Reliability mechanisms" source="explanation">
        <dl className="defs">
          {RELIABILITY.map((item) => (
            <div key={item.name}>
              <dt>{item.name}</dt>
              <dd>{item.text}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="Documentation" source="explanation">
        <ul className="actions-list">
          <li><ExternalLink href={docUrl("docs/architecture.md")}>Architecture</ExternalLink> and <ExternalLink href={docUrl("docs/adr/README.md")}>decision records</ExternalLink></li>
          <li><ExternalLink href={docUrl("docs/runbooks/README.md")}>Runbooks</ExternalLink>: failed deployments, task failures, rollback, health checks, ECR and OIDC</li>
          <li><ExternalLink href={docUrl("docs/security.md")}>Security</ExternalLink> and <ExternalLink href={docUrl("docs/evidence/README.md")}>evidence</ExternalLink></li>
        </ul>
      </Panel>
    </div>
  );
}
