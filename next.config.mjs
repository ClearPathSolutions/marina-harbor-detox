/** @type {import('next').NextConfig} */
import fs from "fs";
import path from "path";

// Blog posts moved from WordPress's /YYYY/MM/DD/<slug>/ to /blog/<slug>/
// (2026-11-13). Each post's JSON keeps its publish date in `date`, so the old
// URL is rebuilt from date + slug and permanently redirected to the new one.
// Read from content/posts at build time, so a newly added post gets its
// redirect without anyone editing this file.
function datedPostRedirects() {
  const dir = path.join(process.cwd(), "content", "posts");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .filter((d) => d.date && /\/blog\/[^/]+\/$/.test(d.url))
    .map((d) => {
      const slug = d.url.replace(/\/$/, "").split("/").pop();
      return {
        source: `/${d.date.replace(/-/g, "/")}/${slug}`,
        destination: `/blog/${slug}/`,
        permanent: true,
      };
    });
}

// MH-31 — security headers.
//
// CSP ships in REPORT-ONLY first, deliberately: this site loads several third
// parties (Google tags, Trustindex reviews, the Maps embed) and a blocking
// policy that is even slightly wrong takes the reviews wall or the map down
// silently. Watch the violation reports, then rename the header to
// "Content-Security-Policy" once it is clean.
//
// Allowed origins correspond to what the code actually loads:
//   googletagmanager.com / google-analytics.com  — Analytics.tsx (GA4, Ads via gtag.js)
//   connect.facebook.net / facebook.com          — Analytics.tsx (Meta Pixel)
//   cdn.trustindex.io                            — Reviews.tsx
//   google.com/maps, gstatic.com                 — ConsentMap.tsx
// 'unsafe-inline' is required in script-src because Next injects inline
// bootstrap scripts and the consent-default snippet must run before gtag loads.
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://cdn.trustindex.io https://*.tctm.co https://www.clarionlabs.ai",
  "style-src 'self' 'unsafe-inline' https://cdn.trustindex.io https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://api.clarionlabs.ai https://www.google-analytics.com https://www.googletagmanager.com https://www.facebook.com https://cdn.trustindex.io https://*.googleusercontent.com https://maps.gstatic.com https://*.tctm.co",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://www.google-analytics.com https://www.googletagmanager.com https://connect.facebook.net https://cdn.trustindex.io https://*.tctm.co https://api.clarionlabs.ai https://www.clarionlabs.ai",
  "frame-src https://www.google.com https://maps.google.com https://cdn.trustindex.io",
  // NOTE: `upgrade-insecure-requests` is ignored in a report-only policy and
  // logs a console warning, so it is omitted here. Add it back when this is
  // promoted to the enforcing `Content-Security-Policy` header.
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy-Report-Only", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Nothing on this site needs these capabilities; deny them by default.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=()",
  },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,

  // MH-35 — trailing slash, settled for THIS site to match production.
  //
  // Production (WP Engine) is trailing-slash canonical: /about/ serves 200 and
  // /about 301s to it, and that is the form Google has indexed and every inbound
  // link uses. This build was the exact inverse — /about served 200 and /about/
  // 308'd — so at cutover every organic entry point and every backlink would have
  // landed on a redirect. Measured on 7 sampled paths before the change:
  //   production   no-slash 301  slash 200
  //   this build   no-slash 200  slash 308
  // Matching production is the lower-risk direction (MH-35's own stated default)
  // because it preserves existing links rather than asking Google to re-learn
  // 117 URLs during a migration.
  //
  // Canonical, og:url and sitemap.ts all derive from the same pathname, so they
  // follow from this one line — see the verification note in MH-36.
  trailingSlash: true,
  images: {
    formats: ["image/avif", "image/webp"],
    // Portal headshots (/about/team). All three people currently come back with
    // photoUrl null, but next/image throws on an unconfigured remote host — so
    // this has to be here BEFORE anyone uploads one, not after it breaks.
    remotePatterns: [
      { protocol: "https", hostname: "support.quadranthealthgroup.com", pathname: "/**" },
    ],
    // Sizes tuned for the layout's breakpoints to keep payloads small.
    deviceSizes: [360, 420, 640, 768, 1024, 1280, 1536, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 200, 256, 384],
  },
  // The blog post route and the sitemap read content/ (the older posts and
  // pages) and regenerate on the server every 5 minutes for Clarion posts
  // (ClickUp 1dfjb8ttqkx), so content/ must be in their functions too, not
  // only read at build time.
  outputFileTracingIncludes: {
    "/blog/[slug]": ["./content/**/*.json"],
    "/sitemap.xml": ["./content/**/*.json"],
  },

  // Clarion blog images are served from this domain: Clarion's embed is told
  // (once it verifies this rule) to use /blog-images/<key>, and this hands the
  // same bytes back (no redirect), so the image address and any image-search
  // credit are this site's, not api.clarionlabs.ai.
  async rewrites() {
    return [
      {
        source: "/blog-images/:path*",
        destination: "https://api.clarionlabs.ai/blog/public/image-inline/:path*",
      },
    ];
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  // MH-36 — the cutover redirect map.
  //
  // Unblocked by MH-35 above: this map is written in the trailing-slash form
  // because that is now what the build serves and what production already uses.
  // Destinations MUST carry the slash — "/about/team#x" would 308 again and
  // produce the redirect chain MH-36's acceptance criterion forbids (measured:
  // /about/alicia-joslin/ -> 308 -> /about/team#alicia-joslin -> 308).
  //
  // Re-verified 2026-11-13 against every published WordPress post and page (WP
  // REST + Yoast sitemaps from the still-running WP Engine install): every old
  // URL now resolves 200 or redirects once, with no chains. Posts now redirect
  // from their dated URL to /blog/<slug>/; pages are unchanged.
  async redirects() {
    return [
      // The team is one page now, not one page per person. These three URLs are
      // live on production with accumulated equity, so they redirect to the
      // matching anchor rather than 404. Permanent — they are not coming back.
      ...["alicia-joslin", "gus-saadeh", "ashley-hurtado"].map((slug) => ({
        source: `/about/${slug}`,
        destination: `/about/team/#${slug}`,
        permanent: true,
      })),

      // Staff who left before cutover. Their WordPress bios were indexed and
      // 404'd after cutover (found 2026-11-11 from the Wayback Machine). They
      // point at the team hub, never at another person's bio.
      ...[
        "carla-corona",
        "david-smith-md",
        "jessica-hassan-rn",
        "michael-dillingham-md",
        "sharon-valentino-lmft",
        "trevor-amador",
      ].map((slug) => ({
        source: `/about/${slug}`,
        destination: "/about/team/",
        permanent: true,
      })),

      // Substance detox pages sat at the root on WordPress and now live under
      // /what-we-offer/. They 404'd after cutover; these are high-intent
      // ranking pages, so each goes to its exact new address.
      ...[
        "benzodiazepines-detox",
        "cocaine-detox",
        "heroin-detox",
        "meth-detox",
        "prescription-drugs-detox",
      ].map((slug) => ({
        source: `/${slug}`,
        destination: `/what-we-offer/${slug}/`,
        permanent: true,
      })),

      // WordPress archive URLs (paginated blog, categories, tags) have no
      // route in the rebuild. Wildcarded so any other archive URL lands too.
      { source: "/blog/:n(\\d+)", destination: "/blog/", permanent: true },
      { source: "/category/:slug*", destination: "/blog/", permanent: true },
      { source: "/tag/:slug*", destination: "/blog/", permanent: true },

      // The facility tour moved from /facility/ to /tour/. Permanent, so the
      // indexed URL and its inbound links pass their equity to the new slug.
      { source: "/facility", destination: "/tour/", permanent: true },

      // The three 2021-08-26 posts are empty WordPress stubs — title and heading,
      // no post body, two titles truncated mid-phrase. Dropping them from the
      // build was correct; porting them would publish thin duplicate-boilerplate
      // pages onto a YMYL healthcare site. Targets are the ones recommended in
      // MH-18-missing-pages-findings.md §3. NOTE: the dual-diagnosis target
      // inherits D-6 (licensure scope for that page is still unconfirmed).
      {
        source: "/2021/08/26/depression-anxiety-and-substance",
        destination: "/what-we-offer/dual-diagnosis/",
        permanent: true,
      },
      {
        source: "/2021/08/26/marina-harbor-detox",
        destination: "/",
        permanent: true,
      },
      {
        source: "/2021/08/26/the-importance-of-in-person-addiction",
        destination: "/what-we-offer/inpatient-rehab-san-francisco/",
        permanent: true,
      },

      // Every post's old dated WordPress URL -> /blog/<slug>/ (see above).
      ...datedPostRedirects(),

      // Old URL variants that GSC still shows getting impressions. Each one
      // 404'd; each goes straight to the article's current /blog/ URL, never
      // via its dated URL, so there is only one hop.
      {
        source: "/2026/07/17/codeine-syrup",
        destination: "/blog/codeine-cough-syrup/",
        permanent: true,
      },
      {
        source: "/2026/05/08/why-heroin-withdrawal-so-difficult",
        destination: "/blog/why-heroin-withdrawal-is-so-difficult/",
        permanent: true,
      },
      {
        source: "/2023/09/22/mixing-benadryl-and-alcohol-is-a-recipe-for-danger",
        destination: "/blog/benadryl-and-alcohol/",
        permanent: true,
      },

      // WordPress ad landing pages. They were noindex on WP, so they carry no
      // rankings, but ads or bookmarks may still point at them, so they get a
      // landing spot instead of a 404. lp-2 was the insurance pitch, so it goes
      // to admissions; the rest were copies of the homepage pitch.
      { source: "/lp-2", destination: "/admission/", permanent: true },
      ...["lp-1", "lp-3", "lp-recovery"].map((slug) => ({
        source: `/${slug}`,
        destination: "/",
        permanent: true,
      })),

      // Careers lives on ADP Workforce Now, not on this site. Temporary (307) on
      // purpose: ADP job-board URLs change when the account is reconfigured, and
      // a 308 would be cached by browsers and point at a dead link indefinitely.
      {
        source: "/careers",
        destination:
          "https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=e1094ba9-8b93-4f55-9dab-3102a4eaaa49&ccId=19000101_000001&lang=en_US",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
