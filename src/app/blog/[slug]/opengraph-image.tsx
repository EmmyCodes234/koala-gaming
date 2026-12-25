import { ImageResponse } from "next/og";
import { getPost } from "@/content/blog/posts";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TILE_LETTERS = ["A", "S", "H", "E", "D"];
const PHONY_TILES = ["Z", "A", "T"];
const MILESTONE_TILES = ["1", "1", "6"];
const PATRON_TILES = ["F", "R", "E", "E"];
const SANTA_TILES = ["S", "A", "N", "T", "A"];
const MUMIN_TILES = ["M", "U", "M", "I", "N"];

export default async function BlogOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPost(slug);

  const title = post?.meta.title ?? "Notes from the board";
  const category = post?.meta.category ?? "Koala Journal";
  const author = post?.meta.author.name ?? "Koala";
  const isPhony = slug === "everyone-has-played-a-phony";
  const isMilestone = slug === "116-players-and-47-ghosts";
  const isPatron = slug === "keep-koala-free";
  const isSanta = slug === "santa-twelve-doors";
  const isMumin = slug === "mumin-joins-koala";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          backgroundColor: "#FBFAF6",
          color: "#111111",
          fontFamily: "sans-serif",
          padding: "56px 60px",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 640,
            height: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#FFD200",
                color: "#111111",
                fontWeight: 900,
                fontSize: 24,
                padding: "8px 16px",
                borderRadius: 10,
              }}
            >
              Koala.
            </div>
            <div
              style={{
                display: "flex",
                backgroundColor: "#FFF8E3",
                border: "1px solid #F3E3B4",
                color: "#8A5A00",
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: 2,
                padding: "8px 14px",
                borderRadius: 999,
                textTransform: "uppercase",
              }}
            >
              {category}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                fontSize: 58,
                fontWeight: 800,
                lineHeight: 1.05,
                letterSpacing: -1.5,
              }}
            >
              {title}
            </div>
            <div style={{ fontSize: 22, color: "#6F675A", marginTop: 18 }}>
              {`koalas.lol · ${author}`}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: 400,
            height: 460,
            backgroundColor: "#FFF8E3",
            border: "1px solid #F3E3B4",
            borderRadius: 32,
          }}
        >
          <div style={{ fontSize: isSanta ? 120 : 168, fontWeight: 900, letterSpacing: -8, lineHeight: 1 }}>
            {isPhony ? "26" : isMilestone ? "116" : isPatron ? "6" : isSanta ? "205" : isMumin ? "4" : "41%"}
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#8A7A1F", marginTop: 6 }}>
            {isPhony
              ? "caught phonies — CANOLAO was not a word"
              : isMilestone
                ? "players in week one — and 47 ghosts"
                : isPatron
                  ? "tiers — unlimited patrons, zero power-ups"
                  : isSanta
                    ? "Santa wins in 243 games — checked 24 Dec"
                    : isMumin
                      ? "series taken off Santa — now a Koala bot"
                      : "have no hooks at all"}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 26 }}>
            {(isPhony
              ? PHONY_TILES
              : isMilestone
                ? MILESTONE_TILES
                : isPatron
                  ? PATRON_TILES
                  : isSanta
                    ? SANTA_TILES
                    : isMumin
                      ? MUMIN_TILES
                      : TILE_LETTERS
            ).map((letter) => (
              <div
                key={letter}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 58,
                  height: 58,
                  backgroundColor: "#FFFDF8",
                  border: "1px solid #E4DED1",
                  borderRadius: 8,
                  fontSize: 30,
                  fontWeight: 900,
                }}
              >
                {letter}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
