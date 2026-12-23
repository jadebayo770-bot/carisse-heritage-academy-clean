import PortalLogin from "@/components/portals/PortalLogin";
import Seo from "@/components/ui/Seo";

export default function TeacherLoginPage() {
  return (
    <>
      <Seo
        title="Teacher Portal"
        description="Sign in to the Carisse Heritage Academy Teacher Portal to view your timetable and classes, take attendance, enter results for approval and manage assignments."
      />
      <PortalLogin
        kind="teacher"
        portalName="Teacher Portal"
        eyebrow="Teacher Portal"
        headline="Focused on teaching,"
        accent="not paperwork."
        description="A calm, professional workspace built around the rhythm of the school day: your timetable, your classes and the progress of every student you teach."
        features={[
          "See your timetable and assigned classes at a glance",
          "Take daily attendance and review student lists",
          "Enter results as drafts and submit them for approval",
          "Create assignments and read staff announcements",
        ]}
        image="/images/life-classroom.jpg"
        identifierLabel="Email address"
      />
    </>
  );
}
