import type { MetadataRoute } from "next";
import { posts } from "@/content/blog/posts";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://koalas.lol";

export default function sitemap(): MetadataRoute.Sitemap {
  const blogEntries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...posts.map((post) => ({
      url: `${siteUrl}/blog/${post.meta.slug}`,
      lastModified: new Date(post.meta.publishedAt),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];

  return [
    { url: `${siteUrl}/`, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/play`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/daily`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/train`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/ranks`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/analyze`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteUrl}/watch`, lastModified: new Date(), changeFrequency: "always", priority: 0.8 },
    ...blogEntries,
    { url: `${siteUrl}/donate`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/streams`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.6 },
    { url: `${siteUrl}/bots`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
  { url: `${siteUrl}/santa`, lastModified: new Date(), changeFrequency: "daily", priority: 0.8 },
  { url: `${siteUrl}/arena`, lastModified: new Date(), changeFrequency: "always", priority: 0.8 },
    { url: `${siteUrl}/watch/arena-1`, lastModified: new Date(), changeFrequency: "always", priority: 0.7 },
    { url: `${siteUrl}/watch/arena-2`, lastModified: new Date(), changeFrequency: "always", priority: 0.7 },
    { url: `${siteUrl}/watch/arena-3`, lastModified: new Date(), changeFrequency: "always", priority: 0.7 },
    { url: `${siteUrl}/terms`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/privacy`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
  ];
}
