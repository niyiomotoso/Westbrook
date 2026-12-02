import { eq } from "drizzle-orm";
import { templates } from "@/db/schema";
import { parseTemplateInput } from "@/lib/template-logic";
import { requireSession } from "@/server/auth-guard";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/** Edit a saved template (the three starter templates included). */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await requireSession();
  if (denied) return denied;
  const { id } = await params;
  let raw: { kicker?: unknown; body?: unknown };
  try {
    raw = (await request.json()) as typeof raw;
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const db = getDb();
  const existing = await db.select().from(templates).where(eq(templates.id, id)).get();
  if (!existing) return new Response("not found", { status: 404 });
  // Older templates may be longer than today's limits: never cut them.
  const parsed = parseTemplateInput(raw, {
    titleLen: existing.kicker.length,
    bodyLen: existing.body.length,
  });
  if ("error" in parsed) return new Response(parsed.error, { status: 400 });
  await db.update(templates).set(parsed).where(eq(templates.id, id));
  return new Response(null, { status: 204 });
}

/** Delete a saved template (the three starter templates included). */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await requireSession();
  if (denied) return denied;
  const { id } = await params;
  const db = getDb();
  const existing = await db.select().from(templates).where(eq(templates.id, id)).get();
  if (!existing) return new Response("not found", { status: 404 });
  await db.delete(templates).where(eq(templates.id, id));
  return new Response(null, { status: 204 });
}
