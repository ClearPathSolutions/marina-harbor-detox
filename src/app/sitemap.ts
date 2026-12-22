import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { BIO_SLUGS, CANONICAL_AT_PARENT, getAllDocs, networkLeadership, pathSegments, postDate } from "@/lib/content";
import { editorialPolicyReady } from "@/lib/editorial";
import { getClarionFeed, isoDay } from "@/lib/clarion-blog";

// Clarion blog posts are published at any time, not on deploy, so the sitemap
// regenerates in the background (= REVALIDATE in lib/clarion-blog.ts; a route
// segment config must be a literal). /api/clarion/revalidate refreshes it at
// once when Clarion's publish hook is configured. Because it now also runs
// outside a build, content/ is traced into its function (next.config.mjs,
// outputFileTracingIncludes).
export const revalidate = 300;

// MH-35 — every submitted URL must be the trailing-slash form, which is what
// this build now serves (next.config.mjs `trailingSlash: true`) and what the
// canonical tags emit. A sitemap that lists the slashless form would submit 117
// URLs that each 308, which is the "canonical pointing at a redirect" defect in
// reverse and exactly what MH-36's acceptance criterion forbids.
const url = (path = "") => `${site.url}/${path ? `${path}/` : ""}`;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: url(), changeFrequency: "weekly", priority: 1 },
    { url: url("blog"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("blog/archive"), changeFrequency: "monthly", priority: 0.6 },
  ];

  // Bio JSON is content, not a route: the facility team redirects to /about/team,
  // so those URLs must not be submitted.
  const bios = new Set(BIO_SLUGS);
  entries.push({ url: url("about/team"), changeFrequency: "monthly", priority: 0.7 });

  // Network-leadership bios have pages and are linked from /about/team. Those
  // that canonicalise to the group's original on quadranthealthgroup.com are
  // NOT submitted: a sitemap URL whose canonical points elsewhere is reported
  // as an incorrect sitemap page.
  for (const m of networkLeadership()) {
    if (CANONICAL_AT_PARENT[m.slug]) continue;
    entries.push({ url: url(`about/team/${m.slug}`), changeFrequency: "yearly", priority: 0.4 });
  }

  for (const doc of getAllDocs()) {
    const path = pathSegments(doc.url).join("/");
    if (!path || path === "blog" || bios.has(doc.slug)) continue;
    // /thank-you is rendered noindex (src/app/[...slug]/page.tsx); a noindex
    // URL in the sitemap is reported as an incorrect sitemap page.
    if (path === "thank-you") continue;
    entries.push({
      url: url(path),
      changeFrequency: doc.type === "post" ? "monthly" : "monthly",
      priority: doc.type === "post" ? 0.6 : 0.7,
      lastModified: postDate(doc)?.iso,
    });
  }

  // Clarion blog posts at /blog/{slug}/ (ClickUp 1dfjb8ttqkx), lastmod = the
  // day each was published. A slug an older local post already uses is that
  // post's page, listed above. A feed Clarion could not serve leaves the posts
  // out of this one render (getClarionFeed logs it) rather than failing a
  // deploy over a blog API outage; the next regeneration puts them back.
  const listed = new Set(entries.map((e) => e.url));
  const feed = await getClarionFeed();
  for (const post of feed.posts) {
    const lastModified = isoDay(post.published_at);
    // A post with no publish date is not one Clarion serves as published.
    if (!lastModified || listed.has(url(`blog/${post.slug}`))) continue;
    entries.push({ url: url(`blog/${post.slug}`), changeFrequency: "monthly", priority: 0.6, lastModified });
  }

  // Standard legal pages (src/lib/legal.ts): bespoke routes with no content JSON.
  entries.push(
    { url: url("privacy-policy"), changeFrequency: "yearly", priority: 0.3 },
    { url: url("notice-of-privacy-practices"), changeFrequency: "yearly", priority: 0.3 },
    { url: url("sms-terms"), changeFrequency: "yearly", priority: 0.3 },
    { url: url("terms-of-service"), changeFrequency: "yearly", priority: 0.3 },
  );

  // Bespoke route with no content JSON; submitted only once it may be indexed
  // (signed off in lib/editorial.ts). Previews render it noindex, so it stays
  // out of their sitemap too.
  if (editorialPolicyReady) {
    entries.push({ url: url("editorial-policy"), changeFrequency: "yearly", priority: 0.3 });
  }

  return entries;
}
