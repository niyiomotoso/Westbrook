"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { resizeForWall } from "@/lib/client-resize";
import { formatInZone, zoneLabel } from "@/lib/hotel-time";
import { STANDARD_TEMPLATES, templatePreview } from "@/lib/standard-templates";
import {
  BODY_MAX,
  PICTURE_LINE_MAX,
  TITLE_MAX,
  substituteName,
  type MessageType,
} from "@/lib/message-content";

interface Template {
  id: string;
  kicker: string;
  body: string;
}

interface Msg {
  id: string;
  kicker: string;
  name: string;
  body: string;
  mediaKey: string | null;
  startAt: number;
  durationMs: number;
  canceled: number;
}

export default function MessagesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [type, setType] = useState<MessageType>("message");
  const [hasFile, setHasFile] = useState(false);
  const [kicker, setKicker] = useState(""); // the Title
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [durationS, setDurationS] = useState(12);
  const [when, setWhen] = useState(""); // datetime-local; empty = post now
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [newTplKicker, setNewTplKicker] = useState("");
  const [newTplBody, setNewTplBody] = useState("");
  const [timezone, setTimezone] = useState("Africa/Lagos");
  // Template edit / delete (one at a time; delete asks first).
  const [editId, setEditId] = useState<string | null>(null);
  const [editKicker, setEditKicker] = useState("");
  const [editBody, setEditBody] = useState("");
  const [stdMsg, setStdMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    const res = await fetch("/api/admin/messages");
    if (res.ok) {
      const d = (await res.json()) as {
        templates: Template[];
        messages: Msg[];
        timezone?: string;
      };
      if (d.timezone) setTimezone(d.timezone);
      setTemplates(d.templates);
      setMsgs(d.messages);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  function pickTemplate(t: Template) {
    setType("message");
    setKicker(t.kicker);
    setBody(t.body);
  }

  const preview = substituteName(body, name);

  async function post() {
    setError(null);
    setOk(null);
    let imageBase64: string | undefined;
    const file = fileRef.current?.files?.[0];
    if (type === "picture" && file) {
      const resized = await resizeForWall(file);
      const buf = new Uint8Array(await resized.blob.arrayBuffer());
      let bin = "";
      for (const b of buf) bin += String.fromCharCode(b);
      imageBase64 = btoa(bin);
    }
    const res = await fetch("/api/admin/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        title: kicker,
        name: type === "picture" ? "" : name,
        body,
        durationS,
        // Typed time is the hotel's wall-clock time; the server converts it
        // with the hotel zone setting (the phone's own zone is ignored).
        startLocal: when || undefined,
        imageBase64,
      }),
    });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    const d = (await res.json()) as { startAt: number };
    setOk(
      when
        ? `Scheduled for ${formatInZone(d.startAt, timezone)} (${zoneLabel(timezone, d.startAt)}).`
        : `Going up on all three screens in ~30 seconds.`,
    );
    setName("");
    setWhen("");
    setHasFile(false);
    if (fileRef.current) fileRef.current.value = "";
    await reload();
  }

  async function saveTemplate() {
    setError(null);
    const res = await fetch("/api/admin/messages", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kicker: newTplKicker, body: newTplBody }),
    });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    setNewTplKicker("");
    setNewTplBody("");
    await reload();
  }

  async function loadStandard() {
    setError(null);
    setStdMsg(null);
    const res = await fetch("/api/admin/templates/standard", { method: "POST" });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    const d = (await res.json()) as { added: number; skipped: number };
    setStdMsg(
      d.added === 0
        ? `All ${STANDARD_TEMPLATES.length} standard templates are already here.`
        : `Added ${d.added}, skipped ${d.skipped} already saved.`,
    );
    await reload();
  }

  async function saveTemplateEdit() {
    if (!editId) return;
    setError(null);
    const res = await fetch(`/api/admin/templates/${editId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kicker: editKicker, body: editBody }),
    });
    if (!res.ok) {
      setError(await res.text());
      return;
    }
    setEditId(null);
    await reload();
  }

  async function deleteTemplate(id: string) {
    setError(null);
    const res = await fetch(`/api/admin/templates/${id}`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) {
      setError(await res.text());
      return;
    }
    setConfirmDeleteId(null);
    await reload();
  }

  const now = Date.now();

  return (
    <>
      <h1 className="ad-title">Messages</h1>

      <section className="ad-section">
        <h2>Templates</h2>
        {templates.map((t) => (
          <div className="ad-row" key={t.id} data-testid={`template-${t.id}`}>
            {editId === t.id ? (
              <div className="grow">
                <input
                  className="ad-input"
                  aria-label="Template title"
                  maxLength={Math.max(TITLE_MAX, editKicker.length)}
                  value={editKicker}
                  onChange={(e) => setEditKicker(e.target.value)}
                />
                <textarea
                  className="ad-textarea"
                  aria-label="Template text"
                  rows={3}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="ad-btn small"
                    onClick={saveTemplateEdit}
                    disabled={!editKicker.trim() && !editBody.trim()}
                  >
                    Save
                  </button>
                  <button
                    className="ad-btn secondary small"
                    onClick={() => setEditId(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : confirmDeleteId === t.id ? (
              <div className="grow">
                <b>Delete this template?</b>
                <span className="sub">{t.kicker}</span>
                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                  <button
                    className="ad-btn danger small"
                    onClick={() => deleteTemplate(t.id)}
                  >
                    Yes, delete
                  </button>
                  <button
                    className="ad-btn secondary small"
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    Keep it
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  className="ad-btn secondary small grow"
                  style={{ textAlign: "left" }}
                  onClick={() => pickTemplate(t)}
                >
                  <b>{t.kicker || "(no title)"}</b>
                  <span className="sub" style={{ display: "block", fontWeight: 400 }}>
                    {templatePreview(t.body)}
                  </span>
                </button>
                <button
                  className="ad-btn secondary small"
                  onClick={() => {
                    setEditId(t.id);
                    setEditKicker(t.kicker);
                    setEditBody(t.body);
                  }}
                >
                  Edit
                </button>
                <button
                  className="ad-btn danger small"
                  onClick={() => setConfirmDeleteId(t.id)}
                >
                  Delete
                </button>
              </>
            )}
          </div>
        ))}
        {templates.length === 0 && (
          <div className="ad-note">No templates. Write one at the bottom, or load the standard ones.</div>
        )}
        <button className="ad-btn secondary small" style={{ marginTop: 8 }} onClick={loadStandard}>
          Load standard templates
        </button>
        {stdMsg && <div className="ad-badge ok" style={{ marginTop: 6 }}>{stdMsg}</div>}
      </section>

      <section className="ad-section">
        <h2>Post a message</h2>
        <div role="radiogroup" aria-label="Message type" style={{ display: "flex", gap: 6, marginBottom: 8 }}>
          <button
            type="button"
            role="radio"
            aria-checked={type === "message"}
            className={`ad-btn small ${type === "message" ? "" : "secondary"}`}
            onClick={() => setType("message")}
          >
            Message
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={type === "picture"}
            className={`ad-btn small ${type === "picture" ? "" : "secondary"}`}
            onClick={() => setType("picture")}
          >
            Picture message
          </button>
        </div>
        <label className="ad-label" htmlFor="msg-kicker">
          Title (up to {TITLE_MAX} characters{type === "picture" ? ", optional" : ""})
          <input
            id="msg-kicker"
            className="ad-input"
            maxLength={TITLE_MAX}
            placeholder="Happy Birthday"
            value={kicker}
            onChange={(e) => setKicker(e.target.value)}
          />
        </label>
        {type === "message" ? (
          <>
            <label className="ad-label" htmlFor="msg-name">
              Name (optional)
              <input
                id="msg-name"
                className="ad-input"
                placeholder="Mr Okafor · Mr and Mrs Eze"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="ad-label" htmlFor="msg-body">
              Message ({"{name}"} drops the name in)
              <textarea
                id="msg-body"
                className="ad-textarea"
                rows={3}
                maxLength={BODY_MAX}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            {(kicker || body) && (
              <div className="ad-note">
                Preview: <b style={{ color: "var(--ad-ink)" }}>{kicker}</b>
                {name ? ` — ${name}` : ""} — {preview}
              </div>
            )}
          </>
        ) : (
          <>
            <label className="ad-label" htmlFor="msg-body">
              One line under the title (up to {PICTURE_LINE_MAX} characters, optional)
              <input
                id="msg-body"
                className="ad-input"
                maxLength={PICTURE_LINE_MAX}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            <label className="ad-label" htmlFor="msg-image">
              Picture
              <input
                id="msg-image"
                ref={fileRef}
                className="ad-input"
                type="file"
                accept="image/*"
                onChange={(e) => setHasFile(!!e.target.files?.length)}
              />
            </label>
            <div className="ad-note">
              The picture fills the top of the screen. There is no name box here;
              type a name into the title if you want one.
            </div>
          </>
        )}
        <label className="ad-label" htmlFor="msg-duration">
          Shows for{" "}
          {durationS >= 60
            ? `${Math.floor(durationS / 60)} min${durationS % 60 ? ` ${durationS % 60} s` : ""}`
            : `${durationS} seconds`}
          <input
            id="msg-duration"
            className="ad-input"
            type="range"
            min={8}
            max={120}
            value={durationS}
            onChange={(e) => setDurationS(Number(e.target.value))}
          />
        </label>
        <label className="ad-label" htmlFor="msg-when">
          Show from (leave empty to post now). Time is hotel time:{" "}
          <b>{zoneLabel(timezone)}</b>
          <input
            id="msg-when"
            className="ad-input"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
        {error && <div className="ad-error">{error}</div>}
        {ok && <div className="ad-badge ok">{ok}</div>}
        <button
          className="ad-btn"
          onClick={post}
          disabled={
            type === "picture" ? !hasFile : !kicker.trim() && !body.trim()
          }
        >
          {when ? "Schedule" : "Post to all screens"}
        </button>
      </section>

      <section className="ad-section">
        <h2>Upcoming &amp; recent</h2>
        {msgs.map((m) => {
          const end = m.startAt + m.durationMs;
          const state = m.canceled
            ? "canceled"
            : end <= now
              ? "shown"
              : m.startAt <= now
                ? "live now"
                : "upcoming";
          return (
            <div className="ad-row" key={m.id}>
              <div className="grow">
                <b>
                  {m.kicker} — {m.name || "(no name)"}{" "}
                  <span className={`ad-badge ${state === "upcoming" || state === "live now" ? "ok" : ""}`}>
                    {state}
                  </span>
                </b>
                <span className="sub">
                  {formatInZone(m.startAt, timezone)} ({zoneLabel(timezone, m.startAt)}) ·{" "}
                  {Math.round(m.durationMs / 1000)}s
                </span>
              </div>
              {state === "upcoming" && (
                <button
                  className="ad-btn danger small"
                  onClick={async () => {
                    const res = await fetch(`/api/admin/messages?id=${m.id}`, {
                      method: "DELETE",
                    });
                    if (!res.ok) setError(await res.text());
                    await reload();
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          );
        })}
        {msgs.length === 0 && <div className="ad-note">No messages yet.</div>}
      </section>

      <section className="ad-section">
        <h2>Write a new template</h2>
        <label className="ad-label" htmlFor="tpl-kicker">
          Title (up to {TITLE_MAX} characters)
          <input
            id="tpl-kicker"
            className="ad-input"
            maxLength={TITLE_MAX}
            value={newTplKicker}
            onChange={(e) => setNewTplKicker(e.target.value)}
          />
        </label>
        <label className="ad-label" htmlFor="tpl-body">
          Message (the name is typed each time; {"{name}"} drops it in)
          <textarea
            id="tpl-body"
            className="ad-textarea"
            rows={2}
            value={newTplBody}
            onChange={(e) => setNewTplBody(e.target.value)}
          />
        </label>
        <button
          className="ad-btn secondary"
          onClick={saveTemplate}
          disabled={!newTplKicker.trim() && !newTplBody.trim()}
        >
          Save template
        </button>
      </section>
    </>
  );
}
