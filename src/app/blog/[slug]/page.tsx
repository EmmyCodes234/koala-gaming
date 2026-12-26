import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KoalaFooter } from "@/components/KoalaFooter";
import { MarketingHeader } from "@/components/blog/MarketingHeader";
import { ShareRow } from "@/components/blog/ShareRow";
import { formatPostDate, getPost, posts } from "@/content/blog/posts";

export const dynamicParams = false;

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://koalas.lol";

export function generateStaticParams() {
  return posts.map((post) => ({ slug: post.meta.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return { title: "Post not found" };

  const { meta } = post;
  const url = `/blog/${meta.slug}`;

  return {
    title: meta.title,
    description: meta.deck,
    keywords: meta.keywords,
    alternates: { canonical: url },
    authors: [{ name: meta.author.name, url: meta.author.href }],
    openGraph: {
      type: "article",
      title: meta.title,
      description: meta.deck,
      url,
      publishedTime: meta.publishedAt,
      authors: [meta.author.name],
      siteName: "Koala.",
      ...(meta.ogImage
        ? { images: [{ url: `${siteUrl}${meta.ogImage}`, width: 1200, height: 630, alt: meta.title }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: meta.title,
      description: meta.deck,
      ...(meta.ogImage ? { images: [`${siteUrl}${meta.ogImage}`] } : {}),
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const { meta, Content } = post;
  const path = `/blog/${meta.slug}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: meta.title,
    description: meta.deck,
    datePublished: meta.publishedAt,
    dateModified: meta.publishedAt,
    author: {
      "@type": "Person",
      name: meta.author.name,
      url: `${siteUrl}${meta.author.href}`,
    },
    publisher: {
      "@type": "Organization",
      name: "Koala.",
      url: siteUrl,
      logo: { "@type": "ImageObject", url: `${siteUrl}/icon.svg` },
    },
    image: `${siteUrl}${path}/opengraph-image`,
    mainEntityOfPage: { "@type": "WebPage", "@id": `${siteUrl}${path}` },
    keywords: meta.keywords.join(", "),
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] antialiased">
      <MarketingHeader active="blog" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main className="mx-auto w-full max-w-[780px] px-4 sm:px-6 md:px-8">
        <nav aria-label="Breadcrumb" className="pt-6 text-[12.5px] font-semibold text-[#a39a8b]">
          <Link href="/blog" className="transition hover:text-[#111111]">
            Blog
          </Link>
          <span aria-hidden="true" className="px-2">
            /
          </span>
          <span className="text-[#7c7365]">{meta.category}</span>
        </nav>

        <article className="pb-4 pt-6">
          <header>
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-bold uppercase tracking-[0.14em]">
              <span className="rounded-full bg-[#FFF8E3] px-3 py-1 text-[#8a5a00] ring-1 ring-[#F3E3B4]">
                {meta.category}
              </span>
              <span className="text-[#a39a8b]">
                {formatPostDate(meta.publishedAt)} · {meta.readingMinutes} min read
              </span>
            </div>

            <h1
              className="mt-4 text-[clamp(2rem,4.6vw,2.95rem)] leading-[1.04] tracking-[-0.035em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 98' }}
            >
              {meta.title}
            </h1>

            <p className="mt-4 max-w-[58ch] text-[17px] leading-[1.6] text-[#555555] sm:text-[19px]">
              {meta.deck}
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-y border-[#EDE8DE] py-4">
              <div className="flex items-center gap-3">
                <img
                  src={meta.author.photo}
                  alt=""
                  width={42}
                  height={42}
                  className="h-[42px] w-[42px] rounded-full object-cover ring-1 ring-black/5"
                />
                <div className="text-[13px] leading-tight">
                  <div className="font-bold text-[#111111]">
                    <Link href={meta.author.href} className="hover:underline underline-offset-4">
                      {meta.author.name}
                    </Link>
                  </div>
                  <div className="mt-0.5 text-[#7c7365]">{meta.author.role}</div>
                </div>
              </div>

              <ShareRow path={path} title={meta.title} />
            </div>
          </header>

          <div className="mt-2">
            <Content />
          </div>

          <div className="mt-12 flex flex-wrap gap-2">
            {meta.keywords.map((keyword) => (
              <span
                key={keyword}
                className="rounded-full border border-[#EDE8DE] bg-[#FBFAF6] px-3 py-1 text-[11.5px] font-semibold text-[#7c7365]"
              >
                {keyword}
              </span>
            ))}
          </div>

          <div className="mt-10 flex flex-col gap-4 rounded-[24px] border border-[#EDE8DE] bg-[#FBFAF6] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-center gap-4">
              <img
                src={meta.author.photo}
                alt=""
                width={56}
                height={56}
                className="h-14 w-14 rounded-full object-cover ring-1 ring-black/5"
              />
              <div>
                <div className="text-[14px] font-bold text-[#111111]">{meta.author.name}</div>
                <p className="mt-1 max-w-[46ch] text-[13px] leading-relaxed text-[#6f675a]">
                  {meta.author.bio}
                </p>
              </div>
            </div>
            <Link
              href={meta.author.href}
              className="inline-flex shrink-0 items-center justify-center rounded-full border border-[#E4DED1] bg-white px-4 py-2 text-[12.5px] font-bold text-[#111111] transition hover:border-[#111111]"
            >
              About the team
            </Link>
          </div>
        </article>
      </main>

      <KoalaFooter />
    </div>
  );
}
