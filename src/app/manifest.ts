import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Koala.",
    short_name: "Koala",
    description: "The easiest way to play Scrabble online.",
    start_url: "/",
    display: "standalone",
    background_color: "#1c1b18",
    theme_color: "#1c1b18",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-touch-icon.svg", sizes: "180x180", type: "image/svg+xml" },
    ],
  };
}
