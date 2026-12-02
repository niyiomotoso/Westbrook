import { screens } from "@/db/schema";
import { screenWarnings } from "@/lib/screens-health";
import { getDb } from "@/server/db";

/**
 * Persistent cross-page warning banner (R24): positions claimed by more than
 * one recent screen, or a recently seen screen that has gone quiet. Ghost
 * screens (silent 24 h+) are ignored. Renders nothing when all is well.
 */
export async function ScreensBanner() {
  let rows: { key: string; position: number; lastSeen: number }[] = [];
  try {
    rows = await getDb().select().from(screens).all();
  } catch {
    return null;
  }
  if (rows.length === 0) return null;

  const warnings = screenWarnings(rows, Date.now());
  if (warnings.length === 0) return null;
  return (
    <div className="ad-warn" role="alert">
      {warnings.map((w, i) => (
        <div key={i}>{w}</div>
      ))}
    </div>
  );
}
