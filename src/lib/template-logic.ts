import { TITLE_MAX } from "./message-content";

/** Shared by the create and edit template routes. A template is a Title and a Message (no name). */
export interface TemplateInput {
  kicker: string;
  body: string;
}

const BODY_MAX = 300;

/**
 * New saves are limited to 24 / 300. When editing an older template that is
 * already longer, pass its current lengths so saving never cuts it.
 */
export function parseTemplateInput(
  raw: { kicker?: unknown; body?: unknown },
  keep: { titleLen?: number; bodyLen?: number } = {},
): TemplateInput | { error: string } {
  const titleMax = Math.max(TITLE_MAX, keep.titleLen ?? 0);
  const bodyMax = Math.max(BODY_MAX, keep.bodyLen ?? 0);
  const kicker = typeof raw.kicker === "string" ? raw.kicker.trim().slice(0, titleMax) : "";
  const body = typeof raw.body === "string" ? raw.body.trim().slice(0, bodyMax) : "";
  if (!kicker && !body) return { error: "a template needs a title or some message text" };
  return { kicker, body };
}
