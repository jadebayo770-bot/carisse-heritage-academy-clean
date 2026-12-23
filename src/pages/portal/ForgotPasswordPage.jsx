import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, KeyRound } from "lucide-react";
import Logo from "@/components/site/Logo";
import Seo from "@/components/ui/Seo";
import { api, errorMessage } from "@/lib/api";
import { Notice } from "@/components/portals/PortalControls";

const PORTALS = {
  parent: { label: "Parent Portal", login: "/portal/login", kind: "parent" },
  teacher: { label: "Teacher Portal", login: "/teacher/login", kind: "teacher" },
  admin: { label: "Administration Portal", login: "/admin/login", kind: "admin" },
};

export default function ForgotPasswordPage() {
  const location = useLocation();
  const portalKey = new URLSearchParams(location.search).get("portal");
  const portal = PORTALS[portalKey] || PORTALS.parent;
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(identifier.trim())) {
      setError("Enter the email address linked to your portal account.");
      return;
    }
    setBusy(true);
    try {
      const data = await api.post("/auth/forgot-password", { identifier: identifier.trim(), portal: portalKey || "parent" });
      setResult(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  let resetPath = null;
  if (result?.resetUrl) {
    try {
      const url = new URL(result.resetUrl, window.location.origin);
      resetPath = `${url.pathname}${url.search}`;
    } catch {
      resetPath = null;
    }
  }

  return (
    <>
      <Seo title="Reset your password" description="Request a password reset link for the Carisse Heritage Academy portals." />
      <main className={`ptAuthPage ptAuthPage--${portal.kind}`}>
        <div className="ptAuthCard">
          <div className="ptAuthTop">
            <Logo variant="dark" />
            <Link to={portal.login} className="ptAuthBack">
              <ArrowLeft size={14} aria-hidden="true" />
              Back to sign in
            </Link>
          </div>
          <span className={`ptRoleBadge ptRoleBadge--${portal.kind}`}>
            <KeyRound size={14} aria-hidden="true" />
            {portal.label}
          </span>
          <h1>Forgot your password?</h1>
          <p className="ptAuthSub">
            Enter your account email address. If an active account matches it, we will create a password-reset link that
            stays valid for 60 minutes.
          </p>

          {result ? (
            <div className="ptAuthResult">
              <Notice tone="success">{result.message}</Notice>
              {resetPath ? (
                <div className="ptDevBox">
                  <p>
                    <strong>Email delivery is not configured on this server.</strong> In production the link is sent by
                    email. For this development setup you can open the reset link directly:
                  </p>
                  <Link to={resetPath} className="ptBtn ptBtn--primary">
                    Open password reset link
                  </Link>
                </div>
              ) : (
                <p className="ptAuthHint">Check your email inbox and spam folder for the reset link.</p>
              )}
              <button type="button" className="ptBtn ptBtn--outline" onClick={() => setResult(null)}>
                Send another request
              </button>
            </div>
          ) : (
            <form className="ptLoginForm" onSubmit={handleSubmit} noValidate>
              <div className="ptField">
                <label htmlFor="forgot-email">Email address</label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder="name@example.com"
                  value={identifier}
                  onChange={(event) => {
                    setIdentifier(event.target.value);
                    if (error) setError("");
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "forgot-email-error" : undefined}
                  disabled={busy}
                />
                {error ? (
                  <p className="ptFieldError" id="forgot-email-error" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
              <button type="submit" className="btn btn--gold ptLoginSubmit" disabled={busy}>
                <KeyRound size={15} aria-hidden="true" />
                {busy ? "Sending request…" : "Send reset link"}
              </button>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
