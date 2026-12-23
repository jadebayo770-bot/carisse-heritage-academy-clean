import { useState } from "react";
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarRange,
  ChartColumn,
  Clock,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Megaphone,
  Receipt,
  School,
  Settings,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import PortalShell from "./PortalShell";
import AdminOverview from "./admin/AdminOverview";
import StudentsSection from "./admin/StudentsSection";
import TeachersSection from "./admin/TeachersSection";
import ParentsSection from "./admin/ParentsSection";
import ClassesSection from "./admin/ClassesSection";
import AcademicsSection from "./admin/AcademicsSection";
import ResultsReviewSection from "./admin/ResultsReviewSection";
import AttendanceSection from "./admin/AttendanceSection";
import FeeManagementSection from "./admin/FeeManagementSection";
import PaymentsSection from "./admin/PaymentsSection";
import { AnnouncementsSection, CalendarSection, InboxSection } from "./admin/CommunicationSection";
import TimetableSection from "./admin/TimetableSection";
import SystemSection from "./admin/SystemSection";
import ImportSection from "./admin/ImportSection";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "students", label: "Students", icon: GraduationCap },
  { id: "teachers", label: "Teachers", icon: BookOpen },
  { id: "parents", label: "Parents", icon: Users },
  { id: "classes", label: "Classes", icon: School },
  { id: "academics", label: "Academics", icon: CalendarRange },
  { id: "results", label: "Results Review", icon: ChartColumn },
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "fees", label: "Fee Management", icon: Wallet },
  { id: "payments", label: "Payments", icon: Receipt },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "calendar", label: "Calendar & Events", icon: Calendar },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "timetable", label: "Timetable", icon: Clock },
  { id: "system", label: "System", icon: Settings },
  { id: "import", label: "Import Data", icon: Upload },
];

export default function AdminDashboard() {
  const [section, setSection] = useState("overview");
  const { data: meta } = useAsync((signal) => api.get("/admin/overview", { signal }), []);

  const items = navItems.map((item) => {
    if (item.id === "results" && meta?.pendingResultAssessments > 0) return { ...item, badge: String(meta.pendingResultAssessments) };
    return item;
  });
  const activeLabel = navItems.find((item) => item.id === section)?.label ?? "Overview";
  const term = meta?.currentTerm;
  const session = meta?.currentSession;

  function renderSection() {
    switch (section) {
      case "students":
        return <StudentsSection />;
      case "teachers":
        return <TeachersSection />;
      case "parents":
        return <ParentsSection />;
      case "classes":
        return <ClassesSection />;
      case "academics":
        return <AcademicsSection />;
      case "results":
        return <ResultsReviewSection />;
      case "attendance":
        return <AttendanceSection />;
      case "fees":
        return <FeeManagementSection />;
      case "payments":
        return <PaymentsSection />;
      case "announcements":
        return <AnnouncementsSection />;
      case "calendar":
        return <CalendarSection />;
      case "inbox":
        return <InboxSection />;
      case "timetable":
        return <TimetableSection />;
      case "system":
        return <SystemSection />;
      case "import":
        return <ImportSection />;
      case "overview":
      default:
        return <AdminOverview onNavigate={setSection} />;
    }
  }

  return (
    <PortalShell kind="admin" portalLabel="Administration Portal" navItems={items} active={section} onNavigate={setSection} loginHref="/admin/login">
      <div className="ptPageIntro">
        <div>
          <p className="ptPageIntroEyebrow">
            Administration Portal{session ? ` · ${session.name}${term ? ` · ${term.name}` : ""}` : " · No current session set"}
          </p>
          <h1>{activeLabel}</h1>
        </div>
        <span className="ptDataFlag">All figures from live school records</span>
      </div>
      {renderSection()}
    </PortalShell>
  );
}
