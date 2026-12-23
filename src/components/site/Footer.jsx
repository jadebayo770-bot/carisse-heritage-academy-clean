import Link from "@/components/ui/AppLink";
import { ArrowRight, MapPin } from "lucide-react";
import Logo from "./Logo";
import { FacebookIcon, InstagramIcon, LinkedInIcon, XIcon } from "./SocialIcons";
import { academicLevels, mainNav, school } from "@/data/site";
import { schoolConfig } from "@/config/school";
export default function Footer() {
    const year = new Date().getFullYear();
    return (<footer className="siteFooter">
      <div className="container footerTop">
        <div className="footerBrand">
          <Logo />
          <p className="footerMission">{schoolConfig.mission}</p>
          <p className="footerAddress">
            <MapPin size={16} aria-hidden="true"/>
            <span>{school.address}</span>
          </p>
          <div className="footerSocials" aria-label="Social media placeholders">
            <span className="socialPlaceholder" title="Facebook link to be added">
              <FacebookIcon size={17}/>
              <span className="sr-only">Facebook link to be added</span>
            </span>
            <span className="socialPlaceholder" title="Instagram link to be added">
              <InstagramIcon size={17}/>
              <span className="sr-only">Instagram link to be added</span>
            </span>
            <span className="socialPlaceholder" title="X link to be added">
              <XIcon size={16}/>
              <span className="sr-only">X link to be added</span>
            </span>
            <span className="socialPlaceholder" title="LinkedIn link to be added">
              <LinkedInIcon size={17}/>
              <span className="sr-only">LinkedIn link to be added</span>
            </span>
          </div>
          <p className="footerPlaceholderNote">Social links are placeholders and will be added by the school.</p>
        </div>

        <div className="footerCol">
          <h3>Explore</h3>
          <ul>
            <li><Link href="/">Home</Link></li>
            <li><Link href="/about">About Us</Link></li>
            <li><Link href="/academics">Academics</Link></li>
            <li><Link href="/admissions">Admissions</Link></li>
            <li><Link href="/student-life">Student Life</Link></li>
            <li><Link href="/news">News &amp; Events</Link></li>
            <li><Link href="/contact">Contact</Link></li>
          </ul>
        </div>

        <div className="footerCol">
          <h3>Academics</h3>
          <ul>
            {academicLevels.map((level) => (<li key={level.slug}>
                <Link href={`/academics#${level.slug}`}>{level.name}</Link>
              </li>))}
            <li><Link href="/academics#teaching">Teaching &amp; Learning</Link></li>
            <li><Link href="/academics#calendar">Academic Calendar</Link></li>
          </ul>
        </div>

        <div className="footerCol">
          <h3>Portals</h3>
          <ul>
            <li><Link href="/portal/login">Parent Portal</Link></li>
            <li><Link href="/teacher/login">Teacher Portal</Link></li>
            <li><Link href="/admin/login">Administration Portal</Link></li>
            <li><Link href="/portal/login#about-portals">About the portals</Link></li>
          </ul>
          <p className="footerSmall">
            Portal accounts are created by the school administrator.
          </p>
        </div>

        <div className="footerCol footerAdmissions">
          <h3>Admissions</h3>
          <p className="footerAdmissionsLead">
            Have a question about your child&apos;s next step? Start with a confidential enquiry.
          </p>
          <dl className="footerContactList">
            <div>
              <dt>Telephone</dt>
              <dd>{school.admissionsPhone}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{school.admissionsEmail}</dd>
            </div>
          </dl>
          <Link href="/admissions#enquiry" className="footerEnquiryLink">
            Admissions enquiry
            <ArrowRight size={15} aria-hidden="true"/>
          </Link>
        </div>
      </div>

      <div className="container footerBottom">
        <p>
          © {year} {schoolConfig.copyrightLine}
        </p>
        <p className="footerFinePrint">
          Design concept. Photography is placeholder imagery and does not show the actual school,
          staff or pupils. Contact the school directly to confirm current admissions details.
        </p>
        <div className="footerBottomLinks">
          {mainNav.slice(0, 1).map((item) => (<Link key={item.href} href={item.href}>Home</Link>))}
          <Link href="/admissions#faqs">Admissions FAQs</Link>
          <Link href="/contact">Contact</Link>
        </div>
      </div>
    </footer>);
}
