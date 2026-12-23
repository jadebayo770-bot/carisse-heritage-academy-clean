import { useEffect, useState } from "react";
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  ChartColumn,
  ClipboardList,
  Info,
  LayoutDashboard,
  Megaphone,
  Printer,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import PortalShell from "./PortalShell";
import { AnnouncementList, CalendarList, DonutChart, PortalBadge, PortalCard, ProgressBar, StatCard } from "./PortalUI";
import { EmptyState, ErrorState, LoadingState, Modal, Pagination, ReceiptDialog } from "./PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { currentMonthInput, formatDate, formatNaira, label, badgeTone } from "@/lib/format";
import { schoolConfig } from "@/config/school";

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "children", label: "My Children", icon: Users },
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "results", label: "Academic Results", icon: ChartColumn },
  { id: "fees", label: "School Fees", icon: Wallet },
  { id: "assignments", label: "Assignments", icon: ClipboardList },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "calendar", label: "School Calendar", icon: Calendar },
];

function initialsOf(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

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

function ChildTabs({ children, selectedId, onChange }) {
  if (!children.length) return null;
  return (
    <div className="ptChildTabs" role="group" aria-label="Select a child">
      {children.map((child) => (
        <button
          key={child.id}
          type="button"
          className={`ptChildTab ${selectedId === child.id ? "is-active" : ""}`}
          onClick={() => onChange(child.id)}
          aria-pressed={selectedId === child.id}
        >
          <span className="ptChildAvatar" aria-hidden="true">{child.initials}</span>
          <span>
            <strong>{child.name}</strong>
            <em>{child.className || "No class"} · {child.admissionNumber}</em>
          </span>
        </button>
      ))}
    </div>
  );
}

function ChildOverviewCard({ child, onProfile, onResults }) {
  const balance = child.fees.outstanding;
  const feeTone = child.fees.status === "PAID" ? "success" : child.fees.status === "NO_INVOICE" ? "neutral" : "warning";
  return (
    <article className="ptChildCard">
      <div className="ptChildCardHead">
        <span className="ptAvatar ptAvatar--lg" aria-hidden="true">{child.initials}</span>
        <div>
          <p className="ptCardEyebrow">{child.stage || "Student"}</p>
          <h3>{child.name}</h3>
          <p className="ptChildClass">{child.className || "Not placed in a class"}{child.classTeacher ? ` · Form teacher: ${child.classTeacher}` : ""}</p>
        </div>
        <PortalBadge tone={feeTone}>{feeTone === "success" ? "Fees paid" : feeTone === "neutral" ? "No invoice" : child.fees.status === "PARTIAL" ? "Part payment" : "Fees unpaid"}</PortalBadge>
      </div>
      <div className="ptChildMetrics">
        <div>
          <span>Attendance</span>
          <strong>{child.attendance.rate == null ? "—" : `${child.attendance.rate}%`}</strong>
          <ProgressBar value={child.attendance.rate ?? 0} tone="teal" label={`${child.name} attendance ${child.attendance.rate ?? 0} percent`} />
        </div>
        <div>
          <span>Average score{child.results.termName ? ` · ${child.results.termName}` : ""}</span>
          <strong>{child.results.average == null ? "—" : `${child.results.average}%`}</strong>
          <ProgressBar value={child.results.average ?? 0} tone="gold" label={`${child.name} average score ${child.results.average ?? 0} percent`} />
        </div>
      </div>
      {balance > 0 ? <p className="ptTaskDue">Outstanding fees: {formatNaira(balance)}</p> : null}
      <div className="ptChildCardFoot">
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={onProfile}>
          View profile
          <ArrowRight size={14} aria-hidden="true" />
        </button>
        <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={onResults}>
          View results
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function OverviewSection({ data, onNavigate, onSelectChild }) {
  const { parent, children, totals, currentTerm, announcements, events } = data;
  function openChildSection(childId, target) {
    onSelectChild(childId);
    onNavigate(target);
  }
  return (
    <div className="ptStack">
      <section className="ptWelcome">
        <div>
          <p className="ptWelcomeEyebrow">{currentTerm ? `${currentTerm.sessionName} · ${currentTerm.name}` : "Family overview"}</p>
          <h2>Welcome back, {parent.firstName}.</h2>
          <p>Here is a snapshot of your children&apos;s school life.</p>
        </div>
        <div className="ptWelcomeActions">
          <button type="button" className="ptBtn ptBtn--primary" onClick={() => onNavigate("fees")}>
            <Wallet size={16} aria-hidden="true" />
            View school fees
          </button>
          <button type="button" className="ptBtn ptBtn--light" onClick={() => onNavigate("results")}>
            <ChartColumn size={16} aria-hidden="true" />
            View results
          </button>
        </div>
      </section>

      <div className="ptStatsGrid">
        <StatCard label="My children" value={String(totals.children)} hint="Linked to your parent account" icon={Users} tone="navy" />
        <StatCard label="Average attendance" value={totals.averageAttendance == null ? "—" : `${totals.averageAttendance}%`} hint="Present and late ÷ recorded days" icon={CalendarCheck} tone="teal" />
        <StatCard label="Fees balance" value={formatNaira(totals.outstandingFees)} hint={`${formatNaira(totals.invoicedFees)} invoiced`} icon={Wallet} tone="gold" />
        <StatCard label="Assignments due" value={String(totals.assignmentsDue)} hint="Due soon or overdue" icon={ClipboardList} tone="blue" />
      </div>

      {children.length === 0 ? (
        <PortalCard>
          <EmptyState icon={Users} title="No children are linked to your account yet">
            Please contact the school office so the administrator can link your children to your parent account.
          </EmptyState>
        </PortalCard>
      ) : (
        <div className="ptGrid2">
          {children.map((child) => (
            <ChildOverviewCard
              key={child.id}
              child={child}
              onProfile={() => openChildSection(child.id, "children")}
              onResults={() => openChildSection(child.id, "results")}
            />
          ))}
        </div>
      )}

      <div className="ptGrid2 ptGrid2--wideLeft">
        <PortalCard
          title="Recent assignments"
          subtitle="Open tasks for your children"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("assignments")}>
              View all <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {data.upcomingAssignments.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Nothing due right now">
              New assignments from teachers will appear here.
            </EmptyState>
          ) : (
            <ul className="ptTaskList">
              {data.upcomingAssignments.map((item) => (
                <li key={`${item.studentId}-${item.id}`}>
                  <div>
                    <p className="ptTaskMeta">{item.studentName} · {item.subject}</p>
                    <h3>{item.title}</h3>
                    <p className="ptTaskDue">Due {formatDate(item.dueDate)} · {item.teacher}</p>
                  </div>
                  <PortalBadge tone={badgeTone(item.status)}>{item.status}</PortalBadge>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <PortalCard
          title="Latest announcements"
          subtitle="From the school"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("announcements")}>
              View all <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {announcements.length === 0 ? (
            <EmptyState icon={Megaphone} title="No announcements yet">
              School notices will appear here.
            </EmptyState>
          ) : (
            <AnnouncementList items={announcements} compact />
          )}
        </PortalCard>
      </div>

      <PortalCard
        title="Coming up"
        subtitle="School events and calendar dates"
        action={
          <button type="button" className="ptLinkBtn" onClick={() => onNavigate("calendar")}>
            Full calendar <ArrowRight size={14} aria-hidden="true" />
          </button>
        }
      >
        {events.length === 0 ? (
          <EmptyState icon={Calendar} title="No upcoming events">
            The school calendar is clear for now.
          </EmptyState>
        ) : (
          <CalendarList entries={calendarEntries(events)} />
        )}
      </PortalCard>
    </div>
  );
}

function ChildProfileDialog({ childId, onClose }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/parent/children/${childId}`, { signal }), [childId]);
  const child = data?.child;
  return (
    <Modal
      title={child ? child.name : "Student profile"}
      subtitle={child ? `${child.admissionNumber} · ${child.className || "No class"}` : "Loading…"}
      onClose={onClose}
      footer={<button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>}
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {child ? (
            <div className="ptStack">
              <div className="ptProfileHead">
                <span className="ptAvatar ptAvatar--lg" aria-hidden="true">{child.initials}</span>
                <div>
                  <p className="ptCardEyebrow">{child.stage || "Student"} · {child.className || "No class"}</p>
                  <h3>{child.name}</h3>
                  <p className="ptChildClass">Form teacher: {child.classTeacher || "Not assigned"}</p>
                </div>
                <PortalBadge tone={badgeTone(child.status)}>{label(child.status)}</PortalBadge>
              </div>
              <dl className="ptDetailList ptDetailList--three">
                <div><dt>Admission number</dt><dd>{child.admissionNumber}</dd></div>
                <div><dt>Class</dt><dd>{child.className || "—"}</dd></div>
                <div><dt>Stage</dt><dd>{child.stage || "—"}</dd></div>
                <div><dt>Gender</dt><dd>{label(child.gender)}</dd></div>
                <div><dt>Date of birth</dt><dd>{formatDate(child.dateOfBirth)}</dd></div>
                <div><dt>Academic session</dt><dd>{child.sessionName || "—"}</dd></div>
                <div><dt>Attendance</dt><dd>{child.attendance.rate == null ? "No records yet" : `${child.attendance.rate}%`}</dd></div>
                <div><dt>Average score</dt><dd>{child.results.average == null ? "Not published" : `${child.results.average}%`}</dd></div>
                <div><dt>Relationship</dt><dd>{child.relationship}</dd></div>
              </dl>
              {data.guardians.length > 0 ? (
                <div>
                  <h3 className="ptSubHeading">Parents and guardians</h3>
                  <div className="ptTableWrap">
                    <table className="ptTable">
                      <thead>
                        <tr><th scope="col">Name</th><th scope="col">Relationship</th><th scope="col">Phone</th><th scope="col">Email</th></tr>
                      </thead>
                      <tbody>
                        {data.guardians.map((guardian) => (
                          <tr key={guardian.id}>
                            <td><strong>{guardian.name}</strong>{guardian.isPrimary ? " · Primary" : ""}</td>
                            <td>{guardian.relationship}</td>
                            <td>{guardian.phone || "—"}</td>
                            <td>{guardian.email || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
    </Modal>
  );
}

function ChildrenSection({ children, onNavigate, onSelectChild }) {
  const [profileId, setProfileId] = useState(null);
  return (
    <div className="ptStack">
      <div className="ptGrid2">
        {children.map((child) => (
          <PortalCard key={child.id} className="ptChildDetailCard">
            <div className="ptChildCardHead">
              <span className="ptAvatar ptAvatar--xl" aria-hidden="true">{child.initials}</span>
              <div>
                <p className="ptCardEyebrow">{child.stage || "Student"}</p>
                <h3>{child.name}</h3>
                <p className="ptChildClass">{child.className || "Not placed in a class"}</p>
              </div>
              <PortalBadge tone={badgeTone(child.status)}>{label(child.status)}</PortalBadge>
            </div>
            <dl className="ptDetailList">
              <div><dt>Admission number</dt><dd>{child.admissionNumber}</dd></div>
              <div><dt>Class</dt><dd>{child.className || "—"}</dd></div>
              <div><dt>Form teacher</dt><dd>{child.classTeacher || "Not assigned"}</dd></div>
              <div><dt>Attendance</dt><dd>{child.attendance.rate == null ? "—" : `${child.attendance.rate}%`}</dd></div>
              <div><dt>Average score</dt><dd>{child.results.average == null ? "Not published" : `${child.results.average}%`}</dd></div>
              <div><dt>Fees</dt><dd>{child.fees.status === "NO_INVOICE" ? "No invoice" : `${formatNaira(child.fees.outstanding)} outstanding`}</dd></div>
            </dl>
            <div className="ptChildCardFoot">
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setProfileId(child.id)}>
                Open profile
              </button>
              <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => { onSelectChild(child.id); onNavigate("fees"); }}>
                View fees
              </button>
            </div>
          </PortalCard>
        ))}
      </div>
      {profileId ? <ChildProfileDialog childId={profileId} onClose={() => setProfileId(null)} /> : null}
    </div>
  );
}

function AttendanceSection({ children, childId, onSelectChild }) {
  const [month, setMonth] = useState(currentMonthInput());
  const { data, loading, error, reload } = useAsync(
    (signal) => api.get(`/parent/children/${childId}/attendance?month=${month}`, { signal }),
    [childId, month],
  );
  return (
    <div className="ptStack">
      <ChildTabs children={children} selectedId={childId} onChange={onSelectChild} />
      <PortalCard
        title="Attendance record"
        subtitle="Daily register and monthly summary"
        action={
          <div className="ptFilterField">
            <label htmlFor="parent-attendance-month" className="sr-only">Month</label>
            <input id="parent-attendance-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </div>
        }
      >
        {loading ? <LoadingState /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
        {data ? (
          data.total.total === 0 ? (
            <EmptyState icon={CalendarCheck} title="No attendance recorded yet">
              Daily attendance will appear here as soon as it is recorded by the class teacher.
            </EmptyState>
          ) : (
            <div className="ptStack">
              <div className="ptDonutRow">
                <DonutChart value={data.total.rate ?? 0} label={`${data.student.name} attendance`} sublabel="attendance" tone="teal" />
                <div className="ptDonutLegend">
                  <p><strong>{data.total.present}</strong> days present</p>
                  <p><strong>{data.total.late}</strong> late arrivals</p>
                  <p><strong>{data.total.absent}</strong> days absent</p>
                  <p><strong>{data.total.excused}</strong> excused absences</p>
                  <p className="ptLegendNote">Attendance rate = (present + late) ÷ recorded school days.</p>
                </div>
              </div>
            </div>
          )
        ) : null}
      </PortalCard>

      {data && data.total.total > 0 ? (
        <>
          <PortalCard title={`Daily records · ${month}`} subtitle={data.student.name} flush>
            {data.records.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No records for this month">
                Choose another month to see earlier attendance, or this month&apos;s records will appear after the register is taken.
              </EmptyState>
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead>
                    <tr><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Teacher note</th></tr>
                  </thead>
                  <tbody>
                    {data.records.map((record) => (
                      <tr key={record.id}>
                        <td>{formatDate(record.date)}</td>
                        <td><PortalBadge tone={badgeTone(record.status)}>{label(record.status)}</PortalBadge></td>
                        <td>{record.note || <span className="ptMuted">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PortalCard>

          <PortalCard title="Monthly summaries" subtitle="Attendance by month" flush>
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr><th scope="col">Month</th><th scope="col">Present</th><th scope="col">Late</th><th scope="col">Absent</th><th scope="col">Excused</th><th scope="col">Rate</th></tr>
                </thead>
                <tbody>
                  {data.months.map((entry) => (
                    <tr key={entry.month}>
                      <td><strong>{entry.label}</strong></td>
                      <td>{entry.present}</td>
                      <td>{entry.late}</td>
                      <td>{entry.absent}</td>
                      <td>{entry.excused}</td>
                      <td style={{ minWidth: 160 }}>
                        <div className="ptInlineProgress">
                          <ProgressBar value={entry.rate ?? 0} tone={(entry.rate ?? 0) >= 95 ? "teal" : "gold"} label={`${entry.label} attendance ${entry.rate ?? 0} percent`} />
                          <span>{entry.rate == null ? "—" : `${entry.rate}%`}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PortalCard>
        </>
      ) : null}
    </div>
  );
}

function ResultsSection({ children, childId, onSelectChild }) {
  const [termId, setTermId] = useState("");
  const { data, loading, error, reload } = useAsync(
    (signal) => api.get(`/parent/children/${childId}/results${termId ? `?termId=${termId}` : ""}`, { signal }),
    [childId, termId],
  );
  const selectedTerm = data?.term?.id ?? "";
  return (
    <div className="ptStack">
      <ChildTabs children={children} selectedId={childId} onChange={(id) => { setTermId(""); onSelectChild(id); }} />
      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        data.terms.length === 0 ? (
          <PortalCard>
            <EmptyState icon={ChartColumn} title="No published results yet">
              Results appear here after teachers enter them and the school approves and publishes them.
            </EmptyState>
          </PortalCard>
        ) : (
          <>
            <PortalCard
              title="Published results"
              subtitle={`${data.student.name}${data.className ? ` · ${data.className}` : ""}`}
              action={
                <div className="ptInlineActions">
                  <div className="ptFilterField">
                    <label htmlFor="parent-results-term" className="sr-only">Term</label>
                    <select id="parent-results-term" value={selectedTerm} onChange={(event) => setTermId(event.target.value)}>
                      {data.terms.map((term) => (
                        <option key={term.id} value={term.id}>{term.sessionName} · {term.name}</option>
                      ))}
                    </select>
                  </div>
                  <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => window.print()}>
                    <Printer size={14} aria-hidden="true" />
                    Print report card
                  </button>
                </div>
              }
              flush
            >
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead>
                    <tr>
                      <th scope="col">Subject</th>
                      <th scope="col" className="ptNum">CA</th>
                      <th scope="col" className="ptNum">Exam</th>
                      <th scope="col" className="ptNum">Total</th>
                      <th scope="col">Grade</th>
                      <th scope="col">Teacher remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.results.map((result) => (
                      <tr key={result.id}>
                        <td><strong>{result.subject}</strong><span className="ptCellStack"><span>{result.subjectCode}</span></span></td>
                        <td className="ptNum">{result.caScore ?? "—"} <span className="ptThin">/ {result.caMax}</span></td>
                        <td className="ptNum">{result.examScore ?? "—"} <span className="ptThin">/ {result.examMax}</span></td>
                        <td className="ptNum"><strong>{result.total ?? "—"}</strong></td>
                        <td><PortalBadge tone={result.grade === "A" ? "success" : result.grade === "F" ? "danger" : "info"}>{result.grade || "—"}</PortalBadge></td>
                        <td>{result.teacherRemark || result.remark || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={3}>Overall average</th>
                      <td className="ptNum">{data.average == null ? "—" : `${data.average}%`}</td>
                      <td colSpan={2}>{data.subjectCount} subject{data.subjectCount === 1 ? "" : "s"} · Best grade {data.bestGrade || "—"}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </PortalCard>

            <PortalCard title="Termly report card" subtitle="Printable summary for your records">
              <div className="ptPrintArea ptReportSheet">
                <div className="ptReportHead">
                  <div>
                    <h3>{schoolConfig.name}</h3>
                    <p>{schoolConfig.address}</p>
                    <p>{schoolConfig.motto}</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p><strong>Termly Report Card</strong></p>
                    <p>{data.term ? `${data.term.sessionName} · ${data.term.name}` : ""}</p>
                  </div>
                </div>
                <div className="ptReportMeta">
                  <div><span>Student: </span><strong>{data.student.name}</strong></div>
                  <div><span>Admission number: </span><strong>{data.student.admissionNumber}</strong></div>
                  <div><span>Class: </span><strong>{data.className || "—"}</strong></div>
                  <div><span>Overall average: </span><strong>{data.average == null ? "—" : `${data.average}%`}</strong></div>
                </div>
                <table className="ptTable" style={{ minWidth: 0 }}>
                  <thead>
                    <tr><th scope="col">Subject</th><th scope="col" className="ptNum">CA</th><th scope="col" className="ptNum">Exam</th><th scope="col" className="ptNum">Total</th><th scope="col">Grade</th><th scope="col">Remark</th></tr>
                  </thead>
                  <tbody>
                    {data.results.map((result) => (
                      <tr key={result.id}>
                        <td>{result.subject}</td>
                        <td className="ptNum">{result.caScore ?? "—"}</td>
                        <td className="ptNum">{result.examScore ?? "—"}</td>
                        <td className="ptNum">{result.total ?? "—"}</td>
                        <td>{result.grade || "—"}</td>
                        <td>{result.remark || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="ptReportFoot">
                  <span>Class teacher: ____________________</span>
                  <span>Principal: ____________________</span>
                  <span>Date: {formatDate(new Date())}</span>
                </div>
              </div>
            </PortalCard>
          </>
        )
      ) : null}
    </div>
  );
}

function FeesSection({ children, childId, onSelectChild }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/parent/children/${childId}/fees`, { signal }), [childId]);
  const [receipt, setReceipt] = useState(null);
  const [receiptError, setReceiptError] = useState("");
  const [receiptBusy, setReceiptBusy] = useState(false);

  async function openReceipt(receiptId) {
    setReceiptError("");
    setReceiptBusy(true);
    try {
      const response = await api.get(`/parent/receipts/${receiptId}`);
      setReceipt(response.receipt);
    } catch (err) {
      setReceiptError(errorMessage(err));
    } finally {
      setReceiptBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <ChildTabs children={children} selectedId={childId} onChange={onSelectChild} />
      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <div className="ptStatsGrid ptStatsGrid--three">
            <StatCard label="Total invoiced" value={formatNaira(data.summary.invoiced)} hint="All invoices for this child" icon={Wallet} tone="navy" />
            <StatCard label="Payments recorded" value={formatNaira(data.summary.paid)} hint="Confirmed payments" icon={Receipt} tone="teal" />
            <StatCard label="Outstanding balance" value={formatNaira(data.summary.outstanding)} hint={data.summary.outstanding === 0 ? "Fully settled" : "Payable at the school office"} icon={Info} tone={data.summary.outstanding === 0 ? "teal" : "gold"} />
          </div>

          {receiptError ? <ErrorState message={receiptError} /> : null}

          {data.invoices.length === 0 ? (
            <PortalCard>
              <EmptyState icon={Wallet} title="No fee invoice has been issued yet">
                When the school publishes fees for your child&apos;s class, the invoice and payment history will appear here.
              </EmptyState>
            </PortalCard>
          ) : (
            data.invoices.map((invoice) => (
              <PortalCard
                key={invoice.id}
                title={invoice.title}
                subtitle={`Invoice ${invoice.invoiceNumber}${invoice.dueDate ? ` · Due ${formatDate(invoice.dueDate)}` : ""}`}
                action={<PortalBadge tone={badgeTone(invoice.status)}>{label(invoice.status)}</PortalBadge>}
                flush
              >
                <div className="ptTableWrap">
                  <table className="ptTable">
                    <thead>
                      <tr><th scope="col">Fee item</th><th scope="col" className="ptNum">Amount</th></tr>
                    </thead>
                    <tbody>
                      {invoice.items.map((item) => (
                        <tr key={item.id}><td>{item.description}</td><td className="ptNum">{formatNaira(item.amount)}</td></tr>
                      ))}
                      <tr><td><strong>Total</strong></td><td className="ptNum"><strong>{formatNaira(invoice.totalAmount)}</strong></td></tr>
                      <tr><td>Payments recorded</td><td className="ptNum ptNum--credit">− {formatNaira(invoice.paidAmount)}</td></tr>
                    </tbody>
                    <tfoot>
                      <tr><th scope="row">Balance remaining</th><td className="ptNum">{formatNaira(invoice.balance)}</td></tr>
                    </tfoot>
                  </table>
                </div>

                <div className="ptTableWrap" style={{ borderTop: "1px solid #edf0f4" }}>
                  {invoice.payments.length === 0 ? (
                    <EmptyState icon={Receipt} title="No payments recorded for this invoice yet">
                      Payments recorded by the school office will appear here with their receipts.
                    </EmptyState>
                  ) : (
                    <table className="ptTable">
                      <thead>
                        <tr>
                          <th scope="col">Receipt</th>
                          <th scope="col">Date</th>
                          <th scope="col">Method</th>
                          <th scope="col" className="ptNum">Amount</th>
                          <th scope="col">Status</th>
                          <th scope="col"><span className="sr-only">Actions</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoice.payments.map((payment) => (
                          <tr key={payment.id}>
                            <td><span className="ptMono">{payment.receiptNumber || payment.paymentNumber}</span></td>
                            <td>{formatDate(payment.paidAt)}</td>
                            <td>{label(payment.method)}{payment.reference ? ` · ${payment.reference}` : ""}</td>
                            <td className="ptNum">{formatNaira(payment.amount)}</td>
                            <td><PortalBadge tone={badgeTone(payment.status)}>{label(payment.status)}</PortalBadge></td>
                            <td>
                              {payment.receiptId ? (
                                <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => openReceipt(payment.receiptId)} disabled={receiptBusy}>
                                  View receipt
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </PortalCard>
            ))
          )}
          <PortalCard title="How to pay school fees" subtitle="Payments are recorded by the school office">
            <p className="ptBodyText">
              Please pay fees through the school office or the school&apos;s approved bank account. Once the bursary records
              your payment, it appears here with a receipt that you can print. This portal does not take online payments.
            </p>
          </PortalCard>
        </>
      ) : null}
      {receipt ? <ReceiptDialog receipt={receipt} onClose={() => setReceipt(null)} /> : null}
    </div>
  );
}

function AssignmentsSection({ children, childId, onSelectChild }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/parent/children/${childId}/assignments`, { signal }), [childId]);
  return (
    <div className="ptStack">
      <ChildTabs children={children} selectedId={childId} onChange={onSelectChild} />
      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <PortalCard title="Assignments" subtitle={`${data.student.name}${data.student.className ? ` · ${data.student.className}` : ""}`}>
          {data.items.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No assignments yet">
              When teachers publish assignments for this class, they will appear here with their deadlines and status.
            </EmptyState>
          ) : (
            <ul className="ptAssignmentList">
              {data.items.map((assignment) => (
                <li key={assignment.id} className="ptAssignment">
                  <div className="ptAssignmentMain">
                    <div className="ptAssignmentMeta">
                      <span className="ptSubjectChip">{assignment.subject}</span>
                      <span className="ptAssignmentDue">Due {formatDate(assignment.dueDate)} · {assignment.teacher}</span>
                    </div>
                    <h3>{assignment.title}</h3>
                    {assignment.description ? <p className="ptBodyText">{assignment.description}</p> : null}
                    {assignment.feedback ? <p className="ptTaskDue">Teacher feedback: {assignment.feedback}</p> : null}
                  </div>
                  <div className="ptAssignmentSide">
                    {assignment.score != null ? <span className="ptScore">{assignment.score} / {assignment.maxScore}</span> : null}
                    <PortalBadge tone={badgeTone(assignment.status)}>{assignment.status}</PortalBadge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>
      ) : null}
    </div>
  );
}

function AnnouncementsSection() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/parent/announcements?page=${page}`, { signal }), [page]);
  return (
    <PortalCard title="Announcements" subtitle="Notices for parents and guardians" flush>
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <div style={{ padding: data.items.length ? "18px 22px" : 0 }}>
            {data.items.length === 0 ? (
              <EmptyState icon={Megaphone} title="No announcements yet">
                School notices will appear here.
              </EmptyState>
            ) : (
              <AnnouncementList items={data.items} />
            )}
          </div>
          <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} total={data.pagination.total} pageSize={data.pagination.pageSize} onChange={setPage} />
        </>
      ) : null}
    </PortalCard>
  );
}

function CalendarSection() {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/parent/events", { signal }), []);
  return (
    <div className="ptStack">
      {loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <PortalCard title="Upcoming events" subtitle="Key dates for families">
            {data.upcoming.length === 0 ? (
              <EmptyState icon={Calendar} title="No upcoming events">
                New events will appear here when the school adds them to the calendar.
              </EmptyState>
            ) : (
              <CalendarList entries={calendarEntries(data.upcoming)} />
            )}
          </PortalCard>
          <PortalCard title="Full calendar" subtitle="All published dates in date order">
            {data.items.length === 0 ? (
              <EmptyState icon={Calendar} title="The calendar is empty" />
            ) : (
              <CalendarList entries={calendarEntries(data.items)} />
            )}
          </PortalCard>
        </>
      ) : null}
    </div>
  );
}

export default function ParentDashboard() {
  const [section, setSection] = useState("overview");
  const [childId, setChildId] = useState(null);
  const { data: overview, loading, error, reload } = useAsync((signal) => api.get("/parent/overview", { signal }), []);

  const children = overview?.children ?? [];
  useEffect(() => {
    if (children.length > 0 && !children.some((child) => child.id === childId)) {
      setChildId(children[0].id);
    }
  }, [children, childId]);

  const activeNav = navItems.map((item) => {
    if (item.id === "fees" && overview?.totals?.outstandingFees > 0) return { ...item, badge: "Due" };
    if (item.id === "assignments" && overview?.totals?.assignmentsDue > 0) return { ...item, badge: String(overview.totals.assignmentsDue) };
    return item;
  });

  function renderSection() {
    if (loading) return <PortalCard><LoadingState label="Loading your family overview…" /></PortalCard>;
    if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
    if (!overview) return null;
    if (children.length === 0 && section !== "overview" && section !== "announcements" && section !== "calendar") {
      return (
        <PortalCard>
          <EmptyState icon={Users} title="No children are linked to your account yet">
            Contact the school office to link your children to your parent account.
          </EmptyState>
        </PortalCard>
      );
    }
    const child = children.find((entry) => entry.id === childId) ?? children[0];
    switch (section) {
      case "children":
        return <ChildrenSection children={children} onNavigate={setSection} onSelectChild={setChildId} />;
      case "attendance":
        return <AttendanceSection children={children} childId={child.id} onSelectChild={setChildId} />;
      case "results":
        return <ResultsSection children={children} childId={child.id} onSelectChild={setChildId} />;
      case "fees":
        return <FeesSection children={children} childId={child.id} onSelectChild={setChildId} />;
      case "assignments":
        return <AssignmentsSection children={children} childId={child.id} onSelectChild={setChildId} />;
      case "announcements":
        return <AnnouncementsSection />;
      case "calendar":
        return <CalendarSection />;
      case "overview":
      default:
        return <OverviewSection data={overview} onNavigate={setSection} onSelectChild={setChildId} />;
    }
  }

  const activeLabel = navItems.find((item) => item.id === section)?.label ?? "Overview";
  const term = overview?.currentTerm;

  return (
    <PortalShell kind="parent" portalLabel="Parent Portal" navItems={activeNav} active={section} onNavigate={setSection} loginHref="/portal/login">
      <div className="ptPageIntro">
        <div>
          <p className="ptPageIntroEyebrow">Parent Portal{term ? ` · ${term.sessionName} · ${term.name}` : ""}</p>
          <h1>{activeLabel}</h1>
        </div>
        <span className="ptDataFlag">{children.length} {children.length === 1 ? "child" : "children"} linked to your account</span>
      </div>
      {renderSection()}
    </PortalShell>
  );
}
