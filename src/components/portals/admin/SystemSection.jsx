import { useState } from "react";
import { Activity, ShieldCheck, UserPlus, Users } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { badgeTone, formatDateTime, label } from "@/lib/format";
import { CredentialsDialog, FilterSelect, SearchField, usePagedList } from "./shared.jsx";

/* ------------------------------------------------------------ users */

function UserFormDialog({ onClose, onSaved }) {
  const [values, setValues] = useState({ firstName: "", lastName: "", email: "", roleName: "TEACHER", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.firstName.trim().length < 2) next.firstName = "Enter the first name.";
    if (values.lastName.trim().length < 2) next.lastName = "Enter the last name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address.";
    if (!values.roleName) next.roleName = "Choose a role.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const response = await api.post("/admin/users", {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        roleName: values.roleName,
        password: values.password ? values.password : null,
      });
      onSaved(response.message, { title: `${label(response.user.role)} account created`, email: response.user.email, password: response.temporaryPassword || null });
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Create a user account"
      subtitle="Creates a portal sign-in account. Teacher and Parent roles also create a linked profile."
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="user-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
        </>
      }
    >
      <form id="user-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="First name" htmlFor="user-firstName" error={errors.firstName} required>
            <input id="user-firstName" type="text" value={values.firstName} onChange={(event) => set("firstName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.firstName)} />
          </Field>
          <Field label="Last name" htmlFor="user-lastName" error={errors.lastName} required>
            <input id="user-lastName" type="text" value={values.lastName} onChange={(event) => set("lastName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.lastName)} />
          </Field>
          <Field label="Email address" htmlFor="user-email" error={errors.email} required hint="Used as the sign-in username.">
            <input id="user-email" type="email" value={values.email} onChange={(event) => set("email", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.email)} />
          </Field>
          <Field label="Role" htmlFor="user-role" error={errors.roleName} required>
            <select id="user-role" value={values.roleName} onChange={(event) => set("roleName", event.target.value)}>
              <option value="TEACHER">Teacher</option>
              <option value="PARENT">Parent / guardian</option>
              <option value="ADMIN">School administrator</option>
            </select>
          </Field>
        </div>
        <Field label="Password (optional)" htmlFor="user-password" error={errors.password} hint="Leave blank to generate a secure temporary password. The user must change it at first sign-in.">
          <input id="user-password" type="text" value={values.password} onChange={(event) => set("password", event.target.value)} autoComplete="new-password" aria-invalid={Boolean(errors.password)} />
        </Field>
        <Notice tone="info">
          {values.roleName === "TEACHER" ? "A teacher profile with a staff number is created and can be assigned classes and subjects." : values.roleName === "PARENT" ? "A parent profile is created. Link children from Parent management before the parent signs in." : "Administrators have full access to every module of the school management system."}
        </Notice>
      </form>
    </Modal>
  );
}

function ResetPasswordDialog({ user, onClose, onDone }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await api.post(`/admin/users/${user.id}/reset-password`, { password: password ? password : null });
      onDone(response);
    } catch (err) {
      if (err?.fields?.password) setError(err.fields.password);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Reset user password"
      subtitle={`${user.name} · ${user.email}`}
      onClose={busy ? undefined : onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="reset-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Resetting…" : "Reset password"}</button>
        </>
      }
    >
      <form id="reset-form" className="ptMiniForm" onSubmit={submit} noValidate>
        <Notice tone="warning">The user will be signed out of all active sessions and must change the password at next sign-in.</Notice>
        <Field label="New password (optional)" htmlFor="reset-password" error={error} hint="Leave blank to generate a secure temporary password and show it once.">
          <input id="reset-password" type="text" value={password} onChange={(event) => { setPassword(event.target.value); if (error) setError(""); }} autoComplete="new-password" />
        </Field>
      </form>
    </Modal>
  );
}

function UsersTab({ showToast, showCredentials }) {
  const list = usePagedList("/admin/users", { initialFilters: { role: "", isActive: "" } });
  const [formOpen, setFormOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const items = list.data?.items ?? [];

  async function setActive(user, isActive) {
    setBusy(true);
    try {
      const response = await api.patch(`/admin/users/${user.id}`, { isActive });
      showToast(response.message);
      setDeactivating(null);
      list.reload();
    } catch (err) {
      setDeactivating(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setBusy(false);
    }
  }

  async function unlock(user) {
    setActionBusyId(user.id);
    try {
      const response = await api.post(`/admin/users/${user.id}/unlock`, {});
      showToast(response.message);
      list.reload();
    } catch (err) {
      showToast(errorMessage(err), "danger");
    } finally {
      setActionBusyId(null);
    }
  }

  function handleReset(response) {
    const user = resetTarget;
    setResetTarget(null);
    showToast(response.message);
    list.reload();
    if (response.temporaryPassword) {
      showCredentials({ title: "Password reset", email: user.email, password: response.temporaryPassword, note: "Share this temporary password securely. It is shown only once and must be changed at next sign-in." });
    }
  }

  return (
    <>
      <PortalCard
        title="User accounts"
        subtitle="Portal sign-in accounts for administrators, teachers and parents"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setFormOpen(true)}>
            <UserPlus size={15} aria-hidden="true" />
            Create account
          </button>
        }
        flush
      >
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by name or email" id="users-search" />
          <FilterSelect id="users-role" label="Filter by role" value={list.filters.role} onChange={(value) => list.setFilter("role", value)}>
            <option value="">All roles</option>
            <option value="ADMIN">Administrators</option>
            <option value="TEACHER">Teachers</option>
            <option value="PARENT">Parents</option>
          </FilterSelect>
          <FilterSelect id="users-active" label="Filter by account status" value={list.filters.isActive} onChange={(value) => list.setFilter("isActive", value)}>
            <option value="">All accounts</option>
            <option value="true">Active</option>
            <option value="false">Deactivated</option>
          </FilterSelect>
        </div>
        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? <EmptyState icon={Users} title="No user accounts match your filters" /> : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last sign-in</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((user) => {
                  const locked = user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now();
                  return (
                    <tr key={user.id}>
                      <td><strong>{user.name}</strong><span className="ptCellStack"><span>{user.email}</span></span></td>
                      <td><PortalBadge tone={user.role === "ADMIN" ? "gold" : user.role === "TEACHER" ? "info" : "neutral"}>{user.roleLabel}</PortalBadge></td>
                      <td>
                        <PortalBadge tone={user.isActive ? "success" : "danger"}>{user.isActive ? "Active" : "Deactivated"}</PortalBadge>
                        {user.mustChangePassword ? <span className="ptCellStack"><span>Must change password</span></span> : null}
                        {locked ? <span className="ptCellStack"><span>Locked until {formatDateTime(user.lockedUntil)}</span></span> : null}
                      </td>
                      <td>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : <span className="ptMuted">Never</span>}</td>
                      <td>
                        <div className="ptTableActions">
                          {user.isActive ? (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeactivating(user)}>Deactivate</button>
                          ) : (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setActive(user, true)} disabled={busy}>Activate</button>
                          )}
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setResetTarget(user)}>Reset password</button>
                          {locked ? (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => unlock(user)} disabled={actionBusyId === user.id}>Unlock</button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
        {list.data ? (
          <Pagination page={list.data.pagination.page} totalPages={list.data.pagination.totalPages} total={list.data.pagination.total} pageSize={list.data.pagination.pageSize} onChange={list.setPage} />
        ) : null}
      </PortalCard>

      {formOpen ? (
        <UserFormDialog
          onClose={() => setFormOpen(false)}
          onSaved={(message, credentials) => { setFormOpen(false); showToast(message); list.reload(); showCredentials(credentials); }}
        />
      ) : null}
      {resetTarget ? <ResetPasswordDialog user={resetTarget} onClose={() => setResetTarget(null)} onDone={handleReset} /> : null}
      {deactivating ? (
        <ConfirmDialog
          title="Deactivate account?"
          message={`${deactivating.name} (${deactivating.email}) will be signed out immediately and blocked from signing in. Their profile and records are kept.`}
          confirmLabel="Deactivate account"
          busy={busy}
          onConfirm={() => setActive(deactivating, false)}
          onCancel={() => setDeactivating(null)}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------ roles */

function RolesTab() {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/roles", { signal }), []);
  const items = data?.items ?? [];
  if (loading) return <PortalCard><LoadingState /></PortalCard>;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  return (
    <div className="ptStack">
      {items.map((role) => {
        const groups = {};
        for (const permission of role.permissions) {
          (groups[permission.category] ??= []).push(permission);
        }
        return (
          <PortalCard key={role.id} title={role.label} subtitle={`${role.description || ""} · ${role.users} account${role.users === 1 ? "" : "s"} · ${role.permissions.length} permissions`}>
            <div className="ptStack">
              {Object.entries(groups).map(([category, permissions]) => (
                <div key={category}>
                  <h3 className="ptSubHeading">{category}</h3>
                  <div className="ptPermList">
                    {permissions.map((permission) => (
                      <span key={permission.key} className="ptPermChip" title={permission.key}>{permission.label}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </PortalCard>
        );
      })}
      <PortalCard title="How permissions work" subtitle="Role-based access control">
        <p className="ptBodyText">
          Every account has one role. Roles grant permissions from the school&apos;s permission catalogue; the API checks permissions on every request and then applies row-level rules
          (parents only see their own linked children, teachers only see their assigned classes and subjects). Roles are fixed by the database seed so the permission model stays consistent.
          Create individual accounts and choose their role in the <strong>User accounts</strong> tab.
        </p>
      </PortalCard>
    </div>
  );
}

/* ------------------------------------------------------------ audit log */

function AuditTab() {
  const list = usePagedList("/admin/audit-logs", { pageSize: 15 });
  const items = list.data?.items ?? [];
  return (
    <PortalCard title="Activity log" subtitle="Audit trail of important administrative and account actions" flush>
      <div className="ptToolbar">
        <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by action summary or user email" id="audit-search" />
      </div>
      {list.loading ? <LoadingState /> : null}
      {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
      {list.data && items.length === 0 ? <EmptyState icon={Activity} title="No activity found" /> : null}
      {items.length > 0 ? (
        <div className="ptTableWrap">
          <table className="ptTable">
            <thead>
              <tr><th scope="col">When</th><th scope="col">User</th><th scope="col">Action</th><th scope="col">Details</th><th scope="col">IP address</th></tr>
            </thead>
            <tbody>
              {items.map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.createdAt)}</td>
                  <td><strong>{log.actor}</strong>{log.actorEmail ? <span className="ptCellStack"><span>{log.actorEmail}</span></span> : null}</td>
                  <td><span className="ptMono ptActionTag">{log.action}</span></td>
                  <td>{log.summary}</td>
                  <td><span className="ptMono">{log.ipAddress || "—"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {list.data ? (
        <Pagination page={list.data.pagination.page} totalPages={list.data.pagination.totalPages} total={list.data.pagination.total} pageSize={list.data.pagination.pageSize} onChange={list.setPage} />
      ) : null}
    </PortalCard>
  );
}

const TABS = [
  { id: "users", label: "User accounts", icon: Users },
  { id: "roles", label: "Roles & permissions", icon: ShieldCheck },
  { id: "audit", label: "Activity log", icon: Activity },
];

export default function SystemSection() {
  const [tab, setTab] = useState("users");
  const { toast, showToast, clearToast } = useToast();
  const [credentials, setCredentials] = useState(null);
  return (
    <div className="ptStack">
      <div className="ptTabBar" role="tablist" aria-label="System administration">
        {TABS.map((entry) => {
          const Icon = entry.icon;
          return (
            <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} className={`ptTabBtn ${tab === entry.id ? "is-active" : ""}`} onClick={() => setTab(entry.id)}>
              <Icon size={15} aria-hidden="true" />
              {entry.label}
            </button>
          );
        })}
      </div>
      {tab === "users" ? <UsersTab showToast={showToast} showCredentials={setCredentials} /> : null}
      {tab === "roles" ? <RolesTab /> : null}
      {tab === "audit" ? <AuditTab /> : null}
      {credentials ? <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} /> : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
