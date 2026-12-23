import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, ArrowUpRight, Clock, Info, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import ContactForm from "@/components/site/ContactForm";
import { school } from "@/data/site";
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(school.address)}`;
export default function ContactPage() {
    return (<>
      <Seo title="Contact" description="Contact Carisse Heritage Academy, Gwagwalada, Abuja. Find our address, send a message, or make an admissions enquiry."/>
      <PageHero eyebrow="Contact" title="We would be glad" accent="to hear from you." description="Whether you are exploring the school for your child or need help with an existing enquiry, here is how to reach us." current="Contact" image="/images/campus-architecture.jpg" imageAlt="Conceptual image of a modern school campus — placeholder photography, not the actual school."/>

      <section className="section" aria-labelledby="contact-form-title">
        <div className="container contactPageGrid">
          <Reveal className="contactInfo">
            <p className="eyebrow">Get in Touch</p>
            <h2 id="contact-form-title" className="sectionSubTitle" style={{ marginTop: 16 }}>
              The right people, <em>the right conversation.</em>
            </h2>
            <p className="prose" style={{ marginTop: 18 }}>
              Use the form to send a general message. For admissions questions, the admissions
              enquiry form helps us route your message directly to the right team.
            </p>

            <div className="contactInfoList">
              <div className="contactInfoItem">
                <span className="contactInfoIcon" aria-hidden="true">
                  <MapPin size={20}/>
                </span>
                <div>
                  <h3>Visit the School</h3>
                  <p>{school.address}</p>
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                    Open in Google Maps <ArrowUpRight size={12} style={{ display: "inline", marginLeft: 3 }} aria-hidden="true"/>
                  </a>
                </div>
              </div>

              <div className="contactInfoItem">
                <span className="contactInfoIcon" aria-hidden="true">
                  <Phone size={20}/>
                </span>
                <div>
                  <h3>Admissions Office</h3>
                  <p>
                    Telephone: {school.admissionsPhone}
                    <br />
                    Email: {school.admissionsEmail}
                    <br />
                    Office hours: {school.officeHours}
                  </p>
                  <Link href="/admissions#enquiry">
                    Use the admissions enquiry form
                  </Link>
                </div>
              </div>

              <div className="contactInfoItem">
                <span className="contactInfoIcon" aria-hidden="true">
                  <ShieldCheck size={20}/>
                </span>
                <div>
                  <h3>School Portals</h3>
                  <p>
                    Existing parents, teachers and administrators will access school services
                    through their dedicated portals. School portal access is provided through the dedicated sign-in pages.
                  </p>
                  <Link href="/portal/login#about-portals">Open the portal directory</Link>
                </div>
              </div>
            </div>

            <div className="mapPanel" id="location">
              <div className="mapPanelInner">
                <span className="mapPin" aria-hidden="true">
                  <MapPin size={22}/>
                </span>
                <h3>Find us in Gwagwalada</h3>
                <p>{school.address}</p>
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn--navy btn--sm">
                  Get Directions
                  <ArrowUpRight size={15} aria-hidden="true"/>
                </a>
              </div>
            </div>
          </Reveal>

          <Reveal className="formCard" delay={120}>
            <ContactForm />
            <div className="inlineNotice" style={{ marginTop: 24 }}>
              <Info size={17} aria-hidden="true"/>
              <p>
                The school contact details are published by Carisse Heritage Academy. The contact form still requires connection to the school messaging service before it can deliver messages.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section section--ivory" aria-label="Contact reminders">
        <div className="container">
          <div className="infoStack" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))" }}>
            <Reveal className="infoCard">
              <Mail size={20} style={{ color: "var(--gold-700)" }} aria-hidden="true"/>
              <h3 style={{ marginTop: 14 }}>Admissions questions</h3>
              <p>
                The admissions enquiry form collects the details the Admissions Office needs to
                respond well. It is not an official application.
              </p>
              <Link href="/admissions#enquiry" className="btn btn--text" style={{ marginTop: 16 }}>
                Admissions enquiry
                <ArrowRight size={15} aria-hidden="true"/>
              </Link>
            </Reveal>
            <Reveal className="infoCard" delay={90}>
              <Clock size={20} style={{ color: "var(--gold-700)" }} aria-hidden="true"/>
              <h3 style={{ marginTop: 14 }}>Response times</h3>
              <p>
                The school&apos;s response times are to be confirmed. Every successful form
                submission returns a reference number for easy follow-up.
              </p>
              <Link href="/admissions#faqs" className="btn btn--text" style={{ marginTop: 16 }}>
                Read the FAQs
                <ArrowRight size={15} aria-hidden="true"/>
              </Link>
            </Reveal>
            <Reveal className="infoCard" delay={180}>
              <ShieldCheck size={20} style={{ color: "var(--gold-700)" }} aria-hidden="true"/>
              <h3 style={{ marginTop: 14 }}>Your privacy</h3>
              <p>
                This front-end demonstration saves the details you submit only in this browser.
                They are not sent to the school or used to contact you. Please do not send
                sensitive documents through this form.
              </p>
              <Link href="/portal/login" className="btn btn--text" style={{ marginTop: 16 }}>
                Portal access
                <ArrowRight size={15} aria-hidden="true"/>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>
    </>);
}
