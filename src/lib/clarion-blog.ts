import { site } from "@/lib/site";
import { ORGANIZATION_ID } from "@/lib/editorial";

/**
 * Clarion-authored blog posts, fetched on the server and rendered with this
 * site's own templates at /blog/ and /blog/{slug}/ (ClickUp 1dfjb8ttqkx).
 *
 * This replaced the browser embed (blog-embed.v1.js, components/ClarionBlog).
 * The embed rendered posts after page load at /blog/?post={slug}, every one of
 * which carried the blog index's title, description and canonical, so no post
 * could be indexed. Same approach as The Ohio Recovery Collective.
 *
 * The older WordPress-era posts are NOT Clarion posts: they are JSON in
 * content/posts and live at the same /blog/{slug}/ addresses. Where a slug
 * exists in both, the local post wins (see app/blog/[slug]/page.tsx).
 *
 * FRESHNESS. Successful responses are cached under the `clarion` tag for
 * REVALIDATE seconds. /api/clarion/revalidate drops the tag at once when
 * Clarion's publish hook is configured; the timer is the fallback. Next's
 * fetch cache keeps 200s only, so an outage is never cached.
 */

const CLARION_API = site.widgets.clarion.api;
const SITE_KEY = site.widgets.clarion.siteKey;

export const CLARION_TAG = "clarion";

/** Seconds. The fallback refresh when Clarion's publish hook does not fire. */
export const REVALIDATE = 300;

const CACHE: RequestInit = { next: { revalidate: REVALIDATE, tags: [CLARION_TAG] } };
const TIMEOUT_MS = 10_000;
const MAX_PAGES = 20;

export type ClarionFeedPost = {
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image_url: string | null;
  cover_image_alt?: string | null;
  author_name: string | null;
  published_at: string | null;
  meta_title?: string | null;
  seo_meta?: {
    title?: string;
    description?: string;
    json_ld?: unknown;
  } | null;
};

export type ClarionPost = ClarionFeedPost & {
  body_html: string;
  sources?: { n?: number; citation?: string; url?: string }[] | null;
  service_page_links?: { label?: string; url?: string }[] | null;
  cta_config?: {
    phone?: string;
    insurance_verification_url?: string | null;
    self_assessment_url?: string | null;
  } | null;
  medically_reviewed_by?: string | null;
  medically_reviewed_by_credentials?: string | null;
  medically_reviewed_by_url?: string | null;
  medically_reviewed_on?: string | null;
};

/**
 * A build awaits the feed while prerendering, and a static route that runs past
 * 60s fails the deploy. A race rather than an AbortSignal, because Next drops
 * the signal on background revalidation.
 */
function timed(url: string): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  return Promise.race([fetch(url, CACHE), timeout]).finally(() => clearTimeout(timer));
}

export const isSlug = (s: unknown): s is string =>
  typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,199}$/.test(s);

/* -------------------------------------------------------------------------- */
/* Addresses                                                                   */
/* -------------------------------------------------------------------------- */

const HOST = new URL(site.url).hostname.replace(/^www\./, "");
/** https://marinaharbordetox.com or https://www.marinaharbordetox.com, at the start of a URL. */
const OWN_ORIGIN = new RegExp(`^https?://(?:www\\.)?${HOST.replace(/\./g, "\\.")}(?=/|$)`, "i");
/**
 * Clarion builds its JSON-LD against the Vercel preview address
 * (https://marina-harbor-detox.vercel.app). Any *.vercel.app origin is
 * replaced with the live one.
 */
const VERCEL_ORIGIN = /^https?:\/\/[a-z0-9-]+\.vercel\.app(?=\/|#|$)/i;
const CLARION_IMAGE = `${CLARION_API}/blog/public/image/`;

/**
 * Images on this site's own domain, as relative paths. Clarion hands out either
 * its own address or (since this site's rewrite was verified) ours;
 * next.config.mjs rewrites /blog-images/ to Clarion's bytes. Relative so
 * next/image treats them as local and preview deploys load them from
 * themselves.
 */
export function onSiteImage(src: string): string {
  if (src.startsWith(CLARION_IMAGE)) return `/blog-images/${src.slice(CLARION_IMAGE.length)}`;
  return src.replace(OWN_ORIGIN, "");
}

/**
 * A link to one of this site's pages as a relative path ending in a slash, or
 * null when it points somewhere else. Every route here ends in a slash
 * (trailingSlash: true); a link without one costs a 308 on every click.
 */
export function internalPath(href: string): string | null {
  if (!OWN_ORIGIN.test(href)) return null;
  const u = new URL(href.replace(OWN_ORIGIN, site.url));
  const path = u.pathname.endsWith("/") || /\.[a-z0-9]+$/i.test(u.pathname) ? u.pathname : `${u.pathname}/`;
  return `${path}${u.search}${u.hash}`;
}

export const postPath = (slug: string) => `/blog/${slug}/`;
export const postUrl = (slug: string) => `${site.url}${postPath(slug)}`;

/* -------------------------------------------------------------------------- */
/* Fetching                                                                    */
/* -------------------------------------------------------------------------- */

function withSiteImages<T extends ClarionFeedPost>(post: T): T {
  return {
    ...post,
    cover_image_url: post.cover_image_url ? onSiteImage(post.cover_image_url) : null,
  };
}

/**
 * Every published post, newest first. Never throws: `ok: false` means "Clarion
 * was unreachable", which callers must not present as "there are no posts".
 */
export async function getClarionFeed(): Promise<{ ok: boolean; posts: ClarionFeedPost[] }> {
  try {
    const posts: ClarionFeedPost[] = [];
    const seen = new Set<string>();
    let cursor: string | null = null;

    for (let page = 0; page < MAX_PAGES; page++) {
      const url = new URL(`${CLARION_API}/blog/public/feed`);
      url.searchParams.set("site_key", SITE_KEY);
      url.searchParams.set("limit", "50");
      if (cursor) url.searchParams.set("cursor", cursor);

      const res = await timed(url.toString());
      if (!res.ok) throw new Error(`feed ${res.status}`);
      const body = (await res.json()) as { posts?: ClarionFeedPost[]; next_cursor?: string | null };
      posts.push(
        ...(body.posts ?? [])
          .filter((p) => isSlug(p?.slug) && typeof p.title === "string")
          .map(withSiteImages),
      );

      const next = body.next_cursor ?? null;
      if (!next || seen.has(next)) break;
      seen.add(next);
      cursor = next;
    }
    return { ok: true, posts };
  } catch (e) {
    // Loud on purpose: a build with no posts looks the same as Clarion having none.
    console.warn("[clarion] blog feed unavailable", e);
    return { ok: false, posts: [] };
  }
}

/**
 * One published post, or null when Clarion says it does not exist. Throws when
 * Clarion cannot be reached, so a real post is never answered with a 404 (and
 * a cached 404 at that) because the API blinked.
 */
export async function getClarionPost(slug: string): Promise<ClarionPost | null> {
  if (!isSlug(slug)) return null;
  const url = new URL(`${CLARION_API}/blog/public/post`);
  url.searchParams.set("site_key", SITE_KEY);
  url.searchParams.set("slug", slug);

  const res = await timed(url.toString());
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`[clarion] post fetch failed (${res.status})`);
  const post = (await res.json()) as ClarionPost;
  if (!isSlug(post?.slug) || typeof post.body_html !== "string") return null;
  return withSiteImages(post);
}

/* -------------------------------------------------------------------------- */
/* What a page shows                                                           */
/* -------------------------------------------------------------------------- */

/**
 * The <title>, exactly as written in Clarion (seo_meta.title / meta_title).
 * Used with `title: { absolute }` so the layout template does not append the
 * brand a second time.
 */
export function postTitle(p: ClarionFeedPost): string {
  return (p.seo_meta?.title || p.meta_title || p.title).trim();
}

export function postDescription(p: ClarionFeedPost): string | undefined {
  return (p.seo_meta?.description || p.excerpt || "").trim() || undefined;
}

/** Never empty: an image link with no alt text is read out as its URL. */
export function coverAlt(p: ClarionFeedPost): string {
  return p.cover_image_alt?.trim() || p.title;
}

export function displayDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "America/Los_Angeles",
      });
}

/** YYYY-MM-DD, for the sitemap's lastmod. */
export function isoDay(iso: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
}

type Node = Record<string, unknown>;
const typeOf = (n: Node): string[] => {
  const t = n["@type"];
  return Array.isArray(t) ? t.map(String) : typeof t === "string" ? [t] : [];
};
const ARTICLE_TYPES = ["Article", "BlogPosting", "NewsArticle", "MedicalScholarlyArticle"];

/**
 * Clarion's JSON-LD, with this site's addresses.
 *
 * - Clarion builds every @id and url on marina-harbor-detox.vercel.app; all of
 *   them move to the live domain.
 * - It writes post and blog URLs without the trailing slash this site uses, so
 *   every @id and url would name a URL that 308s to the canonical one.
 * - Its organization @id becomes the one the root layout uses
 *   (`${site.url}/#organization`), so the facility is described once.
 * - `reviewedBy` belongs on the MedicalWebPage, never the Article: if Clarion
 *   ever puts it on the BlogPosting it is moved to the page node.
 */
export function postJsonLd(post: ClarionPost): unknown | null {
  const ld = post.seo_meta?.json_ld;
  if (!ld || typeof ld !== "object") return null;

  const fixUrl = (raw: string): string => {
    const s = raw.replace(VERCEL_ORIGIN, site.url).replace(OWN_ORIGIN, site.url);
    if (s === site.url || s === `${site.url}/`) return `${site.url}/`;
    if (s === `${site.url}#organization` || s === `${site.url}/#organization`) return ORGANIZATION_ID;
    // https://www.marinaharbordetox.com/blog/slug#article -> .../blog/slug/#article
    return s.replace(
      new RegExp(`^(${site.url.replace(/[.]/g, "\\.")}/blog(?:/[a-z0-9-]+)?)(#.*)?$`),
      (_, path: string, hash = "") => `${path}/${hash}`,
    );
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return fixUrl(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, walk(val)]));
    }
    return v;
  };
  const out = walk(ld) as Node;

  const graph = Array.isArray(out["@graph"]) ? (out["@graph"] as Node[]) : null;
  if (graph) {
    const page = graph.find((n) => typeOf(n).includes("MedicalWebPage"));
    for (const n of graph) {
      if (!typeOf(n).some((t) => ARTICLE_TYPES.includes(t)) || !("reviewedBy" in n)) continue;
      if (page && !page.reviewedBy) page.reviewedBy = n.reviewedBy;
      delete n.reviewedBy;
      if ("lastReviewed" in n) {
        if (page && !page.lastReviewed) page.lastReviewed = n.lastReviewed;
        delete n.lastReviewed;
      }
    }
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* The body                                                                    */
/* -------------------------------------------------------------------------- */

function anchor(text: string): string {
  return (
    text
      .replace(/<[^>]+>/g, "")
      .replace(/&[a-z#0-9]+;/gi, " ")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "section"
  );
}

/** Whether the body already carries its own References section. */
export function hasReferences(html: string): boolean {
  return /<h[2-4][^>]*>\s*(references|sources)\s*<\/h[2-4]>/i.test(html);
}

/**
 * Prepares `body_html` for `dangerouslySetInnerHTML`. Clarion is trusted; the
 * stripping is defence in depth.
 *
 * - The page's one H1 is the post title in the hero, so any h1 in the body
 *   becomes an h2.
 * - Every h2/h3 gets an id (Clarion's own where it set one), so the post's
 *   table of contents and outside links can land on a section.
 * - Links to this site (absolute or root-relative) become relative paths with
 *   a trailing slash, so none of them hits a 308.
 * - In the References list, a bare-URL link takes the citation text as its
 *   link text.
 * - Tables scroll sideways inside their own box instead of widening the page.
 * - Body images get alt text, lazy loading, and this site's image address as
 *   a relative path (so a preview deploy loads its own copy).
 */
export function processBody(html: string): string {
  const used = new Set<string>();
  return html
    .split(CLARION_IMAGE)
    .join("/blog-images/")
    .replace(/<(script|style|iframe|object|embed)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|iframe|object|embed)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /(href|src|xlink:href|action|formaction)\s*=\s*(["']?)\s*(?:javascript|vbscript|data:text\/html)[^"'\s>]*\2/gi,
      '$1="#"',
    )
    .replace(/<(\/?)h1\b/gi, "<$1h2")
    .replace(/<(h[23])\b([^>]*)>([\s\S]*?)<\/\1>/gi, (_, tag: string, attrs: string, inner: string) => {
      const own = attrs.match(/\sid\s*=\s*"([^"]+)"/i)?.[1];
      const base = own ?? anchor(inner);
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      return `<${tag}${attrs.replace(/\s+id\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, "")} id="${id}">${inner}</${tag}>`;
    })
    .replace(/\shref="([^"]+)"/gi, (whole, href: string) => {
      const path = internalPath(href) ?? relativeWithSlash(href);
      return path ? ` href="${path}"` : whole;
    })
    .replace(/(\ssrc=")([^"]+)"/gi, (_, lead: string, src: string) => `${lead}${onSiteImage(src)}"`)
    .replace(/<table\b/gi, '<div class="table-scroll"><table')
    .replace(/<\/table>/gi, "</table></div>")
    .replace(/<img\b([^>]*?)\/?>/gi, (_, attrs: string) => {
      let a = attrs;
      if (!/\salt\s*=/i.test(a)) a += ' alt=""';
      if (!/\sloading\s*=/i.test(a)) a += ' loading="lazy"';
      if (!/\sdecoding\s*=/i.test(a)) a += ' decoding="async"';
      return `<img${a}>`;
    })
    .replace(/<p>\s*<\/p>/gi, "")
    .replace(/<li\b[^>]*>[\s\S]*?<\/li>/gi, (li: string, offset: number, all: string) =>
      inReferences(all, offset) ? citationLink(li) : li,
    );
}

/**
 * A root-relative link to one of this site's pages without its trailing slash
 * (`/blog/some-post`), which 308-redirects to the `/` version. Only plain
 * paths: one with a file extension, `?` or `#` is left alone, and so is
 * anything that is not root-relative.
 */
function relativeWithSlash(href: string): string | null {
  if (!/^\/(?!\/)/.test(href) || /[?#]/.test(href) || href.endsWith("/")) return null;
  if (/\.[a-z0-9]+$/i.test(href)) return null;
  return `${href}/`;
}

/* -------------------------------------------------------------------------- */
/* References                                                                  */
/* -------------------------------------------------------------------------- */

const sameUrl = (a: string, b: string) =>
  a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();
const decodeAmp = (s: string) => s.replace(/&amp;/g, "&");

/** Whether the <li> at `offset` sits in the list under the References heading, or is a `refN` entry. */
function inReferences(html: string, offset: number): boolean {
  if (/^<li\b[^>]*\sid=("|')ref\d+\1/i.test(html.slice(offset, offset + 200))) return true;
  const heading = html.slice(0, offset).search(/<h[2-4][^>]*>\s*references\s*<\/h[2-4]>(?![\s\S]*<h[2-4]\b)/i);
  return heading !== -1;
}

/**
 * One References entry. Where Clarion renders a source as `Citation text. -
 * <a>https://…</a>`, the link text is the bare URL; such a link takes the
 * citation text before it as its text. A leading `[n]` marker stays outside
 * the link; rel and target are kept.
 */
function citationLink(li: string): string {
  return li.replace(
    /^(<li\b[^>]*>\s*(?:<p\b[^>]*>)?)((?:(?!<\/?(?:a|p|li)\b)[\s\S])*?)(<a\b[^>]*\shref=("|')([^"']+)\4[^>]*>)\s*([^<]+?)\s*<\/a>/i,
    (whole, open: string, before: string, aOpen: string, _q: string, href: string, text: string) => {
      if (!sameUrl(decodeAmp(text), decodeAmp(href))) return whole;
      const marker = before.match(/^\s*(\[\d+\]\s*)/)?.[1] ?? "";
      const citation = before
        .slice(marker.length)
        .replace(/\s*[-–—]\s*$/, "")
        .trim();
      if (citation.replace(/<[^>]+>/g, "").trim()) return `${open}${marker}${aOpen}${citation}</a>`;
      try {
        return `${open}${before}${aOpen}${new URL(decodeAmp(href)).hostname.replace(/^www\./, "")}</a>`;
      } catch {
        return whole;
      }
    },
  );
}
