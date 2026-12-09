import type { Metadata } from "next";
import Link from "next/link";
import { KoalaFooter } from "@/components/KoalaFooter";
import { MarketingHeader } from "@/components/blog/MarketingHeader";
import { Tiles } from "@/components/blog/Prose";
import { formatPostDate, posts } from "@/content/blog/posts";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Word data, tournament strategy, and honest post-mortems from the people building Koala — the easiest way to play Scrabble online.",
  alternates: { canonical: "/blog" },
  openGraph: {
    type: "website",
    title: "Koala. Blog — notes from the board",
    description:
      "Word data, tournament strategy, and honest post-mortems from the people building Koala.",
    url: "/blog",
    images: [{ url: "/illustrations/blog-hero.jpg", width: 1344, height: 756 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Koala. Blog — notes from the board",
    description:
      "Word data, tournament strategy, and honest post-mortems from the people building Koala.",
    images: ["/illustrations/blog-hero.jpg"],
  },
};

const IN_THE_WORKS = [
  {
    title: "The NWL23 edition",
    body: "The same hook count for the North American list, so nobody has to convert.",
    status: "Next",
  },
  {
    title: "Six-letter hooks",
    body: "Longer words, far more hooks, and a distribution that stops behaving itself.",
    status: "Researching",
  },
  {
    title: "What the engine does first",
    body: "The opening five moves, taken apart from a few thousand rated games.",
    status: "Drafting",
  },
];

export default function BlogIndexPage() {
  const featured = posts[0];
  const rest = posts.slice(1);

  return (
    <div className="min-h-screen bg-white text-[#111111] antialiased">
      <MarketingHeader active="blog" />

      <main>
        <section className="mx-auto w-full max-w-[1440px] px-4 pb-4 pt-2 sm:px-6 md:px-8">
          <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12 md:gap-10">
            <div className="md:col-span-6 lg:col-span-5">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#FFF8E3] px-3.5 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#8a5a00] ring-1 ring-[#F3E3B4]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FFD200]" />
                Koala Journal
              </span>

              <h1
                className="mt-5 text-[clamp(2.5rem,5.6vw,4.1rem)] leading-[0.96] tracking-[-0.035em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                Notes from
                <br />
                the board.
              </h1>

              <p className="mt-5 max-w-[38ch] text-[16.5px] leading-[1.58] text-[#333333] sm:text-[18px]">
                Word data, tournament strategy, and honest post-mortems from the people building
                Koala.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {featured ? (
                  <Link
                    href={`/blog/${featured.meta.slug}`}
                    className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
                  >
                    Read the latest
                  </Link>
                ) : null}
                <Link
                  href="/play"
                  className="inline-flex items-center gap-2 rounded-full bg-[#FFD200] px-5 py-3 text-[13.5px] font-bold text-[#111111] transition hover:bg-[#FFDE4D] active:scale-[0.98]"
                >
                  Play a game
                </Link>
              </div>
            </div>

            <div className="md:col-span-6 lg:col-span-7">
              <img
                src="/illustrations/blog-hero.jpg"
                alt="Koala in round glasses writing in a notebook beside a Scrabble board, with a paper plane, bookmark and trophy stickers"
                width={1344}
                height={756}
                className="animate-float-gentle aspect-[5/4] w-full rounded-[26px] object-cover object-[68%_46%] mix-blend-multiply sm:rounded-[32px]"
              />
            </div>
          </div>
        </section>

        {featured ? (
          <section className="mx-auto w-full max-w-[1260px] px-4 pt-8 sm:px-6 md:px-8 md:pt-14">
            <div className="mb-4 flex items-end justify-between gap-4">
              <h2
                className="text-[13px] font-bold uppercase tracking-[0.16em] text-[#a39a8b]"
              >
                Latest
              </h2>
              <span className="text-[12px] font-semibold text-[#b3aa9b]">
                {posts.length} {posts.length === 1 ? "post" : "posts"}
              </span>
            </div>

            <article className="group overflow-hidden rounded-[30px] bg-[#F6F6F6] transition-colors hover:bg-[#F1F1F1] sm:rounded-[34px]">
              <div className="grid grid-cols-1 md:grid-cols-2">
                <div className="order-2 flex flex-col justify-center p-6 sm:p-9 md:order-1 lg:p-11">
                  <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#8a5a00]">
                    <span className="rounded-full bg-[#FFF8E3] px-3 py-1 ring-1 ring-[#F3E3B4]">
                      {featured.meta.category}
                    </span>
                    <span className="text-[#a39a8b]">
                      {formatPostDate(featured.meta.publishedAt)} · {featured.meta.readingMinutes}{" "}
                      min read
                    </span>
                  </div>

                  <h3
                    className="mt-4 text-[clamp(1.75rem,3.4vw,2.6rem)] leading-[1.03] tracking-[-0.03em] text-[#111111]"
                    style={{ fontVariationSettings: '"wght" 770, "ROND" 96' }}
                  >
                    <Link href={`/blog/${featured.meta.slug}`} className="hover:underline decoration-[#FFD200] decoration-[3px] underline-offset-[6px]">
                      {featured.meta.title}
                    </Link>
                  </h3>

                  <p className="mt-4 max-w-[46ch] text-[15px] leading-[1.62] text-[#4a4a4a] sm:text-[16px]">
                    {featured.meta.deck}
                  </p>

                  <div className="mt-6 flex items-center gap-3">
                    <img
                      src={featured.meta.author.photo}
                      alt=""
                      width={36}
                      height={36}
                      className="h-9 w-9 rounded-full object-cover ring-1 ring-black/5"
                    />
                    <div className="text-[12.5px] leading-tight text-[#666666]">
                      <div className="font-bold text-[#111111]">{featured.meta.author.name}</div>
                      <div>{featured.meta.author.role}</div>
                    </div>
                  </div>

                  <Link
                    href={`/blog/${featured.meta.slug}`}
                    className="mt-7 inline-flex w-fit items-center gap-2 rounded-full bg-[#111111] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#2A2A2A]"
                  >
                    Read the analysis
                    <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </Link>
                </div>

                <div className="relative order-1 flex min-h-[240px] flex-col justify-center overflow-hidden bg-[#FFF8E3] px-6 py-8 md:order-2 sm:px-9">
                  <div
                    className="relative text-[clamp(4rem,11vw,7.5rem)] leading-[0.85] tracking-[-0.05em] text-[#111111]"
                    style={{ fontVariationSettings: '"wght" 800, "ROND" 100' }}
                  >
                    41%
                  </div>
                  <p className="relative mt-2 max-w-[22ch] text-[14px] font-semibold leading-snug text-[#8a7a1f]">
                    of five-letter words have no hooks at all
                  </p>
                  <div className="relative mt-6">
                    <Tiles word="ASHED" size={30} />
                  </div>
                </div>
              </div>
            </article>
          </section>
        ) : null}

        {rest.length > 0 ? (
          <section className="mx-auto w-full max-w-[1260px] px-4 pt-8 sm:px-6 md:px-8">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((post) => (
                <article
                  key={post.meta.slug}
                  className="rounded-[24px] bg-[#F6F6F6] p-5 transition-all hover:-translate-y-1 hover:bg-[#EFEFEF]"
                >
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a5a00]">
                    {post.meta.category}
                  </div>
                  <h3 className="mt-2 text-[18px] font-bold leading-snug tracking-[-0.01em] text-[#111111]">
                    <Link href={`/blog/${post.meta.slug}`}>{post.meta.title}</Link>
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#555555]">
                    {post.meta.excerpt}
                  </p>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mx-auto w-full max-w-[1260px] px-4 py-12 sm:px-6 md:px-8 md:py-16">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 className="text-[13px] font-bold uppercase tracking-[0.16em] text-[#a39a8b]">
              In the works
            </h2>
            <span className="text-[12px] font-semibold text-[#b3aa9b]">Roadmap, not promises</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {IN_THE_WORKS.map((item) => (
              <article
                key={item.title}
                className="flex flex-col rounded-[24px] border border-[#EDE8DE] bg-white p-5"
              >
                <span className="w-fit rounded-full bg-[#FBFAF6] px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#a39a8b] ring-1 ring-[#EDE8DE]">
                  {item.status}
                </span>
                <h3 className="mt-3 text-[16px] font-bold leading-snug text-[#111111]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#6f675a]">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1260px] px-4 pb-4 sm:px-6 md:px-8">
          <div className="flex flex-col items-start gap-4 rounded-[26px] bg-[#111111] px-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div>
              <div
                className="text-[20px] leading-tight tracking-[-0.02em] text-white sm:text-[23px]"
                style={{ fontVariationSettings: '"wght" 750, "ROND" 90' }}
              >
                Written by the people who build the game.
              </div>
              <p className="mt-1.5 max-w-[52ch] text-[14px] leading-relaxed text-white/65">
                Every number in these posts comes out of the same engine and dictionary that run
                Koala.
              </p>
            </div>
            <Link
              href="/team"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-bold text-[#111111] transition hover:bg-[#FFD200]"
            >
              Meet the team
            </Link>
          </div>
        </section>
      </main>

      <KoalaFooter />
    </div>
  );
}
