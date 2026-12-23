import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import { ChevronRight } from "lucide-react";
export default function PageHero({ eyebrow, title, accent, description, image = "/images/campus-architecture.jpg", imageAlt = "Conceptual image of a modern school campus — placeholder photography.", current, parentLabel, parentHref, children, }) {
    return (<section className="pageHero">
      <div className="pageHeroMedia" aria-hidden="true">
        <Image src={image} alt={imageAlt} fill priority sizes="100vw" className="pageHeroImage"/>
      </div>
      <div className="pageHeroOverlay" aria-hidden="true"/>
      <div className="container pageHeroContent">
        <nav aria-label="Breadcrumb" className="breadcrumb">
          <Link href="/">Home</Link>
          <ChevronRight size={13} aria-hidden="true"/>
          {parentLabel && parentHref ? (<>
              <Link href={parentHref}>{parentLabel}</Link>
              <ChevronRight size={13} aria-hidden="true"/>
            </>) : null}
          <span aria-current="page">{current}</span>
        </nav>
        <p className="eyebrow eyebrow--light">{eyebrow}</p>
        <h1 className="pageHeroTitle">
          {title}
          {accent ? (<>
              {" "}
              <em>{accent}</em>
            </>) : null}
        </h1>
        <p className="pageHeroLead">{description}</p>
        {children ? <div className="pageHeroActions">{children}</div> : null}
      </div>
    </section>);
}
