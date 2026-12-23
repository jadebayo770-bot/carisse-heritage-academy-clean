import { useState } from "react";
import { BookOpen, Calendar, ChartColumn, Plus } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { formatDate, label } from "@/lib/format";
import { STAGES } from "./shared.jsx";

/* ------------------------------------------------------------ sessions & terms */

function SessionFormDialog({ mode, session, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(
    isEdit
      ? { name: session.name, startDate: session.startDate, endDate: session.endDate, isCurrent: session.isCurrent }
      : { name: "", startDate: "", endDate: "", isCurrent: false },
  );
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
    if (values.name.trim().length < 4) next.name = "Enter the session name, e.g. 2026/2027.";
    if (!values.startDate) next.startDate = "Choose a start date.";
    if (!values.endDate) next.endDate = "Choose an end date.";
    if (values.startDate && values.endDate && values.endDate <= values.startDate) next.endDate = "End date must be after the start date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = { name: values.name.trim(), startDate: values.startDate, endDate: values.endDate, isCurrent: values.isCurrent };
      const response = isEdit ? await api.patch(`/admin/academics/sessions/${session.id}`, payload) : await api.post("/admin/academics/sessions", payload);
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit academic session" : "Create academic session"}
      subtitle="A session contains the terms, enrolments, fees and results for one school year"
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="session-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Create session"}</button>
        </>
      }
    >
      <form id="session-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Field label="Session name" htmlFor="session-name" error={errors.name} required>
          <input id="session-name" type="text" value={values.name} onChange={(event) => set("name", event.target.value)} placeholder="e.g. 2026/2027" aria-invalid={Boolean(errors.name)} />
        </Field>
        <div className="ptFormGrid">
          <Field label="Start date" htmlFor="session-start" error={errors.startDate} required>
            <input id="session-start" type="date" value={values.startDate} onChange={(event) => set("startDate", event.target.value)} aria-invalid={Boolean(errors.startDate)} />
          </Field>
          <Field label="End date" htmlFor="session-end" error={errors.endDate} required>
            <input id="session-end" type="date" value={values.endDate} onChange={(event) => set("endDate", event.target.value)} aria-invalid={Boolean(errors.endDate)} />
          </Field>
        </div>
        <label className="ptInlineCheck" htmlFor="session-current">
          <input id="session-current" type="checkbox" checked={values.isCurrent} onChange={(event) => set("isCurrent", event.target.checked)} />
          <span>Set as the current academic session</span>
        </label>
        {values.isCurrent ? <Notice tone="info">Only one session is current at a time. Enrolments, invoices and attendance use the current session.</Notice> : null}
      </form>
    </Modal>
  );
}

function TermFormDialog({ mode, term, sessionId, sessionName, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(
    isEdit
      ? { name: term.name, sequence: String(term.sequence), startDate: term.startDate, endDate: term.endDate, isCurrent: term.isCurrent }
      : { name: "", sequence: "1", startDate: "", endDate: "", isCurrent: false },
  );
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
    if (values.name.trim().length < 3) next.name = "Enter the term name, e.g. First Term.";
    const sequence = Number(values.sequence);
    if (!Number.isInteger(sequence) || sequence < 1 || sequence > 10) next.sequence = "Sequence must be a whole number from 1 to 10.";
    if (!values.startDate) next.startDate = "Choose a start date.";
    if (!values.endDate) next.endDate = "Choose an end date.";
    if (values.startDate && values.endDate && values.endDate <= values.startDate) next.endDate = "End date must be after the start date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = { name: values.name.trim(), sequence, startDate: values.startDate, endDate: values.endDate, isCurrent: values.isCurrent };
      const response = isEdit
        ? await api.patch(`/admin/academics/terms/${term.id}`, payload)
        : await api.post("/admin/academics/terms", { ...payload, sessionId });
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit term" : "Add a term"}
      subtitle={sessionName || "Term dates and sequence"}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="term-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Add term"}</button>
        </>
      }
    >
      <form id="term-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="Term name" htmlFor="term-name" error={errors.name} required>
            <input id="term-name" type="text" value={values.name} onChange={(event) => set("name", event.target.value)} placeholder="e.g. First Term" aria-invalid={Boolean(errors.name)} />
          </Field>
          <Field label="Sequence" htmlFor="term-sequence" error={errors.sequence} required hint="1 = first term of the session">
            <input id="term-sequence" type="number" min={1} max={10} value={values.sequence} onChange={(event) => set("sequence", event.target.value)} aria-invalid={Boolean(errors.sequence)} />
          </Field>
          <Field label="Start date" htmlFor="term-start" error={errors.startDate} required>
            <input id="term-start" type="date" value={values.startDate} onChange={(event) => set("startDate", event.target.value)} aria-invalid={Boolean(errors.startDate)} />
          </Field>
          <Field label="End date" htmlFor="term-end" error={errors.endDate} required>
            <input id="term-end" type="date" value={values.endDate} onChange={(event) => set("endDate", event.target.value)} aria-invalid={Boolean(errors.endDate)} />
          </Field>
        </div>
        <label className="ptInlineCheck" htmlFor="term-current">
          <input id="term-current" type="checkbox" checked={values.isCurrent} onChange={(event) => set("isCurrent", event.target.checked)} />
          <span>Set as the current term</span>
        </label>
      </form>
    </Modal>
  );
}

function SessionsTab({ showToast }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/academics/sessions", { signal }), []);
  const [sessionForm, setSessionForm] = useState(null);
  const [termForm, setTermForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const sessions = data?.items ?? [];

  async function patchCurrent(kind, item) {
    try {
      const path = kind === "session" ? `/admin/academics/sessions/${item.id}` : `/admin/academics/terms/${item.id}`;
      const response = await api.patch(path, { isCurrent: true });
      showToast(kind === "session" ? `${item.name} is now the current academic session.` : `${item.name} is now the current term.`);
      reload();
      return response;
    } catch (err) {
      showToast(errorMessage(err), "danger");
      return null;
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      const path = deleting.kind === "session" ? `/admin/academics/sessions/${deleting.item.id}` : `/admin/academics/terms/${deleting.item.id}`;
      const response = await api.delete(path);
      showToast(response.message);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="Academic sessions"
        subtitle="Sessions group terms, enrolments, fees and results"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setSessionForm({ mode: "create" })}>
            <Plus size={15} aria-hidden="true" />
            New session
          </button>
        }
      >
        <Notice tone="info">Set one current session and one current term. Students are placed in classes per session, and fee schedules and results are tied to terms.</Notice>
      </PortalCard>

      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data && sessions.length === 0 ? (
        <PortalCard><EmptyState icon={Calendar} title="No academic sessions yet">Create a session, then add its terms.</EmptyState></PortalCard>
      ) : null}

      {sessions.map((session) => (
        <PortalCard
          key={session.id}
          title={session.name}
          subtitle={`${formatDate(session.startDate)} – ${formatDate(session.endDate)} · ${session.enrolments} enrolment${session.enrolments === 1 ? "" : "s"}`}
          action={
            <div className="ptInlineActions">
              {session.isCurrent ? <PortalBadge tone="success">Current session</PortalBadge> : (
                <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => patchCurrent("session", session)}>Set current</button>
              )}
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setSessionForm({ mode: "edit", session })}>Edit</button>
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting({ kind: "session", item: session, label: session.name })}>Delete</button>
            </div>
          }
          flush
        >
          {session.terms.length === 0 ? (
            <EmptyState icon={Calendar} title="No terms in this session yet">Add the first, second and third terms with their dates.</EmptyState>
          ) : (
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr><th scope="col">Term</th><th scope="col">Order</th><th scope="col">Dates</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {session.terms.map((term) => (
                    <tr key={term.id}>
                      <td><strong>{term.name}</strong></td>
                      <td>{term.sequence}</td>
                      <td>{formatDate(term.startDate)} – {formatDate(term.endDate)}</td>
                      <td>{term.isCurrent ? <PortalBadge tone="success">Current term</PortalBadge> : <span className="ptMuted">Not current</span>}</td>
                      <td>
                        <div className="ptTableActions">
                          {term.isCurrent ? null : <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => patchCurrent("term", term)}>Set current</button>}
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setTermForm({ mode: "edit", term, sessionId: session.id, sessionName: session.name })}>Edit</button>
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting({ kind: "term", item: term, label: term.name })}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="ptToolbar" style={{ borderTop: "1px solid #edf0f4", borderBottom: 0 }}>
            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setTermForm({ mode: "create", sessionId: session.id, sessionName: session.name })}>
              <Plus size={14} aria-hidden="true" />
              Add term to {session.name}
            </button>
          </div>
        </PortalCard>
      ))}

      {sessionForm ? (
        <SessionFormDialog
          mode={sessionForm.mode}
          session={sessionForm.session}
          onClose={() => setSessionForm(null)}
          onSaved={(message) => { setSessionForm(null); showToast(message); reload(); }}
        />
      ) : null}
      {termForm ? (
        <TermFormDialog
          mode={termForm.mode}
          term={termForm.term}
          sessionId={termForm.sessionId}
          sessionName={termForm.sessionName}
          onClose={() => setTermForm(null)}
          onSaved={(message) => { setTermForm(null); showToast(message); reload(); }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={`Delete ${deleting.kind}?`}
          message={deleting.kind === "session"
            ? `${deleting.label} will be permanently deleted. Sessions with enrolments, assessments, fees or assignments cannot be deleted.`
            : `${deleting.label} will be permanently deleted. Terms with assessments, fees, invoices or assignments cannot be deleted.`}
          confirmLabel={`Delete ${deleting.kind}`}
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ subjects */

function SubjectFormDialog({ mode, subject, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(
    isEdit
      ? { code: subject.code, name: subject.name, stage: subject.stage || "", isActive: subject.isActive }
      : { code: "", name: "", stage: "", isActive: true },
  );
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
    if (values.code.trim().length < 2) next.code = "Enter the subject code, e.g. MTH.";
    if (values.name.trim().length < 2) next.name = "Enter the subject name.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = { code: values.code.trim(), name: values.name.trim(), stage: values.stage || null, isActive: values.isActive };
      const response = isEdit ? await api.patch(`/admin/academics/subjects/${subject.id}`, payload) : await api.post("/admin/academics/subjects", payload);
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit subject" : "Add a subject"}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="subject-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Add subject"}</button>
        </>
      }
    >
      <form id="subject-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="Subject code" htmlFor="subject-code" error={errors.code} required hint="Short code used in imports, e.g. MTH.">
            <input id="subject-code" type="text" value={values.code} onChange={(event) => set("code", event.target.value.toUpperCase())} maxLength={12} aria-invalid={Boolean(errors.code)} />
          </Field>
          <Field label="Subject name" htmlFor="subject-name" error={errors.name} required>
            <input id="subject-name" type="text" value={values.name} onChange={(event) => set("name", event.target.value)} aria-invalid={Boolean(errors.name)} />
          </Field>
        </div>
        <Field label="Stage (optional)" htmlFor="subject-stage" error={errors.stage} hint="Leave blank if the subject is offered at every stage.">
          <select id="subject-stage" value={values.stage} onChange={(event) => set("stage", event.target.value)}>
            <option value="">All stages</option>
            {STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
            {values.stage && !STAGES.includes(values.stage) ? <option value={values.stage}>{values.stage}</option> : null}
          </select>
        </Field>
        <label className="ptInlineCheck" htmlFor="subject-active">
          <input id="subject-active" type="checkbox" checked={values.isActive} onChange={(event) => set("isActive", event.target.checked)} />
          <span>Subject is active</span>
        </label>
      </form>
    </Modal>
  );
}

function SubjectsTab({ showToast }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/academics/subjects", { signal }), []);
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const items = data?.items ?? [];

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      const response = await api.delete(`/admin/academics/subjects/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PortalCard
      title="Subjects"
      subtitle="Subjects taught at the school, used in class assignments, timetables and results"
      action={
        <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
          <Plus size={15} aria-hidden="true" />
          Add subject
        </button>
      }
      flush
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data && items.length === 0 ? <EmptyState icon={BookOpen} title="No subjects yet">Add subjects such as Mathematics, English Language and Science.</EmptyState> : null}
      {items.length > 0 ? (
        <div className="ptTableWrap">
          <table className="ptTable">
            <thead>
              <tr><th scope="col">Code</th><th scope="col">Subject</th><th scope="col">Stage</th><th scope="col" className="ptNum">Class assignments</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {items.map((subject) => (
                <tr key={subject.id}>
                  <td><span className="ptMono">{subject.code}</span></td>
                  <td><strong>{subject.name}</strong></td>
                  <td>{subject.stage || <span className="ptMuted">All stages</span>}</td>
                  <td className="ptNum">{subject.assignments}</td>
                  <td><PortalBadge tone={subject.isActive ? "success" : "neutral"}>{subject.isActive ? "Active" : "Inactive"}</PortalBadge></td>
                  <td>
                    <div className="ptTableActions">
                      <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", subject })}>Edit</button>
                      <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(subject)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {form ? (
        <SubjectFormDialog
          mode={form.mode}
          subject={form.subject}
          onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); showToast(message); reload(); }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete subject?"
          message={`${deleting.name} (${deleting.code}) will be permanently deleted. Subjects linked to classes, assessments, assignments or timetable lessons cannot be deleted — make the subject inactive instead.`}
          confirmLabel="Delete subject"
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </PortalCard>
  );
}

/* ------------------------------------------------------------ grading */

function GradingFormDialog({ mode, system, defaultBands, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() =>
    isEdit
      ? {
          name: system.name,
          description: system.description || "",
          caMax: String(system.caMax),
          examMax: String(system.examMax),
          isActive: system.isActive,
          bands: system.bands.map((band) => ({ minScore: String(band.minScore), maxScore: String(band.maxScore), grade: band.grade, remark: band.remark })),
        }
      : {
          name: "",
          description: "",
          caMax: "30",
          examMax: "70",
          isActive: false,
          bands: (defaultBands ?? []).map((band) => ({ minScore: String(band.minScore), maxScore: String(band.maxScore), grade: band.grade, remark: band.remark })),
        },
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function set(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  }
  function setBand(index, field, value) {
    setValues((current) => ({ ...current, bands: current.bands.map((band, i) => (i === index ? { ...band, [field]: value } : band)) }));
    setErrors((current) => {
      const next = { ...current };
      delete next[`band-${index}`];
      return next;
    });
  }
  function addBand() {
    setValues((current) => ({ ...current, bands: [...current.bands, { minScore: "", maxScore: "", grade: "", remark: "" }] }));
  }
  function removeBand(index) {
    setValues((current) => ({ ...current, bands: current.bands.filter((_, i) => i !== index) }));
    setErrors({});
  }

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.name.trim().length < 2) next.name = "Enter a name for the grading system.";
    const caMax = Number(values.caMax);
    const examMax = Number(values.examMax);
    if (!Number.isInteger(caMax) || caMax < 1 || caMax > 100) next.caMax = "CA maximum must be a whole number from 1 to 100.";
    if (!Number.isInteger(examMax) || examMax < 1 || examMax > 100) next.examMax = "Exam maximum must be a whole number from 1 to 100.";
    if (values.bands.length === 0) next.bands = "Add at least one grade band.";
    values.bands.forEach((band, index) => {
      if (band.grade.trim().length < 1) next[`band-${index}`] = `Band ${index + 1}: enter a grade.`;
      else if (band.remark.trim().length < 2) next[`band-${index}`] = `Band ${band.grade}: enter a remark.`;
      else if (band.minScore === "" || band.maxScore === "") next[`band-${index}`] = `Band ${band.grade}: enter minimum and maximum scores.`;
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    const payload = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      caMax,
      examMax,
      isActive: values.isActive,
      bands: values.bands.map((band) => ({ minScore: Number(band.minScore), maxScore: Number(band.maxScore), grade: band.grade.trim().toUpperCase(), remark: band.remark.trim() })),
    };
    setBusy(true);
    try {
      const response = isEdit ? await api.patch(`/admin/academics/grading-systems/${system.id}`, payload) : await api.post("/admin/academics/grading-systems", payload);
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const bandErrors = Object.entries(errors).filter(([key]) => key.startsWith("band-") || key === "bands");

  return (
    <Modal
      title={isEdit ? "Edit grading system" : "Create grading system"}
      subtitle="Grade bands apply to the percentage of (CA + exam) total"
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="grading-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Create grading system"}</button>
        </>
      }
    >
      <form id="grading-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="Name" htmlFor="grading-name" error={errors.name} required>
            <input id="grading-name" type="text" value={values.name} onChange={(event) => set("name", event.target.value)} placeholder="e.g. Standard WAEC-style grading" aria-invalid={Boolean(errors.name)} />
          </Field>
          <Field label="CA maximum" htmlFor="grading-ca" error={errors.caMax} required>
            <input id="grading-ca" type="number" min={1} max={100} value={values.caMax} onChange={(event) => set("caMax", event.target.value)} aria-invalid={Boolean(errors.caMax)} />
          </Field>
          <Field label="Exam maximum" htmlFor="grading-exam" error={errors.examMax} required>
            <input id="grading-exam" type="number" min={1} max={100} value={values.examMax} onChange={(event) => set("examMax", event.target.value)} aria-invalid={Boolean(errors.examMax)} />
          </Field>
        </div>
        <Field label="Description (optional)" htmlFor="grading-description" error={errors.description}>
          <input id="grading-description" type="text" value={values.description} onChange={(event) => set("description", event.target.value)} />
        </Field>

        <div className="ptGradingBands">
          <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
            <h3 className="ptSubHeading">Grade bands (percentage)</h3>
            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={addBand}><Plus size={14} aria-hidden="true" /> Add band</button>
          </div>
          {bandErrors.length > 0 ? (
            <Notice tone="danger">
              {bandErrors.map(([key, message]) => <p key={key}>{message}</p>)}
            </Notice>
          ) : null}
          {values.bands.length === 0 ? <p className="ptBodyText">No bands yet. Add bands such as A (70–100), B (60–69), down to F (0–39).</p> : null}
          {values.bands.length > 0 ? (
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr><th scope="col">Min %</th><th scope="col">Max %</th><th scope="col">Grade</th><th scope="col">Remark</th><th scope="col"><span className="sr-only">Remove</span></th></tr>
                </thead>
                <tbody>
                  {values.bands.map((band, index) => (
                    <tr key={index}>
                      <td><input className="ptScoreInput" type="number" min={0} max={100} step="0.5" aria-label={`Band ${index + 1} minimum score`} value={band.minScore} onChange={(event) => setBand(index, "minScore", event.target.value)} /></td>
                      <td><input className="ptScoreInput" type="number" min={0} max={100} step="0.5" aria-label={`Band ${index + 1} maximum score`} value={band.maxScore} onChange={(event) => setBand(index, "maxScore", event.target.value)} /></td>
                      <td><input className="ptScoreInput" type="text" maxLength={4} aria-label={`Band ${index + 1} grade`} value={band.grade} onChange={(event) => setBand(index, "grade", event.target.value.toUpperCase())} /></td>
                      <td><input className="ptScoreInput ptRemarkInput" type="text" maxLength={60} aria-label={`Band ${index + 1} remark`} value={band.remark} onChange={(event) => setBand(index, "remark", event.target.value)} /></td>
                      <td><button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => removeBand(index)} disabled={values.bands.length === 1}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <label className="ptInlineCheck" htmlFor="grading-active">
          <input id="grading-active" type="checkbox" checked={values.isActive} onChange={(event) => set("isActive", event.target.checked)} />
          <span>Make this the active grading system</span>
        </label>
        {isEdit ? <Notice tone="info">Changing bands does not recalculate existing results. New results and later edits use the updated bands.</Notice> : null}
      </form>
    </Modal>
  );
}

function GradingTab({ showToast }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/academics/grading-systems", { signal }), []);
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const systems = data?.items ?? [];

  async function activate(system) {
    try {
      const response = await api.post(`/admin/academics/grading-systems/${system.id}/activate`, {});
      showToast(response.message);
      reload();
    } catch (err) {
      showToast(errorMessage(err), "danger");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      const response = await api.delete(`/admin/academics/grading-systems/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="Grading systems"
        subtitle="Grade bands and CA / exam maxima used to grade results"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <Plus size={15} aria-hidden="true" />
            New grading system
          </button>
        }
      >
        <Notice tone="info">Only one grading system is active at a time. Teachers see the active bands while entering results.</Notice>
      </PortalCard>

      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {systems.map((system) => (
        <PortalCard
          key={system.id}
          title={system.name}
          subtitle={`CA max ${system.caMax} + Exam max ${system.examMax}${system.description ? ` · ${system.description}` : ""}`}
          action={
            <div className="ptInlineActions">
              {system.isActive ? <PortalBadge tone="success">Active</PortalBadge> : (
                <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => activate(system)}>Activate</button>
              )}
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", system })}>Edit</button>
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(system)}>Delete</button>
            </div>
          }
          flush
        >
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr><th scope="col">Grade</th><th scope="col">Minimum %</th><th scope="col">Maximum %</th><th scope="col">Remark</th></tr>
              </thead>
              <tbody>
                {system.bands.map((band) => (
                  <tr key={band.id ?? band.grade}>
                    <td><PortalBadge tone={band.grade === "A" ? "success" : band.grade === "F" ? "danger" : "info"}>{band.grade}</PortalBadge></td>
                    <td>{band.minScore}</td>
                    <td>{band.maxScore}</td>
                    <td>{band.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PortalCard>
      ))}

      {form ? (
        <GradingFormDialog
          mode={form.mode}
          system={form.system}
          defaultBands={data?.defaultBands}
          onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); showToast(message); reload(); }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete grading system?"
          message={`${deleting.name} will be permanently deleted. The active grading system cannot be deleted — activate another one first.`}
          confirmLabel="Delete grading system"
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ assessments overview */

function AssessmentsTab() {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/academics/assessments", { signal }), []);
  const items = data?.items ?? [];
  return (
    <PortalCard title="Assessments" subtitle="Result sheets created by teachers, latest first" flush>
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data && items.length === 0 ? (
        <EmptyState icon={ChartColumn} title="No assessments yet">
          Teachers create assessments automatically when they save draft results for a class and subject.
        </EmptyState>
      ) : null}
      {items.length > 0 ? (
        <div className="ptTableWrap">
          <table className="ptTable">
            <thead>
              <tr><th scope="col">Assessment</th><th scope="col">Class · Subject</th><th scope="col">Term</th><th scope="col" className="ptNum">CA / Exam max</th><th scope="col" className="ptNum">Results entered</th></tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.title}</strong></td>
                  <td>{item.className} · {item.subjectName}</td>
                  <td>{item.sessionName} · {item.termName}</td>
                  <td className="ptNum">{item.caMax} / {item.examMax}</td>
                  <td className="ptNum">{item.results}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </PortalCard>
  );
}

/* ------------------------------------------------------------ main */

const TABS = [
  { id: "sessions", label: "Sessions & terms", icon: Calendar },
  { id: "subjects", label: "Subjects", icon: BookOpen },
  { id: "grading", label: "Grading systems", icon: ChartColumn },
  { id: "assessments", label: "Assessments", icon: ChartColumn },
];

export default function AcademicsSection() {
  const [tab, setTab] = useState("sessions");
  const { toast, showToast, clearToast } = useToast();
  return (
    <div className="ptStack">
      <div className="ptTabBar" role="tablist" aria-label="Academic management sections">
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
      {tab === "sessions" ? <SessionsTab showToast={showToast} /> : null}
      {tab === "subjects" ? <SubjectsTab showToast={showToast} /> : null}
      {tab === "grading" ? <GradingTab showToast={showToast} /> : null}
      {tab === "assessments" ? <AssessmentsTab /> : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
