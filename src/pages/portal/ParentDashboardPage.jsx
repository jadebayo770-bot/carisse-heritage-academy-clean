import ParentDashboard from "@/components/portals/ParentDashboard";
import Seo from "@/components/ui/Seo";

export default function ParentDashboardPage() {
  return (
    <>
      <Seo
        title="Parent Dashboard"
        description="Parent dashboard for Carisse Heritage Academy: view your children's attendance, published results, school fees, receipts, assignments and school notices."
      />
      <ParentDashboard />
    </>
  );
}
