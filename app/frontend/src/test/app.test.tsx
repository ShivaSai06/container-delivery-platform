import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { readService, type Reading, type Runtime } from "../api";
import { ago, duration, mib, percent, short, shortDigest } from "../format";
import { healthChecks } from "../views/Overview";
import { Pipeline } from "../views/Pipeline";

const INFO = {
  name: "delivery-service",
  version: "1.2.0",
  commit: "0123456789abcdef0123456789abcdef01234567",
  runtime: "Java 21.0.13+2-LTS",
  startedAt: "2026-12-04T10:00:00Z",
};

const RUNTIME: Runtime = {
  readAt: "2026-12-04T10:05:00Z",
  environment: "aws-ecs-fargate",
  task: {
    cluster: "container-delivery-platform",
    taskId: "0f1e2d3c4b5a69788796a5b4c3d2e1f0",
    family: "container-delivery-platform",
    revision: "7",
    availabilityZone: "ap-south-2a",
    region: "ap-south-2",
    launchType: "FARGATE",
    cpuVcpu: 0.25,
    memoryMiB: 512,
    taskStatus: "RUNNING",
    imageRepository: "container-delivery-platform",
    imageDigest: "sha256:81530c310c58a71801e813bbf89578cdf1f9187d4a04ca81c04e44941e170eb1",
    containerHealth: "HEALTHY",
    containerStartedAt: "2026-12-04T10:00:00Z",
    memoryUsedBytes: 120 * 1048576,
    memoryLimitBytes: 512 * 1048576,
  },
  jvm: { version: "21.0.13+2-LTS", architecture: "aarch64", processors: 2, heapUsedBytes: 40 * 1048576, heapMaxBytes: 300 * 1048576, threads: 22, uptimeSeconds: 300 },
  requests: {
    since: "2026-12-04T10:00:00Z", requests: 10, status2xx: 9, status3xx: 0, status4xx: 1, status5xx: 0,
    latencyP50Ms: 3, latencyP95Ms: 12, latencyMaxMs: 40, latencySamples: 10,
    healthProbes: 20, readyProbes: 40, lastReadyProbe: "2026-12-04T10:04:55Z",
  },
};

function respond(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

function serviceUp() {
  return vi.fn((url: string) => {
    if (url === "/api/info") return respond(INFO);
    if (url === "/api/runtime") return respond(RUNTIME);
    return respond({ status: "UP" });
  });
}

beforeEach(() => {
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("formatting", () => {
  it("shortens identifiers and refuses to invent them", () => {
    expect(short(INFO.commit)).toBe("0123456");
    expect(short("not-a-sha")).toBe("unknown");
    expect(shortDigest(RUNTIME.task!.imageDigest)).toBe("sha256:81530c310c58…");
    expect(shortDigest(null)).toBe("Not available");
  });

  it("formats sizes, shares and durations", () => {
    expect(mib(1048576 * 1.5)).toBe("1.5 MiB");
    expect(mib(null)).toBe("Not available");
    expect(percent(1, 4)).toBe("25.0%");
    expect(percent(1, 0)).toBe("Not available");
    expect(duration(59)).toBe("59s");
    expect(duration(3725)).toBe("1h 2m");
    expect(ago("2026-12-04T10:00:00Z", new Date("2026-12-04T10:01:30Z"))).toBe("1m 30s ago");
  });
});

describe("readService", () => {
  it("keeps the parts that answered when others fail", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/info") return respond(INFO);
      if (url === "/ready") return respond({ status: "DOWN" }, 503);
      if (url === "/health") return respond({ status: "UP" });
      return Promise.reject(new Error("network"));
    }));

    const reading = await readService(new AbortController().signal);

    expect(reading.info?.version).toBe("1.2.0");
    expect(reading.runtime).toBeNull();
    expect(reading.health).toEqual({ status: 200, up: true });
    expect(reading.ready).toEqual({ status: 503, up: false });
  });
});

describe("health by layer", () => {
  it("separates application and infrastructure health", () => {
    const reading: Reading = { at: new Date("2026-12-04T10:05:00Z"), info: INFO, runtime: RUNTIME, health: { status: 200, up: true }, ready: { status: 503, up: false } };

    const checks = healthChecks(reading);

    expect(checks.find((c) => c.name.startsWith("Liveness"))?.tone).toBe("ok");
    expect(checks.find((c) => c.name.startsWith("Readiness"))?.tone).toBe("warn");
    expect(checks.find((c) => c.name === "Container health check")?.state).toBe("HEALTHY");
    expect(checks.find((c) => c.name === "Load balancer probing")?.state).toBe("last /ready probe 5s ago");
    expect(checks.find((c) => c.layer === "Delivery")?.source).toBe("recorded");
  });

  it("does not claim ECS facts when running locally", () => {
    const local: Reading = { at: new Date(), info: INFO, runtime: { ...RUNTIME, environment: "local", task: null }, health: { status: 200, up: true }, ready: { status: 200, up: true } };

    const checks = healthChecks(local);

    expect(checks.find((c) => c.name === "Task status")?.state).toBe("Not on ECS");
    expect(checks.find((c) => c.name === "Task status")?.tone).toBe("idle");
  });
});

describe("App", () => {
  it("shows the running release from the live API", async () => {
    vi.stubGlobal("fetch", serviceUp());

    render(<App />);

    expect(await screen.findByRole("heading", { level: 1, name: "delivery-service 1.2.0" })).toBeTruthy();
    expect(screen.getByText("Serving")).toBeTruthy();
    expect(screen.getAllByText("0123456").length).toBeGreaterThan(0);
    expect(screen.getByText("sha256:81530c310c58…")).toBeTruthy();
    expect(screen.getAllByText("Live").length).toBeGreaterThan(0);
  });

  it("says so when the service does not answer", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));

    render(<App />);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Not answering")).toBeTruthy();
  });

  it("opens a view from the address and exposes no privileged actions", async () => {
    vi.stubGlobal("fetch", serviceUp());
    window.location.hash = "#/releases";

    render(<App />);

    expect(await screen.findByRole("heading", { level: 1, name: "Releases and deployment events" })).toBeTruthy();
    const buttons = screen.getAllByRole("button").map((b) => b.textContent ?? "");
    expect(buttons.join(" ")).not.toMatch(/\b(deploy|stop|start|roll ?back)\b/i);
  });

  it("shows a recorded release with its run link", async () => {
    vi.stubGlobal("fetch", serviceUp());
    window.location.hash = "#/releases";
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: /Release 1\.1\.0/ }));

    const panel = screen.getByRole("region", { name: "Release 1.1.0" });
    expect(within(panel).getByText("Recorded")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: /#47285487434/ }).getAttribute("href")).toContain("/actions/runs/47285487434");
  });
});

describe("pipeline simulation", () => {
  it("stops at the scan when the image is vulnerable and is labelled a simulation", () => {
    vi.useFakeTimers();
    render(<Pipeline />);

    expect(screen.getByText("Simulation")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Simulate a vulnerable image" }));
    // Each step is scheduled after React renders the previous one.
    for (let step = 0; step < 12; step++) {
      act(() => {
        vi.advanceTimersByTime(800);
      });
    }

    expect(screen.getByRole("status").textContent).toContain("nothing is pushed to ECR");
    expect(screen.getAllByText("failed")).toHaveLength(1);
    expect(screen.getAllByText("skipped").length).toBe(3);
  });
});
