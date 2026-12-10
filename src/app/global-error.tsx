"use client";

import { useEffect } from "react";

// Last-resort boundary for errors thrown by the root layout itself, which
// app/error.tsx cannot catch. It replaces the whole document, so global CSS
// and fonts are not loaded here: styles are inline on purpose.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#f8f5ee",
          color: "#103c46",
        }}
      >
        <title>Something went wrong | Annai Fish World</title>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 500 }}>Something went wrong</h1>
        <p style={{ margin: 0, maxWidth: 420, fontSize: 14, opacity: 0.75 }}>
          We couldn&apos;t load Annai Fish World just now. Please try again in a moment.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            border: 0,
            borderRadius: 999,
            padding: "10px 20px",
            background: "#103c46",
            color: "#f8f5ee",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
