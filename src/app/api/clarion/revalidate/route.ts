import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { CLARION_TAG } from "@/lib/clarion-blog";

/**
 * Clarion's blog publish hook (ClickUp 1dfjb8ttqkx). Clarion POSTs here
 * whenever this site's published posts change (publish, update, unpublish,
 * delete), so the blog index, the post and the sitemap re-render now instead
 * of when their 5-minute cache runs out.
 *
 * Auth: `X-Clarion-Signature` carries the shared secret itself (not an HMAC),
 * compared in constant time against CLARION_REVALIDATE_SECRET. With the env var
 * unset every call is a 401, never an open door, and the 5-minute refresh does
 * the job on its own. Same contract as The Ohio Recovery Collective.
 */

const MAX_PATHS = 20;

function authorized(header: string | null): boolean {
  const secret = process.env.CLARION_REVALIDATE_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

const withSlash = (p: string) => (p.endsWith("/") ? p : `${p}/`);

export async function POST(req: Request) {
  if (!authorized(req.headers.get("x-clarion-signature"))) {
    return Response.json({ revalidated: false }, { status: 401 });
  }

  let body: { event?: unknown; slug?: unknown; paths?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* an empty or malformed body still means "the posts changed" */
  }

  // The index, the sitemap and every post read Clarion through this tag.
  revalidateTag(CLARION_TAG);

  revalidatePath("/blog/");
  revalidatePath("/sitemap.xml");
  if (typeof body.slug === "string" && /^[a-z0-9][a-z0-9-]{0,199}$/.test(body.slug)) {
    revalidatePath(`/blog/${body.slug}/`);
  }
  const paths = Array.isArray(body.paths) ? body.paths : [];
  for (const p of paths.slice(0, MAX_PATHS)) {
    if (typeof p !== "string" || !p.startsWith("/") || p.startsWith("//")) continue;
    revalidatePath(withSlash(p));
  }

  console.info("[clarion] revalidated", {
    event: typeof body.event === "string" ? body.event.slice(0, 64) : null,
    slug: typeof body.slug === "string" ? body.slug.slice(0, 200) : null,
  });
  return Response.json({ revalidated: true });
}
