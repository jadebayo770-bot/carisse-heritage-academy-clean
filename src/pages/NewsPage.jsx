import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import { ArrowRight, Clock, Info, MapPin } from "lucide-react";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import SectionHeading from "@/components/site/SectionHeading";
import CtaBand from "@/components/site/CtaBand";
import { news, newsIntro, sampleEvents } from "@/data/site";
export default function NewsPage() {
    return (<>
      <Seo title="News & Events" description="News, stories and upcoming events at Carisse Heritage Academy, Gwagwalada, Abuja. Sample content is shown for layout and will be replaced with official updates."/>
      <PageHero eyebrow="News & Events" title="Life at school," accent="in stories and dates." description="School news, student achievements and community events will be published here. The content below is clearly marked sample material for layout." current="News & Events" image="/images/life-events.jpg" imageAlt="Students celebrating on stage during a school event — placeholder photograph."/>

      <section className="section" aria-labelledby="news-archive-title">
        <div className="container">
          <SectionHeading eyebrow="Latest Stories" title={<span id="news-archive-title">
                News from <em>the classroom and beyond.</em>
              </span>}/>

          <p className="sampleNotice">
            <Info size={15} aria-hidden="true"/>
            <span>{newsIntro}</span>
          </p>

          <div className="newsArchiveGrid">
            {news.map((article, index) => (<Reveal key={article.slug} as="article" className="archiveCard" delay={(index % 3) * 80}>
                <Link href={`/news/${article.slug}`} className="archiveCardLink">
                  <div className="archiveMedia">
                    <Image src={article.image} alt={article.imageAlt} fill sizes="(max-width: 720px) 100vw, (max-width: 980px) 50vw, 33vw" className="coverImage"/>
                    <span className="sampleBadge">Sample story</span>
                  </div>
                  <div className="archiveBody">
                    <p className="storyMeta">
                      <span>{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={article.date}>{article.dateLabel}</time>
                      <span aria-hidden="true">·</span>
                      <span>{article.readTime}</span>
                    </p>
                    <h2>{article.title}</h2>
                    <p>{article.excerpt}</p>
                    <span className="storyLink">
                      Read the story
                      <ArrowRight size={15} aria-hidden="true"/>
                    </span>
                  </div>
                </Link>
              </Reveal>))}
          </div>
        </div>
      </section>

      <section className="section section--ivory" id="events" aria-labelledby="events-title">
        <div className="container">
          <SectionHeading eyebrow="School Calendar" title={<span id="events-title">
                Upcoming <em>events.</em>
              </span>} intro="A calendar of school events will help families plan ahead. All events below are sample placeholders and are not official dates."/>

          <p className="sampleNotice">
            <Info size={15} aria-hidden="true"/>
            <span>
              Sample events for layout only. Dates, times and venues are not confirmed and will be
              replaced with official school calendar entries.
            </span>
          </p>

          <div className="pageEventsGrid">
            {sampleEvents.map((event, index) => (<Reveal key={event.dateISO} as="article" className="pageEventCard" delay={(index % 2) * 90}>
                <div className="pageEventDate" aria-hidden="true">
                  <span className="eventMonth">{event.month}</span>
                  <span className="eventDay">{event.day}</span>
                  <span className="eventYear">{event.year}</span>
                </div>
                <div className="eventInfo">
                  <span className="eventTag">{event.tag}</span>
                  <h3>{event.title}</h3>
                  <p className="eventMeta">
                    <Clock size={13} aria-hidden="true"/>
                    <span>{event.time}</span>
                    <span className="eventDot" aria-hidden="true">·</span>
                    <MapPin size={13} aria-hidden="true"/>
                    <span>{event.location}</span>
                  </p>
                  <p>{event.description}</p>
                </div>
              </Reveal>))}
          </div>

          <p className="sectionNote">
            <Info size={15} aria-hidden="true"/>
            <span>
              For confirmed admissions arrangements, please contact the Admissions Office rather
              than relying on sample dates.
            </span>
          </p>
        </div>
      </section>

      <CtaBand eyebrow="Stay Connected" title="Be part of" accent="the story." text="Prospective families can begin a conversation with us at any time. We look forward to meeting you." primaryLabel="Admissions Enquiry" primaryHref="/admissions#enquiry" secondaryLabel="Contact the School" secondaryHref="/contact" image="/images/campus-architecture.jpg"/>
    </>);
}
