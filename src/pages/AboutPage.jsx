import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, Check, Info } from "lucide-react";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import SectionHeading from "@/components/site/SectionHeading";
import CtaBand from "@/components/site/CtaBand";
import { historyMilestones, leadership, philosophyPillars, school, values, } from "@/data/site";
export default function AboutPage() {
    return (<>
      <Seo title="About Us" description="Learn about Carisse Heritage Academy, Gwagwalada, Abuja — our story, vision, mission, core values, educational philosophy, leadership and history."/>
      <PageHero eyebrow="About Us" title="A school built on purpose," accent="character and community." description="Carisse Heritage Academy exists to help young people grow in knowledge, confidence and responsibility — ready to learn, lead and serve." current="About Us" image="/images/campus-architecture.jpg" imageAlt="Conceptual image of a modern school campus — placeholder photography, not the actual school."/>

      {/* Story */}
      <section className="section aboutIntro" id="story" aria-labelledby="story-title">
        <div className="container editorialSplit">
          <Reveal className="splitCopy">
            <p className="eyebrow">Our Story</p>
            <h2 id="story-title">
              Who we are, and <em>what we stand for.</em>
            </h2>
            <p className="leadCopy">
              We are a learning community in Gwagwalada, Abuja, where children are known,
              challenged and encouraged to grow.
            </p>
            <div className="prose">
              <p>
                Carisse Heritage Academy brings together families who share a belief in
                the power of a purposeful education. We want our students to leave us with more
                than strong results: we want them to leave with sound judgement, a generous
                outlook and the confidence to take on meaningful responsibility.
              </p>
              <p>
                Our approach joins academic rigour with warm, consistent relationships. Teachers
                know their students, plan carefully and set expectations that are clear. Students
                are taught how to learn, how to recover from setbacks and how to work well with
                others.
              </p>
            </div>
            <blockquote className="pullQuote">
              &ldquo;{school.motto}&rdquo;
            </blockquote>
            <div className="buttonRow">
              <Link href="/academics" className="btn btn--navy">
                Explore Academics
                <ArrowRight size={16} aria-hidden="true"/>
              </Link>
              <Link href="/admissions#enquiry" className="btn btn--text">
                Admissions Enquiry
              </Link>
            </div>
          </Reveal>

          <Reveal className="mediaVisual" delay={120}>
            <div className="mediaFrame">
              <Image src="/images/life-events.jpg" alt="Students celebrating together on a warmly lit stage — placeholder photograph." fill sizes="(max-width: 980px) 100vw, 46vw" className="coverImage"/>
            </div>
            <p className="imageCaption">
              Placeholder photography. Images on this website do not show the actual school, staff
              or pupils.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Vision, Mission & Values */}
      <section className="section section--ivory" id="vision" aria-labelledby="vision-title">
        <div className="container">
          <SectionHeading eyebrow="Vision, Mission & Values" title={<span id="vision-title">
                Clear about <em>what matters.</em>
              </span>} intro="Our vision and mission are presented here as working statements for this website. The school will confirm its official wording."/>

          <div className="vmGrid">
            <Reveal className="vmCard vmCard--navy">
              <p className="vmLabel">Our Vision</p>
              <h3 className="vmTitle">A community known for excellence and integrity.</h3>
              <p className="vmText">
                To be a learning community recognised for academic excellence, strong character and
                graduates who serve with confidence, compassion and integrity.
              </p>
              <ul className="miniList">
                <li>
                  <Check size={15} aria-hidden="true"/>
                  Confident, knowledgeable and responsible young people
                </li>
                <li>
                  <Check size={15} aria-hidden="true"/>
                  High standards pursued with care and humanity
                </li>
                <li>
                  <Check size={15} aria-hidden="true"/>
                  Service to family, community and country
                </li>
              </ul>
            </Reveal>

            <Reveal className="vmCard vmCard--light" delay={100}>
              <p className="vmLabel">Our Mission</p>
              <h3 className="vmTitle">Education that develops the whole person.</h3>
              <p className="vmText">
                To provide a broad, well-taught and well-supported education that develops
                academic ability, character and responsible independence in every learner.
              </p>
              <ul className="miniList">
                <li>
                  <Check size={15} aria-hidden="true"/>
                  Deliver a broad, sequenced and engaging curriculum
                </li>
                <li>
                  <Check size={15} aria-hidden="true"/>
                  Form character through high expectations and consistent care
                </li>
                <li>
                  <Check size={15} aria-hidden="true"/>
                  Partner closely with parents and guardians at every stage
                </li>
              </ul>
            </Reveal>
          </div>

          <div style={{ marginTop: "clamp(44px, 5vw, 68px)" }}>
            <SectionHeading eyebrow="Core Values" title={<span>
                  The principles we <em>practise daily.</em>
                </span>}/>
            <div className="valuesGrid">
              {values.map((value, index) => (<Reveal key={value.name} className="valueCard" delay={(index % 3) * 80}>
                  <span className="valueNum">0{index + 1}</span>
                  <h3>{value.name}</h3>
                  <p>{value.text}</p>
                </Reveal>))}
            </div>
          </div>
        </div>
      </section>

      {/* Educational Philosophy */}
      <section className="section philosophySection" id="philosophy" aria-labelledby="philosophy-title">
        <div className="container">
          <SectionHeading light center eyebrow="Educational Philosophy" title={<span id="philosophy-title">
                How we think about <em>learning.</em>
              </span>} intro="Our philosophy is simple: knowledge should be understood, character should be practised, and learning should increasingly belong to the learner."/>
          <div className="pillarsGrid">
            {philosophyPillars.map((pillar, index) => (<Reveal key={pillar.number} className="pillarCard" delay={index * 100}>
                <span className="pillarNumber">{pillar.number}</span>
                <h3>{pillar.title}</h3>
                <p>{pillar.text}</p>
              </Reveal>))}
          </div>
          <p className="sectionNote sectionNote--center" style={{ color: "rgba(255,255,255,0.56)" }}>
            <Info size={15} aria-hidden="true"/>
            <span>
              This philosophy statement is editable placeholder copy. The school will confirm its
              official wording.
            </span>
          </p>
        </div>
      </section>

      {/* Leadership */}
      <section className="section leadershipSection" id="leadership" aria-labelledby="leadership-title">
        <div className="container">
          <SectionHeading eyebrow="Leadership" title={<span id="leadership-title">
                Guided by purpose, <em>accountable to families.</em>
              </span>} intro="The school's leadership offices are shown here. Official names, portraits and biographies have not yet been published."/>

          <div className="leadershipGrid">
            {leadership.map((leader, index) => (<Reveal key={leader.role} as="article" className="leaderCard" delay={index * 100}>
                <div className="leaderPortrait" aria-hidden="true">
                  <span className="leaderMonogram">{leader.monogram}</span>
                  <span className="leaderPortraitLabel">Portrait placeholder</span>
                </div>
                <div className="leaderBody">
                  <p className="leaderRole">{leader.office}</p>
                  <h3 className="leaderName">
                    Name to be confirmed
                    <span>{leader.role}</span>
                  </h3>
                  <p className="leaderSummary">{leader.summary}</p>
                </div>
              </Reveal>))}
          </div>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>
              No names or photographs of the Principal, Proprietor or management team have been
              invented for this website. They will be added once the school confirms them.
            </span>
          </p>
        </div>
      </section>

      {/* History */}
      <section className="section section--ivory" id="history" aria-labelledby="history-title">
        <div className="container">
          <SectionHeading eyebrow="School History" title={<span id="history-title">
                A story still <em>being written.</em>
              </span>} intro="A school's history deserves accuracy. Founding dates and milestones will be published only when the school confirms them."/>

          <div className="historyList">
            {historyMilestones.map((item, index) => (<Reveal key={item.phase} className="historyItem" delay={index * 80}>
                <h3 className="historyPhase">{item.phase}</h3>
                <p>{item.text}</p>
              </Reveal>))}
          </div>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>
              Editable placeholder content. Share the school&apos;s verified history with the
              website team to replace these milestones.
            </span>
          </p>
        </div>
      </section>

      <CtaBand eyebrow="Join the Community" title="Discover what your child's" accent="next chapter could look like." text="Explore our academic programme or begin a conversation with the Admissions Office. We would be glad to hear from your family." primaryLabel="Admissions Enquiry" primaryHref="/admissions#enquiry" secondaryLabel="Explore Academics" secondaryHref="/academics" image="/images/hero-campus.jpg"/>
    </>);
}
