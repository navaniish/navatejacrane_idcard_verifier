"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { getFirebaseClientServices } from "@/lib/firebase-client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      // Authenticate via Firebase Auth Web SDK first when configured, then establish HttpOnly session
      let signedViaFirebase = false;
      try {
        const { auth } = getFirebaseClientServices();
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        const idToken = await credential.user.getIdToken();
        const fbRes = await fetch("/api/auth/firebase", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken, clientType: "WEB" }),
        });
        if (fbRes.ok) {
          signedViaFirebase = true;
        } else {
          const fbErr = await fbRes.json().catch(() => ({}));
          if (fbRes.status === 403) {
            setErrorMessage(fbErr?.error?.message || "Account not authorised.");
            setIsSubmitting(false);
            return;
          }
        }
      } catch {
        // Fallback to backend credential verification (handles local accounts or emulator-less dev)
      }

      if (!signedViaFirebase) {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, clientType: "WEB" }),
        });
        const data = await response.json();
        if (!response.ok) {
          setErrorMessage(data?.error?.message || "Invalid email or password.");
          setIsSubmitting(false);
          return;
        }
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setErrorMessage("Unable to reach the authentication server. Please try again.");
      setIsSubmitting(false);
    }
  }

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
            maxWidth: "430px",
            padding: "2rem",
            borderColor: "#E5E7EB",
            boxShadow: "0 10px 30px rgba(15, 23, 42, 0.06)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              marginBottom: "1.5rem",
              paddingBottom: "1.25rem",
              borderBottom: "1px solid #E5E7EB",
            }}
          >
            <img
              src="/brand/navateja-master-cutout@3x.png"
              alt="NavaTeja Cranes"
              style={{ width: "178px", height: "auto", marginBottom: "0.75rem" }}
            />
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                background: "#FFFBEB",
                color: "#1F2937",
                border: "1px solid #FFC107",
                borderRadius: "9999px",
                padding: "0.2rem 0.75rem",
                fontSize: "0.75rem",
                fontWeight: 700,
              }}
            >
              <ShieldCheck size={14} color="#0B4A6F" aria-hidden="true" />
              EV CAR DRIVER ID PORTAL
            </span>
          </div>

          <h1 style={{ fontSize: "1.35rem", margin: "0 0 0.35rem 0", color: "#1F2937" }}>
            Authorised Sign In
          </h1>
          <p style={{ margin: "0 0 1.25rem 0", fontSize: "0.9rem", color: "#4B5563" }}>
            Sign in with your NAVATEJA CRANES administrator account.
          </p>

          {errorMessage && (
            <div
              role="alert"
              style={{
                background: "#FEF2F2",
                color: "#991B1B",
                border: "1px solid #EF4444",
                borderRadius: "0.5rem",
                padding: "0.75rem 0.9rem",
                fontSize: "0.88rem",
                fontWeight: 600,
                marginBottom: "1rem",
              }}
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="email">
                Work Email <span aria-hidden="true">*</span>
              </label>
              <span id="email-hint" className="field-hint">
                Enter your assigned admin email address.
              </span>
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                autoComplete="username"
                spellCheck={false}
                required
                aria-describedby="email-hint"
                enterKeyHint="next"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label htmlFor="password">
                  Password <span aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ minHeight: "30px", padding: "0.15rem 0.55rem", fontSize: "0.78rem" }}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                  <span>{showPassword ? "Hide" : "Show"}</span>
                </button>
              </div>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                className="input"
                autoComplete="current-password"
                required
                enterKeyHint="done"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary"
              style={{ width: "100%", marginTop: "0.5rem" }}
            >
              <LockKeyhole size={17} aria-hidden="true" />
              <span>{isSubmitting ? "Signing In..." : "Sign In"}</span>
            </button>
          </form>

          <div
            style={{
              marginTop: "1.25rem",
              paddingTop: "1rem",
              borderTop: "1px solid #E5E7EB",
              fontSize: "0.78rem",
              color: "#4B5563",
              textAlign: "center",
            }}
          >
            All administrative sign-ins and driver card lookups are audited.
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
