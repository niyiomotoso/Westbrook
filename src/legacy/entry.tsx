import "./polyfills";
import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import PlayerPage from "../../app/player/page";

/** Tells the boot script (and Screen Shell, if present) that the player has mounted. */
function Ready() {
  useEffect(() => {
    const w = window as unknown as { __wbReady?: () => void };
    if (typeof w.__wbReady === "function") w.__wbReady();
  }, []);
  return null;
}

const el = document.getElementById("root");
if (el) {
  createRoot(el).render(
    <>
      <PlayerPage />
      <Ready />
    </>,
  );
}
