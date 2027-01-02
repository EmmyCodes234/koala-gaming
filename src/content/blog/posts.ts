import type { BlogPost } from "./types";
import Post, { meta as hooksMeta } from "./five-letter-words-hooks";
import PhonyPost, { meta as phonyMeta } from "./everyone-has-played-a-phony";
import MilestonePost, { meta as milestoneMeta } from "./116-players-and-47-ghosts";
import PatronPost, { meta as patronMeta } from "./keep-koala-free";
import SantaPost, { meta as santaMeta } from "./santa-twelve-doors";
import MuminPost, { meta as muminMeta } from "./mumin-joins-koala";
import ChristmasTourneyPost, { meta as christmasTourneyMeta } from "./christmas-tourney-bullets-everywhere";
import YearEndPost, { meta as yearEndMeta } from "./two-things-before-year-end";
import FairPlayPost, { meta as fairPlayMeta } from "./the-tiles-are-not-rigged";

const REGISTRY: BlogPost[] = [
  { meta: hooksMeta, Content: Post },
  { meta: phonyMeta, Content: PhonyPost },
  { meta: milestoneMeta, Content: MilestonePost },
  { meta: patronMeta, Content: PatronPost },
  { meta: santaMeta, Content: SantaPost },
  { meta: muminMeta, Content: MuminPost },
  { meta: christmasTourneyMeta, Content: ChristmasTourneyPost },
  { meta: yearEndMeta, Content: YearEndPost },
  { meta: fairPlayMeta, Content: FairPlayPost },
];

/** Newest first. Add a post by importing it here, everything else is derived. */
export const posts: BlogPost[] = [...REGISTRY].sort(
  (a, b) => Date.parse(b.meta.publishedAt) - Date.parse(a.meta.publishedAt),
);

export function getPost(slug: string): BlogPost | undefined {
  return posts.find((post) => post.meta.slug === slug);
}

export function getFeaturedPost(): BlogPost | undefined {
  return posts[0];
}

export function formatPostDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}
