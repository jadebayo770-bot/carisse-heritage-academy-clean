import { useState } from "react";
import { CalendarCheck, ChartColumn, Users } from "lucide-react";
import { DonutChart, PortalBadge, PortalCard, ProgressBar, StatCard } from "../PortalUI";
import { EmptyState, ErrorState, Field, LoadingState } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { currentMonthInput, formatDate, label, todayInput } from "@/lib/format";
import { useOptionLists } from "./shared.jsx";

function DailyTab({ onOpenClassReport }) {
  const [date, setDate] = useState(todayInput());
  const { data, loading, error, reload } = useAsync(
    (signal) => api.get(`/admin/attendance/summary?date=${date}`, { signal }),
    [date],
  );
  const items = data?.items ?? [];
  return (
    <div className="ptStack">
      <PortalCard
        title="Daily attendance summary"
        subtitle="Registers recorded by class teachers for the selected day"
        action={
          <div className="ptFilterField">
            <label htmlFor="attendance-date" className="sr-only">Date</label>
            <input id="attendance-date" type="date" value={date} max={todayInput()} onChange={(event) => setDate(event.target.value || todayInput())} />
          </div>
        }
      >
        {loading ? <LoadingState /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
        {data ? (
          data.overall.total === 0 ? (
            <EmptyState icon={CalendarCheck} title={`No attendance registers recorded for ${formatDate(data.date)}`}>
              When class teachers save attendance in the Teacher Portal, the totals appear here.
            </EmptyState>
          ) : (
            <div className="ptDonutRow">
              <DonutChart value={data.overall.rate ?? 0} label={`Attendance rate on ${formatDate(data.date)}`} sublabel="attendance" tone="teal" />
              <div className="ptDonutLegend">
                <p><strong>{data.overall.total}</strong> records recorded</p>
                <p><strong>{data.overall.present}</strong> present</p>
                <p><strong>{data.overall.late}</strong> late</p>
                <p><strong>{data.overall.absent}</strong> absent</p>
                <p><strong>{data.overall.excused}</strong> excused</p>
                <p className="ptLegendNote">Attendance rate = (present + late) ÷ recorded days.</p>
              </div>
            </div>
          )
        ) : null}
      </PortalCard>

      {data ? (
        <PortalCard title={`Class breakdown · ${formatDate(data.date)}`} subtitle="Recorded marks per class against active enrolment" flush>
          {items.length === 0 ? (
            <EmptyState icon={Users} title="No active classes" />
          ) : (
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr>
                    <th scope="col">Class</th>
                    <th scope="col">Class teacher</th>
                    <th scope="col" className="ptNum">Roster</th>
                    <th scope="col" className="ptNum">Recorded</th>
                    <th scope="col" className="ptNum">Present</th>
                    <th scope="col" className="ptNum">Late</th>
                    <th scope="col" className="ptNum">Absent</th>
                    <th scope="col" className="ptNum">Excused</th>
                    <th scope="col" className="ptNum">Rate</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.classId}>
                      <td><strong>{row.className}</strong><span className="ptCellStack"><span>{row.stage}</span></span></td>
                      <td>{row.classTeacher || <span className="ptMuted">Not assigned</span>}</td>
                      <td className="ptNum">{row.roster}</td>
                      <td className="ptNum">{row.recorded}</td>
                      <td className="ptNum">{row.present}</td>
                      <td className="ptNum">{row.late}</td>
                      <td className="ptNum">{row.absent}</td>
                      <td className="ptNum">{row.excused}</td>
                      <td className="ptNum">{row.rate == null ? <span className="ptMuted">—</span> : `${row.rate}%`}</td>
                      <td>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onOpenClassReport(row.classId)}>Month report</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PortalCard>
      ) : null}
    </div>
  );
}

function MonthlyTab() {
  const [month, setMonth] = useState(currentMonthInput());
  const classesState = useAsync((signal) => api.get(`/admin/attendance/classes?month=${month}`, { signal }), [month]);
  const trendsState = useAsync((signal) => api.get("/admin/attendance/trends?months=6", { signal }), []);
  const items = classesState.data?.items ?? [];
  const overall = classesState.data?.overall;
  const trends = trendsState.data?.items ?? [];
  return (
    <div className="ptStack">
      <PortalCard
        title="Monthly attendance by class"
        subtitle="All registers recorded in the selected month"
        action={
          <div className="ptFilterField">
            <label htmlFor="attendance-monthly-month" className="sr-only">Month</label>
            <input id="attendance-monthly-month" type="month" value={month} onChange={(event) => setMonth(event.target.value || currentMonthInput())} />
          </div>
        }
        flush
      >
        {classesState.loading ? <LoadingState /> : null}
        {classesState.error ? <ErrorState message={errorMessage(classesState.error)} onRetry={classesState.reload} /> : null}
        {classesState.data ? (
          <>
            <div className="ptToolbar">
              <div className="ptInlineActions">
                <PortalBadge tone="info">{formatDate(`${month}-01`, { monthOnly: true })}</PortalBadge>
                {overall ? (
                  <>
                    <span className="ptMuted">{overall.total} records</span>
                    <span className="ptMuted">School rate: <strong>{overall.rate == null ? "—" : `${overall.rate}%`}</strong></span>
                  </>
                ) : null}
              </div>
            </div>
            {items.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No active classes" />
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead>
                    <tr>
                      <th scope="col">Class</th>
                      <th scope="col">Class teacher</th>
                      <th scope="col" className="ptNum">Roster</th>
                      <th scope="col" className="ptNum">Days recorded</th>
                      <th scope="col" className="ptNum">Present</th>
                      <th scope="col" className="ptNum">Late</th>
                      <th scope="col" className="ptNum">Absent</th>
                      <th scope="col">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={row.classId}>
                        <td><strong>{row.className}</strong><span className="ptCellStack"><span>{row.stage}</span></span></td>
                        <td>{row.classTeacher || <span className="ptMuted">Not assigned</span>}</td>
                        <td className="ptNum">{row.roster}</td>
                        <td className="ptNum">{row.recordedDays}</td>
                        <td className="ptNum">{row.present}</td>
                        <td className="ptNum">{row.late}</td>
                        <td className="ptNum">{row.absent}</td>
                        <td style={{ minWidth: 160 }}>
                          <div className="ptInlineProgress">
                            <ProgressBar value={row.rate ?? 0} tone={(row.rate ?? 0) >= 95 ? "teal" : "gold"} label={`${row.className} attendance ${row.rate ?? 0} percent`} />
                            <span>{row.rate == null ? "—" : `${row.rate}%`}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </PortalCard>

      <PortalCard title="Attendance trend" subtitle="Last six months across the school" flush>
        {trendsState.loading ? <LoadingState /> : null}
        {trendsState.error ? <ErrorState message={errorMessage(trendsState.error)} onRetry={trendsState.reload} /> : null}
        {trendsState.data ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr><th scope="col">Month</th><th scope="col" className="ptNum">Records</th><th scope="col" className="ptNum">Present</th><th scope="col" className="ptNum">Late</th><th scope="col" className="ptNum">Absent</th><th scope="col">Attendance rate</th></tr>
              </thead>
              <tbody>
                {trends.map((row) => (
                  <tr key={row.month}>
                    <td><strong>{row.label} {row.month.slice(0, 4)}</strong></td>
                    <td className="ptNum">{row.total}</td>
                    <td className="ptNum">{row.present}</td>
                    <td className="ptNum">{row.late}</td>
                    <td className="ptNum">{row.absent}</td>
                    <td style={{ minWidth: 170 }}>
                      {row.total === 0 ? <span className="ptMuted">No records</span> : (
                        <div className="ptInlineProgress">
                          <ProgressBar value={row.rate ?? 0} tone={(row.rate ?? 0) >= 95 ? "teal" : "gold"} label={`${row.label} attendance ${row.rate ?? 0} percent`} />
                          <span>{row.rate == null ? "—" : `${row.rate}%`}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </PortalCard>
    </div>
  );
}

function ClassReportTab({ initialClassId }) {
  const { classes } = useOptionLists({ classes: true });
  const [classId, setClassId] = useState(initialClassId ? String(initialClassId) : "");
  const [month, setMonth] = useState(currentMonthInput());
  const effectiveClassId = classId || (classes[0] ? String(classes[0].id) : "");
  const { data, loading, error, reload } = useAsync(
    (signal) => (effectiveClassId ? api.get(`/admin/attendance/class/${effectiveClassId}/report?month=${month}`, { signal }) : Promise.resolve(null)),
    [effectiveClassId, month],
  );
  return (
    <div className="ptStack">
      <PortalCard title="Class attendance report" subtitle="Per-student attendance for a class and month">
        <div className="ptToolbar" style={{ padding: 0, border: 0, background: "transparent" }}>
          <Field label="Class" htmlFor="attendance-report-class">
            <select id="attendance-report-class" value={effectiveClassId} onChange={(event) => setClassId(event.target.value)}>
              {classes.length === 0 ? <option value="">No active classes</option> : null}
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.stage}</option>)}
            </select>
          </Field>
          <Field label="Month" htmlFor="attendance-report-month">
            <input id="attendance-report-month" type="month" value={month} onChange={(event) => setMonth(event.target.value || currentMonthInput())} />
          </Field>
        </div>
      </PortalCard>

      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        data.students.length === 0 ? (
          <PortalCard>
            <EmptyState icon={Users} title={`No active students in ${data.class.name}`}>
              Enrol students in this class for the current session to see their attendance report.
            </EmptyState>
          </PortalCard>
        ) : (
          <>
            <div className="ptStatsGrid ptStatsGrid--three">
              <StatCard label="Attendance rate" value={data.summary.rate == null ? "—" : `${data.summary.rate}%`} hint="Present and late ÷ recorded" icon={ChartColumn} tone="teal" />
              <StatCard label="Records in month" value={String(data.summary.total)} hint={`${data.days.length} school day${data.days.length === 1 ? "" : "s"} recorded`} icon={CalendarCheck} tone="navy" />
              <StatCard label="Absences" value={String(data.summary.absent)} hint={`${data.summary.late} late · ${data.summary.excused} excused`} icon={Users} tone="gold" />
            </div>

            <PortalCard title={`Students · ${data.class.name}`} subtitle={`${data.class.stage}${data.class.classTeacher ? ` · Class teacher: ${data.class.classTeacher}` : ""} · ${month}`} flush>
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col" className="ptNum">Present</th>
                      <th scope="col" className="ptNum">Late</th>
                      <th scope="col" className="ptNum">Absent</th>
                      <th scope="col" className="ptNum">Excused</th>
                      <th scope="col">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((student) => (
                      <tr key={student.id}>
                        <td><strong>{student.name}</strong><span className="ptCellStack"><span>{student.admissionNumber}</span></span></td>
                        <td className="ptNum">{student.present}</td>
                        <td className="ptNum">{student.late}</td>
                        <td className="ptNum">{student.absent}</td>
                        <td className="ptNum">{student.excused}</td>
                        <td style={{ minWidth: 160 }}>
                          <div className="ptInlineProgress">
                            <ProgressBar value={student.rate ?? 0} tone={(student.rate ?? 0) >= 95 ? "teal" : "gold"} label={`${student.name} attendance ${student.rate ?? 0} percent`} />
                            <span>{student.rate == null ? "—" : `${student.rate}%`}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PortalCard>

            <PortalCard title="Days recorded" subtitle="Daily totals for this class" flush>
              {data.days.length === 0 ? (
                <EmptyState icon={CalendarCheck} title="No registers recorded for this month" />
              ) : (
                <div className="ptTableWrap">
                  <table className="ptTable">
                    <thead>
                      <tr><th scope="col">Date</th><th scope="col" className="ptNum">Present</th><th scope="col" className="ptNum">Late</th><th scope="col" className="ptNum">Absent</th><th scope="col" className="ptNum">Excused</th><th scope="col" className="ptNum">Rate</th></tr>
                    </thead>
                    <tbody>
                      {data.days.map((day) => (
                        <tr key={day.date}>
                          <td>{formatDate(day.date)}</td>
                          <td className="ptNum">{day.present}</td>
                          <td className="ptNum">{day.late}</td>
                          <td className="ptNum">{day.absent}</td>
                          <td className="ptNum">{day.excused}</td>
                          <td className="ptNum">{day.rate == null ? "—" : `${day.rate}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </PortalCard>
          </>
        )
      ) : null}
    </div>
  );
}

const TABS = [
  { id: "daily", label: "Daily summary", icon: CalendarCheck },
  { id: "monthly", label: "Monthly & trends", icon: ChartColumn },
  { id: "report", label: "Class report", icon: Users },
];

export default function AttendanceSection() {
  const [tab, setTab] = useState("daily");
  const [reportClassId, setReportClassId] = useState(null);
  return (
    <div className="ptStack">
      <div className="ptTabBar" role="tablist" aria-label="Attendance reports">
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
      {tab === "daily" ? <DailyTab onOpenClassReport={(classId) => { setReportClassId(classId); setTab("report"); }} /> : null}
      {tab === "monthly" ? <MonthlyTab /> : null}
      {tab === "report" ? <ClassReportTab initialClassId={reportClassId} /> : null}
    </div>
  );
}
