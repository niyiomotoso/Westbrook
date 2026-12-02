import { templates } from "@/db/schema";
import { STANDARD_TEMPLATES, missingStandardTemplates } from "@/lib/standard-templates";
import { requireSession } from "@/server/auth-guard";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/**
 * "Load standard templates": adds the ones not already saved (title and
 * message both match = skipped). Never edits or removes anything.
 */
export async function POST() {
  const denied = await requireSession();
  if (denied) return denied;
  const db = getDb();
  const existing = await db.select().from(templates).all();
  const toAdd = missingStandardTemplates(existing);
  const now = Date.now();
  for (const [i, t] of toAdd.entries()) {
    await db.insert(templates).values({
      id: crypto.randomUUID(),
      kicker: t.title,
      body: t.message,
      createdAt: now + i,
    });
  }
  return Response.json({
    added: toAdd.length,
    skipped: STANDARD_TEMPLATES.length - toAdd.length,
  });
}
