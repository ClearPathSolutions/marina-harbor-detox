/**
 * Visible-H1 overrides for blog posts, keyed by the post's URL slug
 * (/blog/<slug>/).
 *
 * Semrush flagged these posts because the visible <h1> was word-for-word the
 * same as the <title> (no brand suffix fits on these longer titles, so the two
 * matched exactly). Only the H1 shown on the page changes here: the <title>,
 * meta description, URL, og/twitter titles, schema headline and the post JSON
 * in content/posts are all left as they were.
 *
 * Rules for an entry: keep the post's main keyword and meaning, make no new
 * claims, no brand name, 70 characters or fewer, Title Case like the site's
 * other headings. Rendered as `h1Override(doc) ?? doc.h1` in ContentPage.
 */
export const H1_OVERRIDES: Record<string, string> = {
  "codeine-cough-syrup": "Codeine Cough Syrup Effects, Risks, and Getting Detox Help",
  "what-comprehensive-addiction-treatment-includes": "What's Included in Comprehensive Addiction Treatment",
  "how-meth-affects-the-brain": "How Meth Addiction Affects the Brain",
  "prescription-drug-withdrawal-timeline": "Prescription Drug Withdrawal Timeline: How Long It Lasts",
  "holistic-addiction-treatment-san-francisco": "A Guide to Holistic Addiction Treatment in San Francisco",
  "marina-harbor-detox-navigating-towards-recovery-with-serenity": "Navigating Toward Recovery With Serenity by the Marina",
  "the-journey-to-recovery-what-happens-after-drug-detox": "What Happens After Drug Detox: The Next Steps in Recovery",
  "alternative-therapies-for-addiction-recovery": "Alternative Therapies That Support Addiction Recovery",
  "overcoming-relapse-guilt": "How to Overcome Relapse Guilt and Keep Moving Forward in Recovery",
  "coping-with-triggers": "How to Cope With Triggers After Addiction Treatment",
  "benadryl-and-alcohol": "The Dangers of Mixing Benadryl and Alcohol",
  "medically-assisted-detox-in-northern-california": "Finding Medically-Assisted Detox in Northern California",
  "holistic-rehab-programs-in-san-francisco-ca": "Finding Holistic Rehab Programs in San Francisco, CA",
  "difference-between-dependence-and-addiction": "Dependence vs. Addiction: What's the Difference?",
  "signs-of-prescription-drug-abuse": "Recognizing the Signs of Prescription Drug Abuse",
  "yoga-therapy-for-addiction": "Yoga Therapy for Addiction Recovery: How to Find It",
  "what-is-reiki": "Reiki in Addiction Recovery: What It Is and How It Can Help",
  "relapse-prevention-in-addiction-treatment": "Why Relapse Prevention Matters in Addiction Treatment",
  "codependency-and-alcoholism": "How Codependency and Alcoholism Are Connected",
  "vicodin-withdrawal-symptoms": "Vicodin Withdrawal Symptoms to Be Aware Of",
  "benzo-detox-facilities": "Why It's Worth Looking for a Benzo Detox Facility",
  "the-cocaine-use-behavioral-signs-to-look-out-for": "Behavioral Signs of Cocaine Use to Look Out For",
};

/** The override for a post's visible H1, or undefined to keep `doc.h1`. */
export function h1Override(doc: { type: string; url: string }): string | undefined {
  if (doc.type !== "post") return undefined;
  const m = new URL(doc.url).pathname.match(/^\/blog\/([^/]+)\/?$/);
  return m ? H1_OVERRIDES[m[1]] : undefined;
}
