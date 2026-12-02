"use client";

/** Shown for ?p=abc, ?p=7 or an empty ?p= — plain, dark, portrait-readable. No reload. */
export function BadPosition() {
  return (
    <main
      style={{
        width: "100vw",
        minHeight: "100dvh",
        background: "#121722",
        color: "#f2efe8",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        textAlign: "center",
        padding: "8vw",
        gap: "4vw",
        fontFamily: "system-ui, sans-serif",
        boxSizing: "border-box",
      }}
    >
      <h1 style={{ fontSize: "7vw", margin: 0, lineHeight: 1.2 }}>
        Screen position missing or wrong
      </h1>
      <p style={{ fontSize: "4.5vw", margin: 0, lineHeight: 1.4 }}>
        The address must end in <b>?p=0</b>, <b>?p=1</b> or <b>?p=2</b>
        <br />
        (left, middle, right).
      </p>
    </main>
  );
}
