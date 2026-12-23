import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Clock, Info, MapPin, Quote, } from "lucide-react";
import Reveal from "@/components/site/Reveal";
import SectionHeading from "@/components/site/SectionHeading";
import EnquiryForm from "@/components/site/EnquiryForm";
import { featureIcons } from "@/components/site/FeatureIcon";
import { academicLevels, academicNote, admissionsSteps, features, lifeAreas, news, newsIntro, sampleEvents, school, testimonials, testimonialsNote, } from "@/data/site";
const featuredArticle = news[0];
const secondaryArticles = news.slice(1, 3);
export default function HomePage() {
    return (<>
      <Seo description="Welcome to Carisse Heritage Academy, Gwagwalada, Abuja — combining Nigerian and British curriculum content while nurturing independent, confident learners. Explore our school and make an admissions enquiry."/>
      {/* Hero */}
      <section className="hero" aria-labelledby="hero-title">
        <div className="heroMedia" aria-hidden="true">
          <Image src="/images/hero-campus.jpg" alt="" fill priority sizes="100vw" className="heroImage"/>
        </div>
        <div className="heroOverlay" aria-hidden="true"/>

        <div className="container heroInner">
          <div className="heroContent">
            <p className="eyebrow eyebrow--light heroEyebrow">Gwagwalada · Abuja · Nigeria</p>
            <h1 id="hero-title" className="heroTitle">
              <span>Commit to Success.</span>
              <em>Your Journey Starts Here.</em>
            </h1>
            <p className="heroLead">
              At Carisse, learning brings together strong foundations, global perspectives and the confidence to shape what comes next.
            </p>
            <div className="heroActions">
              <Link href="/about" className="btn btn--gold">
                Explore Our School
                <ArrowRight size={16} aria-hidden="true"/>
              </Link>
              <Link href="/admissions#enquiry" className="btn btn--outline">
                Admissions Enquiry
              </Link>
            </div>
          </div>
        </div>

        <div className="heroMeta">
          <div className="container heroMetaInner">
            {academicLevels.map((level, index) => (<Link key={level.slug} href={`/academics#${level.slug}`} className="heroStage">
                <span className="heroStageNum">0{index + 1}</span>
                <span className="heroStageName">{level.name}</span>
              </Link>))}
            <a href="#welcome" className="heroScroll" aria-label="Scroll to the welcome section">
              <ChevronDown size={20} aria-hidden="true"/>
            </a>
          </div>
        </div>
      </section>

      {/* Welcome */}
      <section className="section welcome" id="welcome" aria-labelledby="welcome-title">
        <div className="container welcomeGrid">
          <Reveal className="welcomeVisual">
            <div className="welcomeImageMain">
              <Image src="/images/welcome-learning.jpg" alt="A teacher guiding primary pupils around a table in a bright classroom — placeholder photograph." fill sizes="(max-width: 900px) 100vw, 44vw" className="coverImage"/>
            </div>
            <div className="welcomeImageSmall">
              <Image src="/images/campus-architecture.jpg" alt="Conceptual image of a modern school campus — placeholder, not the actual school." fill sizes="(max-width: 900px) 44vw, 20vw" className="coverImage"/>
            </div>
            <div className="welcomeBadge">
              <span className="welcomeBadgeLabel">A community of learning</span>
              <span className="welcomeBadgeText">Gwagwalada, Abuja</span>
            </div>
          </Reveal>

          <Reveal className="welcomeContent" delay={120}>
            <p className="eyebrow">Welcome</p>
            <h2 id="welcome-title" className="welcomeTitle">
              Welcome to Carisse Heritage Academy
            </h2>
            <p className="welcomeLead">
              Carisse Heritage Academy is a learning community in Gwagwalada, Abuja,
              where children are known, challenged and encouraged to grow.
            </p>
            <p className="welcomeBody">
              We believe education is about more than results. It is about developing confident,
              knowledgeable and responsible individuals who think for themselves, act with
              integrity and contribute to the world around them.
            </p>

            <ul className="welcomePillars">
              <li>
                <span className="pillarCheck" aria-hidden="true"><Check size={14}/></span>
                Purposeful academic challenge at every stage
              </li>
              <li>
                <span className="pillarCheck" aria-hidden="true"><Check size={14}/></span>
                Character formed through daily practice and example
              </li>
              <li>
                <span className="pillarCheck" aria-hidden="true"><Check size={14}/></span>
                A welcoming, structured community for every family
              </li>
            </ul>

            <div className="welcomeActions">
              <Link href="/about" className="btn btn--navy">
                Discover Our Story
                <ArrowRight size={16} aria-hidden="true"/>
              </Link>
              <Link href="/academics" className="btn btn--text">
                Explore Academics
                <ArrowUpRight size={15} aria-hidden="true"/>
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Academic Excellence */}
      <section className="section section--ivory academicHome" aria-labelledby="academics-title">
        <div className="container">
          <SectionHeading eyebrow="Academic Excellence" title={<span id="academics-title">
                A world of possibility, <em>from first discoveries to future ambitions.</em>
              </span>} intro="Each stage builds on the last — with clear teaching, high expectations and the right support for a child's age and stage." action={<Link href="/academics" className="btn btn--outlineNavy">
                View All Academics
                <ArrowRight size={15} aria-hidden="true"/>
              </Link>}/>

          <div className="academicGrid">
            {academicLevels.map((level, index) => (<Reveal key={level.slug} as="article" className="academicCardWrap" delay={index * 90}>
                <Link href={`/academics#${level.slug}`} className="academicCard">
                  <div className="academicCardMedia">
                    <Image src={level.image} alt={level.imageAlt} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="coverImage"/>
                    <span className="academicCardNum">0{index + 1}</span>
                  </div>
                  <div className="academicCardBody">
                    <p className="academicStage">{level.stage}</p>
                    <h3 className="academicName">{level.name}</h3>
                    <p className="academicDesc">{level.homeDescription}</p>
                    <span className="academicCardLink">
                      Learn More
                      <ArrowRight size={15} aria-hidden="true"/>
                    </span>
                  </div>
                </Link>
              </Reveal>))}
          </div>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>{academicNote}</span>
          </p>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="section whySection" aria-labelledby="why-title">
        <div className="container">
          <SectionHeading light eyebrow="The Carisse Difference Heritage Academy" title={<span id="why-title">
                An education that shapes <em>the whole person.</em>
              </span>} action={<p className="whyAside">
                Excellence is not only measured in examination results. It is seen in how our
                students think, speak, serve and carry themselves.
              </p>}/>

          <div className="whyGrid">
            {features.map((feature, index) => {
            const Icon = featureIcons[feature.icon];
            return (<Reveal key={feature.title} className="featureCard" delay={(index % 3) * 90}>
                  <span className="featureNum">0{index + 1}</span>
                  <span className="featureIcon" aria-hidden="true">
                    <Icon size={22} strokeWidth={1.5}/>
                  </span>
                  <h3 className="featureTitle">{feature.title}</h3>
                  <p className="featureText">{feature.description}</p>
                </Reveal>);
        })}
          </div>

          <div className="whyFoot">
            <p>
              The descriptions above outline our intended educational approach. Families should
              confirm current programmes and facilities with the Admissions Office.
            </p>
            <Link href="/about#philosophy" className="btn btn--textLight">
              Our educational philosophy
              <ArrowRight size={15} aria-hidden="true"/>
            </Link>
          </div>
        </div>
      </section>

      {/* School Life */}
      <section className="section lifeSection" aria-labelledby="life-title">
        <div className="container">
          <SectionHeading eyebrow="School Life" title={<span id="life-title">
                Learning happens <em>everywhere.</em>
              </span>} intro="Inside the classroom and far beyond it, school life at Carisse is designed to help students discover what they love and who they are becoming." action={<Link href="/student-life" className="btn btn--outlineNavy">
                Explore Student Life
                <ArrowRight size={15} aria-hidden="true"/>
              </Link>}/>

          <div className="lifeGrid">
            {lifeAreas.map((area, index) => (<Reveal key={area.id} as="article" className={`lifeCardWrap ${index === 0 ? "lifeCardWrap--large" : ""}`} delay={(index % 3) * 80}>
                <Link href={`/student-life#${area.id}`} className="lifeCard">
                  <Image src={area.image} alt={area.imageAlt} fill sizes={index === 0 ? "(max-width: 720px) 100vw, 50vw" : "(max-width: 720px) 100vw, 25vw"} className="coverImage"/>
                  <span className="lifeCardShade" aria-hidden="true"/>
                  <span className="lifeCardArrow" aria-hidden="true">
                    <ArrowUpRight size={18}/>
                  </span>
                  <div className="lifeCardContent">
                    <p className="lifeCardKicker">{area.kicker}</p>
                    <h3 className="lifeCardTitle">{area.title}</h3>
                    {index === 0 ? <p className="lifeCardText">{area.description}</p> : null}
                  </div>
                </Link>
              </Reveal>))}
          </div>
        </div>
      </section>

      {/* Admissions */}
      <section className="section admissionsHome" id="admissions" aria-labelledby="admissions-title">
        <div className="container admissionsGrid">
          <Reveal className="admissionsCopy">
            <p className="eyebrow">Admissions</p>
            <h2 id="admissions-title" className="admissionsTitle">
              Take the Next Step in Your Child&apos;s <em>Educational Journey.</em>
            </h2>
            <p className="admissionsLead">
              Choosing a school is a significant decision. We would like to get to know your
              family, understand your child and answer your questions clearly.
            </p>

            <ol className="stepsList">
              {admissionsSteps.map((step) => (<li key={step.number} className="stepItem">
                  <span className="stepNum" aria-hidden="true">{step.number}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </li>))}
            </ol>

            <div className="inlineNotice">
              <Info size={17} aria-hidden="true"/>
              <p>
                This is an indicative process. Official requirements, deadlines and any fees are
                confirmed directly by the school&apos;s Admissions Office.
              </p>
            </div>

            <div className="admissionsActions">
              <Link href="/admissions#process" className="btn btn--navy">
                How to Apply
                <ArrowRight size={16} aria-hidden="true"/>
              </Link>
              <Link href="/admissions#faqs" className="btn btn--text">
                Admissions FAQs
                <ArrowUpRight size={15} aria-hidden="true"/>
              </Link>
            </div>
          </Reveal>

          <Reveal className="formCard" delay={140}>
            <div id="enquiry" className="anchorTarget" aria-hidden="true"/>
            <EnquiryForm />
          </Reveal>
        </div>
      </section>

      {/* News & Events */}
      <section className="section newsHome" aria-labelledby="news-title">
        <div className="container">
          <SectionHeading eyebrow="News & Events" title={<span id="news-title">
                Life at school, <em>in stories and dates.</em>
              </span>} action={<Link href="/news" className="btn btn--outlineNavy">
                All News & Events
                <ArrowRight size={15} aria-hidden="true"/>
              </Link>}/>

          <p className="sampleNotice">
            <Info size={15} aria-hidden="true"/>
            <span>{newsIntro}</span>
          </p>

          <div className="newsHomeGrid">
            <div className="newsHomeMain">
              <Reveal as="article" className="featuredStory">
                <Link href={`/news/${featuredArticle.slug}`} className="featuredStoryLink">
                  <div className="featuredStoryMedia">
                    <Image src={featuredArticle.image} alt={featuredArticle.imageAlt} fill sizes="(max-width: 1024px) 100vw, 60vw" className="coverImage"/>
                    <span className="sampleBadge">Sample story</span>
                  </div>
                  <div className="featuredStoryBody">
                    <p className="storyMeta">
                      <span>{featuredArticle.category}</span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={featuredArticle.date}>{featuredArticle.dateLabel}</time>
                    </p>
                    <h3>{featuredArticle.title}</h3>
                    <p>{featuredArticle.excerpt}</p>
                    <span className="storyLink">
                      Read the story
                      <ArrowRight size={15} aria-hidden="true"/>
                    </span>
                  </div>
                </Link>
              </Reveal>

              <div className="newsSubGrid">
                {secondaryArticles.map((article, index) => (<Reveal key={article.slug} as="article" className="smallStory" delay={index * 100}>
                    <Link href={`/news/${article.slug}`} className="smallStoryLink">
                      <div className="smallStoryMedia">
                        <Image src={article.image} alt={article.imageAlt} fill sizes="(max-width: 720px) 100vw, 30vw" className="coverImage"/>
                        <span className="sampleBadge">Sample</span>
                      </div>
                      <p className="storyMeta">
                        <span>{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={article.date}>{article.dateLabel}</time>
                      </p>
                      <h3>{article.title}</h3>
                      <span className="storyLink">
                        Read more
                        <ArrowRight size={14} aria-hidden="true"/>
                      </span>
                    </Link>
                  </Reveal>))}
              </div>
            </div>

            <Reveal className="eventsPanel" delay={140}>
              <div className="eventsPanelHead">
                <div>
                  <p className="eyebrow eyebrow--light">Diary</p>
                  <h3>Upcoming Events</h3>
                </div>
                <span className="samplePill">Sample events</span>
              </div>

              <ul className="eventsList">
                {sampleEvents.map((event) => (<li key={event.dateISO} className="eventRow">
                    <div className="eventDate" aria-hidden="true">
                      <span className="eventMonth">{event.month}</span>
                      <span className="eventDay">{event.day}</span>
                      <span className="eventYear">{event.year}</span>
                    </div>
                    <div className="eventInfo">
                      <span className="eventTag">{event.tag}</span>
                      <h4>{event.title}</h4>
                      <p className="eventMeta">
                        <Clock size={13} aria-hidden="true"/>
                        <span>{event.time}</span>
                        <span className="eventDot" aria-hidden="true">·</span>
                        <MapPin size={13} aria-hidden="true"/>
                        <span>{event.location}</span>
                      </p>
                    </div>
                  </li>))}
              </ul>

              <div className="eventsPanelFoot">
                <p>Sample dates for layout only. Official event dates will be published by the school.</p>
                <Link href="/news#events" className="btn btn--textLight">
                  View all events
                  <ArrowRight size={15} aria-hidden="true"/>
                </Link>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="section section--ivory testimonialsHome" aria-labelledby="testimonials-title">
        <div className="container">
          <SectionHeading center eyebrow="Parent Voices" title={<span id="testimonials-title">
                Stories from our <em>community.</em>
              </span>} intro="A school community is built on relationships. When real parents share their experiences, their words will live here."/>

          <div className="testimonialGrid">
            {testimonials.map((testimonial, index) => (<Reveal key={testimonial.attribution} as="article" className="testimonialCard" delay={index * 100}>
                <span className="testimonialMark" aria-hidden="true">
                  <Quote size={28} strokeWidth={1.3}/>
                </span>
                <blockquote>
                  <p>{testimonial.quote}</p>
                </blockquote>
                <footer className="testimonialFoot">
                  <div>
                    <p className="testimonialAttribution">{testimonial.attribution}</p>
                    <p className="testimonialNote">{testimonial.note}</p>
                  </div>
                  <span className="samplePill samplePill--gold">Placeholder</span>
                </footer>
              </Reveal>))}
          </div>

          <p className="sectionNote sectionNote--center">
            <Info size={15} aria-hidden="true"/>
            <span>{testimonialsNote}</span>
          </p>
        </div>
      </section>

      {/* Location strip */}
      <section className="locationStrip" aria-label="School location">
        <div className="container locationStripInner">
          <div className="locationStripItem">
            <MapPin size={19} aria-hidden="true"/>
            <div>
              <span>Find us</span>
              <p>{school.address}</p>
            </div>
          </div>
          <div className="locationStripDivider" aria-hidden="true"/>
          <div className="locationStripItem locationStripItem--cta">
            <p>Ready to begin a conversation about your child&apos;s education?</p>
            <Link href="/contact" className="btn btn--gold">
              Contact the School
              <ArrowRight size={16} aria-hidden="true"/>
            </Link>
          </div>
        </div>
      </section>
    </>);
}
