import { Navigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import Image from "@/components/ui/Image";
import Link from "@/components/ui/AppLink";
import Seo from "@/components/ui/Seo";
import PageHero from "@/components/site/PageHero";
import Reveal from "@/components/site/Reveal";
import { news } from "@/data/site";

export default function ArticlePage() {
  const { slug } = useParams();
  const article = news.find((item) => item.slug === slug);

  if (!article) {
    return <Navigate to="/404" replace />;
  }

  const related = news.filter((item) => item.slug !== article.slug).slice(0, 2);

  return (
    <>
      <Seo title={`${article.title} (Sample story)`} description={article.excerpt} />
      <PageHero
        eyebrow={`${article.category} · Sample story`}
        title={article.title}
        description={article.excerpt}
        image={article.image}
        imageAlt={article.imageAlt}
        current={article.title}
        parentLabel="News & Events"
        parentHref="/news"
      />

      <article className="section">
        <div className="container articleBodyWrap">
          <p className="sampleNotice">
            <Info size={15} aria-hidden="true" />
            <span>
              Sample article for layout only. This is not an official school announcement. It will
              be replaced by verified school news.
            </span>
          </p>

          <p className="storyMeta" style={{ marginBottom: 22 }}>
            <time dateTime={article.date}>{article.dateLabel}</time>
            <span aria-hidden="true">·</span>
            <span>{article.readTime}</span>
            <span aria-hidden="true">·</span>
            <span>Placeholder content</span>
          </p>

          <Reveal className="prose">
            {article.body.map((paragraph) => (
              <p key={paragraph.slice(0, 32)}>{paragraph}</p>
            ))}
          </Reveal>

          <div className="articleBack">
            <Link href="/news" className="btn btn--navy">
              <ArrowLeft size={16} aria-hidden="true" />
              All news &amp; events
            </Link>
            <Link href="/admissions#enquiry" className="btn btn--text">
              Admissions Enquiry
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </article>

      {related.length > 0 ? (
        <section className="section section--ivory" aria-labelledby="more-stories-title">
          <div className="container">
            <div className="sectionHeading">
              <div className="sectionHeadingMain">
                <p className="eyebrow">More Stories</p>
                <h2 id="more-stories-title" className="sectionTitle">
                  Keep <em>reading.</em>
                </h2>
              </div>
              <div className="sectionHeadingAction">
                <Link href="/news" className="btn btn--outlineNavy">
                  View All Stories
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div
              className="newsArchiveGrid"
              style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}
            >
              {related.map((item, index) => (
                <Reveal key={item.slug} as="article" className="archiveCard" delay={index * 90}>
                  <Link href={`/news/${item.slug}`} className="archiveCardLink">
                    <div className="archiveMedia">
                      <Image
                        src={item.image}
                        alt={item.imageAlt}
                        fill
                        sizes="(max-width: 720px) 100vw, 40vw"
                        className="coverImage"
                      />
                      <span className="sampleBadge">Sample story</span>
                    </div>
                    <div className="archiveBody">
                      <p className="storyMeta">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={item.date}>{item.dateLabel}</time>
                      </p>
                      <h2>{item.title}</h2>
                      <p>{item.excerpt}</p>
                      <span className="storyLink">
                        Read the story
                        <ArrowRight size={15} aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
