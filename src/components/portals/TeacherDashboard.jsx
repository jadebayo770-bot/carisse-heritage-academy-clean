import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChartColumn,
  Check,
  ClipboardList,
  Clock,
  LayoutDashboard,
  Megaphone,
  Plus,
  Users,
} from "lucide-react";
import PortalShell from "./PortalShell";
import { AnnouncementList, CalendarList, PortalBadge, PortalCard, StatCard, TimetableView } from "./PortalUI";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  Notice,
  Pagination,
  Toast,
} from "./PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { DAY_NAMES, badgeTone, currentMonthInput, formatDate, label, todayInput, toDateTimeLocalValue } from "@/lib/format";

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "classes", label: "My Classes", icon: BookOpen },
  { id: "students", label: "Student Lists", icon: Users },
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "results", label: "Results Management", icon: ChartColumn },
  { id: "assignments", label: "Assignments", icon: ClipboardList },
  { id: "timetable", label: "My Timetable", icon: Clock },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "calendar", label: "Academic Calendar", icon: Calendar },
];

function calendarEntries(events = []) {
  return events.map((event) => {
    const date = new Date(`${event.startDate}T00:00:00Z`);
    return {
      date: event.startDate,
      month: date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }),
      day: date.toLocaleDateString("en-GB", { day: "2-digit", timeZone: "UTC" }),
      kind: event.type,
      title: event.title,
      detail: [event.startTime, event.location, event.description].filter(Boolean).join(" · ") || "School calendar",
    };
  });
}

function ClassTabs({ classes, selectedId, onChange, note }) {
  if (!classes.length) return null;
  return (
    <div className="ptChildTabs" role="group" aria-label="Select a class">
      {classes.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`ptChildTab ${selectedId === item.id ? "is-active" : ""}`}
          onClick={() => onChange(item.id)}
          aria-pressed={selectedId === item.id}
        >
          <span className="ptClassAvatar" aria-hidden="true">{item.name.replace(/\s/g, "")}</span>
          <span>
            <strong>{item.name}</strong>
            <em>{note ? note(item) : `${item.students} students`}</em>
          </span>
        </button>
      ))}
    </div>
  );
}

function gradeFromBands(percentage, bands) {
  if (!bands || percentage == null || Number.isNaN(percentage)) return null;
  return bands.find((band) => percentage >= band.minScore && percentage <= band.maxScore) ?? null;
}

/* ------------------------------------------------------------- overview */

function OverviewSection({ onOpenClass, onNavigate }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/teacher/overview", { signal }), []);
  if (loading) return <PortalCard><LoadingState /></PortalCard>;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="ptStack">
      <section className="ptWelcome">
        <div>
          <p className="ptWelcomeEyebrow">{data.today.dayName} · {formatDate(data.today.date)}</p>
          <h2>Welcome, {data.teacher.name}.</h2>
          <p>
            You have {data.stats.periodsToday} teaching period{data.stats.periodsToday === 1 ? "" : "s"} today,{" "}
            {data.stats.openAssignments} open assignment{data.stats.openAssignments === 1 ? "" : "s"} and{" "}
            {data.stats.submissionsToGrade} submission{data.stats.submissionsToGrade === 1 ? "" : "s"} waiting to be graded.
          </p>
        </div>
        <div className="ptWelcomeActions">
          <button type="button" className="ptBtn ptBtn--primary" onClick={() => onNavigate("attendance")}>
            <CalendarCheck size={16} aria-hidden="true" />
            Take attendance
          </button>
          <button type="button" className="ptBtn ptBtn--light" onClick={() => onNavigate("results")}>
            <ChartColumn size={16} aria-hidden="true" />
            Enter results
          </button>
        </div>
      </section>

      <div className="ptStatsGrid">
        <StatCard label="Teaching periods today" value={String(data.stats.periodsToday)} hint={data.today.dayName} icon={Clock} tone="navy" />
        <StatCard label="Students across my classes" value={String(data.stats.students)} hint={`${data.stats.classes} assigned class${data.stats.classes === 1 ? "" : "es"}`} icon={Users} tone="teal" />
        <StatCard label="Open assignments" value={String(data.stats.openAssignments)} hint={`${data.stats.submissionsToGrade} submission(s) to grade`} icon={ClipboardList} tone="blue" />
        <StatCard label="Staff number" value={data.teacher.staffNumber} hint={data.teacher.qualification || "Teacher"} icon={BookOpen} tone="gold" />
      </div>

      <div className="ptGrid2 ptGrid2--wideLeft">
        <PortalCard
          title="Today's schedule"
          subtitle={`${data.today.dayName} · ${data.today.entries.length} period${data.today.entries.length === 1 ? "" : "s"}`}
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("timetable")}>
              Full timetable <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {data.today.entries.length === 0 ? (
            <EmptyState icon={Clock} title="No lessons scheduled today">
              Your teaching periods for today will appear here.
            </EmptyState>
          ) : (
            <ul className="ptScheduleList">
              {data.today.entries.map((entry) => (
                <li key={entry.id}>
                  <span className="ptScheduleTime">{entry.startTime}</span>
                  <div>
                    <h3>{entry.subject} · {entry.className}</h3>
                    <p>{entry.room || "Room not set"} · {entry.startTime}–{entry.endTime}</p>
                  </div>
                  <button type="button" className="ptIconBtn" aria-label={`Open ${entry.className}`} onClick={() => onOpenClass(entry.classId, "attendance")}>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <PortalCard
          title="My classes"
          subtitle="Form classes and classes where you teach"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("classes")}>
              View all <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {data.classes.length === 0 ? (
            <EmptyState icon={BookOpen} title="No classes are assigned to you yet">
              The school administrator assigns classes and subjects to teachers.
            </EmptyState>
          ) : (
            <ul className="ptMiniClassList">
              {data.classes.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => onOpenClass(item.id, "classes")}>
                    <span className="ptClassAvatar" aria-hidden="true">{item.name.replace(/\s/g, "")}</span>
                    <span>
                      <strong>{item.name}</strong>
                      <em>{item.students} students · {item.isFormTeacher ? "Form teacher" : item.subjects.join(", ")}</em>
                    </span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>
      </div>

      <div className="ptGrid2">
        <PortalCard
          title="Published assignments"
          subtitle="Current work set for your classes"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("assignments")}>
              Manage <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {data.assignments.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No published assignments">
              Create an assignment from the Assignments section.
            </EmptyState>
          ) : (
            <ul className="ptTaskList">
              {data.assignments.map((item) => (
                <li key={item.id}>
                  <div>
                    <p className="ptTaskMeta">{item.className} · {item.subjectName} · Due {formatDate(item.dueDate)}</p>
                    <h3>{item.title}</h3>
                    <p className="ptTaskDue">{item.submitted} of {item.total} submitted · {item.graded} graded</p>
                  </div>
                  <PortalBadge tone={badgeTone(item.status)}>{label(item.status)}</PortalBadge>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <PortalCard
          title="Staff announcements"
          subtitle="Notices for teaching staff"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("announcements")}>
              View all <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {data.announcements.length === 0 ? (
            <EmptyState icon={Megaphone} title="No announcements yet" />
          ) : (
            <AnnouncementList items={data.announcements} compact />
          )}
        </PortalCard>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- classes */

function ClassesSection({ classes, onOpenStudents, onOpenResults, onNavigate }) {
  if (classes.length === 0) {
    return (
      <PortalCard>
        <EmptyState icon={BookOpen} title="No classes are assigned to you yet">
          The school administrator assigns classes and subjects to teachers. Contact the administration office if a class
          is missing.
        </EmptyState>
      </PortalCard>
    );
  }
  return (
    <div className="ptStack">
      <div className="ptClassGrid">
        {classes.map((item) => (
          <article key={item.id} className="ptClassCard">
            <div className="ptClassCardHead">
              <span className="ptClassAvatar ptClassAvatar--lg" aria-hidden="true">{item.name.replace(/\s/g, "")}</span>
              <div>
                <p className="ptCardEyebrow">{item.stage}</p>
                <h3>{item.name}</h3>
              </div>
              <PortalBadge tone="neutral">{item.students} students</PortalBadge>
            </div>
            <dl className="ptDetailList ptDetailList--two">
              <div><dt>Room</dt><dd>{item.room || "—"}</dd></div>
              <div><dt>Role</dt><dd>{item.isFormTeacher ? "Form teacher" : "Subject teacher"}</dd></div>
            </dl>
            <div className="ptStack" style={{ gap: 6, marginTop: 12 }}>
              {item.subjects.map((subject) => (
                <div key={subject.id} className="ptInlineActions" style={{ justifyContent: "space-between" }}>
                  <span><strong>{subject.subjectName}</strong> <span className="ptMuted">({subject.subjectCode})</span></span>
                  {subject.isMine ? <PortalBadge tone="success">You teach this</PortalBadge> : <span className="ptMuted">{subject.teacher || "Teacher not assigned"}</span>}
                </div>
              ))}
            </div>
            <div className="ptClassCardFoot">
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onOpenStudents(item.id)}>
                <Users size={14} aria-hidden="true" />
                Student list
              </button>
              {item.mySubjects.length > 0 ? (
                <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => onOpenResults(item.id, item.mySubjects[0].subjectId)}>
                  <ChartColumn size={14} aria-hidden="true" />
                  Results
                </button>
              ) : (
                <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onNavigate("attendance")}>
                  <CalendarCheck size={14} aria-hidden="true" />
                  Attendance
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- students */

function StudentProfileDialog({ studentId, onClose }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/teacher/students/${studentId}`, { signal }), [studentId]);
  const student = data?.student;
  return (
    <Modal
      title={student ? student.name : "Student profile"}
      subtitle={student ? `${student.admissionNumber} · ${student.className}` : "Loading…"}
      onClose={onClose}
      footer={<button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>}
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {student ? (
        <div className="ptStack">
          <dl className="ptDetailList ptDetailList--three">
            <div><dt>Admission number</dt><dd>{student.admissionNumber}</dd></div>
            <div><dt>Class</dt><dd>{student.className}</dd></div>
            <div><dt>Stage</dt><dd>{student.stage}</dd></div>
            <div><dt>Gender</dt><dd>{label(student.gender)}</dd></div>
            <div><dt>Date of birth</dt><dd>{formatDate(student.dateOfBirth)}</dd></div>
            <div><dt>Status</dt><dd>{label(student.status)}</dd></div>
            <div><dt>Form teacher</dt><dd>{student.classTeacher || "—"}</dd></div>
            <div><dt>Attendance rate</dt><dd>{student.attendance?.rate == null ? "—" : `${student.attendance.rate}%`}</dd></div>
            <div><dt>Session</dt><dd>{student.sessionName}</dd></div>
          </dl>
          <div>
            <h3 className="ptSubHeading">Parent and guardian contacts</h3>
            {student.guardians.length === 0 ? (
              <EmptyState title="No guardian contact on record" />
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead>
                    <tr><th scope="col">Name</th><th scope="col">Relationship</th><th scope="col">Phone</th><th scope="col">Email</th></tr>
                  </thead>
                  <tbody>
                    {student.guardians.map((guardian, index) => (
                      <tr key={index}>
                        <td><strong>{guardian.name}</strong>{guardian.isPrimary ? " · Primary" : ""}</td>
                        <td>{guardian.relationship}</td>
                        <td>{guardian.phone || "—"}</td>
                        <td>{guardian.email || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function StudentsSection({ classes, classId, onSelectClass }) {
  const [profileId, setProfileId] = useState(null);
  const { data, loading, error, reload } = useAsync(
    (signal) => (classId ? api.get(`/teacher/classes/${classId}/students`, { signal }) : Promise.resolve(null)),
    [classId],
  );
  return (
    <div className="ptStack">
      <ClassTabs classes={classes} selectedId={classId} onChange={onSelectClass} />
      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <PortalCard title={`Student list · ${data.class.name}`} subtitle={`${data.class.stage}${data.class.classTeacher ? ` · Form teacher: ${data.class.classTeacher}` : ""} · ${data.items.length} active student${data.items.length === 1 ? "" : "s"}`} flush>
          {data.items.length === 0 ? (
            <EmptyState icon={Users} title="No active students in this class">
              Students appear here once the administrator enrols them in this class for the current session.
            </EmptyState>
          ) : (
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Admission no.</th>
                    <th scope="col">Gender</th>
                    <th scope="col" className="ptNum">Attendance</th>
                    <th scope="col" className="ptNum">Average (submitted)</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <div className="ptStudentCell">
                          <span className="ptAvatar ptAvatar--sm" aria-hidden="true">{student.initials}</span>
                          <strong>{student.name}</strong>
                        </div>
                      </td>
                      <td><span className="ptMono">{student.admissionNumber}</span></td>
                      <td>{label(student.gender)}</td>
                      <td className="ptNum">{student.attendanceRate == null ? "—" : `${student.attendanceRate}%`}</td>
                      <td className="ptNum">{student.average == null ? "—" : `${student.average}%`}</td>
                      <td>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setProfileId(student.id)}>
                          View profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PortalCard>
      ) : null}
      {profileId ? <StudentProfileDialog studentId={profileId} onClose={() => setProfileId(null)} /> : null}
    </div>
  );
}

/* ------------------------------------------------------------- attendance */

function AttendanceSection({ classes, classId, onSelectClass, showToast }) {
  const [date, setDate] = useState(todayInput());
  const [reportMonth, setReportMonth] = useState(currentMonthInput());
  const [marks, setMarks] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const register = useAsync(
    (signal) => (classId ? api.get(`/teacher/attendance?classId=${classId}&date=${date}`, { signal }) : Promise.resolve(null)),
    [classId, date],
  );
  const report = useAsync(
    (signal) => (classId ? api.get(`/teacher/attendance/report?classId=${classId}&month=${reportMonth}`, { signal }) : Promise.resolve(null)),
    [classId, reportMonth],
  );

  useEffect(() => {
    if (register.data) {
      setMarks(Object.fromEntries(register.data.students.map((student) => [student.id, student.status || "PRESENT"])));
    }
  }, [register.data]);

  const board = register.data;
  const counts = board
    ? board.students.reduce(
        (acc, student) => {
          const mark = marks[student.id] || "PRESENT";
          acc[mark.toLowerCase()] += 1;
          return acc;
        },
        { present: 0, absent: 0, late: 0, excused: 0 },
      )
    : null;

  async function saveRegister() {
    if (!board) return;
    setBusy(true);
    try {
      const payload = {
        classId: board.class.id,
        date: board.date,
        records: board.students.map((student) => ({ studentId: student.id, status: marks[student.id] || "PRESENT", note: null })),
      };
      const response = await api.post("/teacher/attendance", payload);
      setConfirmOpen(false);
      showToast(response.message);
      register.reload();
      report.reload();
    } catch (error) {
      setConfirmOpen(false);
      showToast(errorMessage(error), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <ClassTabs classes={classes} selectedId={classId} onChange={onSelectClass} />
      {!classId ? (
        <PortalCard><EmptyState icon={CalendarCheck} title="Select a class to begin" /></PortalCard>
      ) : (
        <>
          <PortalCard
            title={`Attendance register${board ? ` · ${board.class.name}` : ""}`}
            subtitle={board ? (board.alreadyRecorded ? "This register was already recorded. You can update it if a correction is needed." : "Choose Present, Late, Absent or Excused for each student.") : "Loading register…"}
            action={
              <div className="ptFilterField">
                <label htmlFor="teacher-attendance-date" className="sr-only">Attendance date</label>
                <input id="teacher-attendance-date" type="date" value={date} max={todayInput()} onChange={(event) => setDate(event.target.value || todayInput())} />
              </div>
            }
          >
            {register.loading ? <LoadingState /> : null}
            {register.error ? <ErrorState message={errorMessage(register.error)} onRetry={register.reload} /> : null}
            {board ? (
              board.students.length === 0 ? (
                <EmptyState icon={Users} title="No active students in this class" />
              ) : (
                <>
                  {board.alreadyRecorded ? <Notice tone="info">A register already exists for {formatDate(board.date)}. Saving will update the recorded marks and keep an audit entry.</Notice> : null}
                  {counts ? (
                    <div className="ptAttendanceCounts" aria-label="Current marks">
                      <span><strong>{counts.present}</strong> present</span>
                      <span><strong>{counts.late}</strong> late</span>
                      <span><strong>{counts.absent}</strong> absent</span>
                      <span><strong>{counts.excused}</strong> excused</span>
                    </div>
                  ) : null}
                  <ul className="ptRegisterList">
                    {board.students.map((student) => {
                      const current = marks[student.id] || "PRESENT";
                      return (
                        <li key={student.id} className="ptRegisterRow">
                          <div className="ptStudentCell">
                            <span className="ptAvatar ptAvatar--sm" aria-hidden="true">{student.initials}</span>
                            <div>
                              <strong>{student.name}</strong>
                              <span className="ptMono">{student.admissionNumber}</span>
                            </div>
                          </div>
                          <div className="ptMarkGroup" role="group" aria-label={`Attendance for ${student.name}`}>
                            {["present", "late", "absent", "excused"].map((option) => (
                              <button
                                key={option}
                                type="button"
                                className={`ptMarkBtn ptMarkBtn--${option} ${current === option.toUpperCase() ? "is-active" : ""}`}
                                aria-pressed={current === option.toUpperCase()}
                                onClick={() => setMarks((previous) => ({ ...previous, [student.id]: option.toUpperCase() }))}
                              >
                                {label(option.toUpperCase())}
                              </button>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="ptSaveRow">
                    <button type="button" className="ptBtn ptBtn--primary" onClick={() => (board.alreadyRecorded ? setConfirmOpen(true) : saveRegister())} disabled={busy}>
                      <Check size={16} aria-hidden="true" />
                      {busy ? "Saving…" : board.alreadyRecorded ? "Update register" : "Save register"}
                    </button>
                    <p className="ptSaveHint">Saves attendance for {board.students.length} student{board.students.length === 1 ? "" : "s"} on {formatDate(board.date)}.</p>
                  </div>
                </>
              )
            ) : null}
          </PortalCard>

          <PortalCard
            title="Attendance report"
            subtitle="Monthly summary for the selected class"
            action={
              <div className="ptFilterField">
                <label htmlFor="teacher-report-month" className="sr-only">Report month</label>
                <input id="teacher-report-month" type="month" value={reportMonth} onChange={(event) => setReportMonth(event.target.value || currentMonthInput())} />
              </div>
            }
            flush
          >
            {report.loading ? <LoadingState /> : null}
            {report.error ? <ErrorState message={errorMessage(report.error)} onRetry={report.reload} /> : null}
            {report.data ? (
              report.data.students.length === 0 ? (
                <EmptyState icon={CalendarCheck} title="No students to report" />
              ) : (
                <>
                  <div className="ptTableWrap">
                    <table className="ptTable">
                      <thead>
                        <tr>
                          <th scope="col">Student</th>
                          <th scope="col" className="ptNum">Present</th>
                          <th scope="col" className="ptNum">Late</th>
                          <th scope="col" className="ptNum">Absent</th>
                          <th scope="col" className="ptNum">Excused</th>
                          <th scope="col" className="ptNum">Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.data.students.map((student) => (
                          <tr key={student.id}>
                            <td><strong>{student.name}</strong><span className="ptCellStack"><span>{student.admissionNumber}</span></span></td>
                            <td className="ptNum">{student.present}</td>
                            <td className="ptNum">{student.late}</td>
                            <td className="ptNum">{student.absent}</td>
                            <td className="ptNum">{student.excused}</td>
                            <td className="ptNum">{student.rate == null ? "—" : `${student.rate}%`}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th scope="row">Recorded days</th>
                          <td colSpan={5}>{report.data.days.length ? report.data.days.map((day) => formatDate(day.date)).join(", ") : "No registers recorded for this month yet."}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )
            ) : null}
          </PortalCard>
        </>
      )}
      {confirmOpen ? (
        <ConfirmDialog
          title="Update attendance register?"
          message={`A register for ${board?.class.name} on ${board ? formatDate(board.date) : ""} is already saved. Updating it replaces the recorded marks for that day.`}
          confirmLabel="Update register"
          tone="primary"
          busy={busy}
          onConfirm={saveRegister}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- results */

function ResultsSection({ classes, teachingSubjects, terms, termId, onSelectTerm, classId, subjectId, onSelectSubject, showToast }) {
  const selectionKey = `${classId}:${subjectId}`;
  const [rows, setRows] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const boardState = useAsync(
    (signal) =>
      classId && subjectId && termId
        ? api.get(`/teacher/results?classId=${classId}&subjectId=${subjectId}&termId=${termId}`, { signal })
        : Promise.resolve(null),
    [classId, subjectId, termId],
  );
  const board = boardState.data;

  useEffect(() => {
    if (board) {
      setRows(
        Object.fromEntries(
          board.students.map((student) => [
            student.id,
            {
              ca: student.result?.caScore == null ? "" : String(student.result.caScore),
              exam: student.result?.examScore == null ? "" : String(student.result.examScore),
              remark: student.result?.teacherRemark || "",
            },
          ]),
        ),
      );
    }
  }, [board]);

  const caMax = board?.caMax ?? 30;
  const examMax = board?.examMax ?? 70;
  const maxTotal = caMax + examMax;
  const bands = board?.grading?.bands ?? [];
  const liveTotals = board
    ? board.students
        .map((student) => {
          const row = rows[student.id] ?? { ca: "", exam: "" };
          if (row.ca === "" && row.exam === "") return null;
          return Number(row.ca || 0) + Number(row.exam || 0);
        })
        .filter((value) => value != null)
    : [];
  const liveAverage = liveTotals.length ? (liveTotals.reduce((sum, value) => sum + value, 0) / liveTotals.length).toFixed(1) : "—";

  function updateRow(studentId, field, value, max) {
    if (value === "") {
      setRows((current) => ({ ...current, [studentId]: { ...(current[studentId] ?? { ca: "", exam: "", remark: "" }), [field]: "" } }));
      return;
    }
    const numeric = Math.max(0, Math.min(max, Number(value)));
    if (Number.isNaN(numeric)) return;
    setRows((current) => ({ ...current, [studentId]: { ...(current[studentId] ?? { ca: "", exam: "", remark: "" }), [field]: String(numeric) } }));
  }

  async function saveDraft() {
    if (!board) return;
    setBusy(true);
    try {
      const payload = {
        classId,
        subjectId,
        termId,
        rows: board.students.map((student) => {
          const row = rows[student.id] ?? { ca: "", exam: "", remark: "" };
          return {
            studentId: student.id,
            caScore: row.ca === "" ? null : Number(row.ca),
            examScore: row.exam === "" ? null : Number(row.exam),
            teacherRemark: row.remark.trim() ? row.remark.trim() : null,
          };
        }),
      };
      const response = await api.post("/teacher/results/draft", payload);
      boardState.setData((current) => ({ ...current, ...response }));
      showToast(response.message);
    } catch (error) {
      showToast(errorMessage(error), "danger");
    } finally {
      setBusy(false);
    }
  }

  async function submitResults() {
    setBusy(true);
    try {
      const response = await api.post("/teacher/results/submit", { classId, subjectId, termId });
      boardState.setData((current) => ({ ...current, ...response }));
      setConfirmOpen(false);
      showToast(response.message);
    } catch (error) {
      setConfirmOpen(false);
      showToast(errorMessage(error), "danger");
    } finally {
      setBusy(false);
    }
  }

  if (!teachingSubjects.length) {
    return (
      <PortalCard>
        <EmptyState icon={ChartColumn} title="No subjects are assigned to you yet">
          Results entry is available for the class and subject pairs assigned to you by the administrator.
        </EmptyState>
      </PortalCard>
    );
  }

  return (
    <div className="ptStack">
      <PortalCard title="Results management" subtitle="Select a class, subject and term to enter scores">
        <div className="ptToolbar" style={{ padding: 0, border: 0, background: "transparent" }}>
          <Field label="Class & subject" htmlFor="teacher-results-subject">
            <select
              id="teacher-results-subject"
              value={teachingSubjects.some((entry) => `${entry.classId}:${entry.subjectId}` === selectionKey) ? selectionKey : ""}
              onChange={(event) => {
                const [nextClass, nextSubject] = event.target.value.split(":").map(Number);
                if (nextClass && nextSubject) onSelectSubject(nextClass, nextSubject);
              }}
            >
              {!teachingSubjects.some((entry) => `${entry.classId}:${entry.subjectId}` === selectionKey) ? <option value="">Select class and subject</option> : null}
              {teachingSubjects.map((entry) => (
                <option key={entry.id} value={`${entry.classId}:${entry.subjectId}`}>
                  {entry.className} · {entry.subjectName}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Term" htmlFor="teacher-results-term">
            <select id="teacher-results-term" value={termId ?? ""} onChange={(event) => onSelectTerm(Number(event.target.value))}>
              {terms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.sessionName} · {term.name}{term.isCurrent ? " (current)" : ""}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </PortalCard>

      {boardState.loading ? <PortalCard><LoadingState label="Loading results sheet…" /></PortalCard> : null}
      {boardState.error ? <ErrorState message={errorMessage(boardState.error)} onRetry={boardState.reload} /> : null}

      {board ? (
        <>
          <PortalCard
            title={`${board.subject.name} · ${board.class.name}`}
            subtitle={`${board.term.sessionName} · ${board.term.name} · CA max ${caMax}, exam max ${examMax}`}
            action={<div className="ptAveragePill">Live average <strong>{liveAverage}{liveAverage === "—" ? "" : "%"}</strong></div>}
            flush
          >
            {board.locked ? (
              <Notice tone="warning">
                <strong>Results are locked.</strong>{" "}
                {board.statuses.includes("PUBLISHED")
                  ? "These results have been approved and published. Contact the administrator if a correction is needed."
                  : board.statuses.includes("APPROVED")
                    ? "These results were approved by the administrator and are awaiting publication."
                    : "These results were submitted for approval. They can be edited again only if the administrator returns them."}
                {board.students.find((student) => student.result?.reviewNote)?.result?.reviewNote ? (
                  <> Administrator note: “{board.students.find((student) => student.result?.reviewNote).result.reviewNote}”</>
                ) : null}
              </Notice>
            ) : null}
            {board.students.length === 0 ? (
              <EmptyState icon={Users} title="No active students in this class" />
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable ptTable--scores">
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col" className="ptNum">CA <span className="ptThin">(max {caMax})</span></th>
                      <th scope="col" className="ptNum">Exam <span className="ptThin">(max {examMax})</span></th>
                      <th scope="col" className="ptNum">Total</th>
                      <th scope="col">Grade</th>
                      <th scope="col">Teacher remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {board.students.map((student) => {
                      const row = rows[student.id] ?? { ca: "", exam: "", remark: "" };
                      const hasScores = row.ca !== "" || row.exam !== "";
                      const total = hasScores ? Number(row.ca || 0) + Number(row.exam || 0) : null;
                      const percentage = total == null ? null : (total / maxTotal) * 100;
                      const band = gradeFromBands(percentage, bands);
                      const savedStatus = student.result?.status;
                      return (
                        <tr key={student.id}>
                          <td>
                            <strong>{student.name}</strong>
                            <span className="ptCellStack">
                              <span>{student.admissionNumber}{savedStatus ? ` · ${label(savedStatus)}` : ""}</span>
                            </span>
                          </td>
                          <td className="ptNum">
                            <input
                              className="ptScoreInput"
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={caMax}
                              step="0.5"
                              value={row.ca}
                              disabled={board.locked}
                              onChange={(event) => updateRow(student.id, "ca", event.target.value, caMax)}
                              aria-label={`${student.name} continuous assessment score out of ${caMax}`}
                            />
                          </td>
                          <td className="ptNum">
                            <input
                              className="ptScoreInput"
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={examMax}
                              step="0.5"
                              value={row.exam}
                              disabled={board.locked}
                              onChange={(event) => updateRow(student.id, "exam", event.target.value, examMax)}
                              aria-label={`${student.name} examination score out of ${examMax}`}
                            />
                          </td>
                          <td className="ptNum"><strong>{total == null ? "—" : total}</strong></td>
                          <td><PortalBadge tone={band?.grade === "A" ? "success" : band?.grade === "F" ? "danger" : band ? "info" : "neutral"}>{band?.grade || "—"}</PortalBadge></td>
                          <td>
                            <input
                              className="ptScoreInput ptRemarkInput"
                              type="text"
                              maxLength={200}
                              value={row.remark}
                              disabled={board.locked}
                              placeholder="Optional comment"
                              onChange={(event) => setRows((current) => ({ ...current, [student.id]: { ...(current[student.id] ?? { ca: "", exam: "" }), remark: event.target.value } }))}
                              aria-label={`${student.name} teacher remark`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </PortalCard>

          {!board.locked && board.students.length > 0 ? (
            <>
              <div className="ptSaveRow ptSaveRow--standalone">
                <button type="button" className="ptBtn ptBtn--outline" onClick={saveDraft} disabled={busy}>
                  <Check size={16} aria-hidden="true" />
                  {busy ? "Saving…" : "Save draft"}
                </button>
                <button type="button" className="ptBtn ptBtn--primary" onClick={() => setConfirmOpen(true)} disabled={busy}>
                  Submit for approval
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
                <p className="ptSaveHint">Scores are saved with totals and grades calculated from {board.grading.name}. Parents see results only after the school publishes them.</p>
              </div>
              <Notice tone="info">
                <strong>Workflow:</strong> save as draft while entering marks, then submit. The administrator reviews, approves and publishes the results. If something needs correcting, the administrator can return them to you.
              </Notice>
            </>
          ) : null}
        </>
      ) : null}

      {confirmOpen ? (
        <ConfirmDialog
          title="Submit results for approval?"
          message="Every active student in this class must have both a CA score and an exam score. After submitting, you cannot edit these results unless an administrator returns them."
          confirmLabel="Submit for approval"
          tone="primary"
          busy={busy}
          onConfirm={submitResults}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- assignments */

function EditAssignmentDialog({ assignment, onClose, onSaved }) {
  const [values, setValues] = useState({
    title: assignment.title,
    description: assignment.description || "",
    dueDate: toDateTimeLocalValue(assignment.dueDate),
    maxScore: String(assignment.maxScore),
    status: assignment.status,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.title.trim().length < 3) next.title = "Title must be at least 3 characters.";
    if (!values.dueDate) next.dueDate = "Choose a due date and time.";
    const maxScore = Number(values.maxScore);
    if (!Number.isInteger(maxScore) || maxScore < 1 || maxScore > 1000) next.maxScore = "Enter a whole number between 1 and 1000.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      const response = await api.patch(`/teacher/assignments/${assignment.id}`, {
        title: values.title.trim(),
        description: values.description.trim() || null,
        dueDate: new Date(values.dueDate).toISOString(),
        maxScore,
        status: values.status,
      });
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
      title="Edit assignment"
      subtitle={`${assignment.className} · ${assignment.subjectName}`}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="edit-assignment-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
        </>
      }
    >
      <form id="edit-assignment-form" className="ptMiniForm" onSubmit={handleSubmit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Field label="Title" htmlFor="edit-assignment-title" error={errors.title} required>
          <input id="edit-assignment-title" type="text" value={values.title} onChange={(event) => setValues((v) => ({ ...v, title: event.target.value }))} aria-invalid={Boolean(errors.title)} />
        </Field>
        <Field label="Instructions (optional)" htmlFor="edit-assignment-description" error={errors.description}>
          <textarea id="edit-assignment-description" rows={3} value={values.description} onChange={(event) => setValues((v) => ({ ...v, description: event.target.value }))} />
        </Field>
        <div className="ptFormGrid">
          <Field label="Due date and time" htmlFor="edit-assignment-due" error={errors.dueDate} required>
            <input id="edit-assignment-due" type="datetime-local" value={values.dueDate} onChange={(event) => setValues((v) => ({ ...v, dueDate: event.target.value }))} aria-invalid={Boolean(errors.dueDate)} />
          </Field>
          <Field label="Maximum score" htmlFor="edit-assignment-score" error={errors.maxScore} required>
            <input id="edit-assignment-score" type="number" min={1} max={1000} value={values.maxScore} onChange={(event) => setValues((v) => ({ ...v, maxScore: event.target.value }))} aria-invalid={Boolean(errors.maxScore)} />
          </Field>
          <Field label="Status" htmlFor="edit-assignment-status">
            <select id="edit-assignment-status" value={values.status} onChange={(event) => setValues((v) => ({ ...v, status: event.target.value }))}>
              <option value="PUBLISHED">Published</option>
              <option value="CLOSED">Closed</option>
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function SubmissionsDialog({ assignment, onClose, onChanged, showToast }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/teacher/assignments/${assignment.id}/submissions`, { signal }), [assignment.id]);
  const [edits, setEdits] = useState({});
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (data) {
      setEdits(
        Object.fromEntries(
          data.items.map((item) => [
            item.id,
            { status: item.status, score: item.score == null ? "" : String(item.score), feedback: item.feedback || "" },
          ]),
        ),
      );
    }
  }, [data]);

  async function saveRow(item) {
    const edit = edits[item.id] ?? { status: item.status, score: "", feedback: "" };
    setBusyId(item.id);
    try {
      const response = await api.patch(`/teacher/submissions/${item.id}`, {
        status: edit.status,
        score: edit.score === "" ? null : Number(edit.score),
        feedback: edit.feedback.trim() || null,
      });
      setEdits((current) => ({ ...current, [item.id]: { status: response.item.status, score: response.item.score == null ? "" : String(response.item.score), feedback: response.item.feedback || "" } }));
      showToast("Submission updated.");
      reload();
      onChanged();
    } catch (err) {
      showToast(errorMessage(err), "danger");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal
      title="Submissions"
      subtitle={`${assignment.title} · ${assignment.className} · Max score ${assignment.maxScore}`}
      onClose={onClose}
      size="lg"
      footer={<button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>}
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        data.items.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No students on this assignment" />
        ) : (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Status</th>
                  <th scope="col">Score</th>
                  <th scope="col">Feedback</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const edit = edits[item.id] ?? { status: item.status, score: "", feedback: "" };
                  return (
                    <tr key={item.id}>
                      <td><strong>{item.studentName}</strong><span className="ptCellStack"><span>{item.admissionNumber}</span></span></td>
                      <td>
                        <select
                          aria-label={`Status for ${item.studentName}`}
                          value={edit.status}
                          onChange={(event) => setEdits((current) => ({ ...current, [item.id]: { ...edit, status: event.target.value } }))}
                        >
                          <option value="PENDING">Pending</option>
                          <option value="SUBMITTED">Submitted</option>
                          <option value="LATE">Late</option>
                          <option value="GRADED">Graded</option>
                        </select>
                      </td>
                      <td>
                        <input
                          className="ptScoreInput"
                          type="number"
                          min={0}
                          max={assignment.maxScore}
                          step="0.5"
                          aria-label={`Score for ${item.studentName}`}
                          value={edit.score}
                          disabled={edit.status === "PENDING"}
                          onChange={(event) => setEdits((current) => ({ ...current, [item.id]: { ...edit, score: event.target.value } }))}
                        />
                      </td>
                      <td>
                        <input
                          className="ptScoreInput ptRemarkInput"
                          type="text"
                          aria-label={`Feedback for ${item.studentName}`}
                          value={edit.feedback}
                          onChange={(event) => setEdits((current) => ({ ...current, [item.id]: { ...edit, feedback: event.target.value } }))}
                        />
                      </td>
                      <td>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => saveRow(item)} disabled={busyId === item.id}>
                          {busyId === item.id ? "Saving…" : "Save"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </Modal>
  );
}

function AssignmentsSection({ teachingSubjects, showToast }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/teacher/assignments", { signal }), []);
  const [values, setValues] = useState({ selection: "", title: "", description: "", dueDate: "", maxScore: "100" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    if (!values.selection && teachingSubjects.length > 0) {
      setValues((current) => ({ ...current, selection: `${teachingSubjects[0].classId}:${teachingSubjects[0].subjectId}` }));
    }
  }, [teachingSubjects, values.selection]);

  async function handleCreate(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (!values.selection) next.selection = "Choose a class and subject.";
    if (values.title.trim().length < 3) next.title = "Title must be at least 3 characters.";
    if (!values.dueDate) next.dueDate = "Choose a due date and time.";
    const maxScore = Number(values.maxScore);
    if (!Number.isInteger(maxScore) || maxScore < 1 || maxScore > 1000) next.maxScore = "Enter a whole number between 1 and 1000.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const [classId, subjectId] = values.selection.split(":").map(Number);
    setBusy(true);
    try {
      const response = await api.post("/teacher/assignments", {
        classId,
        subjectId,
        title: values.title.trim(),
        description: values.description.trim() || null,
        dueDate: new Date(values.dueDate).toISOString(),
        maxScore,
      });
      showToast(response.message);
      setValues((current) => ({ ...current, title: "", description: "", dueDate: "", maxScore: "100" }));
      reload();
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length) setErrors(err.fields);
      else setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const response = await api.delete(`/teacher/assignments/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setDeleteBusy(false);
    }
  }

  const items = data?.items ?? [];

  return (
    <div className="ptStack">
      <div className="ptGrid2 ptGrid2--wideLeft">
        <PortalCard title="Assignments" subtitle={`${items.length} assignment${items.length === 1 ? "" : "s"} created by you`} flush>
          {loading ? <LoadingState /> : null}
          {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
          {data && items.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No assignments yet">
              Use the form to publish your first assignment to a class.
            </EmptyState>
          ) : null}
          {items.length > 0 ? (
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr>
                    <th scope="col">Assignment</th>
                    <th scope="col">Class · Subject</th>
                    <th scope="col">Due</th>
                    <th scope="col" className="ptNum">Submitted</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.title}</strong><span className="ptCellStack"><span>Max score {item.maxScore}</span></span></td>
                      <td>{item.className} · {item.subjectName}</td>
                      <td>{formatDate(item.dueDate)}</td>
                      <td className="ptNum">{item.submitted} / {item.total}</td>
                      <td><PortalBadge tone={badgeTone(item.status)}>{label(item.status)}</PortalBadge></td>
                      <td>
                        <div className="ptTableActions">
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setViewing(item)}>Submissions</button>
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setEditing(item)}>Edit</button>
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(item)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </PortalCard>

        <PortalCard title="Create an assignment" subtitle="Publishes to the class and notifies parents">
          {teachingSubjects.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No class subjects assigned">
              The administrator must assign you to a class and subject before you can create assignments.
            </EmptyState>
          ) : (
            <form className="ptMiniForm" onSubmit={handleCreate} noValidate>
              {formError ? <Notice tone="danger">{formError}</Notice> : null}
              <Field label="Class & subject" htmlFor="teacher-assignment-class" error={errors.classId || errors.subjectId || errors.selection} required>
                <select id="teacher-assignment-class" value={values.selection} onChange={(event) => setValues((v) => ({ ...v, selection: event.target.value }))}>
                  {teachingSubjects.map((entry) => (
                    <option key={entry.id} value={`${entry.classId}:${entry.subjectId}`}>{entry.className} · {entry.subjectName}</option>
                  ))}
                </select>
              </Field>
              <Field label="Assignment title" htmlFor="teacher-assignment-title" error={errors.title} required>
                <input id="teacher-assignment-title" type="text" value={values.title} onChange={(event) => setValues((v) => ({ ...v, title: event.target.value }))} placeholder="e.g. Geometry revision task" aria-invalid={Boolean(errors.title)} />
              </Field>
              <Field label="Instructions (optional)" htmlFor="teacher-assignment-description" error={errors.description}>
                <textarea id="teacher-assignment-description" rows={3} value={values.description} onChange={(event) => setValues((v) => ({ ...v, description: event.target.value }))} placeholder="What should students do?" />
              </Field>
              <div className="ptFormGrid">
                <Field label="Due date and time" htmlFor="teacher-assignment-due" error={errors.dueDate} required>
                  <input id="teacher-assignment-due" type="datetime-local" value={values.dueDate} onChange={(event) => setValues((v) => ({ ...v, dueDate: event.target.value }))} aria-invalid={Boolean(errors.dueDate)} />
                </Field>
                <Field label="Maximum score" htmlFor="teacher-assignment-max" error={errors.maxScore} required>
                  <input id="teacher-assignment-max" type="number" min={1} max={1000} value={values.maxScore} onChange={(event) => setValues((v) => ({ ...v, maxScore: event.target.value }))} aria-invalid={Boolean(errors.maxScore)} />
                </Field>
              </div>
              <button type="submit" className="ptBtn ptBtn--primary ptBtn--full" disabled={busy}>
                <Plus size={16} aria-hidden="true" />
                {busy ? "Publishing…" : "Publish assignment"}
              </button>
            </form>
          )}
        </PortalCard>
      </div>

      {editing ? <EditAssignmentDialog assignment={editing} onClose={() => setEditing(null)} onSaved={(message) => { setEditing(null); showToast(message); reload(); }} /> : null}
      {viewing ? <SubmissionsDialog assignment={viewing} onClose={() => setViewing(null)} onChanged={reload} showToast={showToast} /> : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete assignment?"
          message={`“${deleting.title}” and all of its submission records for ${deleting.className} will be permanently deleted. This cannot be undone.`}
          confirmLabel="Delete assignment"
          busy={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- timetable & communication */

function TimetableSection() {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/teacher/timetable", { signal }), []);
  let content = null;
  if (loading) content = <PortalCard><LoadingState /></PortalCard>;
  else if (error) content = <ErrorState message={errorMessage(error)} onRetry={reload} />;
  else if (data) {
    const items = data.items;
    const keys = [...new Set(items.map((entry) => `${entry.startTime}-${entry.endTime}`))].sort();
    const periods = keys.map((key) => key.replace("-", "–"));
    const days = [1, 2, 3, 4, 5].map((day) => ({
      day: DAY_NAMES[day],
      cells: keys.map((key) => {
        const [start, end] = key.split("-");
        const entry = items.find((item) => item.dayOfWeek === day && item.startTime === start && item.endTime === end);
        return entry ? { subject: entry.subjectName, className: entry.className, room: entry.room || "Room not set" } : null;
      }),
    }));
    const byClass = {};
    for (const item of items) byClass[item.className] = (byClass[item.className] ?? 0) + 1;
    content = (
      <div className="ptStack">
        <PortalCard title="Weekly teaching timetable" subtitle={`${items.length} lesson${items.length === 1 ? "" : "s"} per week`}>
          {items.length === 0 ? (
            <EmptyState icon={Clock} title="No lessons on your timetable yet">
              The school administrator manages timetables. Your lessons will appear here when they are scheduled.
            </EmptyState>
          ) : (
            <>
              <TimetableView days={days} periods={periods} />
              <div className="ptTimetableLegend">
                <span><i className="ptLegendDot ptLegendDot--lesson" aria-hidden="true" /> Lesson</span>
                <span><i className="ptLegendDot" aria-hidden="true" /> Free period</span>
              </div>
            </>
          )}
        </PortalCard>
        {items.length > 0 ? (
          <PortalCard title="This week at a glance" subtitle="Lessons by class">
            <dl className="ptDetailList ptDetailList--two">
              {Object.entries(byClass).map(([className, count]) => (
                <div key={className}><dt>{className}</dt><dd>{count} period{count === 1 ? "" : "s"}</dd></div>
              ))}
            </dl>
          </PortalCard>
        ) : null}
      </div>
    );
  }
  return content;
}

function AnnouncementsSection() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/teacher/announcements?page=${page}`, { signal }), [page]);
  return (
    <PortalCard title="Staff announcements" subtitle="Notices for teaching staff" flush>
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <div style={{ padding: data.items.length ? "18px 22px" : 0 }}>
            {data.items.length === 0 ? <EmptyState icon={Megaphone} title="No announcements yet" /> : <AnnouncementList items={data.items} />}
          </div>
          <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} total={data.pagination.total} pageSize={data.pagination.pageSize} onChange={setPage} />
        </>
      ) : null}
    </PortalCard>
  );
}

function CalendarSection() {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/teacher/events", { signal }), []);
  return (
    <div className="ptStack">
      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <PortalCard title="Upcoming dates" subtitle="Key dates for teaching staff">
            {data.upcoming.length === 0 ? <EmptyState icon={Calendar} title="No upcoming events" /> : <CalendarList entries={calendarEntries(data.upcoming)} />}
          </PortalCard>
          <PortalCard title="Full academic calendar" subtitle="All published dates">
            {data.items.length === 0 ? <EmptyState icon={Calendar} title="The calendar is empty" /> : <CalendarList entries={calendarEntries(data.items)} />}
          </PortalCard>
        </>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- main */

export default function TeacherDashboard() {
  const [section, setSection] = useState("overview");
  const { data: classesData, loading: classesLoading, error: classesError, reload: reloadClasses } = useAsync((signal) => api.get("/teacher/classes", { signal }), []);
  const { toast, showToast, clearToast } = useToast();
  const [classId, setClassId] = useState(null);
  const [resultClassId, setResultClassId] = useState(null);
  const [resultSubjectId, setResultSubjectId] = useState(null);
  const [resultTermId, setResultTermId] = useState(null);

  const classes = classesData?.items ?? [];
  const teachingSubjects = classesData?.teachingSubjects ?? [];
  const terms = classesData?.terms ?? [];

  useEffect(() => {
    if (!classesData) return;
    if (classId == null && classes.length > 0) setClassId(classes[0].id);
    const first = teachingSubjects[0];
    if (resultClassId == null) setResultClassId(first?.classId ?? null);
    if (resultSubjectId == null) setResultSubjectId(first?.subjectId ?? null);
    if (resultTermId == null) setResultTermId(classesData.currentTermId ?? terms[0]?.id ?? null);
  }, [classesData, classes, teachingSubjects, terms, classId, resultClassId, resultSubjectId, resultTermId]);

  function openClass(classIdToOpen, target) {
    setClassId(classIdToOpen);
    setSection(target);
  }

  function openResultsForClass(classIdToOpen, subjectIdToOpen) {
    setResultClassId(classIdToOpen);
    setResultSubjectId(subjectIdToOpen);
    setSection("results");
  }

  function renderSection() {
    if (classesLoading && section !== "overview") return <PortalCard><LoadingState /></PortalCard>;
    if (classesError && section !== "overview") return <ErrorState message={errorMessage(classesError)} onRetry={reloadClasses} />;
    switch (section) {
      case "classes":
        return <ClassesSection classes={classes} onOpenStudents={(id) => openClass(id, "students")} onOpenResults={openResultsForClass} onNavigate={setSection} />;
      case "students":
        return <StudentsSection classes={classes} classId={classId} onSelectClass={setClassId} />;
      case "attendance":
        return <AttendanceSection classes={classes} classId={classId} onSelectClass={setClassId} showToast={showToast} />;
      case "results":
        return (
          <ResultsSection
            classes={classes}
            teachingSubjects={teachingSubjects}
            terms={terms}
            termId={resultTermId}
            onSelectTerm={setResultTermId}
            classId={resultClassId}
            subjectId={resultSubjectId}
            onSelectSubject={(nextClass, nextSubject) => { setResultClassId(nextClass); setResultSubjectId(nextSubject); }}
            showToast={showToast}
          />
        );
      case "assignments":
        return <AssignmentsSection teachingSubjects={teachingSubjects} showToast={showToast} />;
      case "timetable":
        return <TimetableSection />;
      case "announcements":
        return <AnnouncementsSection />;
      case "calendar":
        return <CalendarSection />;
      case "overview":
      default:
        return <OverviewSection onOpenClass={openClass} onNavigate={setSection} />;
    }
  }

  const activeLabel = navItems.find((item) => item.id === section)?.label ?? "Overview";

  return (
    <PortalShell kind="teacher" portalLabel="Teacher Portal" navItems={navItems} active={section} onNavigate={setSection} loginHref="/teacher/login">
      <div className="ptPageIntro">
        <div>
          <p className="ptPageIntroEyebrow">Teacher Portal · {classesData?.terms?.find((term) => term.isCurrent) ? `${classesData.terms.find((term) => term.isCurrent).sessionName} · ${classesData.terms.find((term) => term.isCurrent).name}` : "Teaching workspace"}</p>
          <h1>{activeLabel}</h1>
        </div>
        <span className="ptDataFlag">{classes.length} class{classes.length === 1 ? "" : "es"} assigned to you</span>
      </div>
      {renderSection()}
      <Toast toast={toast} onClose={clearToast} />
    </PortalShell>
  );
}
