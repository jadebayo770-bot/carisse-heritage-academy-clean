import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Link from "@/components/ui/AppLink";
import { Bell, Globe2, KeyRound, LogOut, Menu, X } from "lucide-react";
import Logo from "@/components/site/Logo";
import { useAuth } from "@/auth/AuthContext";
import { api, errorMessage } from "@/lib/api";
import { useToast } from "@/lib/hooks";
import { Field, Modal, Toast } from "./PortalControls";

function ChangePasswordDialog({ onClose, onChanged }) {
  const [values, setValues] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (!values.currentPassword) next.currentPassword = "Enter your current password.";
    if (values.newPassword.length < 8 || !/[A-Za-z]/.test(values.newPassword) || !/[0-9]/.test(values.newPassword)) {
      next.newPassword = "Use at least 8 characters with at least one letter and one number.";
    }
    if (values.confirmPassword !== values.newPassword) next.confirmPassword = "Passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      await api.post("/auth/change-password", { currentPassword: values.currentPassword, newPassword: values.newPassword });
      await refresh();
      onChanged("Your password has been changed.");
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length > 0) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Change password"
      subtitle="Choose a new password of at least 8 characters with a letter and a number."
      onClose={busy ? undefined : onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="change-password-form" className="ptBtn ptBtn--primary" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </button>
        </>
      }
    >
      <form id="change-password-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="ptNotice ptNotice--danger" role="alert">
            <p>{formError}</p>
          </div>
        ) : null}
        <Field label="Current password" htmlFor="cp-current" error={errors.currentPassword} required>
          <input id="cp-current" type="password" autoComplete="current-password" value={values.currentPassword} onChange={(event) => setValues((v) => ({ ...v, currentPassword: event.target.value }))} aria-invalid={Boolean(errors.currentPassword)} />
        </Field>
        <Field label="New password" htmlFor="cp-new" error={errors.newPassword} required>
          <input id="cp-new" type="password" autoComplete="new-password" value={values.newPassword} onChange={(event) => setValues((v) => ({ ...v, newPassword: event.target.value }))} aria-invalid={Boolean(errors.newPassword)} />
        </Field>
        <Field label="Confirm new password" htmlFor="cp-confirm" error={errors.confirmPassword} required>
          <input id="cp-confirm" type="password" autoComplete="new-password" value={values.confirmPassword} onChange={(event) => setValues((v) => ({ ...v, confirmPassword: event.target.value }))} aria-invalid={Boolean(errors.confirmPassword)} />
        </Field>
      </form>
    </Modal>
  );
}

export default function PortalShell({ kind, portalLabel, navItems, active, onNavigate, loginHref, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { toast, showToast, clearToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [notifications, setNotifications] = useState({ items: [], unreadCount: 0 });
  const bellRef = useRef(null);
  const activeItem = navItems.find((item) => item.id === active) ?? navItems[0];
  const userName = user?.name || "";
  const userRole = user?.roleLabel || "";
  const initials = user?.initials || "";

  const loadNotifications = useCallback(async () => {
    try {
      const data = await api.get("/notifications?limit=20");
      setNotifications(data);
    } catch {
      // The bell is optional; failures stay silent.
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    if (!bellOpen) return undefined;
    const onClick = (event) => {
      if (bellRef.current && !bellRef.current.contains(event.target)) setBellOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [bellOpen]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setBellOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function goToSection(id) {
    onNavigate(id);
    setMobileOpen(false);
    const content = document.getElementById("pt-content-top");
    if (content) content.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSignOut() {
    await logout();
    navigate(loginHref || "/");
  }

  async function openNotification(item) {
    try {
      if (!item.read) {
        const result = await api.post(`/notifications/${item.id}/read`);
        setNotifications((current) => ({
          unreadCount: result.unreadCount,
          items: current.items.map((entry) => (entry.id === item.id ? { ...entry, read: true, readAt: new Date().toISOString() } : entry)),
        }));
      }
    } catch {
      // Ignore marking errors; navigation still works.
    }
    setBellOpen(false);
    if (item.link) navigate(item.link);
  }

  async function markAllRead() {
    try {
      await api.post("/notifications/read-all");
      setNotifications((current) => ({ unreadCount: 0, items: current.items.map((item) => ({ ...item, read: true })) }));
    } catch (error) {
      showToast(errorMessage(error), "danger");
    }
  }

  return (
    <div className={`ptShell ptShell--${kind}`}>
      <aside className={`ptSidebar ${mobileOpen ? "is-open" : ""}`} aria-label={`${portalLabel} sidebar`}>
        <div className="ptSideTop">
          <Logo href="/" />
          <button type="button" className="ptSideClose" aria-label="Close navigation" onClick={() => setMobileOpen(false)}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="ptSideLabel">
          <span className="ptSideLabelDot" aria-hidden="true" />
          {portalLabel}
        </div>

        <nav className="ptSideNav" aria-label={`${portalLabel} sections`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`ptNavButton ${isActive ? "is-active" : ""}`}
                onClick={() => goToSection(item.id)}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge ? <em>{item.badge}</em> : null}
              </button>
            );
          })}
        </nav>

        <div className="ptSideFoot">
          <div className="ptSideUser">
            <span className="ptAvatar ptAvatar--sm" aria-hidden="true">
              {initials}
            </span>
            <div>
              <strong>{userName}</strong>
              <span>{userRole}</span>
            </div>
          </div>
          <button type="button" className="ptSideLink" onClick={() => setPasswordOpen(true)}>
            <KeyRound size={16} aria-hidden="true" />
            Change password
          </button>
          <Link href="/" className="ptSideLink">
            <Globe2 size={16} aria-hidden="true" />
            School website
          </Link>
          <button type="button" className="ptSideLink" onClick={handleSignOut}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {mobileOpen ? <button type="button" className="ptSideOverlay" aria-label="Close navigation overlay" onClick={() => setMobileOpen(false)} /> : null}

      <div className="ptMain">
        <header className="ptTopbar">
          <div className="ptTopbarLeft">
            <button type="button" className="ptMenuBtn" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
              <Menu size={22} aria-hidden="true" />
            </button>
            <div>
              <p className="ptTopbarEyebrow">{portalLabel}</p>
              <p className="ptTopbarTitle">{activeItem?.label}</p>
            </div>
          </div>

          <div className="ptTopbarRight">
            {user?.mustChangePassword ? (
              <button type="button" className="ptPwChip" onClick={() => setPasswordOpen(true)}>
                Change temporary password
              </button>
            ) : null}
            <div className="ptBellWrap" ref={bellRef}>
              <button
                type="button"
                className="ptTopbarSignout ptBellBtn"
                aria-label={`Notifications${notifications.unreadCount ? `, ${notifications.unreadCount} unread` : ""}`}
                aria-expanded={bellOpen}
                onClick={() => {
                  setBellOpen((open) => !open);
                  loadNotifications();
                }}
              >
                <Bell size={17} aria-hidden="true" />
                {notifications.unreadCount > 0 ? <span className="ptBellCount">{notifications.unreadCount > 9 ? "9+" : notifications.unreadCount}</span> : null}
              </button>
              {bellOpen ? (
                <div className="ptBellPanel" role="dialog" aria-label="Notifications">
                  <div className="ptBellHead">
                    <strong>Notifications</strong>
                    {notifications.unreadCount > 0 ? (
                      <button type="button" className="ptTextButton" onClick={markAllRead}>
                        Mark all as read
                      </button>
                    ) : null}
                  </div>
                  {notifications.items.length === 0 ? (
                    <p className="ptBellEmpty">No notifications yet.</p>
                  ) : (
                    <ul className="ptBellList">
                      {notifications.items.map((item) => (
                        <li key={item.id}>
                          <button type="button" className={`ptBellItem ${item.read ? "" : "is-unread"}`} onClick={() => openNotification(item)}>
                            <strong>{item.title}</strong>
                            {item.body ? <span>{item.body}</span> : null}
                            <time>{new Date(item.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
            <div className="ptUser">
              <span className="ptAvatar" aria-hidden="true">
                {initials}
              </span>
              <div className="ptUserText">
                <strong>{userName}</strong>
                <span>{userRole}</span>
              </div>
            </div>
            <button type="button" className="ptTopbarSignout" aria-label="Sign out" title="Sign out" onClick={handleSignOut}>
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="ptContent" id="pt-content-top">
          {children}
        </main>
      </div>

      {passwordOpen ? (
        <ChangePasswordDialog
          onClose={() => setPasswordOpen(false)}
          onChanged={(message) => {
            setPasswordOpen(false);
            showToast(message, "success");
          }}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
