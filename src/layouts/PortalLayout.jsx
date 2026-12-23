import { Outlet } from "react-router-dom";
import ScrollManager from "@/components/ui/ScrollManager";

export default function PortalLayout() {
  return (
    <>
      <ScrollManager />
      <Outlet />
    </>
  );
}
