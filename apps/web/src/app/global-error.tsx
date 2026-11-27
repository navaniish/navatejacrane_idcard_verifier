"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log to console so it shows up in Vercel function logs
    console.error("[GlobalError]", error?.message, error?.digest);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          minHeight: "100dvh",
          background: "#FFFFFF",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          color: "#1F2937",
          margin: 0,
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            padding: "2rem",
            border: "1px solid #E5E7EB",
            borderRadius: "0.75rem",
            textAlign: "center",
            boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
          }}
        >
          <img
            src="/brand/navateja-mark-cutout.png"
            alt="NavaTeja Cranes"
            style={{ width: "80px", marginBottom: "1rem" }}
          />
          <h1 style={{ fontSize: "1.25rem", margin: "0 0 0.5rem", color: "#1F2937" }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: "0.875rem", color: "#6B7280", margin: "0 0 1.25rem" }}>
            The server encountered an error. Please try again.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
            <button
              onClick={reset}
              style={{
                background: "#0B4A6F",
                color: "#fff",
                border: "none",
                borderRadius: "0.5rem",
                padding: "0.6rem 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <a
              href="/login"
              style={{
                background: "#F3F4F6",
                color: "#1F2937",
                border: "none",
                borderRadius: "0.5rem",
                padding: "0.6rem 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              Go to Login
            </a>
          </div>
          {error?.digest && (
            <p style={{ fontSize: "0.75rem", color: "#9CA3AF", marginTop: "1rem" }}>
              Error ID: {error.digest}
            </p>
          )}
        </div>
      </body>
    </html>
  );
}
