import type { ComponentType } from "react";

export interface BlogAuthor {
  name: string;
  role: string;
  photo: string;
  href: string;
  bio: string;
}

export interface BlogPostMeta {
  slug: string;
  title: string;
  /** One-sentence subtitle shown under the headline. */
  deck: string;
  /** Short description used on cards, in metadata and in the sitemap. */
  excerpt: string;
  category: string;
  /** ISO date, used for display, metadata and structured data. */
  publishedAt: string;
  readingMinutes: number;
  author: BlogAuthor;
  keywords: string[];
  /** Optional static OG/Twitter image (site path, 1200x630). Falls back to the dynamic route when unset. */
  ogImage?: string;
}

export interface BlogPost {
  meta: BlogPostMeta;
  Content: ComponentType;
}

export const EMMANUEL: BlogAuthor = {
  name: "Emmanuel Enyi",
  role: "Founder & engineering",
  photo: "/team/emmanuel-enyi.jpg",
  href: "/team",
  bio: "Emmanuel builds Koala — the engine, the clocks, the tournament rooms, and the dictionary behind this post.",
};
