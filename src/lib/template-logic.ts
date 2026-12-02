/** Shared by the create and edit template routes. */
export interface TemplateInput {
  kicker: string;
  body: string;
}

export function parseTemplateInput(
  raw: { kicker?: unknown; body?: unknown },
): TemplateInput | { error: string } {
  const kicker = typeof raw.kicker === "string" ? raw.kicker.trim().slice(0, 40) : "";
  const body = typeof raw.body === "string" ? raw.body.trim().slice(0, 300) : "";
  if (!kicker || !body) return { error: "kicker and body are required" };
  return { kicker, body };
}
