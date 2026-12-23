import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, Check, HeartHandshake, Music2, Trophy } from "lucide-react";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import SectionHeading from "@/components/site/SectionHeading";
import CtaBand from "@/components/site/CtaBand";
import { featureIcons } from "@/components/site/FeatureIcon";
import { coCurricular, lifeAreas } from "@/data/site";
const detailCopy = {
    classroom: {
        lead: "Learning is richest when students are active participants, not passive listeners.",
        body: "Our classrooms are places of purposeful talk and thoughtful work. Teachers explain clearly, ask questions that make students think and create regular opportunities for students to practise, explain and apply what they are learning. We want every learner to feel able to contribute and safe enough to make mistakes.",
        highlights: [
            "Clear explanations and well-planned lessons",
            "Opportunities to discuss, question and explain thinking",
            "Regular feedback and time to act on it",
        ],
    },
    sports: {
        lead: "Sport teaches lessons that books alone cannot: effort, teamwork and how to respond when things do not go your way.",
        body: "Physical activity is part of a balanced education. Sport and recreation support fitness and wellbeing, and they also build character. Students learn to prepare, compete fairly, encourage teammates and represent the school with pride.",
        highlights: [
            "Team sports and recreational activity",
            "Fitness, coordination and healthy habits",
            "Leadership, fair play and resilience",
        ],
    },
    creative: {
        lead: "Creativity gives students room to explore, experiment and see the world from new angles.",
        body: "Art, music, drama and design invite students to notice more, take healthy risks and persist through uncertainty. Creative work is rarely perfect on the first attempt, and learning to refine it builds patience, confidence and independent judgement.",
        highlights: [
            "Art, music, drama and design opportunities",
            "Performance, exhibition and sharing work",
            "Imagination, craft and constructive feedback",
        ],
    },
    events: {
        lead: "Shared moments create rhythm, belonging and memories that last well beyond school.",
        body: "Assemblies, celebrations, showcases and service projects bring the school community together. These occasions give students the chance to contribute, perform, lead and celebrate one another's efforts.",
        highlights: [
            "Assemblies and community gatherings",
            "Creative showcases and celebrations",
            "Service projects and charity initiatives",
        ],
    },
    development: {
        lead: "We want students to find their voice and understand that leadership begins with responsibility.",
        body: "Debate, public speaking, mentoring and service help students grow in confidence and character. Taking on a role — however small — teaches students to prepare, listen, follow through and put the group before themselves.",
        highlights: [
            "Debate and public speaking",
            "Student voice and leadership roles",
            "Mentoring, service and teamwork",
        ],
    },
};
const gallery = [
    { src: "/images/life-classroom.jpg", alt: "Students raising their hands in a classroom — placeholder photograph.", caption: "Classroom learning" },
    { src: "/images/life-arts.jpg", alt: "Students painting and playing music in an art studio — placeholder photograph.", caption: "Creative activities" },
    { src: "/images/life-sports.jpg", alt: "Students playing football on a green field — placeholder photograph.", caption: "Sport & recreation" },
    { src: "/images/life-events.jpg", alt: "Students celebrating on stage — placeholder photograph.", caption: "School events" },
    { src: "/images/life-leadership.jpg", alt: "A student speaking at a podium during a debate — placeholder photograph.", caption: "Student voice" },
];
export default function StudentLifePage() {
    return (<>
      <Seo title="Student Life" description="Discover student life at Carisse Heritage Academy, Gwagwalada, Abuja: classroom learning, sports, creative activities, clubs, events, leadership and community."/>
      <PageHero eyebrow="Student Life" title="Learning happens" accent="everywhere." description="Inside the classroom and far beyond it, school life at Carisse Heritage Academy is designed to help students discover what they love and who they are becoming." current="Student Life" image="/images/life-sports.jpg" imageAlt="Students playing football on a green school field at golden hour — placeholder photograph.">
        <a href="#classroom" className="btn btn--gold">
          Explore School Life
          <ArrowRight size={16} aria-hidden="true"/>
        </a>
        <Link href="/admissions#enquiry" className="btn btn--outline">
          Admissions Enquiry
        </Link>
      </PageHero>

      <section className="section lifeIntro" aria-labelledby="life-intro-title">
        <div className="container">
          <SectionHeading center eyebrow="A Balanced Education" title={<span id="life-intro-title">
                More than lessons. <em>A fuller childhood.</em>
              </span>} intro="We want students to leave Carisse Heritage Academy with strong academic foundations and a wider sense of who they are: their interests, their responsibilities and their place in a community."/>
          <Reveal className="lifeIntroPills">
            <span><Trophy size={15} aria-hidden="true"/> Sport &amp; wellbeing</span>
            <span><Music2 size={15} aria-hidden="true"/> Creativity &amp; culture</span>
            <span><HeartHandshake size={15} aria-hidden="true"/> Service &amp; leadership</span>
          </Reveal>
        </div>
      </section>

      {/* Activity areas */}
      <section className="section" style={{ paddingTop: 0 }} aria-label="School life activities">
        <div className="container">
          {lifeAreas.map((area, index) => {
            const detail = detailCopy[area.id];
            return (<article key={area.id} id={area.id} className="lifeDetail" aria-labelledby={`${area.id}-title`}>
                <div className={`lifeDetailGrid ${index % 2 === 1 ? "lifeDetailGrid--reverse" : ""}`}>
                  <Reveal className="lifeDetailVisual mediaVisual">
                    <div className="mediaFrame">
                      <Image src={area.image} alt={area.imageAlt} fill sizes="(max-width: 980px) 100vw, 48vw" className="coverImage"/>
                    </div>
                    <p className="imageCaption">Placeholder photograph — not the actual school.</p>
                  </Reveal>

                  <Reveal className="lifeDetailCopy splitCopy" delay={100}>
                    <p className="lifeKicker">
                      <span>0{index + 1}</span>
                      {area.kicker}
                    </p>
                    <h2 id={`${area.id}-title`} className="lifeDetailTitle">
                      {area.title}
                    </h2>
                    <p className="lifeDetailLead">{detail.lead}</p>
                    <div className="prose">
                      <p>{detail.body}</p>
                    </div>
                    <ul className="miniList">
                      {detail.highlights.map((highlight) => (<li key={highlight}>
                          <Check size={15} aria-hidden="true"/>
                          {highlight}
                        </li>))}
                    </ul>
                  </Reveal>
                </div>
              </article>);
        })}
        </div>
      </section>

      {/* Clubs & community */}
      <section className="section section--ivory" aria-labelledby="clubs-title">
        <div className="container">
          <SectionHeading eyebrow="Clubs, Societies & Community" title={<span id="clubs-title">
                A place to belong, <em>a chance to contribute.</em>
              </span>} intro="Beyond lessons, students grow through shared interests, service and supportive relationships. Specific clubs and activities will be confirmed by the school."/>

          <div className="coGrid">
            {coCurricular.map((item, index) => {
            const Icon = featureIcons[item.icon];
            return (<Reveal key={item.title} className="coCard" delay={index * 90}>
                  <span className="coIcon" aria-hidden="true">
                    <Icon size={22} strokeWidth={1.5}/>
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </Reveal>);
        })}
          </div>

          <p className="sectionNote">
            <Check size={15} aria-hidden="true"/>
            <span>
              Club lists, teams and activity schedules are editable placeholders and will be
              published once confirmed by the school.
            </span>
          </p>
        </div>
      </section>

      {/* Gallery */}
      <section className="section" aria-labelledby="gallery-title">
        <div className="container">
          <SectionHeading eyebrow="Gallery" title={<span id="gallery-title">
                A glimpse of <em>school life.</em>
              </span>} intro="These images are replaceable placeholders. The school's own photography will be added here when available."/>

          <div className="galleryGrid">
            {gallery.map((image, index) => (<Reveal key={image.caption} className="galleryItem" delay={(index % 3) * 80}>
                <Image src={image.src} alt={image.alt} fill sizes="(max-width: 560px) 100vw, (max-width: 820px) 50vw, 40vw" className="coverImage"/>
                <span className="galleryCaption">{image.caption}</span>
              </Reveal>))}
          </div>
        </div>
      </section>

      <CtaBand eyebrow="Admissions" title="Come and be part of" accent="our community." text="If you would like to know more about student life and what your child could experience at Carisse Heritage Academy, start a conversation with us." primaryLabel="Admissions Enquiry" primaryHref="/admissions#enquiry" secondaryLabel="Explore Academics" secondaryHref="/academics" image="/images/life-events.jpg"/>
    </>);
}
