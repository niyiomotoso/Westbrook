import { describe, expect, it } from "vitest";
import {
  BODY_MAX,
  PICTURE_LINE_MAX,
  TITLE_MAX,
  bodySizeClass,
  cleanNewMessage,
  nameSizeClass,
  pictureLineSizeClass,
  substituteName,
} from "../message-content";

describe("message (no picture)", () => {
  it("accepts title + name + message", () => {
    const r = cleanNewMessage({ type: "message", title: " Happy Birthday ", name: " Mr Okafor ", body: " Enjoy. ", hasImage: false });
    expect(r).toEqual({ ok: true, value: { type: "message", title: "Happy Birthday", name: "Mr Okafor", body: "Enjoy." } });
  });
  it("name is optional", () => {
    const r = cleanNewMessage({ type: "message", title: "Welcome", body: "Hello", hasImage: false });
    expect(r.ok && r.value.name).toBe("");
  });
  it("needs a title or a message", () => {
    expect(cleanNewMessage({ type: "message", name: "Mr Okafor", hasImage: false }).ok).toBe(false);
    expect(cleanNewMessage({ type: "message", title: "  ", body: " ", hasImage: false }).ok).toBe(false);
    expect(cleanNewMessage({ type: "message", title: "Welcome", hasImage: false }).ok).toBe(true);
    expect(cleanNewMessage({ type: "message", body: "Hello", hasImage: false }).ok).toBe(true);
  });
  it("caps NEW saves at 24 / 60 / 300", () => {
    const r = cleanNewMessage({ type: "message", title: "t".repeat(99), name: "n".repeat(99), body: "b".repeat(999), hasImage: false });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.title.length).toBe(TITLE_MAX);
      expect(r.value.name.length).toBe(60);
      expect(r.value.body.length).toBe(BODY_MAX);
    }
  });
  it("a {name} message works with and without a name", () => {
    const withName = cleanNewMessage({ type: "message", body: "Welcome back, {name}. Enjoy.", name: "Mr Okafor", hasImage: false });
    expect(withName.ok && withName.value.body).toBe("Welcome back, Mr Okafor. Enjoy.");
    const without = cleanNewMessage({ type: "message", body: "Welcome back, {name}. Enjoy.", hasImage: false });
    expect(without.ok && without.value.body).toBe("Welcome back. Enjoy.");
  });
  it("ignores a stray picture on the message type", () => {
    const r = cleanNewMessage({ type: "message", title: "Hi", hasImage: true });
    expect(r.ok && r.value.type).toBe("message");
  });
});

describe("picture message", () => {
  it("title and line are both optional, picture is required, no name", () => {
    expect(cleanNewMessage({ type: "picture", hasImage: true }).ok).toBe(true);
    expect(cleanNewMessage({ type: "picture", title: "Hi", hasImage: false }).ok).toBe(false);
    const r = cleanNewMessage({ type: "picture", title: "Hi", name: "ignored", body: "line", hasImage: true });
    expect(r.ok && r.value.name).toBe("");
  });
  it("caps the line at 60 and the title at 24", () => {
    const r = cleanNewMessage({ type: "picture", title: "t".repeat(40), body: "b".repeat(100), hasImage: true });
    expect(r.ok && r.value.title.length).toBe(24);
    expect(r.ok && r.value.body.length).toBe(PICTURE_LINE_MAX);
  });
  it("older clients with no type: a picture means a picture message", () => {
    const r = cleanNewMessage({ title: "Hi", hasImage: true });
    expect(r.ok && r.value.type).toBe("picture");
  });
});

describe("substituteName tidy-up", () => {
  it.each([
    ["Welcome back to WestBrook, {name}. It is a pleasure.", "Welcome back to WestBrook. It is a pleasure."],
    ["Happy birthday, {name}. Everyone wishes you well.", "Happy birthday. Everyone wishes you well."],
    ["{name}, welcome to WestBrook.", "welcome to WestBrook."],
    ["Hello {name}!", "Hello!"],
    ["No token here.", "No token here."],
  ])("%s", (input, expected) => {
    expect(substituteName(input, "")).toBe(expected);
  });
  it("replaces every token when a name is given", () => {
    expect(substituteName("{name}, hello {name}", "Ada")).toBe("Ada, hello Ada");
  });
});

describe("size steps", () => {
  it("message text steps down above 140 characters", () => {
    expect(bodySizeClass(140)).toBe("s1");
    expect(bodySizeClass(141)).toBe("s2");
    expect(bodySizeClass(220)).toBe("s2");
    expect(bodySizeClass(300)).toBe("s3");
  });
  it("names step down as they get longer", () => {
    expect([5, 12, 20, 30].map(nameSizeClass)).toEqual(["n1", "n2", "n3", "n4"]);
  });
  it("picture line: short stays big, long goes smaller", () => {
    expect(pictureLineSizeClass(30)).toBe("l1");
    expect(pictureLineSizeClass(60)).toBe("l2");
  });
});
