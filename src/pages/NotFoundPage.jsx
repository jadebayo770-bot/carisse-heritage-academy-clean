import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import Logo from "@/components/site/Logo";
export default function NotFound() {
    return (<main className="notFoundPage">
      <Seo title="Page not found" description="The page you requested could not be found."/>
      <div className="notFoundInner">
        <Logo />
        <p className="notFoundCode">404</p>
        <h1>This page could not be found.</h1>
        <p className="notFoundText">
          The page may have moved, or the link may be incomplete. Use the buttons below to return to
          the school website.
        </p>
        <div className="notFoundActions">
          <Link href="/" className="btn btn--gold">
            <ArrowLeft size={16} aria-hidden="true"/>
            Back to Home
          </Link>
          <Link href="/contact" className="btn btn--outline">
            Contact the School
            <ArrowRight size={16} aria-hidden="true"/>
          </Link>
        </div>
        <p className="notFoundHelp">
          <Compass size={15} aria-hidden="true"/>
          Looking for a portal?{" "}
          <Link href="/portal/login">Parent</Link>, <Link href="/teacher/login">Teacher</Link> or{" "}
          <Link href="/admin/login">Administration</Link>.
        </p>
      </div>
    </main>);
}
