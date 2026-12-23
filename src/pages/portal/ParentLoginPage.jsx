import PortalLogin from "@/components/portals/PortalLogin";
import Seo from "@/components/ui/Seo";

export default function ParentLoginPage() {
  return (
    <>
      <Seo
        title="Parent Portal"
        description="Sign in to the Carisse Heritage Academy Parent Portal to follow your child's attendance, published results, fees, receipts, assignments and school notices."
      />
      <PortalLogin
        kind="parent"
        portalName="Parent Portal"
        eyebrow="Parent Portal"
        headline="Your child's school life,"
        accent="in one place."
        description="Follow progress, stay close to the classroom and keep up with school life. The Parent Portal gives you a secure view of your own children's attendance, results, fees, assignments and school notices."
        features={[
          "View your children's profiles and class details",
          "Follow attendance, assignments and published results",
          "Review school fees, payments and download receipts",
          "Receive announcements and calendar reminders",
        ]}
        image="/images/welcome-learning.jpg"
        identifierLabel="Email address"
        showDirectory
      />
    </>
  );
}
