import { useState } from "react";
import { ArrowRight, Users, UserPlus } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { formatDateTime } from "@/lib/format";
import { CredentialsDialog, SearchField, usePagedList } from "./shared.jsx";

const EMPTY_PARENT = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address: "",
  occupation: "",
  createAccount: true,
  password: "",
};

function ParentFormDialog({ mode, parent, students, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() =>
    isEdit
      ? {
          firstName: parent.firstName || "",
          lastName: parent.lastName || "",
          email: parent.email || "",
          phone: parent.phone || "",
          address: parent.address || "",
          occupation: parent.occupation || "",
          createAccount: false,
          password: "",
        }
      : EMPTY_PARENT,
  );
  const [children, setChildren] = useState([]);
  const [childDraft, setChildDraft] = useState({ studentId: "", relationship: "", isPrimary: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function set(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  }

  function addChild() {
    if (!childDraft.studentId) {
      setErrors((current) => ({ ...current, children: "Choose a student to link." }));
      return;
    }
    const id = Number(childDraft.studentId);
    setChildren((current) => {
      const without = current.filter((entry) => entry.studentId !== id);
      const nextEntry = { studentId: id, relationship: childDraft.relationship.trim() || null, isPrimary: childDraft.isPrimary };
      return childDraft.isPrimary ? [...without.map((entry) => ({ ...entry, isPrimary: false })), nextEntry] : [...without, nextEntry];
    });
    setChildDraft({ studentId: "", relationship: "", isPrimary: false });
    setErrors((current) => ({ ...current, children: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.firstName.trim().length < 2) next.firstName = "Enter the first name.";
    if (values.lastName.trim().length < 2) next.lastName = "Enter the last name.";
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address.";
    if (!isEdit && values.createAccount && !values.email.trim()) next.email = "An email address is needed for the portal account.";
    setErrors((current) => ({ ...current, ...next }));
    if (Object.keys(next).length > 0) return;
    const payload = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim() || null,
      phone: values.phone.trim() || null,
      address: values.address.trim() || null,
      occupation: values.occupation.trim() || null,
    };
    if (!isEdit) {
      payload.createAccount = values.createAccount;
      payload.password = values.password ? values.password : null;
      payload.children = children;
    }
    setBusy(true);
    try {
      if (isEdit) {
        const response = await api.patch(`/admin/parents/${parent.id}`, payload);
        onSaved(response.message, null);
      } else {
        const response = await api.post("/admin/parents", payload);
        onSaved(response.message, response.account);
      }
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors((current) => ({ ...current, ...error.fields }));
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const studentName = (id) => students.find((entry) => entry.id === id)?.name ?? `Student #${id}`;

  return (
    <Modal
      title={isEdit ? "Edit parent or guardian" : "Register a parent or guardian"}
      subtitle={isEdit ? parent.name : "Creates a parent profile, optionally with a Parent Portal account"}
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="parent-form" className="ptBtn ptBtn--primary" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save changes" : "Register parent"}
          </button>
        </>
      }
    >
      <form id="parent-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="First name" htmlFor="parent-firstName" error={errors.firstName} required>
            <input id="parent-firstName" type="text" value={values.firstName} onChange={(event) => set("firstName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.firstName)} />
          </Field>
          <Field label="Last name" htmlFor="parent-lastName" error={errors.lastName} required>
            <input id="parent-lastName" type="text" value={values.lastName} onChange={(event) => set("lastName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.lastName)} />
          </Field>
          <Field label="Email address" htmlFor="parent-email" error={errors.email} required={!isEdit && values.createAccount} hint={isEdit ? undefined : "Used as the portal username."}>
            <input id="parent-email" type="email" value={values.email} onChange={(event) => set("email", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.email)} />
          </Field>
          <Field label="Phone" htmlFor="parent-phone" error={errors.phone}>
            <input id="parent-phone" type="tel" value={values.phone} onChange={(event) => set("phone", event.target.value)} autoComplete="off" />
          </Field>
          <Field label="Occupation (optional)" htmlFor="parent-occupation" error={errors.occupation}>
            <input id="parent-occupation" type="text" value={values.occupation} onChange={(event) => set("occupation", event.target.value)} autoComplete="off" />
          </Field>
          <Field label="Address (optional)" htmlFor="parent-address" error={errors.address}>
            <input id="parent-address" type="text" value={values.address} onChange={(event) => set("address", event.target.value)} autoComplete="off" />
          </Field>
        </div>

        {!isEdit ? (
          <>
            <label className="ptInlineCheck" htmlFor="parent-createAccount">
              <input id="parent-createAccount" type="checkbox" checked={values.createAccount} onChange={(event) => set("createAccount", event.target.checked)} />
              <span>Create a Parent Portal account for this parent</span>
            </label>
            {values.createAccount ? (
              <Field label="Temporary password (optional)" htmlFor="parent-password" error={errors.password} hint="Leave blank to generate a secure temporary password. The parent must change it at first sign-in.">
                <input id="parent-password" type="text" value={values.password} onChange={(event) => set("password", event.target.value)} autoComplete="new-password" aria-invalid={Boolean(errors.password)} />
              </Field>
            ) : null}

            <div className="ptChildLinker">
              <h3 className="ptSubHeading">Children linked to this parent</h3>
              {errors.children ? <p className="ptFieldError" role="alert">{errors.children}</p> : null}
              {children.length === 0 ? (
                <p className="ptBodyText">No children added yet. You can add one or more children now, or link them later from the parent list.</p>
              ) : (
                <ul className="ptLinkedList">
                  {children.map((entry) => (
                    <li key={entry.studentId}>
                      <span><strong>{studentName(entry.studentId)}</strong>{entry.relationship ? ` · ${entry.relationship}` : ""}{entry.isPrimary ? " · Primary guardian" : ""}</span>
                      <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setChildren((current) => current.filter((item) => item.studentId !== entry.studentId))}>Remove</button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="ptFormGrid">
                <Field label="Student" htmlFor="parent-child-student">
                  <select id="parent-child-student" value={childDraft.studentId} onChange={(event) => setChildDraft((v) => ({ ...v, studentId: event.target.value }))}>
                    <option value="">Choose a student</option>
                    {students.filter((student) => !children.some((entry) => entry.studentId === student.id)).map((student) => (
                      <option key={student.id} value={student.id}>{student.name} · {student.admissionNumber}{student.className ? ` · ${student.className}` : ""}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Relationship" htmlFor="parent-child-relationship">
                  <input id="parent-child-relationship" type="text" value={childDraft.relationship} onChange={(event) => setChildDraft((v) => ({ ...v, relationship: event.target.value }))} placeholder="e.g. Mother, Father, Guardian" />
                </Field>
              </div>
              <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
                <label className="ptInlineCheck" htmlFor="parent-child-primary">
                  <input id="parent-child-primary" type="checkbox" checked={childDraft.isPrimary} onChange={(event) => setChildDraft((v) => ({ ...v, isPrimary: event.target.checked }))} />
                  <span>Primary guardian for this student</span>
                </label>
                <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={addChild}>Add child</button>
              </div>
            </div>
          </>
        ) : (
          <Notice tone="info">To link or unlink children, use <strong>Children</strong> in the parent list.</Notice>
        )}
      </form>
    </Modal>
  );
}

function ChildrenDialog({ parent, students, onClose, onChanged, showToast }) {
  const [draft, setDraft] = useState({ studentId: "", relationship: "", isPrimary: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [unlinkBusy, setUnlinkBusy] = useState(false);

  async function handleLink(event) {
    event.preventDefault();
    setError("");
    if (!draft.studentId) {
      setError("Choose a student to link.");
      return;
    }
    setBusy(true);
    try {
      const response = await api.post(`/admin/parents/${parent.id}/students`, {
        studentId: Number(draft.studentId),
        relationship: draft.relationship.trim() || null,
        isPrimary: draft.isPrimary,
      });
      showToast(response.message);
      setDraft({ studentId: "", relationship: "", isPrimary: false });
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlink() {
    if (!unlinkTarget) return;
    setUnlinkBusy(true);
    try {
      const response = await api.delete(`/admin/parents/${parent.id}/students/${unlinkTarget.studentId}`);
      showToast(response.message);
      setUnlinkTarget(null);
      onChanged();
    } catch (err) {
      setUnlinkTarget(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setUnlinkBusy(false);
    }
  }

  const linkedIds = new Set(parent.children.map((child) => child.studentId));

  return (
    <Modal
      title="Linked children"
      subtitle={`${parent.name}${parent.email ? ` · ${parent.email}` : ""}`}
      onClose={onClose}
      size="lg"
      footer={<button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>}
    >
      <div className="ptStack">
        {parent.children.length === 0 ? (
          <EmptyState icon={Users} title="No children linked yet">
            A parent only sees children linked to their account in the Parent Portal.
          </EmptyState>
        ) : (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr><th scope="col">Child</th><th scope="col">Admission no.</th><th scope="col">Class</th><th scope="col">Relationship</th><th scope="col">Student status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {parent.children.map((child) => (
                  <tr key={child.studentId}>
                    <td><strong>{child.name}</strong>{child.isPrimary ? <span className="ptCellStack"><span>Primary guardian</span></span> : null}</td>
                    <td><span className="ptMono">{child.admissionNumber}</span></td>
                    <td>{child.className || <span className="ptMuted">Not placed</span>}</td>
                    <td>{child.relationship}</td>
                    <td><PortalBadge tone={child.status === "ACTIVE" ? "success" : "neutral"}>{child.status}</PortalBadge></td>
                    <td>
                      <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setUnlinkTarget(child)}>Unlink</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form className="ptMiniForm" onSubmit={handleLink} noValidate>
          <h3 className="ptSubHeading">Link another child</h3>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="ptFormGrid">
            <Field label="Student" htmlFor="children-student" required>
              <select id="children-student" value={draft.studentId} onChange={(event) => setDraft((v) => ({ ...v, studentId: event.target.value }))}>
                <option value="">Choose a student</option>
                {students.filter((student) => !linkedIds.has(student.id)).map((student) => (
                  <option key={student.id} value={student.id}>{student.name} · {student.admissionNumber}{student.className ? ` · ${student.className}` : ""}</option>
                ))}
              </select>
            </Field>
            <Field label="Relationship" htmlFor="children-relationship">
              <input id="children-relationship" type="text" value={draft.relationship} onChange={(event) => setDraft((v) => ({ ...v, relationship: event.target.value }))} placeholder="e.g. Mother, Father, Guardian" />
            </Field>
          </div>
          <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
            <label className="ptInlineCheck" htmlFor="children-primary">
              <input id="children-primary" type="checkbox" checked={draft.isPrimary} onChange={(event) => setDraft((v) => ({ ...v, isPrimary: event.target.checked }))} />
              <span>Primary guardian for this student</span>
            </label>
            <button type="submit" className="ptBtn ptBtn--primary ptBtn--sm" disabled={busy}>{busy ? "Linking…" : "Link child"}</button>
          </div>
        </form>
      </div>

      {unlinkTarget ? (
        <ConfirmDialog
          title="Unlink child?"
          message={`${unlinkTarget.name} will no longer be visible to ${parent.name} in the Parent Portal. Other guardians linked to the student are not affected.`}
          confirmLabel="Unlink child"
          busy={unlinkBusy}
          onConfirm={handleUnlink}
          onCancel={() => setUnlinkTarget(null)}
        />
      ) : null}
    </Modal>
  );
}

export default function ParentsSection() {
  const list = usePagedList("/admin/parents");
  const studentsState = useAsync((signal) => api.get("/admin/students?pageSize=200", { signal }), []);
  const { toast, showToast, clearToast } = useToast();
  const [form, setForm] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [childrenFor, setChildrenFor] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const items = list.data?.items ?? [];
  const students = studentsState.data?.items ?? [];
  const activeParent = childrenFor ? items.find((parent) => parent.id === childrenFor.id) ?? childrenFor : null;

  function handleSaved(message, account) {
    setForm(null);
    showToast(message);
    list.reload();
    if (account) {
      setCredentials({
        title: "Parent account created",
        email: account.email,
        password: account.temporaryPassword || null,
        note: account.temporaryPassword
          ? "Share these sign-in details with the parent securely. The temporary password is shown only once and must be changed at first sign-in."
          : "The parent can sign in with the password you set and must change it at first sign-in.",
      });
    }
  }

  async function setAccountActive(parent, isActive) {
    setToggleBusy(true);
    try {
      const response = await api.patch(`/admin/parents/${parent.id}/account`, { isActive });
      showToast(response.message);
      setDeactivating(null);
      list.reload();
    } catch (err) {
      setDeactivating(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setToggleBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const response = await api.delete(`/admin/parents/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      list.reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="Parent and guardian management"
        subtitle="Register parents, link their children and manage portal accounts"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <UserPlus size={15} aria-hidden="true" />
            Register parent
          </button>
        }
        flush
      >
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by name, email or phone" id="parents-search" />
        </div>
        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? (
          <EmptyState icon={Users} title="No parents found">
            {list.search ? "No parent matches your search." : "Register your first parent or guardian to get started."}
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Parent / guardian</th>
                  <th scope="col">Contact</th>
                  <th scope="col">Children</th>
                  <th scope="col">Portal account</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((parent) => (
                  <tr key={parent.id}>
                    <td>
                      <div className="ptStudentCell">
                        <span className="ptAvatar ptAvatar--sm" aria-hidden="true">{parent.initials}</span>
                        <div>
                          <strong>{parent.name}</strong>
                          {parent.occupation ? <span>{parent.occupation}</span> : null}
                        </div>
                      </div>
                    </td>
                    <td>
                      {parent.email || <span className="ptMuted">No email</span>}
                      {parent.phone ? <span className="ptCellStack"><span>{parent.phone}</span></span> : null}
                    </td>
                    <td>
                      {parent.children.length === 0 ? (
                        <span className="ptMuted">None linked</span>
                      ) : (
                        parent.children.map((child) => (
                          <span key={child.studentId} className="ptCellStack">
                            <span><strong>{child.name}</strong> · {child.className || "No class"}{child.isPrimary ? " · Primary" : ""}</span>
                          </span>
                        ))
                      )}
                    </td>
                    <td>
                      {parent.account ? (
                        <>
                          <PortalBadge tone={parent.account.isActive ? "success" : "danger"}>{parent.account.isActive ? "Active" : "Deactivated"}</PortalBadge>
                          <span className="ptCellStack">
                            <span>{parent.account.lastLoginAt ? `Last sign-in ${formatDateTime(parent.account.lastLoginAt)}` : "Never signed in"}</span>
                          </span>
                        </>
                      ) : (
                        <PortalBadge tone="neutral">No account</PortalBadge>
                      )}
                    </td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setChildrenFor(parent)}>Children</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", parent })}>Edit</button>
                        {parent.account ? (
                          parent.account.isActive ? (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeactivating(parent)}>Deactivate</button>
                          ) : (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setAccountActive(parent, true)} disabled={toggleBusy}>Activate</button>
                          )
                        ) : null}
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(parent)}>Delete</button>
                      </div>
                    </td>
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

      {form ? (
        <ParentFormDialog
          mode={form.mode}
          parent={form.parent}
          students={students}
          onClose={() => setForm(null)}
          onSaved={handleSaved}
        />
      ) : null}
      {credentials ? <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} /> : null}
      {activeParent ? (
        <ChildrenDialog
          parent={activeParent}
          students={students}
          onClose={() => setChildrenFor(null)}
          onChanged={list.reload}
          showToast={showToast}
        />
      ) : null}
      {deactivating ? (
        <ConfirmDialog
          title="Deactivate parent account?"
          message={`${deactivating.name} will be signed out immediately and will not be able to sign in until the account is activated again. Their children's records are not affected.`}
          confirmLabel="Deactivate account"
          busy={toggleBusy}
          onConfirm={() => setAccountActive(deactivating, false)}
          onCancel={() => setDeactivating(null)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete parent record?"
          message={`${deleting.name}${deleting.account ? " and their portal account" : ""} will be permanently deleted. Students linked to this parent are not deleted.`}
          confirmLabel="Delete parent"
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
