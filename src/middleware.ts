import { NextResponse, type NextRequest } from "next/server";

/**
 * Blog posts used to live at /blog/?post={slug}, inside Clarion's browser
 * embed. Each now has its own page at /blog/{slug}/ (ClickUp 1dfjb8ttqkx), and
 * the old addresses are already shared and saved, so they move permanently, in
 * one hop. Here rather than in next.config.mjs: a config redirect copies the
 * query string onto the destination, which would send /blog/?post=x to
 * /blog/x/?post=x. Same rule as The Ohio Recovery Collective (proxy.ts there).
 */
export function middleware(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("post");
  if (slug === null) return NextResponse.next();

  const target = request.nextUrl.clone();
  target.search = "";
  target.pathname = /^[a-z0-9][a-z0-9-]{0,199}$/.test(slug) ? `/blog/${slug}/` : "/blog/";
  return NextResponse.redirect(target, 301);
}

export const config = {
  matcher: ["/blog", "/blog/"],
};
