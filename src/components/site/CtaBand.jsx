import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import { ArrowRight } from "lucide-react";
export default function CtaBand({ eyebrow = "Admissions", title, accent, text, primaryLabel, primaryHref, secondaryLabel, secondaryHref, image = "/images/campus-architecture.jpg", }) {
    return (<section className="ctaBand">
      <div className="ctaBandMedia" aria-hidden="true">
        <Image src={image} alt="" fill sizes="100vw" className="ctaBandImage"/>
      </div>
      <div className="ctaBandOverlay" aria-hidden="true"/>
      <div className="container ctaBandContent">
        <p className="eyebrow eyebrow--light">{eyebrow}</p>
        <h2 className="ctaBandTitle">
          {title} {accent ? <em>{accent}</em> : null}
        </h2>
        <p className="ctaBandText">{text}</p>
        <div className="ctaBandActions">
          <Link href={primaryHref} className="btn btn--gold">
            {primaryLabel}
            <ArrowRight size={16} aria-hidden="true"/>
          </Link>
          {secondaryLabel && secondaryHref ? (<Link href={secondaryHref} className="btn btn--outline">
              {secondaryLabel}
            </Link>) : null}
        </div>
      </div>
    </section>);
}
