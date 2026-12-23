import { useState } from "react";
import { ArrowRight, UserPlus, Users } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { badgeTone, formatDate, formatNaira, label } from "@/lib/format";
import { FilterSelect, GENDER_OPTIONS, STAGES, STUDENT_STATUSES, SearchField, useOptionLists, usePagedList } from "./shared.jsx";

const EMPTY_STUDENT = {
  firstName: "",
  lastName: "",
  middleName: "",
  gender: "",
  dateOfBirth: "",
  address: "",
  phone: "",
  email: "",
  admissionNumber: "",
  classId: "",
  status: "ACTIVE",
  admittedAt: "",
};

function StudentFormDialog({ mode, student, classes, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() =>
    isEdit
      ? {
          firstName: student.firstName || "",
          lastName: student.lastName || "",
          middleName: student.middleName || "",
          gender: student.gender || "",
          dateOfBirth: student.dateOfBirth || "",
          address: student.address || "",
          phone: student.phone || "",
          email: student.email || "",
          admissionNumber: student.admissionNumber || "",
          classId: "",
          status: student.status || "ACTIVE",
          admittedAt: student.admittedAt || "",
        }
      : EMPTY_STUDENT,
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
    if (values.firstName.trim().length < 2) next.firstName = "Enter the first name (at least 2 characters).";
    if (values.lastName.trim().length < 2) next.lastName = "Enter the last name (at least 2 characters).";
    if (!values.gender) next.gender = "Choose the student's gender.";
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address or leave blank.";
    if (!isEdit && values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address or leave blank.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const payload = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      middleName: values.middleName.trim() || null,
      gender: values.gender,
      dateOfBirth: values.dateOfBirth || null,
      address: values.address.trim() || null,
      phone: values.phone.trim() || null,
      email: values.email.trim() || null,
      admissionNumber: values.admissionNumber.trim() || null,
      status: values.status,
    };
    if (values.admittedAt) payload.admittedAt = values.admittedAt;
    if (!isEdit && values.classId) payload.classId = Number(values.classId);
    setBusy(true);
    try {
      const response = isEdit
        ? await api.patch(`/admin/students/${student.id}`, payload)
        : await api.post("/admin/students", payload);
      onSaved(isEdit ? response.message : `${response.message} Admission number: ${response.student.admissionNumber}.`);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit student" : "Register a new student"}
      subtitle={isEdit ? `${student.name} · ${student.admissionNumber}` : "Fields marked * are required"}
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="student-form" className="ptBtn ptBtn--primary" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save changes" : "Register student"}
          </button>
        </>
      }
    >
      <form id="student-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="First name" htmlFor="student-firstName" error={errors.firstName} required>
            <input id="student-firstName" type="text" value={values.firstName} onChange={(event) => set("firstName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.firstName)} />
          </Field>
          <Field label="Last name" htmlFor="student-lastName" error={errors.lastName} required>
            <input id="student-lastName" type="text" value={values.lastName} onChange={(event) => set("lastName", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.lastName)} />
          </Field>
          <Field label="Middle name" htmlFor="student-middleName" error={errors.middleName}>
            <input id="student-middleName" type="text" value={values.middleName} onChange={(event) => set("middleName", event.target.value)} autoComplete="off" />
          </Field>
          <Field label="Gender" htmlFor="student-gender" error={errors.gender} required>
            <select id="student-gender" value={values.gender} onChange={(event) => set("gender", event.target.value)} aria-invalid={Boolean(errors.gender)}>
              <option value="">Select gender</option>
              {GENDER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Date of birth" htmlFor="student-dob" error={errors.dateOfBirth}>
            <input id="student-dob" type="date" value={values.dateOfBirth} max={new Date().toISOString().slice(0, 10)} onChange={(event) => set("dateOfBirth", event.target.value)} />
          </Field>
          <Field label="Admission number" htmlFor="student-admission" error={errors.admissionNumber} hint={isEdit ? undefined : "Leave blank to generate automatically."}>
            <input id="student-admission" type="text" value={values.admissionNumber} onChange={(event) => set("admissionNumber", event.target.value)} placeholder="e.g. ADM-2026-00020" aria-invalid={Boolean(errors.admissionNumber)} />
          </Field>
          {!isEdit ? (
            <Field label="Class placement" htmlFor="student-class" error={errors.classId} hint="Optional. Places the student in a class for the current session.">
              <select id="student-class" value={values.classId} onChange={(event) => set("classId", event.target.value)}>
                <option value="">Not placed yet</option>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} · {item.stage}</option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Enrolment status" htmlFor="student-status" error={errors.status}>
            <select id="student-status" value={values.status} onChange={(event) => set("status", event.target.value)}>
              {STUDENT_STATUSES.map((status) => (
                <option key={status} value={status}>{label(status)}</option>
              ))}
            </select>
          </Field>
          <Field label="Date admitted" htmlFor="student-admitted" error={errors.admittedAt} hint="Defaults to today if left blank.">
            <input id="student-admitted" type="date" value={values.admittedAt} onChange={(event) => set("admittedAt", event.target.value)} />
          </Field>
        </div>
        <Field label="Phone (optional)" htmlFor="student-phone" error={errors.phone}>
          <input id="student-phone" type="tel" value={values.phone} onChange={(event) => set("phone", event.target.value)} autoComplete="off" />
        </Field>
        <Field label="Email (optional)" htmlFor="student-email" error={errors.email}>
          <input id="student-email" type="email" value={values.email} onChange={(event) => set("email", event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.email)} />
        </Field>
        <Field label="Home address (optional)" htmlFor="student-address" error={errors.address}>
          <textarea id="student-address" rows={2} value={values.address} onChange={(event) => set("address", event.target.value)} />
        </Field>
        {isEdit ? <Notice tone="info">To move this student to another class or change enrolment status, use <strong>Class placement</strong> in the student list.</Notice> : null}
      </form>
    </Modal>
  );
}

function PlacementDialog({ student, classes, onClose, onSaved }) {
  const [classId, setClassId] = useState(student.classId ? String(student.classId) : "");
  const [status, setStatus] = useState("ACTIVE");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    if (!classId) {
      setErrors({ classId: "Choose a class for this student." });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const response = await api.patch(`/admin/students/${student.id}/enrolment`, { classId: Number(classId), status });
      onSaved(`${response.message} ${student.name} is now in ${response.enrolment.className} (${response.enrolment.sessionName}).`);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Class placement"
      subtitle={`${student.name} · ${student.admissionNumber}`}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="placement-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : "Save placement"}</button>
        </>
      }
    >
      <form id="placement-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Notice tone="info">Current placement: <strong>{student.className || "Not placed in a class"}</strong>. Changes apply to the current academic session.</Notice>
        <Field label="Class" htmlFor="placement-class" error={errors.classId} required>
          <select id="placement-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
            <option value="">Choose a class</option>
            {classes.map((item) => (
              <option key={item.id} value={item.id}>{item.name} · {item.stage} ({item.students} students)</option>
            ))}
          </select>
        </Field>
        <Field label="Enrolment status in this class" htmlFor="placement-status" error={errors.status}>
          <select id="placement-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {["ACTIVE", "SUSPENDED", "TRANSFERRED", "WITHDRAWN", "GRADUATED"].map((option) => (
              <option key={option} value={option}>{label(option)}</option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
}

function StudentProfileDialog({ studentId, onClose, onChanged, showToast }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/admin/students/${studentId}`, { signal }), [studentId]);
  const parentsState = useAsync((signal) => api.get("/admin/parents?pageSize=100", { signal }), []);
  const [link, setLink] = useState({ parentId: "", relationship: "", isPrimary: false });
  const [linkError, setLinkError] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const student = data?.student;
  const parents = parentsState.data?.items ?? [];

  async function handleLink(event) {
    event.preventDefault();
    setLinkError("");
    if (!link.parentId) {
      setLinkError("Choose a parent or guardian.");
      return;
    }
    setLinkBusy(true);
    try {
      const response = await api.post(`/admin/students/${studentId}/guardians`, {
        parentId: Number(link.parentId),
        relationship: link.relationship.trim() || null,
        isPrimary: link.isPrimary,
      });
      showToast(response.message);
      setLink({ parentId: "", relationship: "", isPrimary: false });
      reload();
      parentsState.reload();
      onChanged();
    } catch (err) {
      setLinkError(errorMessage(err));
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleUnlink() {
    if (!unlinkTarget) return;
    setUnlinkBusy(true);
    try {
      const response = await api.delete(`/admin/students/${studentId}/guardians/${unlinkTarget.parentId}`);
      showToast(response.message);
      setUnlinkTarget(null);
      reload();
      onChanged();
    } catch (err) {
      setUnlinkTarget(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setUnlinkBusy(false);
    }
  }

  return (
    <Modal
      title={student ? student.name : "Student profile"}
      subtitle={student ? `${student.admissionNumber} · ${student.className || "Not placed"}` : "Loading…"}
      onClose={onClose}
      size="lg"
      footer={<button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>}
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {student ? (
        <div className="ptStack">
          <dl className="ptDetailList ptDetailList--three">
            <div><dt>Admission number</dt><dd>{student.admissionNumber}</dd></div>
            <div><dt>Class</dt><dd>{student.className || "Not placed"}</dd></div>
            <div><dt>Status</dt><dd><PortalBadge tone={badgeTone(student.status)}>{label(student.status)}</PortalBadge></dd></div>
            <div><dt>Gender</dt><dd>{label(student.gender)}</dd></div>
            <div><dt>Date of birth</dt><dd>{formatDate(student.dateOfBirth)}</dd></div>
            <div><dt>Date admitted</dt><dd>{formatDate(student.admittedAt)}</dd></div>
            <div><dt>Phone</dt><dd>{student.phone || "—"}</dd></div>
            <div><dt>Email</dt><dd>{student.email || "—"}</dd></div>
            <div><dt>Attendance rate</dt><dd>{student.attendance?.rate == null ? "No records yet" : `${student.attendance.rate}%`}</dd></div>
            <div><dt>Fees</dt><dd>{student.fees?.status === "NO_INVOICE" ? "No invoice" : `${formatNaira(student.fees?.outstanding ?? 0)} outstanding`}</dd></div>
            <div><dt>Total invoiced</dt><dd>{formatNaira(student.fees?.invoiced ?? 0)}</dd></div>
            <div><dt>Total paid</dt><dd>{formatNaira(student.fees?.paid ?? 0)}</dd></div>
          </dl>
          {student.address ? <p className="ptBodyText"><strong>Address:</strong> {student.address}</p> : null}

          <div>
            <h3 className="ptSubHeading">Enrolment history</h3>
            {student.enrolments.length === 0 ? (
              <EmptyState title="No class placement recorded" />
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead><tr><th scope="col">Session</th><th scope="col">Class</th><th scope="col">Class teacher</th><th scope="col">Status</th></tr></thead>
                  <tbody>
                    {student.enrolments.map((entry) => (
                      <tr key={entry.id}>
                        <td>{entry.sessionName}</td>
                        <td><strong>{entry.className}</strong> <span className="ptMuted">({entry.stage})</span></td>
                        <td>{entry.classTeacher || "—"}</td>
                        <td><PortalBadge tone={badgeTone(entry.status)}>{label(entry.status)}</PortalBadge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="ptSubHeading">Parents and guardians</h3>
            {student.guardians.length === 0 ? (
              <EmptyState title="No guardian linked yet">Link a parent account below so they can see this student in the Parent Portal.</EmptyState>
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead><tr><th scope="col">Name</th><th scope="col">Relationship</th><th scope="col">Phone</th><th scope="col">Email</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {student.guardians.map((guardian) => (
                      <tr key={guardian.parentId}>
                        <td><strong>{guardian.name}</strong>{guardian.isPrimary ? " · Primary" : ""}</td>
                        <td>{guardian.relationship}</td>
                        <td>{guardian.phone || "—"}</td>
                        <td>{guardian.email || "—"}</td>
                        <td>
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setUnlinkTarget(guardian)}>Unlink</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <form className="ptMiniForm" onSubmit={handleLink} noValidate>
            <h3 className="ptSubHeading">Link a parent or guardian</h3>
            {linkError ? <Notice tone="danger">{linkError}</Notice> : null}
            <div className="ptFormGrid">
              <Field label="Parent account" htmlFor="link-parent" required>
                <select id="link-parent" value={link.parentId} onChange={(event) => setLink((v) => ({ ...v, parentId: event.target.value }))}>
                  <option value="">Choose a parent</option>
                  {parents.map((parent) => (
                    <option key={parent.id} value={parent.id}>{parent.name} · {parent.email || parent.phone || "no contact"}</option>
                  ))}
                </select>
              </Field>
              <Field label="Relationship" htmlFor="link-relationship">
                <input id="link-relationship" type="text" value={link.relationship} onChange={(event) => setLink((v) => ({ ...v, relationship: event.target.value }))} placeholder="e.g. Mother, Father, Guardian" />
              </Field>
            </div>
            <label className="ptInlineCheck" htmlFor="link-primary">
              <input id="link-primary" type="checkbox" checked={link.isPrimary} onChange={(event) => setLink((v) => ({ ...v, isPrimary: event.target.checked }))} />
              <span>Set as primary guardian for this student</span>
            </label>
            <div>
              <button type="submit" className="ptBtn ptBtn--primary ptBtn--sm" disabled={linkBusy || parents.length === 0}>{linkBusy ? "Linking…" : "Link guardian"}</button>
              {parents.length === 0 && !parentsState.loading ? <span className="ptSaveHint"> Create a parent account first from Parent Management.</span> : null}
            </div>
          </form>
        </div>
      ) : null}

      {unlinkTarget ? (
        <ConfirmDialog
          title="Unlink guardian?"
          message={`${unlinkTarget.name} will no longer see ${student?.name || "this student"}'s records in the Parent Portal. Their parent account stays active.`}
          confirmLabel="Unlink guardian"
          busy={unlinkBusy}
          onConfirm={handleUnlink}
          onCancel={() => setUnlinkTarget(null)}
        />
      ) : null}
    </Modal>
  );
}

export default function StudentsSection() {
  const list = usePagedList("/admin/students", { initialFilters: { status: "", classId: "", stage: "" } });
  const { classes } = useOptionLists({ classes: true });
  const { toast, showToast, clearToast } = useToast();
  const [form, setForm] = useState(null);
  const [profileId, setProfileId] = useState(null);
  const [placing, setPlacing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const items = list.data?.items ?? [];

  function saved(message) {
    setForm(null);
    showToast(message);
    list.reload();
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const response = await api.delete(`/admin/students/${deleting.id}`);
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
        title="Student management"
        subtitle="Register students, manage profiles, class placement and guardians"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <UserPlus size={15} aria-hidden="true" />
            Register student
          </button>
        }
        flush
      >
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by name, admission number or email" id="students-search" />
          <FilterSelect id="students-status" label="Filter by status" value={list.filters.status} onChange={(value) => list.setFilter("status", value)}>
            <option value="">All statuses</option>
            {STUDENT_STATUSES.map((status) => <option key={status} value={status}>{label(status)}</option>)}
          </FilterSelect>
          <FilterSelect id="students-class" label="Filter by class" value={list.filters.classId} onChange={(value) => list.setFilter("classId", value)}>
            <option value="">All classes</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </FilterSelect>
          <FilterSelect id="students-stage" label="Filter by stage" value={list.filters.stage} onChange={(value) => list.setFilter("stage", value)}>
            <option value="">All stages</option>
            {STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
          </FilterSelect>
        </div>

        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? (
          <EmptyState icon={Users} title="No students match your filters">
            {list.search || list.filters.status || list.filters.classId || list.filters.stage
              ? "Try clearing the search or filters."
              : "Register your first student to get started."}
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Class</th>
                  <th scope="col">Primary guardian</th>
                  <th scope="col" className="ptNum">Attendance</th>
                  <th scope="col">Fees</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="ptStudentCell">
                        <span className="ptAvatar ptAvatar--sm" aria-hidden="true">{student.initials}</span>
                        <div>
                          <strong>{student.name}</strong>
                          <span className="ptMono">{student.admissionNumber}</span>
                        </div>
                      </div>
                    </td>
                    <td>{student.className ? <><strong>{student.className}</strong><span className="ptCellStack"><span>{student.stage}</span></span></> : <span className="ptMuted">Not placed</span>}</td>
                    <td>{student.primaryGuardian || <span className="ptMuted">None linked</span>}</td>
                    <td className="ptNum">{student.attendanceRate == null ? "—" : `${student.attendanceRate}%`}</td>
                    <td>
                      {student.feeStatus === "NO_INVOICE" ? (
                        <span className="ptMuted">No invoice</span>
                      ) : (
                        <>
                          <PortalBadge tone={badgeTone(student.feeStatus)}>{label(student.feeStatus)}</PortalBadge>
                          {student.outstanding > 0 ? <span className="ptCellStack"><span>{formatNaira(student.outstanding)} due</span></span> : null}
                        </>
                      )}
                    </td>
                    <td><PortalBadge tone={badgeTone(student.status)}>{label(student.status)}</PortalBadge></td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setProfileId(student.id)}>Profile</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", student })}>Edit</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setPlacing(student)}>Class</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(student)}>Delete</button>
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
        <StudentFormDialog
          mode={form.mode}
          student={form.student}
          classes={classes}
          onClose={() => setForm(null)}
          onSaved={saved}
        />
      ) : null}
      {profileId ? (
        <StudentProfileDialog studentId={profileId} onClose={() => setProfileId(null)} onChanged={list.reload} showToast={showToast} />
      ) : null}
      {placing ? (
        <PlacementDialog student={placing} classes={classes} onClose={() => setPlacing(null)} onSaved={(message) => { setPlacing(null); showToast(message); list.reload(); }} />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete student record?"
          message={`${deleting.name} (${deleting.admissionNumber}) will be permanently deleted. This is only possible when the student has no attendance, results, assignment or fee records. Otherwise change their status instead.`}
          confirmLabel="Delete student"
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
