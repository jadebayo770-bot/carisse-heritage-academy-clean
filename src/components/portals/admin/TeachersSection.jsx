import { useState } from "react";
import { BookOpen, UserPlus } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useToast } from "@/lib/hooks";
import { badgeTone, formatDateTime, label } from "@/lib/format";
import { CredentialsDialog, GENDER_OPTIONS, SearchField, usePagedList } from "./shared.jsx";

const EMPTY_TEACHER = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  gender: "",
  qualification: "",
  address: "",
  staffNumber: "",
  createAccount: true,
  password: "",
};

function TeacherFormDialog({ mode, teacher, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() =>
    isEdit
      ? {
          firstName: teacher.firstName || "",
          lastName: teacher.lastName || "",
          email: teacher.email || "",
          phone: teacher.phone || "",
          gender: teacher.gender || "",
          qualification: teacher.qualification || "",
          address: teacher.address || "",
          staffNumber: teacher.staffNumber || "",
          createAccount: false,
          password: "",
        }
      : EMPTY_TEACHER,
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function set(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.firstName.trim().length < 2) next.firstName = "Enter the first name.";
    if (values.lastName.trim().length < 2) next.lastName = "Enter the last name.";
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address.";
    if (!isEdit && values.createAccount && !values.email.trim()) next.email = "An email address is needed for the portal account.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const payload = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim() || null,
      phone: values.phone.trim() || null,
      gender: values.gender || null,
      qualification: values.qualification.trim() || null,
      address: values.address.trim() || null,
      staffNumber: values.staffNumber.trim() || null,
    };
    if (!isEdit) {
      payload.createAccount = values.createAccount;
      payload.password = values.password ? values.password : null;
    }
    setBusy(true);
    try {
      if (isEdit) {
        const response = await api.patch(`/admin/teachers/${teacher.id}`, payload);
        onSaved(response.message, null);
      } else {
        const response = await api.post("/admin/teachers", payload);
        onSaved(response.message, response.account);
      }
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit teacher profile" : "Register a teacher"}
      subtitle={isEdit ? `${teacher.name} · ${teacher.staffNumber}` : "Creates a teacher profile and, optionally, a Teacher Portal account"}
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="teacher-form" className="ptBtn ptBtn--primary" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save changes" : "Register teacher"}
          </button>
        </>
      }
    >
      <form id="teacher-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="First name" htmlFor="teacher-firstName" error={errors.firstName} required>
            <input id="teacher-firstName" type="text" value={values.firstName} onChange={(event) => set("firstName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.firstName)} />
          </Field>
          <Field label="Last name" htmlFor="teacher-lastName" error={errors.lastName} required>
            <input id="teacher-lastName" type="text" value={values.lastName} onChange={(event) => set("lastName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.lastName)} />
          </Field>
          <Field label="Email address" htmlFor="teacher-email" error={errors.email} required={!isEdit && values.createAccount} hint={isEdit ? undefined : "Used as the portal username."}>
            <input id="teacher-email" type="email" value={values.email} onChange={(event) => set("email", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.email)} />
          </Field>
          <Field label="Phone" htmlFor="teacher-phone" error={errors.phone}>
            <input id="teacher-phone" type="tel" value={values.phone} onChange={(event) => set("phone", event.target.value)} autoComplete="off" />
          </Field>
          <Field label="Gender" htmlFor="teacher-gender" error={errors.gender}>
            <select id="teacher-gender" value={values.gender} onChange={(event) => set("gender", event.target.value)}>
              <option value="">Not specified</option>
              {GENDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </Field>
          <Field label="Staff number" htmlFor="teacher-staff" error={errors.staffNumber} hint={isEdit ? undefined : "Leave blank to generate automatically."}>
            <input id="teacher-staff" type="text" value={values.staffNumber} onChange={(event) => set("staffNumber", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.staffNumber)} />
          </Field>
        </div>
        <Field label="Qualification (optional)" htmlFor="teacher-qualification" error={errors.qualification}>
          <input id="teacher-qualification" type="text" value={values.qualification} onChange={(event) => set("qualification", event.target.value)} placeholder="e.g. B.Sc. Mathematics, PGDE" autoComplete="off" />
        </Field>
        <Field label="Address (optional)" htmlFor="teacher-address" error={errors.address}>
          <textarea id="teacher-address" rows={2} value={values.address} onChange={(event) => set("address", event.target.value)} />
        </Field>
        {!isEdit ? (
          <>
            <label className="ptInlineCheck" htmlFor="teacher-createAccount">
              <input id="teacher-createAccount" type="checkbox" checked={values.createAccount} onChange={(event) => set("createAccount", event.target.checked)} />
              <span>Create a Teacher Portal account for this teacher</span>
            </label>
            {values.createAccount ? (
              <Field label="Temporary password (optional)" htmlFor="teacher-password" error={errors.password} hint="Leave blank to generate a secure temporary password. The teacher must change it at first sign-in.">
                <input id="teacher-password" type="text" value={values.password} onChange={(event) => set("password", event.target.value)} autoComplete="new-password" aria-invalid={Boolean(errors.password)} />
              </Field>
            ) : null}
          </>
        ) : (
          <Notice tone="info">To assign classes and subjects, use <strong>Classes management</strong>. Account activation and passwords are managed from System administration or the account button in the list.</Notice>
        )}
      </form>
    </Modal>
  );
}

export default function TeachersSection() {
  const list = usePagedList("/admin/teachers");
  const { toast, showToast, clearToast } = useToast();
  const [form, setForm] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const items = list.data?.items ?? [];

  function handleSaved(message, account) {
    setForm(null);
    showToast(message);
    list.reload();
    if (account) {
      setCredentials({
        title: "Teacher account created",
        email: account.email,
        password: account.temporaryPassword || null,
        note: account.temporaryPassword
          ? "Share these sign-in details with the teacher securely. The temporary password is shown only once and must be changed at first sign-in."
          : "The teacher can sign in with the password you set and must change it at first sign-in.",
      });
    }
  }

  async function setAccountActive(teacher, isActive) {
    setToggleBusy(true);
    try {
      const response = await api.patch(`/admin/teachers/${teacher.id}/account`, { isActive });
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
      const response = await api.delete(`/admin/teachers/${deleting.id}`);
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

  function assignmentSummary(teacher) {
    const map = new Map();
    for (const entry of teacher.assignments) {
      const list = map.get(entry.className) ?? [];
      list.push(entry.subjectCode);
      map.set(entry.className, list);
    }
    return [...map.entries()].map(([className, codes]) => `${className}: ${codes.join(", ")}`);
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="Teacher management"
        subtitle="Register teachers, manage profiles, portal accounts and access"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <UserPlus size={15} aria-hidden="true" />
            Register teacher
          </button>
        }
        flush
      >
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by name, staff number or email" id="teachers-search" />
        </div>
        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? (
          <EmptyState icon={BookOpen} title="No teachers found">
            {list.search ? "No teacher matches your search." : "Register your first teacher to get started."}
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Teacher</th>
                  <th scope="col">Contact</th>
                  <th scope="col">Form class</th>
                  <th scope="col">Subjects taught</th>
                  <th scope="col">Portal account</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((teacher) => (
                  <tr key={teacher.id}>
                    <td>
                      <div className="ptStudentCell">
                        <span className="ptAvatar ptAvatar--sm" aria-hidden="true">{teacher.initials}</span>
                        <div>
                          <strong>{teacher.name}</strong>
                          <span className="ptMono">{teacher.staffNumber}</span>
                        </div>
                      </div>
                      {teacher.qualification ? <span className="ptCellStack"><span>{teacher.qualification}</span></span> : null}
                    </td>
                    <td>
                      {teacher.email || <span className="ptMuted">No email</span>}
                      {teacher.phone ? <span className="ptCellStack"><span>{teacher.phone}</span></span> : null}
                    </td>
                    <td>{teacher.formClasses.length ? teacher.formClasses.map((item) => item.name).join(", ") : <span className="ptMuted">None</span>}</td>
                    <td>
                      {teacher.assignments.length === 0 ? (
                        <span className="ptMuted">No subjects assigned</span>
                      ) : (
                        assignmentSummary(teacher).map((line) => <span key={line} className="ptCellStack"><span>{line}</span></span>)
                      )}
                    </td>
                    <td>
                      {teacher.account ? (
                        <>
                          <PortalBadge tone={teacher.account.isActive ? "success" : "danger"}>{teacher.account.isActive ? "Active" : "Deactivated"}</PortalBadge>
                          <span className="ptCellStack">
                            <span>{teacher.account.lastLoginAt ? `Last sign-in ${formatDateTime(teacher.account.lastLoginAt)}` : "Never signed in"}</span>
                          </span>
                        </>
                      ) : (
                        <PortalBadge tone="neutral">No account</PortalBadge>
                      )}
                    </td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", teacher })}>Edit</button>
                        {teacher.account ? (
                          teacher.account.isActive ? (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeactivating(teacher)}>Deactivate</button>
                          ) : (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setAccountActive(teacher, true)} disabled={toggleBusy}>Activate</button>
                          )
                        ) : null}
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(teacher)}>Delete</button>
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

      {form ? <TeacherFormDialog mode={form.mode} teacher={form.teacher} onClose={() => setForm(null)} onSaved={handleSaved} /> : null}
      {credentials ? <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} /> : null}
      {deactivating ? (
        <ConfirmDialog
          title="Deactivate teacher account?"
          message={`${deactivating.name} will be signed out immediately and will not be able to sign in until the account is activated again. Their profile, classes and records stay in place.`}
          confirmLabel="Deactivate account"
          busy={toggleBusy}
          onConfirm={() => setAccountActive(deactivating, false)}
          onCancel={() => setDeactivating(null)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete teacher?"
          message={`${deleting.name} (${deleting.staffNumber}) and their portal account will be permanently deleted. Teachers with assignment records cannot be deleted — deactivate the account instead.`}
          confirmLabel="Delete teacher"
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
