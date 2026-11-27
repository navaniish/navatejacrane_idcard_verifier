import Link from "next/link";
import { AlertTriangle, ArrowLeft, LayoutDashboard } from "lucide-react";

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div className="brand-accent-bar" aria-hidden="true" />

      <main
        id="main-content"
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "2rem 1rem",
        }}
      >
        <div
          className="card"
          style={{
            width: "100%",
            maxWidth: "480px",
            padding: "2rem",
            borderColor: "#E5E7EB",
            boxShadow: "0 10px 30px rgba(15, 23, 42, 0.06)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              marginBottom: "1.5rem",
              paddingBottom: "1.25rem",
              borderBottom: "1px solid #E5E7EB",
            }}
          >
            <img
              src="/brand/navateja-master-cutout@3x.png"
              alt="NavaTeja Cranes"
              style={{ width: "172px", height: "auto", marginBottom: "0.75rem" }}
            />
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                background: "#FEF2F2",
                color: "#991B1B",
                border: "1px solid #EF4444",
                borderRadius: "9999px",
                padding: "0.2rem 0.75rem",
                fontSize: "0.78rem",
                fontWeight: 700,
              }}
            >
              <AlertTriangle size={14} aria-hidden="true" />
              ERROR 404 &bull; NOT FOUND
            </span>
          </div>

          <h1 style={{ fontSize: "1.5rem", margin: "0 0 0.5rem 0", color: "#1F2937" }}>
            Page Not Found
          </h1>
          <p style={{ margin: "0 0 1.5rem 0", fontSize: "0.94rem", color: "#4B5563" }}>
            The requested NAVATEJA CRANES portal route or resource does not exist or is no longer available.
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              justifyContent: "center",
            }}
          >
            <Link href="/dashboard" className="btn btn-primary">
              <LayoutDashboard size={17} aria-hidden="true" />
              <span>Admin Dashboard</span>
            </Link>
            <Link href="/login" className="btn btn-secondary">
              <ArrowLeft size={17} aria-hidden="true" />
              <span>Admin Sign In</span>
            </Link>
          </div>
        </div>
      </main>

      <footer
        style={{
          borderTop: "1px solid #E5E7EB",
          padding: "0.85rem 1rem",
          textAlign: "center",
          fontSize: "0.78rem",
          color: "#4B5563",
        }}
      >
        NAVATEJA CRANES &bull; SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)
      </footer>
    </div>
  );
}
