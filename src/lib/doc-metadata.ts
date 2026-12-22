import type { Metadata } from "next";
import { pageTitle, pageTitleText, postTitle } from "@/lib/title";
import { type Doc, leadImage } from "@/lib/content";
import { site } from "@/lib/site";

/**
 * Metadata for a page or post from content/ (the archived WordPress content).
 * Shared by app/[...slug] (pages) and app/blog/[slug] (the older posts, which
 * live at /blog/{slug}/ beside the Clarion ones), so both render exactly the
 * tags they always have.
 */
export function docMetadata(doc: Doc): Metadata {
  const img = leadImage(doc);
  // MH-21 — the archived URLs carry a trailing slash, but this build serves the
  // slashless form and 308-redirects the slash form, so emitting `/about/` pointed
  // both the canonical and og:url at a redirect. A canonical that redirects is the
  // defect V0067 flags on Laguna; strip it so the tag is self-referential and
  // agrees with sitemap.ts, which already emits the slashless form.
  //
  // This does NOT pre-empt MH-35 (the portfolio-wide trailing-slash decision). If
  // that lands on trailing slashes, set `trailingSlash: true` in next.config.mjs —
  // Next then serves and emits the slash form, and canonical + sitemap follow
  // automatically because both derive from the same pathname.
  const canonicalPath = new URL(doc.url).pathname.replace(/\/$/, "") || "/";
  // Thin transactional confirmation page shouldn't appear in search results.
  const noindex = canonicalPath === "/thank-you";
  // Posts: seoTitle when set, else the existing title field, with the 60-char
  // brand rule (ClickUp 1dfjb8tm5yn). Pages keep the 70-char pageTitle rule.
  const isPost = doc.type === "post";
  const titleText = isPost ? postTitle(doc.seoTitle?.trim() || doc.title) : pageTitleText(doc.title);
  return {
    title: isPost ? { absolute: titleText } : pageTitle(doc.title),
    description: doc.metaDescription,
    alternates: { canonical: canonicalPath },
    robots: noindex ? { index: false, follow: true } : undefined,
    // The layout's twitter block hard-codes the homepage title; a page-level
    // object replaces it wholesale, so restate card and image too.
    twitter: {
      card: "summary_large_image",
      title: titleText,
      description: doc.metaDescription,
      images: [img ?? site.ogFallback],
    },
    openGraph: {
      title: titleText,
      description: doc.metaDescription,
      url: canonicalPath,
      type: doc.type === "post" ? "article" : "website",
      // Defining openGraph here stops the root layout's images from being
      // inherited, so pages with no usable hero need the fallback spelled out.
      images: [img ?? site.ogFallback],
    },
  };
}
