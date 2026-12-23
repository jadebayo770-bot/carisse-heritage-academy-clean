import PortalLogin from "@/components/portals/PortalLogin";
import Seo from "@/components/ui/Seo";

export default function AdminLoginPage() {
  return (
    <>
      <Seo
        title="Administration Portal"
        description="Sign in to the Carisse Heritage Academy Administration Portal to manage students, staff, families, classes, fees, results, attendance and school communication."
      />
      <PortalLogin
        kind="admin"
        portalName="Administration Portal"
        eyebrow="Administration Portal"
        headline="A clear view of"
        accent="the whole school."
        description="Designed for school leaders and administrators who need reliable information at their fingertips: enrolment, staffing, fees, results and attendance in one considered workspace."
        features={[
          "Oversee students, teachers, parents and classes",
          "Manage fee schedules, payments, invoices and receipts",
          "Review, approve and publish academic results",
          "Coordinate timetable, announcements and accounts",
        ]}
        image="/images/campus-architecture.jpg"
        identifierLabel="Email address"
      />
    </>
  );
}
