// Types mirror the Spring Boot records. Every field the backend may not know is nullable.

export interface Info {
  name: string;
  version: string;
  commit: string;
  runtime: string;
  startedAt: string;
}

export interface Task {
  cluster: string | null;
  taskId: string | null;
  family: string | null;
  revision: string | null;
  availabilityZone: string | null;
  region: string | null;
  launchType: string | null;
  cpuVcpu: number | null;
  memoryMiB: number | null;
  taskStatus: string | null;
  imageRepository: string | null;
  imageDigest: string | null;
  containerHealth: string | null;
  containerStartedAt: string | null;
  memoryUsedBytes: number | null;
  memoryLimitBytes: number | null;
}

export interface Jvm {
  version: string;
  architecture: string;
  processors: number;
  heapUsedBytes: number;
  heapMaxBytes: number;
  threads: number;
  uptimeSeconds: number;
}

export interface Requests {
  since: string;
  requests: number;
  status2xx: number;
  status3xx: number;
  status4xx: number;
  status5xx: number;
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
  latencyMaxMs: number | null;
  latencySamples: number;
  healthProbes: number;
  readyProbes: number;
  lastReadyProbe: string | null;
}

export interface Runtime {
  readAt: string;
  environment: "aws-ecs-fargate" | "local";
  task: Task | null;
  jvm: Jvm;
  requests: Requests;
}

export interface Probe {
  status: number;
  up: boolean;
}

/** One poll of the service. A part that failed is null, so the rest can still be shown. */
export interface Reading {
  at: Date;
  info: Info | null;
  runtime: Runtime | null;
  health: Probe | null;
  ready: Probe | null;
}

async function json<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { cache: "no-store", signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as T;
}

async function probe(path: string, signal: AbortSignal): Promise<Probe> {
  const response = await fetch(path, { cache: "no-store", signal });
  const body = (await response.json().catch(() => ({}))) as { status?: string };
  return { status: response.status, up: response.ok && body.status === "UP" };
}

function settled<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

export async function readService(signal: AbortSignal): Promise<Reading> {
  const [info, runtime, health, ready] = await Promise.allSettled([
    json<Info>("/api/info", signal),
    json<Runtime>("/api/runtime", signal),
    probe("/health", signal),
    probe("/ready", signal),
  ]);
  return {
    at: new Date(),
    info: settled(info),
    runtime: settled(runtime),
    health: settled(health),
    ready: settled(ready),
  };
}
