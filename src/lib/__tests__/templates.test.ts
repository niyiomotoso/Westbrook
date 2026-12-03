import { describe, expect, it } from "vitest";
import {
  STANDARD_TEMPLATES,
  missingStandardTemplates,
  templatePreview,
} from "../standard-templates";
import { parseTemplateInput } from "../template-logic";

describe("standard templates", () => {
  it("has the 16 templates, every title different, none with a name", () => {
    expect(STANDARD_TEMPLATES).toHaveLength(16);
    const titles = STANDARD_TEMPLATES.map((t) => t.title);
    expect(new Set(titles).size).toBe(16);
    expect(titles).toContain("Event Welcome");
    expect(STANDARD_TEMPLATES.every((t) => !t.message.includes("{name}"))).toBe(true);
  });
  it("every standard title fits the 24-character limit", () => {
    expect(STANDARD_TEMPLATES.every((t) => t.title.length <= 24)).toBe(true);
  });
  it("loads all 16 into an empty list", () => {
    expect(missingStandardTemplates([])).toHaveLength(16);
  });
  it("skips only templates whose title AND message already match", () => {
    const existing = [
      { kicker: "Welcome", body: "Welcome to WestBrook. We are glad you are here." },
      { kicker: "Happy Birthday", body: "A different message of mine." }, // same title, other text
    ];
    const missing = missingStandardTemplates(existing);
    expect(missing).toHaveLength(15);
    expect(missing.map((m) => m.title)).toContain("Happy Birthday"); // still added
    expect(missing.map((m) => m.message)).not.toContain("Welcome to WestBrook. We are glad you are here.");
  });
  it("is idempotent: loading twice adds nothing the second time", () => {
    const first = missingStandardTemplates([]);
    const saved = first.map((t) => ({ kicker: t.title, body: t.message }));
    expect(missingStandardTemplates(saved)).toHaveLength(0);
  });
  it("never reports existing templates as changed or removed (it only returns additions)", () => {
    const existing = [{ kicker: "Mine", body: "Mine" }];
    expect(missingStandardTemplates(existing)).toHaveLength(16);
  });
});

describe("templatePreview", () => {
  it("shows short text whole and cuts long text with an ellipsis", () => {
    expect(templatePreview("Breakfast is now being served.")).toBe("Breakfast is now being served.");
    const p = templatePreview("x".repeat(100), 20);
    expect(p.length).toBe(20);
    expect(p.endsWith("…")).toBe(true);
  });
});

describe("parseTemplateInput (title and message, no name)", () => {
  it("accepts either a title or a message", () => {
    expect("error" in parseTemplateInput({ kicker: "Hi", body: "" })).toBe(false);
    expect("error" in parseTemplateInput({ kicker: "", body: "Hello" })).toBe(false);
    expect("error" in parseTemplateInput({ kicker: " ", body: " " })).toBe(true);
  });
  it("limits NEW saves to 24 / 300", () => {
    const r = parseTemplateInput({ kicker: "k".repeat(50), body: "b".repeat(400) });
    expect("error" in r).toBe(false);
    if (!("error" in r)) {
      expect(r.kicker.length).toBe(24);
      expect(r.body.length).toBe(300);
    }
  });
  it("never cuts an older template that is already longer", () => {
    const r = parseTemplateInput(
      { kicker: "k".repeat(35), body: "b".repeat(340) },
      { titleLen: 35, bodyLen: 340 },
    );
    expect("error" in r).toBe(false);
    if (!("error" in r)) {
      expect(r.kicker.length).toBe(35);
      expect(r.body.length).toBe(340);
    }
  });
});
