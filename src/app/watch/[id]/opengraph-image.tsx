import { ImageResponse } from "next/og";
import { formatChallengeRuleLabel, formatCompactFormatTag } from "@/lib/gameFormat";
import { BONUS_MAP } from "@/lib/scrabbleData";
import { getStoredGameById } from "@/server/gameStore";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BONUS_COLORS: Record<string, string> = {
  TW: "#A6323F",
  DW: "#B8666E",
  TL: "#265F8A",
  DL: "#4A7FA5",
  STAR: "#B8666E",
};

export default async function WatchOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const game = await getStoredGameById(id).catch(() => null);

  if (!game) {
    return new ImageResponse(
      (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            backgroundColor: "#181715",
            color: "#FFFFFF",
            fontFamily: "sans-serif",
          }}
        >
          <div style={{ fontSize: 56, fontWeight: 800, color: "#F5B800" }}>Koala.</div>
          <div style={{ fontSize: 28, marginTop: 14, color: "#D8D3C8" }}>
            Live Scrabble &amp; Ackee Analysis
          </div>
        </div>
      ),
      { ...size },
    );
  }

  const p1 = game.playerOne;
  const p2 = game.playerTwo;
  const lastKeys = new Set(game.lastWordKeys ?? []);
  const bestPlay = [...game.moves]
    .filter((m) => m.kind === "play" && !(m.challenged && m.challengeResult === "upheld"))
    .sort((a, b) => b.points - a.points)[0];

  const statusText =
    game.status === "done"
      ? game.winnerIndex === "draw"
        ? "Draw · Final Replay"
        : game.winnerIndex === 0
          ? `${p1.name} wins`
          : `${p2.name} wins`
      : "Live Match";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          backgroundColor: "#181715",
          color: "#FFFFFF",
          padding: "44px 52px",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: "sans-serif",
        }}
      >
        {/* Left Match Summary */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "580px",
            height: "520px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#F5B800",
                color: "#181715",
                fontWeight: 900,
                fontSize: 26,
                padding: "8px 18px",
                borderRadius: 12,
              }}
            >
              Koala.
            </div>
            <div
              style={{
                display: "flex",
                backgroundColor: "#262421",
                border: "1px solid rgba(255,255,255,0.12)",
                color: "#D8D3C8",
                fontSize: 20,
                fontWeight: 700,
                padding: "8px 16px",
                borderRadius: 12,
              }}
            >
              {formatCompactFormatTag({
                dictionary: game.dictionary,
                minutesPerSide: game.minutesPerSide,
                overtimeMaxSec: game.overtimeMaxSec,
              })}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#F5B800" }}>{statusText}</div>

            {/* Player 1 Card */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                backgroundColor: "#262421",
                border:
                  game.winnerIndex === 0
                    ? "2px solid #229968"
                    : "1px solid rgba(255,255,255,0.1)",
                borderRadius: 18,
                padding: "18px 24px",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 30, fontWeight: 800, color: "#FFFFFF" }}>{p1.name}</div>
                <div style={{ fontSize: 18, color: "#9E998E", marginTop: 4 }}>
                  @{p1.handle} · Rating {p1.rating}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  backgroundColor: "#229968",
                  color: "#FFFFFF",
                  fontSize: 38,
                  fontWeight: 900,
                  padding: "8px 22px",
                  borderRadius: 12,
                }}
              >
                {p1.score}
              </div>
            </div>

            {/* Player 2 Card */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                backgroundColor: "#262421",
                border:
                  game.winnerIndex === 1
                    ? "2px solid #3B78A8"
                    : "1px solid rgba(255,255,255,0.1)",
                borderRadius: 18,
                padding: "18px 24px",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 30, fontWeight: 800, color: "#FFFFFF" }}>{p2.name}</div>
                <div style={{ fontSize: 18, color: "#9E998E", marginTop: 4 }}>
                  @{p2.handle} · Rating {p2.rating}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  backgroundColor: "#3B78A8",
                  color: "#FFFFFF",
                  fontSize: 38,
                  fontWeight: 900,
                  padding: "8px 22px",
                  borderRadius: 12,
                }}
              >
                {p2.score}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, color: "#9E998E" }}>
            <span>
              {formatChallengeRuleLabel(game.challengeRule)} · {game.rated ? "Rated" : "Casual"}
            </span>
            {bestPlay ? (
              <span style={{ color: "#4EE2A4", fontWeight: 700 }}>
                Best play: {bestPlay.word} (+{bestPlay.points})
              </span>
            ) : (
              <span>koalas.lol</span>
            )}
          </div>
        </div>

        {/* Right Mini 15x15 Board */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#262421",
            border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 18,
            padding: 14,
            gap: 2,
          }}
        >
          {Array.from({ length: 15 }, (_, r) => (
            <div key={r} style={{ display: "flex", gap: 2 }}>
              {Array.from({ length: 15 }, (_, c) => {
                const key = `${r},${c}`;
                const tile = game.board[key];
                const bonus = BONUS_MAP[key] ?? "";
                const isLast = lastKeys.has(key);
                const bg = tile
                  ? isLast
                    ? "#F5B800"
                    : "#F5EBD4"
                  : BONUS_COLORS[bonus] ?? "#2D2B27";
                return (
                  <div
                    key={key}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 31,
                      height: 31,
                      borderRadius: 4,
                      backgroundColor: bg,
                      color: tile ? "#181715" : "rgba(255,255,255,0.45)",
                      fontSize: tile ? 18 : 10,
                      fontWeight: 800,
                    }}
                  >
                    {tile ? tile.letter : bonus === "STAR" ? "★" : ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
