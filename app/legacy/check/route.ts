import { legacyCheckHtml } from "@/legacy/html";

export const dynamic = "force-dynamic";

/** Plain ES5 diagnostic page for screens that show nothing. */
export function GET() {
  return new Response(legacyCheckHtml(), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
