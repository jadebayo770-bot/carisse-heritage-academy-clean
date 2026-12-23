import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from "lucide-react";
import Logo from "@/components/site/Logo";
import Seo from "@/components/ui/Seo";
import { api, errorMessage } from "@/lib/api";
import { Notice } from "@/components/portals/PortalControls";

const PORTALS = {
  parent: { label: "Parent Portal", login: "/portal/login", kind: "parent" },
  teacher: { label: "Teacher Portal", login: "/teacher/login", kind: "teacher" },
  admin: { label: "Administration Portal", login: "/admin/login", kind: "admin" },
};

export default function ResetPasswordPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const portal = PORTALS[params.get("portal")] || PORTALS.parent;
  const token = params.get("token") || "";
  const [values, setValues] = useState({ password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.password.length < 8 || !/[A-Za-z]/.test(values.password) || !/[0-9]/.test(values.password)) {
      next.password = "Use at least 8 characters with at least one letter and one number.";
    }
    if (values.confirm !== values.password) next.confirm = "The passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { token, password: values.password });
      setSuccess(true);
    } catch (error) {
      if (error?.fields?.password) setErrors({ password: error.fields.password });
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Seo title="Choose a new password" description="Set a new password for your Carisse Heritage Academy portal account." />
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
            <Lock size={14} aria-hidden="true" />
            {portal.label}
          </span>
          <h1>Choose a new password</h1>

          {!token ? (
            <>
              <Notice tone="danger">This reset link is incomplete. Request a new link from the sign-in page.</Notice>
              <Link to={`/forgot-password?portal=${portal.kind}`} className="ptBtn ptBtn--primary" style={{ marginTop: 18 }}>
                Request a new link
              </Link>
            </>
          ) : success ? (
            <div className="ptAuthResult">
              <Notice tone="success">
                <strong>Your password has been updated.</strong> All previous sessions were signed out. You can now sign in
                with your new password.
              </Notice>
              <Link to={portal.login} className="ptBtn ptBtn--primary">
                <CheckCircle2 size={16} aria-hidden="true" />
                Go to {portal.label} sign in
              </Link>
            </div>
          ) : (
            <form className="ptLoginForm" onSubmit={handleSubmit} noValidate>
              {formError ? <Notice tone="danger">{formError}</Notice> : null}
              <div className="ptField">
                <label htmlFor="reset-password">New password</label>
                <div className="ptPasswordWrap">
                  <input
                    id="reset-password"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    value={values.password}
                    onChange={(event) => {
                      setValues((current) => ({ ...current, password: event.target.value }));
                      if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
                    }}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "reset-password-error" : "reset-password-hint"}
                    disabled={busy}
                  />
                  <button type="button" className="ptPasswordToggle" onClick={() => setShow((value) => !value)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
                    {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                {errors.password ? (
                  <p className="ptFieldError" id="reset-password-error" role="alert">
                    {errors.password}
                  </p>
                ) : (
                  <p className="ptFieldHint" id="reset-password-hint">
                    At least 8 characters, with at least one letter and one number.
                  </p>
                )}
              </div>
              <div className="ptField">
                <label htmlFor="reset-confirm">Confirm new password</label>
                <input
                  id="reset-confirm"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={values.confirm}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, confirm: event.target.value }));
                    if (errors.confirm) setErrors((current) => ({ ...current, confirm: undefined }));
                  }}
                  aria-invalid={Boolean(errors.confirm)}
                  aria-describedby={errors.confirm ? "reset-confirm-error" : undefined}
                  disabled={busy}
                />
                {errors.confirm ? (
                  <p className="ptFieldError" id="reset-confirm-error" role="alert">
                    {errors.confirm}
                  </p>
                ) : null}
              </div>
              <button type="submit" className="btn btn--gold ptLoginSubmit" disabled={busy}>
                <Lock size={15} aria-hidden="true" />
                {busy ? "Updating password…" : "Set new password"}
              </button>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
