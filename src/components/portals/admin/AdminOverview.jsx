import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ChartColumn,
  ClipboardList,
  Megaphone,
  Receipt,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { BarChart, DonutChart, PortalBadge, PortalCard, ProgressBar, StatCard } from "../PortalUI";
import { EmptyState, ErrorState, LoadingState } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { formatDateTime, formatNaira, label } from "@/lib/format";

function compactNaira(value) {
  const number = Number(value ?? 0);
  if (number >= 1000000) return `₦${(number / 1000000).toFixed(number >= 10000000 ? 0 : 1)}m`;
  if (number >= 1000) return `₦${Math.round(number / 1000)}k`;
  return `₦${Math.round(number)}`;
}

function FeeTrend({ data }) {
  const max = Math.max(...data.map((item) => item.value), 1);
  return (
    <div className="ptBarChart" role="img" aria-label={`Fee collection by month: ${data.map((item) => `${item.month} ${formatNaira(item.value)}`).join(", ")}`}>
      {data.map((item) => (
        <div key={item.month} className="ptBarCol">
          <span className="ptBarValue">{compactNaira(item.value)}</span>
          <div className="ptBarTrack">
            <span className="ptBarFill" style={{ height: `${Math.max((item.value / max) * 100, 3)}%` }} />
          </div>
          <span className="ptBarLabel">{item.month}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminOverview({ onNavigate }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/overview", { signal }), []);
  if (loading) return <PortalCard><LoadingState label="Loading school overview…" /></PortalCard>;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const { counts, attendance, finance, currentTerm, currentSession, gradingSystem } = data;

  return (
    <div className="ptStack">
      <section className="ptWelcome">
        <div>
          <p className="ptWelcomeEyebrow">
            {currentSession ? `${currentSession.name}${currentTerm ? ` · ${currentTerm.name}` : ""}` : "No current academic session"}
          </p>
          <h2>School overview</h2>
          <p>
            {currentTerm
              ? "Live figures from the school database for the current term."
              : "Set a current academic session and term in Academics to enable enrolment, fees and results."}
          </p>
        </div>
        <div className="ptWelcomeActions">
          <button type="button" className="ptBtn ptBtn--primary" onClick={() => onNavigate("students")}>
            <UserPlus size={16} aria-hidden="true" />
            Register student
          </button>
          <button type="button" className="ptBtn ptBtn--light" onClick={() => onNavigate("results")}>
            <ChartColumn size={16} aria-hidden="true" />
            Review results
          </button>
        </div>
      </section>

      <div className="ptStatsGrid">
        <StatCard label="Active students" value={String(counts.students)} hint="Enrolled and active" icon={Users} tone="navy" />
        <StatCard label="Teachers" value={String(counts.teachers)} hint="Active teaching staff" icon={BookOpen} tone="teal" />
        <StatCard label="Parents & guardians" value={String(counts.parents)} hint="Registered family accounts" icon={Users} tone="blue" />
        <StatCard label="Active classes" value={String(counts.classes)} hint={currentSession ? `For ${currentSession.name}` : "No current session"} icon={CalendarCheck} tone="gold" />
      </div>

      {data.pendingResultAssessments > 0 ? (
        <div className="ptNotice ptNotice--warning" role="status">
          <ClipboardList size={16} aria-hidden="true" />
          <div>
            <strong>{data.pendingResultAssessments} results sheet{data.pendingResultAssessments === 1 ? "" : "s"} awaiting review.</strong>{" "}
            Approve and publish them so parents can see the results.{" "}
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("results")}>
              Open results review <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="ptGrid2">
        <PortalCard
          title="Attendance today"
          subtitle={attendance.today.date ? `Registers recorded for ${attendance.today.date}` : "No registers recorded today"}
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("attendance")}>
              Attendance reports <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {attendance.today.total === 0 ? (
            <EmptyState icon={CalendarCheck} title="No attendance recorded today yet">
              Class teachers record daily attendance from the Teacher Portal. Last 30 days: {attendance.last30Days.total} records
              {attendance.last30Days.rate == null ? "" : ` · ${attendance.last30Days.rate}% attendance rate`}.
            </EmptyState>
          ) : (
            <div className="ptDonutRow">
              <DonutChart value={attendance.today.rate ?? 0} label="Attendance rate today" sublabel="present + late" tone="teal" />
              <div className="ptDonutLegend">
                <p><strong>{attendance.today.present}</strong> present</p>
                <p><strong>{attendance.today.late}</strong> late</p>
                <p><strong>{attendance.today.absent}</strong> absent</p>
                <p><strong>{attendance.today.excused}</strong> excused</p>
                <p className="ptLegendNote">Last 30 days: {attendance.last30Days.rate == null ? "no data" : `${attendance.last30Days.rate}%`} across {attendance.last30Days.total} records.</p>
              </div>
            </div>
          )}
        </PortalCard>

        <PortalCard
          title="Fee collection"
          subtitle="All invoices and confirmed payments"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("fees")}>
              Fee management <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          <div className="ptStack">
            <div className="ptInlineProgress">
              <ProgressBar value={finance.collectionRate} tone={finance.collectionRate >= 75 ? "teal" : "gold"} label={`Collection rate ${finance.collectionRate} percent`} />
              <span><strong>{finance.collectionRate}%</strong> collected</span>
            </div>
            <dl className="ptDetailList ptDetailList--three">
              <div><dt>Invoiced</dt><dd>{formatNaira(finance.invoiced)}</dd></div>
              <div><dt>Collected</dt><dd>{formatNaira(finance.collected)}</dd></div>
              <div><dt>Outstanding</dt><dd>{formatNaira(finance.outstanding)}</dd></div>
            </dl>
            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onNavigate("payments")}>
              <Receipt size={14} aria-hidden="true" />
              View payments & receipts
            </button>
          </div>
        </PortalCard>
      </div>

      <div className="ptGrid2">
        <PortalCard title="Enrolment by stage" subtitle="Active enrolments this session">
          {data.enrolmentByStage.length === 0 ? (
            <EmptyState icon={Users} title="No enrolments in the current session yet">
              Place students in classes from Students or Classes management.
            </EmptyState>
          ) : (
            <BarChart data={data.enrolmentByStage} title="Enrolment by stage" unit=" students" />
          )}
        </PortalCard>
        <PortalCard title="Fee collection trend" subtitle="Confirmed payments over the last six months">
          {data.feeCollectionTrend.every((item) => item.value === 0) ? (
            <EmptyState icon={Wallet} title="No payments recorded in the last six months">
              Recorded payments will appear here month by month.
            </EmptyState>
          ) : (
            <FeeTrend data={data.feeCollectionTrend} />
          )}
        </PortalCard>
      </div>

      <div className="ptGrid2 ptGrid2--wideLeft">
        <PortalCard
          title="Classes at a glance"
          subtitle={currentSession ? `Active enrolments for ${currentSession.name}` : "No current session configured"}
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("classes")}>
              Manage classes <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
          flush
        >
          {data.classes.length === 0 ? (
            <EmptyState icon={BookOpen} title="No active classes yet">
              Create classes in Classes management to start enrolling students.
            </EmptyState>
          ) : (
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead>
                  <tr>
                    <th scope="col">Class</th>
                    <th scope="col">Class teacher</th>
                    <th scope="col">Students</th>
                    <th scope="col">Capacity</th>
                  </tr>
                </thead>
                <tbody>
                  {data.classes.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong><span className="ptCellStack"><span>{item.stage}</span></span></td>
                      <td>{item.classTeacher || <span className="ptMuted">Not assigned</span>}</td>
                      <td>{item.students}</td>
                      <td style={{ minWidth: 140 }}>
                        <div className="ptInlineProgress">
                          <ProgressBar value={item.capacity ? (item.students / item.capacity) * 100 : 0} tone={item.capacity && item.students > item.capacity ? "gold" : "teal"} label={`${item.name} ${item.students} of ${item.capacity} places filled`} />
                          <span>{item.students}/{item.capacity}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PortalCard>

        <PortalCard
          title="Recent activity"
          subtitle="Latest administrative actions"
          action={
            <button type="button" className="ptLinkBtn" onClick={() => onNavigate("system")}>
              Audit log <ArrowRight size={14} aria-hidden="true" />
            </button>
          }
        >
          {data.recentActivity.length === 0 ? (
            <EmptyState icon={Activity} title="No activity recorded yet" />
          ) : (
            <ul className="ptActivityList">
              {data.recentActivity.map((log) => (
                <li key={log.id}>
                  <span className="ptActivityDot" aria-hidden="true" />
                  <div>
                    <p>{log.summary}</p>
                    <span>{log.actor} · {formatDateTime(log.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>
      </div>

      <PortalCard title="Academic set-up" subtitle="What the portal is currently using">
        <dl className="ptDetailList ptDetailList--three">
          <div><dt>Current session</dt><dd>{currentSession ? currentSession.name : "Not set"}</dd></div>
          <div><dt>Current term</dt><dd>{currentTerm ? `${currentTerm.name} (${currentTerm.sessionName})` : "Not set"}</dd></div>
          <div><dt>Active grading system</dt><dd>{gradingSystem ? `${gradingSystem.name} · CA ${gradingSystem.caMax} + Exam ${gradingSystem.examMax}` : "Not configured"}</dd></div>
        </dl>
        <div className="ptInlineActions" style={{ marginTop: 14 }}>
          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onNavigate("academics")}>Academic set-up</button>
          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onNavigate("announcements")}><Megaphone size={14} aria-hidden="true" /> Announcements</button>
          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onNavigate("timetable")}>Timetable</button>
          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onNavigate("import")}>Import records</button>
        </div>
      </PortalCard>
    </div>
  );
}
