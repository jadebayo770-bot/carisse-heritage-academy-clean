import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, GraduationCap, Info, Lock, ShieldCheck, UserRound } from "lucide-react";
import Logo from "@/components/site/Logo";
import { HOME_BY_ROLE, useAuth } from "@/auth/AuthContext";
import { schoolConfig } from "@/config/school";
import { errorMessage } from "@/lib/api";

const roleIcons = {
  parent: UserRound,
  teacher: GraduationCap,
  admin: ShieldCheck,
};

const portalLinks = [
  { kind: "parent", label: "Parent Portal", login: "/portal/login", blurb: "For parents and guardians to follow their child's attendance, results, fees and school notices." },
  { kind: "teacher", label: "Teacher Portal", login: "/teacher/login", blurb: "A workspace for timetables, classes, attendance, assignments and results." },
  { kind: "admin", label: "Administration Portal", login: "/admin/login", blurb: "School-wide management of students, staff, families, classes, fees, academics and results." },
];

const directory = [
  { kind: "parent", label: "Parent Portal", login: "/portal/login", text: "Sign in with the account created by the school to see your children's attendance, published results, fees, receipts, assignments and school notices." },
  { kind: "teacher", label: "Teacher Portal", login: "/teacher/login", text: "Sign in to see your classes and timetable, take attendance, enter results for approval, and manage assignments." },
  { kind: "admin", label: "Administration Portal", login: "/admin/login", text: "Sign in to manage enrolment, staff, families, classes, academics, fees, payments, results publication, announcements and system accounts." },
];

export default function PortalLogin({ kind, portalName, eyebrow, headline, accent, description, features, image, identifierLabel, showDirectory = false }) {
  const RoleIcon = roleIcons[kind];
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const idField = `${kind}-identifier`;
  const pwField = `${kind}-password`;
  const homePath = HOME_BY_ROLE[kind === "parent" ? "PARENT" : kind === "teacher" ? "TEACHER" : "ADMIN"];

  if (!loading && user && user.role === (kind === "parent" ? "PARENT" : kind === "teacher" ? "TEACHER" : "ADMIN")) {
    return <Navigate to={location.state?.from || homePath} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = {};
    if (identifier.trim().length < 3) nextErrors.identifier = `Please enter your ${identifierLabel.toLowerCase()}.`;
    if (password.length < 1) nextErrors.password = "Please enter your password.";
    setErrors(nextErrors);
    setStatus(null);
    if (Object.keys(nextErrors).length > 0) {
      document.getElementById(nextErrors.identifier ? idField : pwField)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await login({ identifier: identifier.trim(), password, remember });
      const target = HOME_BY_ROLE[signedIn.role] || homePath;
      navigate(target, { replace: true });
    } catch (error) {
      setStatus({ type: "error", text: errorMessage(error) });
      if (error?.fields?.identifier) setErrors({ identifier: error.fields.identifier });
      setSubmitting(false);
    }
  }

  return (
    <>
      <main className={`ptLogin ptLogin--${kind}`}>
        <div className="ptLoginInner">
          <section className="ptLoginBrand" aria-label={`${portalName} introduction`}>
            <div className="ptLoginBrandMedia" aria-hidden="true">
              <Image src={image} alt="" fill priority sizes="(max-width: 980px) 100vw, 52vw" className="coverImage" />
            </div>
            <div className="ptLoginBrandOverlay" aria-hidden="true" />
            <div className="ptLoginBrandTop">
              <Logo />
              <Link href="/" className="ptBackLink">
                <ArrowLeft size={14} aria-hidden="true" />
                Back to website
              </Link>
            </div>
            <div className="ptLoginBrandBody">
              <p className="eyebrow eyebrow--light">{eyebrow}</p>
              <h1>
                {headline} <em>{accent}</em>
              </h1>
              <p>{description}</p>
              <ul className="ptLoginFeatures">
                {features.map((feature) => (
                  <li key={feature}>
                    <span aria-hidden="true">
                      <Check size={13} />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
            <p className="ptLoginBrandFoot">{schoolConfig.portalFooter}</p>
          </section>

          <section className="ptLoginPanel" aria-label={`${portalName} sign in`}>
            <div className="ptLoginCard">
              <span className={`ptRoleBadge ptRoleBadge--${kind}`}>
                <RoleIcon size={14} aria-hidden="true" />
                {portalName}
              </span>
              <h2>Welcome back</h2>
              <p className="ptLoginSub">Sign in with your school account to continue to your {portalName.toLowerCase()}.</p>

              <div className="ptLoginHelp" role="note">
                <Info size={17} aria-hidden="true" />
                <p>
                  Accounts are created by the school administrator. If you do not have sign-in details, contact the
                  school office.
                </p>
              </div>

              <form className="ptLoginForm" onSubmit={handleSubmit} noValidate>
                <div className="ptField">
                  <label htmlFor={idField}>{identifierLabel}</label>
                  <input
                    id={idField}
                    name="identifier"
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    value={identifier}
                    onChange={(event) => {
                      setIdentifier(event.target.value);
                      if (errors.identifier) setErrors((current) => ({ ...current, identifier: undefined }));
                    }}
                    placeholder="name@example.com"
                    aria-invalid={Boolean(errors.identifier)}
                    aria-describedby={errors.identifier ? `${idField}-error` : undefined}
                    disabled={submitting}
                  />
                  {errors.identifier ? (
                    <p className="ptFieldError" id={`${idField}-error`} role="alert">
                      {errors.identifier}
                    </p>
                  ) : null}
                </div>

                <div className="ptField">
                  <label htmlFor={pwField}>Password</label>
                  <div className="ptPasswordWrap">
                    <input
                      id={pwField}
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
                      }}
                      placeholder="Enter your password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? `${pwField}-error` : undefined}
                      disabled={submitting}
                    />
                    <button
                      type="button"
                      className="ptPasswordToggle"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                  </div>
                  {errors.password ? (
                    <p className="ptFieldError" id={`${pwField}-error`} role="alert">
                      {errors.password}
                    </p>
                  ) : null}
                </div>

                <div className="ptLoginOptions">
                  <label className="ptCheckbox">
                    <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} disabled={submitting} />
                    <span>Keep me signed in</span>
                  </label>
                  <Link href={`/forgot-password?portal=${kind}`} className="ptTextButton">
                    Forgot password?
                  </Link>
                </div>

                {status ? (
                  <div className={`ptLoginStatus ptLoginStatus--${status.type}`} role="alert" aria-live="polite">
                    <Info size={17} aria-hidden="true" />
                    <p>{status.text}</p>
                  </div>
                ) : null}

                <button type="submit" className="btn btn--gold ptLoginSubmit" disabled={submitting}>
                  <Lock size={15} aria-hidden="true" />
                  {submitting ? "Signing in…" : `Sign in to ${portalName}`}
                </button>
              </form>

              <p className="ptLoginFoot">
                Trouble signing in? Use <Link href={`/forgot-password?portal=${kind}`}>Forgot password</Link> or contact the
                school office.
              </p>
            </div>

            <div className="ptLoginSwitcher">
              <span>Other portals:</span>
              {portalLinks
                .filter((portal) => portal.kind !== kind)
                .map((portal) => (
                  <Link key={portal.kind} href={portal.login}>
                    {portal.label}
                  </Link>
                ))}
            </div>
          </section>
        </div>
      </main>

      {showDirectory ? (
        <section className="ptDirectory" id="about-portals" aria-labelledby="about-portals-title">
          <div className="container">
            <div className="ptDirectoryHead">
              <div>
                <p className="eyebrow eyebrow--light">About the Portals</p>
                <h2 id="about-portals-title">
                  One school. <em>Three focused workspaces.</em>
                </h2>
              </div>
              <p>
                The website and the three portals share one design. Each portal is shaped around its users and only shows
                the information that account is allowed to see. Parents see their own children, teachers see their
                assigned classes, and administrators manage the whole school.
              </p>
            </div>

            <div className="ptDirectoryGrid">
              {directory.map((item) => {
                const Icon = roleIcons[item.kind];
                return (
                  <article key={item.kind} className="ptDirectoryCard">
                    <span className="ptDirectoryIcon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <h3>{item.label}</h3>
                    <p>{item.text}</p>
                    <div className="ptDirectoryActions">
                      <Link href={item.login} className="ptDirectoryLink ptDirectoryLink--gold">
                        Go to sign in
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="ptDirectoryNote">
              <ShieldCheck size={17} aria-hidden="true" />
              <p>
                <strong>Your data is protected.</strong> Passwords are stored as secure hashes, sessions use protected
                cookies, and every portal checks your role and access rights on the server before it returns any record.
                Contact the school office if you believe your account has been used without permission.
              </p>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
