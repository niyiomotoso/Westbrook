import { screens } from "@/db/schema";
import { RemoveScreenButton } from "@/backoffice/RemoveScreenButton";
import {
  HEALTHY_MS,
  POSITION_NAMES,
  duplicatePositions,
  visibleScreens,
} from "@/lib/screens-health";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/**
 * The screens status strip (R24): position, last seen, build. Screens silent
 * for over 24 hours are hidden (not deleted); each listed screen has Remove.
 */
export default async function ScreensPage() {
  const all = await getDb()
    .select()
    .from(screens)
    .all()
    .catch(() => [] as (typeof screens.$inferSelect)[]);
  const now = Date.now();
  const rows = visibleScreens(all, now);
  const doubled = new Set(duplicatePositions(rows, now).map((d) => d.position));

  return (
    <>
      <h1 className="ad-title">Screens</h1>
      <section className="ad-section">
        <h2>The wall</h2>
        {[0, 1, 2].map((pos) => {
          const here = rows.filter((r) => r.position === pos);
          return (
            <div className="ad-row" key={pos} style={{ alignItems: "flex-start" }}>
              <div className="grow">
                <b>{POSITION_NAMES[pos]}</b>
                {here.length === 0 && (
                  <span className="sub">no screen has reported in the last 24 hours</span>
                )}
                {here.map((r) => {
                  const silentS = Math.round((now - r.lastSeen) / 1000);
                  return (
                    <span
                      className="sub"
                      key={r.key}
                      style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}
                    >
                      <span>
                        {r.key.slice(0, 10)}… · seen {silentS < 120 ? `${silentS}s` : `${Math.round(silentS / 60)} min`} ago
                        {r.buildId ? ` · build ${r.buildId.slice(0, 8)}` : ""}
                      </span>
                      <RemoveScreenButton screenKey={r.key} />
                    </span>
                  );
                })}
              </div>
              {doubled.has(pos) ? (
                <span className="ad-badge">same position!</span>
              ) : here.length >= 1 && here.some((r) => now - r.lastSeen < HEALTHY_MS) ? (
                <span className="ad-badge ok">healthy</span>
              ) : here.length >= 1 ? (
                <span className="ad-badge">silent</span>
              ) : null}
            </div>
          );
        })}
      </section>
      <div className="ad-note">
        Each screen reports once a minute. “Silent” usually means power or Wi-Fi
        is out at that screen, or the player was closed. A screen set by its web
        address (<b>?p=0</b>, <b>?p=1</b>, <b>?p=2</b>) has no setup screen: if two
        screens claim the same position, correct the address of one of them.
        Screens not heard from for over 24 hours are hidden; use Remove to hide
        one at once.
      </div>
    </>
  );
}
