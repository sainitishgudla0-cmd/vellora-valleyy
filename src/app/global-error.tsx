"use client";

/**
 * Last resort: the root layout itself failed (for example, the database is unreachable), so nothing from it can be used.
 * Self-contained on purpose: inline styles, no fonts, images, data or shared components that could fail again.
 */
const button = { display: "inline-block", margin: "6px", padding: "12px 24px", borderRadius: "999px", border: "1px solid #13402d", font: "inherit", fontWeight: 600, cursor: "pointer", textDecoration: "none" } as const;

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, background: "#f5efe4", color: "#13402d", fontFamily: "system-ui, sans-serif" }}>
        <title>Something went wrong · Velora Valley</title>
        <main role="alert" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px", boxSizing: "border-box", textAlign: "center" }}>
          <p style={{ margin: 0, fontWeight: 600 }}>Velora Valley</p>
          <h1 style={{ margin: "12px 0", fontSize: "clamp(2rem, 7vw, 3.5rem)", lineHeight: 1 }}>Something went wrong</h1>
          <p style={{ margin: "0 0 20px" }}>We couldn&apos;t load the shop. Please try again in a moment.</p>
          <div>
            <button type="button" onClick={() => window.location.reload()} style={{ ...button, background: "#13402d", color: "#fff" }}>
              Try again
            </button>
            {/* a full page load, not a client navigation: the app shell is what failed */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ ...button, color: "#13402d" }}>
              Back home
            </a>
          </div>
          {error.digest && <p style={{ marginTop: "20px", fontSize: "13px" }}>Reference: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
