/**
 * What a message says: the two types, their limits, and the text-size steps.
 * Pure, shared by the server, the reception form, the player and the tests.
 * The Title is stored in the existing `kicker` column (no database change).
 */

export const TITLE_MAX = 24;
export const NAME_MAX = 60;
export const BODY_MAX = 300;
export const PICTURE_LINE_MAX = 60;

export type MessageType = "message" | "picture";

/** Collapse a {name} token when no name was typed, and tidy the leftovers. */
export function substituteName(text: string, name: string): string {
  const n = name.trim();
  if (n) return text.replaceAll("{name}", n);
  return text
    .replace(/\s*[,;:]?\s*\{name\}/g, "")
    .replace(/^\s*[,;:]\s*/, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export interface MessageInput {
  type?: unknown;
  title?: unknown;
  name?: unknown;
  body?: unknown;
  hasImage: boolean;
}

export interface CleanMessage {
  type: MessageType;
  title: string;
  name: string;
  body: string;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * Validate and clean a NEW message. Limits (24 / 60 / 300) apply to new
 * saves only; nothing here is ever applied to messages already stored.
 */
export function cleanNewMessage(
  input: MessageInput,
): { ok: true; value: CleanMessage } | { ok: false; error: string } {
  // No explicit type: a picture means a picture message (older clients).
  const type: MessageType =
    input.type === "picture" || input.type === "message"
      ? input.type
      : input.hasImage
        ? "picture"
        : "message";
  const title = str(input.title).slice(0, TITLE_MAX);

  if (type === "picture") {
    if (!input.hasImage) return { ok: false, error: "a picture message needs a picture" };
    // No name field on a picture message (it can be typed into the title).
    return {
      ok: true,
      value: { type, title, name: "", body: str(input.body).slice(0, PICTURE_LINE_MAX) },
    };
  }
  const name = str(input.name).slice(0, NAME_MAX);
  const body = substituteName(str(input.body).slice(0, BODY_MAX), name);
  if (!title && !body) {
    return { ok: false, error: "a message needs a title or some message text" };
  }
  return { ok: true, value: { type, title, name, body } };
}

/** Message text size by length: big up to 140 characters, then steps down. */
export function bodySizeClass(len: number): "s1" | "s2" | "s3" {
  if (len <= 140) return "s1";
  if (len <= 220) return "s2";
  return "s3";
}

/** Name size by length; long names step down and may take two lines. */
export function nameSizeClass(len: number): "n1" | "n2" | "n3" | "n4" {
  if (len <= 10) return "n1";
  if (len <= 14) return "n2";
  if (len <= 22) return "n3";
  return "n4";
}

/** Picture caption line: one line when short, else a smaller size (two lines max). */
export function pictureLineSizeClass(len: number): "l1" | "l2" {
  return len <= 34 ? "l1" : "l2";
}
