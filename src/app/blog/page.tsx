import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import MobileCTABar from "@/components/MobileCTABar";
import CTASection from "@/components/CTASection";
import PageHero from "@/components/PageHero";
import { ArrowRight } from "@/components/Icons";
import { getDocBySegments } from "@/lib/content";
import { site } from "@/lib/site";
import { coverAlt, displayDate, getClarionFeed, postPath } from "@/lib/clarion-blog";

/**
 * Blog index.
 *
 * Posts are written and published in Clarion and rendered here on the server,
 * each card a real <a href> to the post's own page at /blog/{slug}/ (ClickUp
 * 1dfjb8ttqkx). This replaced Clarion's browser embed, which put no post in
 * the HTML and kept every post at /blog/?post={slug} under this page's
 * canonical, so none could be indexed. Those old addresses 301 to the new ones
 * (middleware.ts). The older WordPress-era posts stay on /blog/archive/.
 */

// Clarion's publish hook refreshes this at once; this is the fallback.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Recovery Blog — Addiction & Recovery Resources",
  description:
    "Expert articles on addiction, detox, and recovery from the clinical team at Marina Harbor Detox in San Francisco.",
  alternates: { canonical: "/blog" },
  openGraph: { images: ["/images/photos/lounge-bay-view.jpg"] },
};

export default async function BlogIndex() {
  const feed = await getClarionFeed();
  // A Clarion post whose slug an older local post already uses is not shown:
  // /blog/{slug}/ serves the local one (app/blog/[slug]/page.tsx).
  const posts = feed.posts.filter((p) => !getDocBySegments(["blog", p.slug]));

  return (
    <>
      <Header />
      <main id="main">
        <PageHero
          title="Recovery News & Resources"
          eyebrow="The Latest"
          lead="Insights on addiction, detox, and lasting recovery from our clinical team."
          align="center"
        />

        <section className="section">
          <div className="container-x">
            {posts.length > 0 ? (
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {posts.map((post) => {
                  const date = displayDate(post.published_at);
                  return (
                    <li key={post.slug} className="flex">
                      <article className="group relative flex flex-1 flex-col overflow-hidden rounded-3xl border border-navy-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card">
                        {post.cover_image_url && (
                          // Clarion draws its covers at 1200x630 with the
                          // headline near the left edge; matching that shape
                          // shows all of the artwork.
                          <div className="relative aspect-[1200/630] overflow-hidden bg-navy-100">
                            <Image
                              src={post.cover_image_url}
                              alt={coverAlt(post)}
                              fill
                              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                              className="object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          </div>
                        )}
                        <div className="flex flex-1 flex-col p-6">
                          {date && (
                            <time dateTime={post.published_at ?? undefined} className="text-xs text-navy-900/50">
                              {date}
                            </time>
                          )}
                          <h2 className="mt-2 text-lg font-bold leading-snug text-navy-900 group-hover:text-navy-700">
                            {/* The whole card is clickable through this link's
                                ::after; the link itself is a real <a href>, so
                                the post is crawlable from here. */}
                            <Link href={postPath(post.slug)} className="after:absolute after:inset-0 after:content-['']">
                              {post.title}
                            </Link>
                          </h2>
                          {post.excerpt && (
                            <p className="mt-3 flex-1 text-sm leading-relaxed text-navy-900/65">{post.excerpt}</p>
                          )}
                          <span
                            aria-hidden
                            className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-orange-600"
                          >
                            Read article <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                          </span>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mx-auto max-w-xl rounded-3xl border border-navy-100 bg-sand-50 p-8 text-center">
                <p className="font-display text-lg font-bold text-navy-900">
                  {feed.ok ? "New articles are on their way" : "Our latest articles aren’t loading"}
                </p>
                <p className="mt-3 leading-relaxed text-navy-900/70">
                  {feed.ok
                    ? "In the meantime, our full library is in the archive."
                    : "Please try again in a few minutes, or call us and we will answer your question directly. Our full library is always available in the archive."}
                </p>
                <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link href="/blog/archive/" className="btn-navy">
                    Browse the article archive <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a href={site.phones.primary.href} className="btn-outline-navy" suppressHydrationWarning>
                    Call {site.phones.primary.label}
                  </a>
                </div>
              </div>
            )}

            {/* Link to the legacy WordPress article library, still live at its
                original URLs and preserved for SEO. */}
            <div className="mt-12 border-t border-navy-100 pt-8 text-center">
              <p className="text-sm text-navy-900/60">Looking for an older article?</p>
              <Link
                href="/blog/archive"
                className="group mt-2 inline-flex items-center gap-2 text-sm font-semibold text-orange-600 hover:text-orange-700"
              >
                Browse our full archive
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </section>

        <CTASection />
      </main>
      <Footer />
      <MobileCTABar />
    </>
  );
}
