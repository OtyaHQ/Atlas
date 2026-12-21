"use client";

import { WorkspaceAppearanceControl, useWorkspaceAppearance } from "./appearance";

import { useState, type CSSProperties, type FormEvent } from "react";

export default function OtyaOtpSignIn() {
  const appearance = useWorkspaceAppearance();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function requestCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/otyapoint/auth/otp/request", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Sign-in code request failed.");
      setStep("code");
      setCode("");
      setTotpCode("");
      setRecoveryCode("");
      setNotice("Check your inbox for a sign-in code. For security, this message is the same whether or not an eligible account exists.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-in is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/otyapoint/auth/otp/verify", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email,
          code: code.trim().toUpperCase(),
          ...(totpCode.trim() ? { totp_code: totpCode.trim() } : {}),
          ...(recoveryCode.trim() ? { recovery_code: recoveryCode.trim() } : {}),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (result.code === "TWO_FACTOR_REQUIRED") {
          throw new Error("This account requires an authenticator or recovery code. The email code has been consumed; send a new email code and enter the second factor with it.");
        }
        if (result.code === "TWO_FACTOR_INVALID") {
          throw new Error("The second factor was not accepted. Send a new email code and retry with a valid authenticator or recovery code.");
        }
        throw new Error(result.error || "The code is invalid or expired.");
      }
      window.location.assign("/workspace");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not verify the sign-in code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="opoint-workspace-theme" data-appearance={appearance} style={page}>
      <section className="opoint-auth-card" style={card}>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 18 }}><WorkspaceAppearanceControl/></div>
        <div style={brandRow}>
          <div style={mark}>O</div>
          <div>
            <div style={brand}>OPoint</div>
            <div style={subtitle}>BUSINESS WORKSPACE</div>
          </div>
        </div>
        <p style={eyebrow}>SECURE STAFF ACCESS</p>
        <h1 style={heading}>Sign in to your workspace</h1>
        <p style={muted}>Use your verified Otya Account email. We will send a one-time sign-in code. Accounts with two-step verification also need an authenticator or recovery code.</p>

        {error && <p role="alert" style={errorBox}>{error}</p>}
        {notice && <p role="status" style={noticeBox}>{notice}</p>}

        {step === "email" ? (
          <form onSubmit={requestCode} style={form}>
            <label style={label} htmlFor="otya-email">Email address</label>
            <input
              id="otya-email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              style={input}
            />
            <button type="submit" disabled={busy} style={primaryButton}>
              {busy ? "Sending…" : "Send sign-in code"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} style={form}>
            <div style={address}>{email}</div>
            <label style={label} htmlFor="otya-code">One-time code</label>
            <input
              id="otya-code"
              type="text"
              inputMode="text"
              autoComplete="one-time-code"
              required
              minLength={5}
              maxLength={5}
              pattern="[A-HJ-NP-Z][0-9]{4}"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="A1234"
              style={{ ...input, letterSpacing: 5, fontSize: 20, textAlign: "center", fontWeight: 800 }}
            />
            <label style={label} htmlFor="otya-totp">Authenticator code (if two-step verification is enabled)</label>
            <input
              id="otya-totp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={totpCode}
              onChange={(event) => { setTotpCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setRecoveryCode(""); }}
              placeholder="123456"
              style={{ ...input, letterSpacing: 4, textAlign: "center" }}
            />
            <label style={label} htmlFor="otya-recovery">Or use a recovery code</label>
            <input
              id="otya-recovery"
              type="text"
              autoComplete="off"
              maxLength={128}
              value={recoveryCode}
              onChange={(event) => { setRecoveryCode(event.target.value); setTotpCode(""); }}
              placeholder="Recovery code"
              style={input}
            />
            <button type="submit" disabled={busy} style={primaryButton}>
              {busy ? "Verifying…" : "Verify and continue"}
            </button>
            <button type="button" disabled={busy} style={secondaryButton} onClick={() => void requestCode()}>
              Send a new email code
            </button>
            <button type="button" disabled={busy} style={secondaryButton} onClick={() => { setStep("email"); setCode(""); setTotpCode(""); setRecoveryCode(""); setNotice(""); setError(""); }}>
              Use a different email
            </button>
          </form>
        )}
        <div style={footnote}>Email codes expire after 10 minutes. If your account has two-step verification enabled, provide one authenticator or recovery code with the email code. Never share either code with anyone.</div>
      </section>
    </main>
  );
}

const page: CSSProperties = { minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--workspace-bg)", color: "var(--workspace-text)" };
const card: CSSProperties = { width: "100%", maxWidth: 440, border: "1px solid var(--workspace-border)", borderRadius: 20, padding: 30, background: "var(--workspace-panel)", boxShadow: "var(--workspace-shadow)" };
const brandRow: CSSProperties = { display: "flex", alignItems: "center", gap: 12, marginBottom: 34 };
const mark: CSSProperties = { width: 42, height: 42, display: "grid", placeItems: "center", borderRadius: 13, background: "linear-gradient(145deg,#1677FF,#08265C)", color: "white", fontSize: 22, fontWeight: 900 };
const brand: CSSProperties = { fontSize: 18, fontWeight: 900, letterSpacing: -0.5 };
const subtitle: CSSProperties = { fontSize: 9, letterSpacing: 1.4, color: "var(--workspace-muted)", marginTop: 3 };
const eyebrow: CSSProperties = { fontSize: 10, letterSpacing: 1.5, color: "var(--workspace-accent)", fontWeight: 800, marginBottom: 10 };
const heading: CSSProperties = { fontSize: 27, lineHeight: 1.2, letterSpacing: -0.8, marginBottom: 10 };
const muted: CSSProperties = { color: "var(--workspace-muted)", lineHeight: 1.65, fontSize: 13, marginBottom: 24 };
const form: CSSProperties = { display: "grid", gap: 12 };
const label: CSSProperties = { fontSize: 11, fontWeight: 700, color: "var(--workspace-ink)" };
const input: CSSProperties = { width: "100%", borderRadius: 9, border: "1px solid var(--workspace-control-border)", background: "var(--workspace-bg)", color: "var(--workspace-text)", padding: "13px 14px", fontSize: 14, outlineColor: "var(--workspace-accent)" };
const primaryButton: CSSProperties = { border: 0, borderRadius: 9, padding: "13px 16px", background: "var(--workspace-action)", color: "#fff", fontWeight: 800, marginTop: 4, opacity: 1 };
const secondaryButton: CSSProperties = { border: "1px solid var(--workspace-control-border)", borderRadius: 9, padding: "12px 16px", background: "transparent", color: "var(--workspace-ink)", fontWeight: 700 };
const address: CSSProperties = { color: "var(--workspace-accent)", fontSize: 12, fontWeight: 700, padding: "10px 12px", border: "1px solid var(--workspace-control-border)", borderRadius: 8, background: "var(--workspace-bg)" };
const footnote: CSSProperties = { borderTop: "1px solid var(--workspace-border)", marginTop: 24, paddingTop: 16, color: "var(--workspace-subtle)", fontSize: 10, lineHeight: 1.6 };
const errorBox: CSSProperties = { color: "var(--workspace-danger)", background: "var(--workspace-danger-bg)", border: "1px solid var(--workspace-danger-line)", borderRadius: 8, padding: 11, fontSize: 12, marginBottom: 12 };
const noticeBox: CSSProperties = { color: "var(--workspace-notice)", background: "var(--workspace-notice-bg)", border: "1px solid var(--workspace-notice-line)", borderRadius: 8, padding: 11, fontSize: 12, lineHeight: 1.5, marginBottom: 12 };
