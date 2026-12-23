import { Outlet } from "react-router-dom";
import Header from "@/components/site/Header";
import Footer from "@/components/site/Footer";
import ScrollManager from "@/components/ui/ScrollManager";
import { school } from "@/data/site";

const structuredData = {
  "@context": "https://schema.org",
  "@type": ["School", "EducationalOrganization"],
  name: school.name,
  description:
    "Carisse Heritage Academy is a learning community in Gwagwalada, Abuja, providing educational opportunities from Creche and Early Years through Primary and Secondary education.",
  slogan: school.motto,
  address: {
    "@type": "PostalAddress",
    streetAddress:
      "No. 9 Dr. Bello Adams Way, opposite former Doma Filling Station, Phase 1",
    addressLocality: "Gwagwalada",
    addressRegion: "FCT",
    addressCountry: "NG",
  },
  telephone: ["+2348037030382", "+2348066766161"],
  email: "support@carisseheritageacad.com",
  areaServed: "Abuja, Nigeria",
};

export default function SiteLayout() {
  return (
    <>
      <ScrollManager />

      <a href="#main-content" className="skipLink">
        Skip to main content
      </a>

      <Header />

      <main id="main-content">
        <Outlet />
      </main>

      <Footer />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData),
        }}
      />
    </>
  );
}