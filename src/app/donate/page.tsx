import type { Metadata } from "next";
import { DonatePageClient } from "@/components/DonatePageClient";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://koalas.lol";

const title = "Founding Patrons \u2014 Koala.";
const description =
  "Koala is free, ad-free, and built by five people. Back the 2026 Founding Patron Drive with a one-time gift in naira or your local currency \u2014 mobile money across Africa, cards, or crypto \u2014 and get a Founding Patron badge. No gameplay advantage, no limits, no subscription.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/donate" },
  openGraph: {
    type: "website",
    siteName: "Koala.",
    title,
    description,
    url: "/donate",
    images: [
      {
        url: "/illustrations/founding-patron-drive.jpg",
        width: 1600,
        height: 900,
        alt: "Keep Koala free \u2014 2026 Founding Patron Drive",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/illustrations/founding-patron-drive.jpg"],
  },
};

export default function DonatePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url: `${siteUrl}/donate`,
    isPartOf: { "@type": "WebSite", name: "Koala.", url: siteUrl },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DonatePageClient />
    </>
  );
}
