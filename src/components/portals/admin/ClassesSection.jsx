import { useState } from "react";
import { BookOpen, Plus, Users } from "lucide-react";
import { PortalBadge, PortalCard, ProgressBar } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { formatDate, label } from "@/lib/format";
import { STAGES, useOptionLists } from "./shared.jsx";

function ClassFormDialog({ mode, item, teachers, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() =>
    isEdit
      ? {
          name: item.name || "",
          stage: item.stage || "",
          level: item.level || "",
          capacity: String(item.capacity ?? 30),
          room: item.room || "",
          classTeacherId: item.classTeacherId ? String(item.classTeacherId) : "",
          isActive: item.isActive,
        }
      : { name: "", stage: "", level: "", capacity: "30", room: "", classTeacherId: "", isActive: true },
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
    if (values.name.trim().length < 2) next.name = "Enter the class name (e.g. JSS 1A).";
    if (values.stage.trim().length < 2) next.stage = "Choose or enter the stage.";
    const capacity = Number(values.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) next.capacity = "Enter a whole number between 1 and 500.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const payload = {
      name: values.name.trim(),
      stage: values.stage.trim(),
      level: values.level.trim() || null,
      capacity,
      room: values.room.trim() || null,
      classTeacherId: values.classTeacherId ? Number(values.classTeacherId) : null,
      isActive: values.isActive,
    };
    setBusy(true);
    try {
      const response = isEdit
        ? await api.patch(`/admin/classes/${item.id}`, payload)
        : await api.post("/admin/classes", payload);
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
      title={isEdit ? "Edit class" : "Create a class"}
      subtitle={isEdit ? item.name : "Classes group students for the current academic session"}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="class-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Create class"}</button>
        </>
      }
    >
      <form id="class-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="Class name" htmlFor="class-name" error={errors.name} required>
            <input id="class-name" type="text" value={values.name} onChange={(event) => set("name", event.target.value)} placeholder="e.g. JSS 1A" autoComplete="off" aria-invalid={Boolean(errors.name)} />
          </Field>
          <Field label="Stage" htmlFor="class-stage" error={errors.stage} required>
            <select id="class-stage" value={values.stage} onChange={(event) => set("stage", event.target.value)} aria-invalid={Boolean(errors.stage)}>
              <option value="">Choose a stage</option>
              {STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
              {values.stage && !STAGES.includes(values.stage) ? <option value={values.stage}>{values.stage}</option> : null}
            </select>
          </Field>
          <Field label="Level (optional)" htmlFor="class-level" error={errors.level}>
            <input id="class-level" type="text" value={values.level} onChange={(event) => set("level", event.target.value)} placeholder="e.g. JSS 1" autoComplete="off" />
          </Field>
          <Field label="Capacity" htmlFor="class-capacity" error={errors.capacity} required>
            <input id="class-capacity" type="number" min={1} max={500} value={values.capacity} onChange={(event) => set("capacity", event.target.value)} aria-invalid={Boolean(errors.capacity)} />
          </Field>
          <Field label="Room (optional)" htmlFor="class-room" error={errors.room}>
            <input id="class-room" type="text" value={values.room} onChange={(event) => set("room", event.target.value)} placeholder="e.g. Room 12" autoComplete="off" />
          </Field>
          <Field label="Class teacher" htmlFor="class-teacher" error={errors.classTeacherId} hint="The form teacher can take attendance and view this class's students.">
            <select id="class-teacher" value={values.classTeacherId} onChange={(event) => set("classTeacherId", event.target.value)}>
              <option value="">No class teacher yet</option>
              {teachers.filter((teacher) => teacher.isActive).map((teacher) => (
                <option key={teacher.id} value={teacher.id}>{teacher.name} · {teacher.staffNumber}</option>
              ))}
            </select>
          </Field>
        </div>
        <label className="ptInlineCheck" htmlFor="class-active">
          <input id="class-active" type="checkbox" checked={values.isActive} onChange={(event) => set("isActive", event.target.checked)} />
          <span>Class is active and open for enrolment</span>
        </label>
      </form>
    </Modal>
  );
}

function ClassStudentsDialog({ classId, onClose }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/admin/classes/${classId}/students`, { signal }), [classId]);
  return (
    <Modal
      title={data ? `Students · ${data.class.name}` : "Class student list"}
      subtitle={data ? `${data.class.stage}${data.class.classTeacher ? ` · Class teacher: ${data.class.classTeacher}` : ""} · ${data.sessionName}` : "Loading…"}
      onClose={onClose}
      size="lg"
      footer={<button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>}
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        data.items.length === 0 ? (
          <EmptyState icon={Users} title="No active students in this class yet">
            Place students in this class from Student management or by registering them with this class selected.
          </EmptyState>
        ) : (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr><th scope="col">Student</th><th scope="col">Admission no.</th><th scope="col">Gender</th><th scope="col">Date of birth</th><th scope="col">Guardian contact</th></tr>
              </thead>
              <tbody>
                {data.items.map((student) => (
                  <tr key={student.id}>
                    <td><strong>{student.name}</strong></td>
                    <td><span className="ptMono">{student.admissionNumber}</span></td>
                    <td>{label(student.gender)}</td>
                    <td>{formatDate(student.dateOfBirth)}</td>
                    <td>
                      {student.guardians.length === 0 ? <span className="ptMuted">None linked</span> : student.guardians.map((guardian, index) => (
                        <span key={index} className="ptCellStack"><span>{guardian.name} ({guardian.relationship || "Guardian"}){guardian.phone ? ` · ${guardian.phone}` : ""}</span></span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </Modal>
  );
}

function ClassCard({ item, teachers, subjects, onEdit, onDelete, onStudents, onRemoveSubject, onChanged, showToast }) {
  const [draft, setDraft] = useState({ subjectId: "", teacherId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addSubject(event) {
    event.preventDefault();
    setError("");
    if (!draft.subjectId) {
      setError("Choose a subject to assign.");
      return;
    }
    setBusy(true);
    try {
      const response = await api.post(`/admin/classes/${item.id}/subjects`, {
        subjectId: Number(draft.subjectId),
        teacherId: draft.teacherId ? Number(draft.teacherId) : null,
      });
      showToast(response.message);
      setDraft({ subjectId: "", teacherId: "" });
      onChanged();
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length) setError(errorMessage(err));
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const availableSubjects = subjects.filter((subject) => subject.isActive && !item.subjects.some((entry) => entry.subjectId === subject.id));

  return (
    <article className="ptClassCard">
      <div className="ptClassCardHead">
        <span className="ptClassAvatar ptClassAvatar--lg" aria-hidden="true">{item.name.replace(/\s/g, "").slice(0, 4)}</span>
        <div>
          <p className="ptCardEyebrow">{item.stage}{item.level ? ` · ${item.level}` : ""}</p>
          <h3>{item.name}</h3>
        </div>
        <PortalBadge tone={item.isActive ? "success" : "neutral"}>{item.isActive ? "Active" : "Inactive"}</PortalBadge>
      </div>

      <dl className="ptDetailList ptDetailList--two">
        <div><dt>Class teacher</dt><dd>{item.classTeacher?.name || "Not assigned"}</dd></div>
        <div><dt>Room</dt><dd>{item.room || "—"}</dd></div>
        <div><dt>Capacity</dt><dd>{item.students} / {item.capacity} places filled</dd></div>
        <div><dt>Subjects</dt><dd>{item.subjects.length} assigned</dd></div>
      </dl>
      <ProgressBar value={item.capacity ? (item.students / item.capacity) * 100 : 0} tone={item.capacity && item.students >= item.capacity ? "gold" : "teal"} label={`${item.name}: ${item.students} of ${item.capacity} places filled`} />

      <div className="ptStack" style={{ gap: 8, marginTop: 12 }}>
        <h4 className="ptSubHeading">Subjects & subject teachers</h4>
        {item.subjects.length === 0 ? (
          <p className="ptBodyText">No subjects assigned yet. Add the subjects taught in this class below.</p>
        ) : (
          <ul className="ptLinkedList">
            {item.subjects.map((entry) => (
              <li key={entry.id}>
                <span><strong>{entry.subjectName}</strong> <span className="ptMuted">({entry.subjectCode})</span> · {entry.teacherName || "No teacher"}</span>
                <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onRemoveSubject(item, entry)} aria-label={`Remove ${entry.subjectName} from ${item.name}`}>Remove</button>
              </li>
            ))}
          </ul>
        )}
        <form className="ptMiniForm" onSubmit={addSubject} noValidate>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="ptFormGrid">
            <Field label="Subject" htmlFor={`class-subject-${item.id}`}>
              <select id={`class-subject-${item.id}`} value={draft.subjectId} onChange={(event) => setDraft((v) => ({ ...v, subjectId: event.target.value }))}>
                <option value="">Choose a subject</option>
                {availableSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>
                ))}
                {item.subjects.filter((entry) => entry.teacherId == null).map((entry) => (
                  <option key={`existing-${entry.id}`} value={entry.subjectId}>{entry.subjectName} ({entry.subjectCode}) — assign teacher</option>
                ))}
              </select>
            </Field>
            <Field label="Subject teacher" htmlFor={`class-subject-teacher-${item.id}`}>
              <select id={`class-subject-teacher-${item.id}`} value={draft.teacherId} onChange={(event) => setDraft((v) => ({ ...v, teacherId: event.target.value }))}>
                <option value="">Use class teacher / none</option>
                {teachers.filter((teacher) => teacher.isActive).map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
                ))}
              </select>
            </Field>
          </div>
          <div>
            <button type="submit" className="ptBtn ptBtn--outline ptBtn--sm" disabled={busy}>
              <Plus size={14} aria-hidden="true" />
              {busy ? "Assigning…" : "Assign subject"}
            </button>
          </div>
        </form>
      </div>

      <div className="ptClassCardFoot">
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={onStudents}><Users size={14} aria-hidden="true" /> Students</button>
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={onEdit}>Edit</button>
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={onDelete}>Delete</button>
      </div>
    </article>
  );
}

export default function ClassesSection() {
  const classesState = useAsync((signal) => api.get("/admin/classes", { signal }), []);
  const { teachers, subjects } = useOptionLists({ teachers: true, subjects: true });
  const { toast, showToast, clearToast } = useToast();
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [studentsFor, setStudentsFor] = useState(null);

  const items = classesState.data?.items ?? [];

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const response = await api.delete(`/admin/classes/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      classesState.reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setDeleteBusy(false);
    }
  }

  async function confirmRemoveSubject() {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      const response = await api.delete(`/admin/class-subjects/${removing.entry.id}`);
      showToast(response.message);
      setRemoving(null);
      classesState.reload();
    } catch (err) {
      setRemoving(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="Class management"
        subtitle={classesState.data?.sessionName ? `Places and subjects for ${classesState.data.sessionName}` : "Create classes, assign class teachers and subjects"}
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <Plus size={15} aria-hidden="true" />
            Create class
          </button>
        }
      >
        <p className="ptBodyText">
          Student numbers show active enrolments for the current academic session. Removing a subject from a class does not delete existing results; it stops new timetable lessons and results entry for that pair.
        </p>
      </PortalCard>

      {classesState.loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {classesState.error ? <ErrorState message={errorMessage(classesState.error)} onRetry={classesState.reload} /> : null}
      {classesState.data && items.length === 0 ? (
        <PortalCard>
          <EmptyState icon={BookOpen} title="No classes yet">
            Create the first class to start enrolling students, assigning subjects and building the timetable.
          </EmptyState>
        </PortalCard>
      ) : null}
      {items.length > 0 ? (
        <div className="ptClassGrid">
          {items.map((item) => (
            <ClassCard
              key={item.id}
              item={item}
              teachers={teachers}
              subjects={subjects}
              onEdit={() => setForm({ mode: "edit", item })}
              onDelete={() => setDeleting(item)}
              onStudents={() => setStudentsFor(item.id)}
              onRemoveSubject={(classroom, entry) => setRemoving({ classroom, entry })}
              onChanged={classesState.reload}
              showToast={showToast}
            />
          ))}
        </div>
      ) : null}

      {form ? <ClassFormDialog mode={form.mode} item={form.item} teachers={teachers} onClose={() => setForm(null)} onSaved={(message) => { setForm(null); showToast(message); classesState.reload(); }} /> : null}
      {studentsFor ? <ClassStudentsDialog classId={studentsFor} onClose={() => setStudentsFor(null)} /> : null}
      {removing ? (
        <ConfirmDialog
          title="Remove subject from class?"
          message={`${removing.entry.subjectName} (${removing.entry.subjectCode}) will be removed from ${removing.classroom.name}. Lessons already on the timetable for this subject are not removed automatically.`}
          confirmLabel="Remove subject"
          busy={removeBusy}
          onConfirm={confirmRemoveSubject}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete class?"
          message={`${deleting.name} will be permanently deleted. Classes with students or academic records cannot be deleted — make the class inactive instead.`}
          confirmLabel="Delete class"
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
