import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, Check, Info, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import SectionHeading from "@/components/site/SectionHeading";
import EnquiryForm from "@/components/site/EnquiryForm";
import Faq from "@/components/site/Faq";
import { admissionsFaqs, admissionsInfo, admissionsSteps, school, } from "@/data/site";
export default function AdmissionsPage() {
    return (<>
      <Seo title="Admissions" description="Begin your admissions enquiry for Carisse Heritage Academy, Gwagwalada, Abuja. Learn how to apply, what to expect and answers to common questions."/>
      <PageHero eyebrow="Admissions" title="Take the Next Step in Your Child's" accent="Educational Journey." description="We would like to get to know your family, understand your child and answer your questions clearly. Start with an enquiry — there is no pressure and no obligation." current="Admissions" image="/images/welcome-learning.jpg" imageAlt="A teacher and primary pupils learning together in a bright classroom — placeholder photograph.">
        <a href="#enquiry" className="btn btn--gold">
          Make an Enquiry
          <ArrowRight size={16} aria-hidden="true"/>
        </a>
        <a href="#process" className="btn btn--outline">
          How to Apply
        </a>
      </PageHero>

      {/* Overview */}
      <section className="section" id="overview" aria-labelledby="admissions-overview-title">
        <div className="container admissionsOverviewGrid">
          <Reveal className="splitCopy">
            <p className="eyebrow">Admissions Overview</p>
            <h2 id="admissions-overview-title">
              Choosing a school is <em>a big decision.</em>
            </h2>
            <p className="leadCopy">
              We want the process to feel clear, personal and unhurried. It begins with a simple
              conversation about your child.
            </p>
            <div className="prose">
              <p>
                Carisse Heritage Academy welcomes enquiries from families who are
                considering our school for their child. Our Admissions Office will help you
                understand the stages we offer, the school&apos;s current arrangements and the
                formal steps that follow an enquiry.
              </p>
              <p>
                Please note that the form on this website is an <strong>enquiry</strong>, not an
                official application. An application begins only when the school issues its
                official form.
              </p>
            </div>
            <div className="buttonRow">
              <a href="#enquiry" className="btn btn--navy">
                Go to Enquiry Form
                <ArrowRight size={16} aria-hidden="true"/>
              </a>
              <Link href="/about" className="btn btn--text">
                Get to know the school
              </Link>
            </div>
          </Reveal>

          <div className="infoStack">
            {admissionsInfo.map((item, index) => (<Reveal key={item.title} className="infoCard" delay={index * 80}>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </Reveal>))}
          </div>
        </div>
      </section>

      {/* Process */}
      <section className="section section--ivory" id="process" aria-labelledby="process-title">
        <div className="container">
          <SectionHeading eyebrow="How to Apply" title={<span id="process-title">
                A clear, <em>three-step beginning.</em>
              </span>} intro="The steps below outline how an enquiry usually progresses. The school will confirm the exact requirements and formal application steps with you directly."/>

          <div className="processGrid">
            {admissionsSteps.map((step, index) => (<Reveal key={step.number} className="processCard" delay={index * 100}>
                <span className="processNum" aria-hidden="true">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </Reveal>))}
          </div>

          <div className="inlineNotice" style={{ marginTop: 30 }}>
            <Info size={17} aria-hidden="true"/>
            <p>
              This is an indicative process. Official entry requirements, application deadlines,
              fees and available places are set by the school and confirmed by the Admissions
              Office. No application deadlines are published on this website at this stage.
            </p>
          </div>
        </div>
      </section>

      {/* Enquiry form */}
      <section className="section admissionsPageForm" id="enquiry" aria-labelledby="enquiry-title">
        <div className="container admissionsPageGrid">
          <Reveal className="splitCopy">
            <p className="eyebrow">Admissions Enquiry</p>
            <h2 id="enquiry-title">
              Start with <em>a simple hello.</em>
            </h2>
            <p className="leadCopy">
              Tell us a little about your child and what you would like to know. We will take it
              from there.
            </p>
            <div className="prose">
              <p>
                In this front-end demonstration, your enquiry is saved in this browser only and
                is not sent to the school. A reference is shown so you can see how follow-up
                would work.
              </p>
            </div>
            <ul className="miniList">
              <li>
                <Check size={15} aria-hidden="true"/>
                No payment is collected on this website
              </li>
              <li>
                <Check size={15} aria-hidden="true"/>
                No documents are needed to make an enquiry
              </li>
              <li>
                <Check size={15} aria-hidden="true"/>
                Saved only in this browser for the demonstration
              </li>
            </ul>

            <div className="sideCard" style={{ marginTop: 34 }}>
              <p className="eyebrow">Prefer to speak first?</p>
              <p style={{ marginTop: 12 }}>
                Admissions Office contact details are being confirmed. You can also use the{" "}
                <Link href="/contact" style={{ color: "var(--gold-700)", fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 }}>
                  general contact page
                </Link>{" "}
                for other questions.
              </p>
            </div>
          </Reveal>

          <Reveal className="formCard" delay={120}>
            <EnquiryForm />
          </Reveal>
        </div>
      </section>

      {/* FAQs */}
      <section className="section section--ivory" id="faqs" aria-labelledby="faqs-title">
        <div className="container faqLayout">
          <Reveal className="faqIntro">
            <p className="eyebrow">Frequently Asked Questions</p>
            <h2 id="faqs-title">
              Good questions, <em>clear answers.</em>
            </h2>
            <p>
              These answers reflect what this website can and cannot do at this stage. For anything
              specific to your child, please make an enquiry.
            </p>
            <div className="buttonRow">
              <a href="#enquiry" className="btn btn--navy">
                Ask the Admissions Office
                <ArrowRight size={16} aria-hidden="true"/>
              </a>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <Faq items={admissionsFaqs} idPrefix="admissions-faq"/>
          </Reveal>
        </div>
      </section>

      {/* Contact */}
      <section className="section section--navy" id="contact" aria-labelledby="admissions-contact-title">
        <div className="container">
          <SectionHeading light eyebrow="Contact Admissions" title={<span id="admissions-contact-title">
                We are here to <em>help.</em>
              </span>} intro="Admissions contact details are placeholders until the school provides its official telephone number and email address."/>

          <div className="contactCards">
            <Reveal className="contactCard">
              <span className="contactCardIcon" aria-hidden="true">
                <Phone size={20}/>
              </span>
              <h3>Admissions Office</h3>
              <p>
                Telephone: {school.admissionsPhone}
                <br />
                Email: {school.admissionsEmail}
                <br />
                Office hours: {school.officeHours}
              </p>
              <a href="#enquiry" className="btn btn--outline btn--sm">
                Use the enquiry form
                <ArrowRight size={14} aria-hidden="true"/>
              </a>
            </Reveal>

            <Reveal className="contactCard" delay={90}>
              <span className="contactCardIcon" aria-hidden="true">
                <MapPin size={20}/>
              </span>
              <h3>Visit the School</h3>
              <p>{school.address}</p>
              <Link href="/contact#location" className="btn btn--outline btn--sm">
                Location &amp; directions
                <ArrowRight size={14} aria-hidden="true"/>
              </Link>
            </Reveal>

            <Reveal className="contactCard" delay={180}>
              <span className="contactCardIcon" aria-hidden="true">
                <ShieldCheck size={20}/>
              </span>
              <h3>Already a Parent?</h3>
              <p>
                The Parent Portal is where school services such as fees, results and attendance
                will be accessed. The portal interface is a demonstration in this first build.
              </p>
              <Link href="/portal/login" className="btn btn--outline btn--sm">
                Parent Portal
                <ArrowRight size={14} aria-hidden="true"/>
              </Link>
            </Reveal>
          </div>

          <p className="sectionNote" style={{ color: "rgba(255,255,255,0.56)" }}>
            <Mail size={15} aria-hidden="true"/>
            <span>
              Admissions telephone, email and office hours are marked &ldquo;to be confirmed&rdquo;
              and are not active contact channels yet. The enquiry form is the working contact
              route on this website.
            </span>
          </p>
        </div>
      </section>
    </>);
}
