import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import MobileCTABar from "@/components/MobileCTABar";
import CTASection from "@/components/CTASection";
import ContentPage from "@/components/ContentPage";
import PageHero from "@/components/PageHero";
import { ArrowRight, Clock } from "@/components/Icons";
import { getDocBySegments, getPosts, pathSegments } from "@/lib/content";
import { docMetadata } from "@/lib/doc-metadata";
import { editorialPolicyServed, EDITORIAL_POLICY_PATH } from "@/lib/editorial";
import { breadcrumbSchema } from "@/lib/schema";
import { site } from "@/lib/site";
import {
  coverAlt,
  displayDate,
  getClarionFeed,
  getClarionPost,
  hasReferences,
  internalPath,
  postDescription,
  postJsonLd,
  postPath,
  postTitle,
  postUrl,
  processBody,
} from "@/lib/clarion-blog";

/**
 * /blog/{slug}/ — every blog post on the site, from two sources (ClickUp
 * 1dfjb8ttqkx):
 *
 *  1. The older posts carried over from WordPress (content/posts/*.json). They
 *     were served by app/[...slug] until this route existed; this route now
 *     matches /blog/{slug}/ first, so it renders them with the same
 *     ContentPage and the same metadata (lib/doc-metadata.ts). Unchanged.
 *  2. Posts written and published in Clarion, rendered on the server so the
 *     article, its title, description, canonical and structured data are all
 *     in the first response. These used to exist only inside Clarion's browser
 *     embed at /blog/?post={slug} (now a 301 here, middleware.ts).
 *
 * A local post wins over a Clarion post with the same slug, so no existing URL
 * changes. A Clarion slug published after the last deploy is rendered on first
 * request (dynamicParams); /api/clarion/revalidate refreshes on publish when
 * Clarion's hook is configured, and REVALIDATE is the fallback.
 */

export const dynamicParams = true;
// = REVALIDATE in lib/clarion-blog.ts; a route segment config must be a literal.
export const revalidate = 300;

type Params = { slug: string };

const localPost = (slug: string) => {
  const doc = getDocBySegments(["blog", slug]);
  return doc?.type === "post" ? doc : null;
};

export async function generateStaticParams(): Promise<Params[]> {
  const local = getPosts()
    .map((d) => pathSegments(d.url))
    .filter((seg) => seg.length === 2 && seg[0] === "blog")
    .map((seg) => seg[1]);
  const { posts } = await getClarionFeed();
  const all = new Set([...local, ...posts.map((p) => p.slug)]);
  return [...all].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = localPost(slug);
  if (doc) return docMetadata(doc);

  const post = await getClarionPost(slug);
  if (!post) return {};
  const title = postTitle(post);
  const description = postDescription(post);
  const url = postUrl(post.slug);
  const image = post.cover_image_url ?? site.ogFallback;
  return {
    // As written in Clarion; `absolute` so the layout template does not add
    // " | Marina Harbor Detox" on top.
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      locale: "en_US",
      siteName: site.name,
      title,
      description,
      url,
      publishedTime: post.published_at ?? undefined,
      authors: post.author_name ? [post.author_name] : undefined,
      images: [{ url: image, alt: post.cover_image_url ? coverAlt(post) : `${site.name} facility` }],
    },
    // The layout's twitter block hard-codes the homepage title.
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const doc = localPost(slug);
  if (doc) return <ContentPage doc={doc} />;

  const post = await getClarionPost(slug);
  if (!post) notFound();

  const { posts: feed } = await getClarionFeed();
  // The next posts after this one (wrapping), so every post is linked from
  // other posts and not only from the index.
  const at = feed.findIndex((p) => p.slug === post.slug);
  const more = [1, 2, 3]
    .map((n) => feed[((at < 0 ? -1 : at) + n + feed.length) % feed.length])
    .filter(
      (p, i, all) => p && p.slug !== post.slug && !localPost(p.slug) && all.findIndex((q) => q.slug === p.slug) === i,
    );

  const date = displayDate(post.published_at);
  const reviewer = post.medically_reviewed_by?.trim();
  const reviewerName = reviewer
    ? `${reviewer}${post.medically_reviewed_by_credentials ? `, ${post.medically_reviewed_by_credentials}` : ""}`
    : null;
  const reviewerHref = post.medically_reviewed_by_url?.trim() || null;
  const reviewerPath = reviewerHref ? internalPath(reviewerHref) : null;

  const services = (post.service_page_links ?? [])
    .filter((l): l is { label?: string; url: string } => typeof l?.url === "string" && l.url.length > 0)
    .map((l) => ({ label: l.label?.trim() || l.url, href: internalPath(l.url) ?? l.url }));

  const insurance = post.cta_config?.insurance_verification_url
    ? (internalPath(post.cta_config.insurance_verification_url) ?? post.cta_config.insurance_verification_url)
    : null;
  const assessment = post.cta_config?.self_assessment_url
    ? (internalPath(post.cta_config.self_assessment_url) ?? post.cta_config.self_assessment_url)
    : null;
  const withFor = (href: string, who: string) => `${href}${href.includes("?") ? "&" : "?"}for=${who}`;

  // Sources from Clarion's `sources` field, shown only when the body does not
  // already end in its own References list (every post does today).
  const body = processBody(post.body_html);
  const sources = hasReferences(body)
    ? []
    : (post.sources ?? []).filter((s) => typeof s?.url === "string" && s.url.startsWith("http"));

  const crumbs = [
    { label: "Blog", href: "/blog/" },
    { label: post.title, href: postPath(post.slug) },
  ];
  const jsonLd = postJsonLd(post);
  const schemas = [jsonLd ?? breadcrumbSchema(crumbs)];

  return (
    <>
      {schemas.map((s, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(s).replace(/</g, "\\u003c") }}
        />
      ))}
      <Header />
      <main id="main">
        {/* No photo behind the title: Clarion's covers carry their own
            artwork and lettering, so the cover is shown whole below instead. */}
        <PageHero
          title={post.title}
          crumbs={[{ label: "Blog", href: "/blog/" }]}
          eyebrow="Recovery Blog"
          meta={
            <>
              {date && (
                <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/70">
                  <span className="inline-flex items-center gap-2">
                    <Clock className="h-4 w-4 text-gold-400" />
                    <time dateTime={post.published_at ?? undefined}>{date}</time>
                  </span>
                </p>
              )}
              {(post.author_name || reviewerName || editorialPolicyServed) && (
                <div className="max-w-2xl text-white/80">
                  <div className="article-byline">
                    {post.author_name && <p className="byline-line">Written by {post.author_name}</p>}
                    {reviewerName && (
                      <p className="byline-line">
                        Medically reviewed by{" "}
                        {reviewerPath ? (
                          <Link href={reviewerPath}>{reviewerName}</Link>
                        ) : reviewerHref ? (
                          <a href={reviewerHref} target="_blank" rel="noopener noreferrer">
                            {reviewerName}
                          </a>
                        ) : (
                          reviewerName
                        )}
                      </p>
                    )}
                    {editorialPolicyServed && (
                      <p className="byline-meta">
                        <Link href={EDITORIAL_POLICY_PATH}>Editorial policy</Link>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          }
        />

        <article className="section pt-12 sm:pt-14 lg:pt-16">
          <div className="container-x">
            <div className="container-article">
              <div className="prose-col">
                {post.cover_image_url && (
                  <div className="relative mb-10 aspect-[1200/630] overflow-hidden rounded-3xl bg-navy-100">
                    <Image
                      src={post.cover_image_url}
                      alt={coverAlt(post)}
                      fill
                      priority
                      fetchPriority="high"
                      sizes="(max-width: 1024px) 100vw, 928px"
                      className="object-cover"
                    />
                  </div>
                )}

                <div className="clarion-article" dangerouslySetInnerHTML={{ __html: body }} />

                {sources.length > 0 && (
                  <section aria-labelledby="sources" className="clarion-article">
                    <h2 id="sources">Sources</h2>
                    <ol>
                      {sources.map((s) => (
                        <li key={s.url}>
                          <a href={s.url} target="_blank" rel="noopener noreferrer">
                            {(s.citation || s.url!).replace(/\s*[-–—]\s*https?:\/\/\S+\s*$/, "")}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {(insurance || assessment) && (
                  <div className="mt-14 grid gap-4">
                    {insurance && (
                      <div className="rounded-3xl border border-navy-100 bg-sand-50 p-6 text-center sm:p-8">
                        <p className="font-display text-xl font-bold text-navy-900">
                          Find out what your insurance covers.
                        </p>
                        <div className="mt-5 flex justify-center">
                          <Link href={insurance} className="btn-orange">
                            Verify your insurance
                          </Link>
                        </div>
                      </div>
                    )}
                    {assessment && (
                      <div className="rounded-3xl border border-navy-100 bg-sand-50 p-6 text-center sm:p-8">
                        <p className="font-display text-xl font-bold text-navy-900">
                          Are you seeking help for yourself or a loved one?
                        </p>
                        <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
                          <Link href={withFor(assessment, "self")} className="btn-orange">
                            Myself
                          </Link>
                          <Link
                            href={withFor(assessment, "loved_one")}
                            className="btn-outline-navy"
                           
                          >
                            A loved one
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {services.length > 0 && (
                  <nav aria-labelledby="related-services" className="mt-14">
                    <h2 id="related-services" className="text-2xl font-bold leading-tight text-navy-900">
                      Related services
                    </h2>
                    <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                      {services.map((s) => (
                        <li key={s.href}>
                          <Link
                            href={s.href}
                            className="group flex items-center justify-between gap-4 rounded-2xl border border-navy-100 bg-white p-4 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-card"
                          >
                            <span className="font-semibold text-navy-900">{s.label}</span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-orange-500 transition-transform group-hover:translate-x-1" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </nav>
                )}

                <div className="mt-12 border-t border-navy-100 pt-6">
                  <Link href="/blog/" className="inline-flex items-center gap-2 text-sm font-semibold text-orange-600">
                    <ArrowRight className="h-4 w-4 rotate-180" /> Back to all articles
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </article>

        {more.length > 0 && (
          <section className="border-t border-navy-100 bg-sand-50 section" aria-labelledby="more-articles">
            <div className="container-x">
              <span className="eyebrow">Keep reading</span>
              <h2 id="more-articles" className="mt-3 text-2xl font-bold text-navy-900 sm:text-3xl">
                More from our recovery blog
              </h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {more.map((p) => (
                  <Link
                    key={p.slug}
                    href={postPath(p.slug)}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-card"
                  >
                    <span className="font-semibold text-navy-900">{p.title}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-orange-500 transition-transform group-hover:translate-x-1" />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <CTASection />
      </main>
      <Footer />
      <MobileCTABar />
    </>
  );
}
