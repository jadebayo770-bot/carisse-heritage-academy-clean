import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, Check, Info } from "lucide-react";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import SectionHeading from "@/components/site/SectionHeading";
import CtaBand from "@/components/site/CtaBand";
import { academicLevels, academicNote, assessmentItems, calendarNote, calendarStructure, curriculumFramework, teachingPillars, } from "@/data/site";
export default function AcademicsPage() {
    return (<>
      <Seo title="Academics" description="Explore academics at Carisse Heritage Academy, Gwagwalada, Abuja: Creche, Early Years, Primary and Secondary education, teaching and learning, assessment, curriculum and the academic calendar."/>
      <PageHero eyebrow="Academics" title="Academics that build" accent="depth and direction." description="From a child's earliest discoveries to the focused study of secondary school, our academic journey is designed to stretch each learner and support them well." current="Academics" image="/images/academic-senior.jpg" imageAlt="Senior secondary students discussing their work in a seminar room — placeholder photograph.">
        <Link href="/admissions#enquiry" className="btn btn--gold">
          Admissions Enquiry
          <ArrowRight size={16} aria-hidden="true"/>
        </Link>
        <a href="#levels" className="btn btn--outline">
          Explore Academic Levels
        </a>
      </PageHero>

      {/* Overview */}
      <section className="section" id="overview" aria-labelledby="overview-title">
        <div className="container editorialSplit editorialSplit--top">
          <Reveal className="splitCopy">
            <p className="eyebrow">Academic Overview</p>
            <h2 id="overview-title">
              One journey, <em>four connected stages.</em>
            </h2>
            <p className="leadCopy">
              A Carisse Heritage Academy education is designed as a continuous journey, with each stage
              preparing students well for the next.
            </p>
            <div className="prose">
              <p>
                We believe a strong academic programme is both broad and deep. Students need a wide
                introduction to the world — languages, sciences, mathematics, humanities, arts and
                physical activity — alongside the chance to study areas of strength in greater depth
                as they grow older.
              </p>
              <p>
                Just as important is how learning happens. Lessons are planned with clarity,
                delivered with energy and reviewed with purpose. As students progress, expectations
                rise and so does their independence.
              </p>
            </div>
            <nav className="jumpNav" aria-label="Academic levels on this page">
              {academicLevels.map((level, index) => (<a key={level.slug} href={`#${level.slug}`}>
                  0{index + 1} · {level.shortName}
                </a>))}
            </nav>
          </Reveal>

          <Reveal className="sideCard" delay={100}>
            <p className="eyebrow">At a Glance</p>
            <h3 style={{ marginTop: 12 }}>Academic stages</h3>
            <p>
              The stages below are provisionally listed. The school will confirm the exact classes,
              subjects and pathways it offers.
            </p>
            <div className="sideCardList">
              {academicLevels.map((level) => (<a key={level.slug} href={`#${level.slug}`}>
                  <span>{level.name}</span>
                  <ArrowRight size={15} aria-hidden="true"/>
                </a>))}
            </div>
            <p className="sectionNote" style={{ marginTop: 18 }}>
              <Info size={15} aria-hidden="true"/>
              <span>{academicNote}</span>
            </p>
          </Reveal>
        </div>
      </section>

      {/* Levels */}
      <section className="section section--ivory" id="levels" aria-label="Academic levels">
        <div className="container">
          <SectionHeading eyebrow="Academic Sections" title={<span>
                A closer look at <em>each stage.</em>
              </span>} intro="Every stage has its own character, priorities and pace. These overviews are editable so the school can add accurate detail later."/>

          <div className="academicLevelsWrap">
            {academicLevels.map((level, index) => (<article key={level.slug} id={level.slug} className="levelSection" aria-labelledby={`${level.slug}-title`}>
                <div className={`levelBlock ${index % 2 === 1 ? "levelBlock--reverse" : ""}`}>
                  <Reveal className="levelVisual mediaVisual">
                    <div className="mediaFrame">
                      <Image src={level.image} alt={level.imageAlt} fill sizes="(max-width: 980px) 100vw, 46vw" className="coverImage"/>
                    </div>
                    <p className="imageCaption">Placeholder photograph — not the actual school.</p>
                  </Reveal>

                  <Reveal className="levelCopy" delay={100}>
                    <div className="levelStageRow">
                      <span className="levelIndex">0{index + 1}</span>
                      <span className="samplePill samplePill--gold">Academic section</span>
                    </div>
                    <h3 id={`${level.slug}-title`} className="levelTitle">
                      {level.name}
                    </h3>
                    <p className="levelIntro">{level.intro}</p>
                    <p className="levelFocusTitle">Indicative areas of focus</p>
                    <ul className="miniList">
                      {level.focus.map((item) => (<li key={item}>
                          <Check size={15} aria-hidden="true"/>
                          {item}
                        </li>))}
                    </ul>
                    <p className="levelApproach">{level.approach}</p>
                  </Reveal>
                </div>
              </article>))}
          </div>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>{academicNote}</span>
          </p>
        </div>
      </section>

      {/* Teaching & Assessment */}
      <section className="section section--navy" id="teaching" aria-labelledby="teaching-title">
        <div className="container">
          <SectionHeading light eyebrow="Teaching & Learning" title={<span id="teaching-title">
                Teaching that expects the best — <em>and supports it.</em>
              </span>} intro="Good teaching is deliberate. It combines strong subject knowledge with an understanding of how students learn and what each individual needs next."/>

          <div className="pillarsGrid">
            {teachingPillars.map((pillar, index) => (<Reveal key={pillar.number} className="pillarCard" delay={index * 100}>
                <span className="pillarNumber">{pillar.number}</span>
                <h3>{pillar.title}</h3>
                <p>{pillar.text}</p>
              </Reveal>))}
          </div>

          <div id="assessment" style={{ marginTop: "clamp(56px, 7vw, 88px)", scrollMarginTop: "100px" }}>
            <SectionHeading light eyebrow="Assessment & Examinations" title={<span>
                  Understanding progress, <em>not just measuring it.</em>
                </span>} intro="Assessment has two jobs: to help students learn and to help teachers teach better. Formal examinations are one part of that picture."/>
            <div className="assessmentGrid">
              {assessmentItems.map((item, index) => (<Reveal key={item.title} className="pillarCard" delay={index * 90}>
                  <span className="pillarNumber">0{index + 1}</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </Reveal>))}
            </div>
            <p className="sectionNote" style={{ color: "rgba(255,255,255,0.56)" }}>
              <Info size={15} aria-hidden="true"/>
              <span>
                Specific examination boards, reporting formats and schedules will be published once
                confirmed by the school.
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Curriculum */}
      <section className="section" id="curriculum" aria-labelledby="curriculum-title">
        <div className="container">
          <SectionHeading eyebrow="Curriculum Information" title={<span id="curriculum-title">
                A broad curriculum, <em>carefully sequenced.</em>
              </span>} intro="The table below gives an indicative view of subject areas at each stage. It is a planning framework, not an official subject list."/>

          <Reveal className="tableWrap">
            <table className="dataTable">
              <caption>
                Indicative curriculum framework — subject offerings to be confirmed by the school.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col">Indicative subject areas</th>
                </tr>
              </thead>
              <tbody>
                {curriculumFramework.map((row) => (<tr key={row.stage}>
                    <td>{row.stage}</td>
                    <td>{row.areas}</td>
                  </tr>))}
              </tbody>
            </table>
          </Reveal>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>
              This framework is editable placeholder content. Official curriculum details,
              examination pathways and subject choices will be supplied by the school.
            </span>
          </p>
        </div>
      </section>

      {/* Calendar */}
      <section className="section section--ivory" id="calendar" aria-labelledby="calendar-title">
        <div className="container">
          <SectionHeading eyebrow="Academic Calendar" title={<span id="calendar-title">
                The shape of <em>the school year.</em>
              </span>} intro="The academic year follows a three-term structure. Official dates will be published here once the school confirms them."/>

          <Reveal className="tableWrap tableWrap--ivory">
            <table className="dataTable">
              <caption>Sample term structure — dates to be confirmed.</caption>
              <thead>
                <tr>
                  <th scope="col">Term</th>
                  <th scope="col">Learning focus</th>
                  <th scope="col">Dates</th>
                </tr>
              </thead>
              <tbody>
                {calendarStructure.map((row) => (<tr key={row.term}>
                    <td>{row.term}</td>
                    <td>{row.focus}</td>
                    <td>{row.dates}</td>
                  </tr>))}
              </tbody>
            </table>
          </Reveal>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>{calendarNote}</span>
          </p>
        </div>
      </section>

      <CtaBand eyebrow="Your Child's Next Step" title="An education that begins with" accent="a conversation." text="Tell us about your child and what you are looking for. The Admissions Office will be glad to help." primaryLabel="Start an Enquiry" primaryHref="/admissions#enquiry" secondaryLabel="Read Admissions FAQs" secondaryHref="/admissions#faqs" image="/images/campus-architecture.jpg"/>
    </>);
}
