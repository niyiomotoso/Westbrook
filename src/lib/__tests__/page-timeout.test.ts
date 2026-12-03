import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NetworkFirst } from "serwist";
import { PAGE_NETWORK_TIMEOUT_SECONDS } from "../../player/page-timeout";

// Minimal in-memory Cache Storage so the real NetworkFirst strategy can run.
function installFakeCaches(saved: Record<string, Response>) {
  const store = new Map<string, Response>(Object.entries(saved));
  const cache = {
    match: async (r: Request | string) => store.get(typeof r === "string" ? r : r.url)?.clone(),
    put: async (r: Request | string, res: Response) => {
      store.set(typeof r === "string" ? r : r.url, res);
    },
    delete: async () => true,
    keys: async () => [],
  };
  vi.stubGlobal("caches", {
    open: async () => cache,
    match: async (r: Request) => store.get(r.url)?.clone(),
  });
}

const URL_ = "https://wall.test/player?p=1";
const OLD = "old saved page";
const NEW = "new page from server";

function run(strategy: NetworkFirst) {
  const request = new Request(URL_);
  class FakeFetchEvent {
    request = request;
    waitUntil() {}
  }
  vi.stubGlobal("FetchEvent", FakeFetchEvent);
  vi.stubGlobal("ExtendableEvent", FakeFetchEvent);
  const event = new FakeFetchEvent() as unknown as ExtendableEvent;
  return strategy.handle({ request, event });
}

describe("page network timeout", () => {
  beforeEach(() => {
    // The strategy only logs in development; like the real worker, run as production.
    vi.stubEnv("NODE_ENV", "production");
    vi.useFakeTimers();
    installFakeCaches({ [URL_]: new Response(OLD) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("is 10 seconds (between 8 and 12)", () => {
    expect(PAGE_NETWORK_TIMEOUT_SECONDS).toBeGreaterThanOrEqual(8);
    expect(PAGE_NETWORK_TIMEOUT_SECONDS).toBeLessThanOrEqual(12);
  });

  it("waits for a slow (5 s) answer and does not use the saved page", async () => {
    vi.stubGlobal(
      "fetch",
      () => new Promise<Response>((res) => setTimeout(() => res(new Response(NEW)), 5000)),
    );
    const strategy = new NetworkFirst({
      cacheName: "wall-pages",
      networkTimeoutSeconds: PAGE_NETWORK_TIMEOUT_SECONDS,
    });
    const p = run(strategy);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await (await p).text()).toBe(NEW);
  });

  it("offline: a failed fetch falls back to the saved page at once", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    const strategy = new NetworkFirst({
      cacheName: "wall-pages",
      networkTimeoutSeconds: PAGE_NETWORK_TIMEOUT_SECONDS,
    });
    const p = run(strategy);
    await vi.advanceTimersByTimeAsync(0);
    expect(await (await p).text()).toBe(OLD);
  });

  it("connected but no internet: a hung fetch gives the saved page after the timeout", async () => {
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    const strategy = new NetworkFirst({
      cacheName: "wall-pages",
      networkTimeoutSeconds: PAGE_NETWORK_TIMEOUT_SECONDS,
    });
    const p = run(strategy);
    await vi.advanceTimersByTimeAsync(PAGE_NETWORK_TIMEOUT_SECONDS * 1000 + 100);
    expect(await (await p).text()).toBe(OLD);
  });
});
