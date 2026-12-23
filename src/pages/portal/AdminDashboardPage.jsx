import AdminDashboard from "@/components/portals/AdminDashboard";
import Seo from "@/components/ui/Seo";

export default function AdminDashboardPage() {
  return (
    <>
      <Seo
        title="Administration Dashboard"
        description="Administration dashboard for Carisse Heritage Academy: enrolment, staffing, classes, fees, results, attendance and system management."
      />
      <AdminDashboard />
    </>
  );
}
