import { LEGACY_CSS, LEGACY_JS_URL } from "@/legacy/generated";
import { legacyPlayerHtml } from "@/legacy/html";

export const dynamic = "force-dynamic";

/**
 * The legacy player: the same player code, built for old web engines (Chrome 63+).
 * Honors ?p=0|1|2 exactly like /player. No service worker, no cookie.
 */
export function GET() {
  const html = legacyPlayerHtml({ buildId: process.env.BUILD_ID ?? "dev", jsUrl: LEGACY_JS_URL, css: LEGACY_CSS });
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
