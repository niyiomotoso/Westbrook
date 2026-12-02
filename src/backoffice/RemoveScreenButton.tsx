"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Hides a screen from the list at once (two taps: Remove, then Yes). */
export function RemoveScreenButton({ screenKey }: { screenKey: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    await fetch(`/api/admin/screens?key=${encodeURIComponent(screenKey)}`, {
      method: "DELETE",
    }).catch(() => {});
    setBusy(false);
    setAsking(false);
    router.refresh();
  }

  if (!asking) {
    return (
      <button className="ad-btn secondary small" onClick={() => setAsking(true)}>
        Remove
      </button>
    );
  }
  return (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      <span className="sub">Remove this screen from the list?</span>
      <button className="ad-btn danger small" disabled={busy} onClick={remove}>
        Yes, remove
      </button>
      <button className="ad-btn secondary small" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}
