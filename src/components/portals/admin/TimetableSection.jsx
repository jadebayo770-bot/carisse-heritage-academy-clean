import { useEffect, useState } from "react";
import { Clock, Plus } from "lucide-react";
import { PortalCard, TimetableView } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { DAY_NAMES, label } from "@/lib/format";
import { useOptionLists } from "./shared.jsx";

function TimetableFormDialog({ mode, entry, classes, teachers, defaultClassId, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(
    isEdit
      ? {
          classId: String(entry.classId),
          subjectId: String(entry.subjectId),
          teacherId: entry.teacherId ? String(entry.teacherId) : "",
          dayOfWeek: String(entry.dayOfWeek),
          startTime: entry.startTime,
          endTime: entry.endTime,
          room: entry.room || "",
        }
      : {
          classId: defaultClassId ? String(defaultClassId) : "",
          subjectId: "",
          teacherId: "",
          dayOfWeek: "1",
          startTime: "08:00",
          endTime: "08:45",
          room: "",
        },
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedClass = classes.find((item) => String(item.id) === values.classId);
  const classSubjects = selectedClass?.subjects ?? [];

  function set(name, value) {
    setValues((current) => {
      const next = { ...current, [name]: value };
      if (name === "classId") next.subjectId = "";
      return next;
    });
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (!values.classId) next.classId = "Choose a class.";
    if (!values.subjectId) next.subjectId = "Choose a subject assigned to the class.";
    if (!values.dayOfWeek) next.dayOfWeek = "Choose a day.";
    if (!values.startTime) next.startTime = "Enter the start time.";
    if (!values.endTime) next.endTime = "Enter the end time.";
    if (values.startTime && values.endTime && values.endTime <= values.startTime) next.endTime = "End time must be after the start time.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = {
        classId: Number(values.classId),
        subjectId: Number(values.subjectId),
        teacherId: values.teacherId ? Number(values.teacherId) : null,
        dayOfWeek: Number(values.dayOfWeek),
        startTime: values.startTime,
        endTime: values.endTime,
        room: values.room.trim() || null,
      };
      const response = isEdit ? await api.patch(`/admin/timetable/${entry.id}`, payload) : await api.post("/admin/timetable", payload);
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
      title={isEdit ? "Edit timetable lesson" : "Add lesson to timetable"}
      subtitle="The timetable blocks clashes for both the class and the teacher"
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="timetable-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Add lesson"}</button>
        </>
      }
    >
      <form id="timetable-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="Class" htmlFor="timetable-class" error={errors.classId} required>
            <select id="timetable-class" value={values.classId} onChange={(event) => set("classId", event.target.value)} aria-invalid={Boolean(errors.classId)}>
              <option value="">Choose a class</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.stage}</option>)}
            </select>
          </Field>
          <Field label="Subject" htmlFor="timetable-subject" error={errors.subjectId} required hint={selectedClass && classSubjects.length === 0 ? "This class has no subjects yet. Assign subjects in Classes management first." : undefined}>
            <select id="timetable-subject" value={values.subjectId} onChange={(event) => set("subjectId", event.target.value)} aria-invalid={Boolean(errors.subjectId)}>
              <option value="">Choose a subject</option>
              {classSubjects.map((entrySubject) => (
                <option key={entrySubject.id} value={entrySubject.subjectId}>{entrySubject.subjectName} ({entrySubject.subjectCode})</option>
              ))}
            </select>
          </Field>
          <Field label="Teacher" htmlFor="timetable-teacher" error={errors.teacherId} hint="Leave as default to use the subject teacher assigned to the class.">
            <select id="timetable-teacher" value={values.teacherId} onChange={(event) => set("teacherId", event.target.value)}>
              <option value="">Class subject teacher (default)</option>
              {teachers.filter((teacher) => teacher.isActive).map((teacher) => (
                <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Day" htmlFor="timetable-day" error={errors.dayOfWeek} required>
            <select id="timetable-day" value={values.dayOfWeek} onChange={(event) => set("dayOfWeek", event.target.value)}>
              {[1, 2, 3, 4, 5].map((day) => <option key={day} value={day}>{DAY_NAMES[day]}</option>)}
            </select>
          </Field>
          <Field label="Start time" htmlFor="timetable-start" error={errors.startTime} required>
            <input id="timetable-start" type="time" value={values.startTime} onChange={(event) => set("startTime", event.target.value)} aria-invalid={Boolean(errors.startTime)} />
          </Field>
          <Field label="End time" htmlFor="timetable-end" error={errors.endTime} required>
            <input id="timetable-end" type="time" value={values.endTime} onChange={(event) => set("endTime", event.target.value)} aria-invalid={Boolean(errors.endTime)} />
          </Field>
          <Field label="Room (optional)" htmlFor="timetable-room" error={errors.room}>
            <input id="timetable-room" type="text" value={values.room} maxLength={40} onChange={(event) => set("room", event.target.value)} placeholder="e.g. Room 12" />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export default function TimetableSection() {
  const { classes, teachers } = useOptionLists({ classes: true, teachers: true });
  const { toast, showToast, clearToast } = useToast();
  const [classId, setClassId] = useState("");
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (!classId && classes.length > 0) setClassId(String(classes[0].id));
  }, [classes, classId]);

  const tableState = useAsync(
    (signal) => api.get(`/admin/timetable${classId ? `?classId=${classId}` : ""}`, { signal }),
    [classId],
  );
  const items = tableState.data?.items ?? [];
  const periodList = tableState.data?.periods ?? [];
  const periods = periodList.map((period) => `${period.startTime}–${period.endTime}`);
  const days = [1, 2, 3, 4, 5].map((day) => ({
    day: DAY_NAMES[day],
    cells: periodList.map((period) => {
      const entry = items.find((item) => item.dayOfWeek === day && item.startTime === period.startTime && item.endTime === period.endTime);
      return entry ? { subject: entry.subjectName, className: entry.teacherName || "Teacher not set", room: entry.room || "Room not set" } : null;
    }),
  }));
  const selectedClass = classes.find((item) => String(item.id) === classId);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const response = await api.delete(`/admin/timetable/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      tableState.reload();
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
        title="Timetable management"
        subtitle="Weekly lesson timetable per class. Teachers see their own lessons in the Teacher Portal."
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })} disabled={classes.length === 0}>
            <Plus size={15} aria-hidden="true" />
            Add lesson
          </button>
        }
      >
        <div className="ptToolbar" style={{ padding: 0, border: 0, background: "transparent" }}>
          <Field label="Class timetable" htmlFor="timetable-filter-class">
            <select id="timetable-filter-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.length === 0 ? <option value="">No active classes</option> : null}
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.stage}</option>)}
            </select>
          </Field>
        </div>
      </PortalCard>

      {tableState.loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {tableState.error ? <ErrorState message={errorMessage(tableState.error)} onRetry={tableState.reload} /> : null}
      {tableState.data ? (
        <PortalCard
          title={selectedClass ? `${selectedClass.name} timetable` : "Timetable"}
          subtitle={`${items.length} lesson${items.length === 1 ? "" : "s"} per week${selectedClass ? ` · ${selectedClass.students} students` : ""}`}
        >
          {items.length === 0 ? (
            <EmptyState icon={Clock} title="No lessons scheduled for this class yet">
              Add lessons with the “Add lesson” button. Each class can have only one lesson per time slot, and each teacher can only be in one place at a time.
            </EmptyState>
          ) : (
            <>
              <TimetableView days={days} periods={periods} />
              <div className="ptTimetableLegend">
                <span><i className="ptLegendDot ptLegendDot--lesson" aria-hidden="true" /> Lesson (subject / teacher / room)</span>
                <span><i className="ptLegendDot" aria-hidden="true" /> Free period</span>
              </div>
            </>
          )}
        </PortalCard>
      ) : null}

      {items.length > 0 ? (
        <PortalCard title="Scheduled lessons" subtitle="Edit or remove individual lessons" flush>
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Time</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Teacher</th>
                  <th scope="col">Room</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id}>
                    <td><strong>{DAY_NAMES[entry.dayOfWeek]}</strong></td>
                    <td>{entry.startTime}–{entry.endTime}</td>
                    <td>{entry.subjectName} <span className="ptMuted">({entry.subjectCode})</span></td>
                    <td>{entry.teacherName || <span className="ptMuted">Not assigned</span>}</td>
                    <td>{entry.room || "—"}</td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", entry })}>Edit</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(entry)}>Remove</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PortalCard>
      ) : null}

      {form ? (
        <TimetableFormDialog
          mode={form.mode}
          entry={form.entry}
          classes={classes}
          teachers={teachers}
          defaultClassId={classId}
          onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); showToast(message); tableState.reload(); }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Remove lesson from timetable?"
          message={`${deleting.subjectName} for ${DAY_NAMES[deleting.dayOfWeek]} ${deleting.startTime}–${deleting.endTime} will be removed from the timetable.`}
          confirmLabel="Remove lesson"
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
