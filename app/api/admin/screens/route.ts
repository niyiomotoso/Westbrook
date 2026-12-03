import { eq } from "drizzle-orm";
import { screens } from "@/db/schema";
import { visibleScreens } from "@/lib/screens-health";
import { requireSession } from "@/server/auth-guard";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/**
 * Screen-health telemetry as JSON (agent-native parity finding): the same
 * rows the Screens page and banner render (screens silent for over 24 hours
 * are left out), so a script can check wall health before acting.
 */
export async function GET() {
  const denied = await requireSession();
  if (denied) return denied;
  const rows = await getDb().select().from(screens).all();
  const now = Date.now();
  return Response.json({
    now,
    screens: visibleScreens(rows, now).map((r) => ({
      key: r.key,
      position: r.position,
      lastSeen: r.lastSeen,
      silentForMs: now - r.lastSeen,
      buildId: r.buildId,
    })),
  });
}

/**
 * Remove a screen from the list at once (the Remove button). A screen that
 * is still alive simply reappears at its next report (within a minute).
 */
export async function DELETE(request: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const key = new URL(request.url).searchParams.get("key");
  if (!key) return new Response("missing key", { status: 400 });
  await getDb().delete(screens).where(eq(screens.key, key));
  return new Response(null, { status: 204 });
}
