import type { Metadata } from "next";
import "allo-font";
import "./globals.css";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://koalas.lol";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Koala. — The easiest way to play Scrabble online",
    template: "%s · Koala.",
  },
  description:
    "Play fast word games against friends or smart Koala bots, watch live matches with crowd chat, and climb the board.",
  applicationName: "Koala.",
  keywords: ["Scrabble", "online Scrabble", "word game", "Koala", "Woogles alternative"],
  authors: [{ name: "Koala" }],
  creator: "Koala",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "Koala.",
    title: "Koala. — The easiest way to play Scrabble online",
    description:
      "Play fast word games against friends or smart Koala bots, watch live matches with crowd chat, and climb the board.",
    url: siteUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Koala. — The easiest way to play Scrabble online",
    description:
      "Play fast word games against friends or smart Koala bots, watch live matches with crowd chat, and climb the board.",
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.svg" }],
  },
  manifest: "/manifest.webmanifest",
  alternates: { canonical: "/" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <ConvexClientProvider>{children}</ConvexClientProvider>
      </body>
    </html>
  );
}
