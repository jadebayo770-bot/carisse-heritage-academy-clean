import TeacherDashboard from "@/components/portals/TeacherDashboard";
import Seo from "@/components/ui/Seo";

export default function TeacherDashboardPage() {
  return (
    <>
      <Seo
        title="Teacher Workspace"
        description="Teacher workspace for Carisse Heritage Academy: timetable, classes, attendance, results entry, assignments and school notices."
      />
      <TeacherDashboard />
    </>
  );
}
