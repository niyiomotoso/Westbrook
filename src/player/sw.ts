/// <reference lib="webworker" />
import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, NetworkFirst, NetworkOnly, Serwist } from "serwist";
import { PAGE_NETWORK_TIMEOUT_SECONDS } from "./page-timeout";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const pageHandler = new NetworkFirst({
  cacheName: "wall-pages",
  // Connected-but-no-internet hangs; fall back to the saved copy after this wait.
  networkTimeoutSeconds: PAGE_NETWORK_TIMEOUT_SECONDS,
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Never auto-skipWaiting: the player activates updates only at a slide
  // boundary (R17). Registration-side code messages SKIP_WAITING when ready.
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      // Navigations (the player document): network-first with a cached
      // fallback so an offline reload/boot still opens the wall (R11).
      matcher: ({ request, url }) =>
        request.mode === "navigate" && !url.pathname.startsWith("/backoffice"),
      handler: async ({ request, event, url }) => {
        try {
          return await pageHandler.handle({ request, event, url });
        } catch {
          // Offline and this exact address (e.g. /player?p=2) was never
          // saved: serve the precached player shell. The page reads ?p=
          // itself, so the shell is correct for every address.
          const shell = await serwist.matchPrecache("/player");
          return shell ?? Response.error();
        }
      },
    },
    {
      // Content-hashed, immutable images: cache-first forever. This cache
      // is also the R27 pre-download target — "downloaded" and "cached"
      // are the same fact.
      matcher: ({ url }) => url.pathname.startsWith("/media/"),
      handler: new CacheFirst({ cacheName: "wall-media" }),
    },
    {
      // The poll and the clock must never be cached — the poller mirrors
      // the snapshot to storage itself, and a cached time skews clocks.
      matcher: ({ url }) => url.pathname.startsWith("/api/"),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

serwist.addEventListeners();
