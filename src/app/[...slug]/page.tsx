import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ContentPage from "@/components/ContentPage";
import { BIO_SLUGS, getAllDocs, getDocBySegments, pathSegments } from "@/lib/content";
import { docMetadata } from "@/lib/doc-metadata";

// Only build the archived pages/posts; anything else 404s.
export const dynamicParams = false;

type Params = { slug: string[] };

export function generateStaticParams(): Params[] {
  // Staff bios are not routes of their own here — the facility team lives on
  // /about/team, and next.config.mjs redirects the old per-person URLs there;
  // network leadership is served by app/about/team/[slug]. Their JSON stays put;
  // teamMembers()/networkLeadership() still read it for the bio copy.
  const bios = new Set(BIO_SLUGS);
  return (
    getAllDocs()
      .filter((d) => !bios.has(d.slug))
      .map((d) => pathSegments(d.url))
      .filter((seg) => seg.length > 0 && seg.join("/") !== "blog")
      // /blog/{slug}/ is app/blog/[slug], which serves these local posts and
      // the Clarion ones side by side; that route matches first, so building
      // them here as well would only produce pages nobody can reach.
      .filter((seg) => !(seg.length === 2 && seg[0] === "blog"))
      .map((slug) => ({ slug }))
  );
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = getDocBySegments(slug);
  if (!doc) return {};
  return docMetadata(doc);
}

export default async function CatchAllPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const doc = getDocBySegments(slug);
  if (!doc) notFound();
  return <ContentPage doc={doc} />;
}
