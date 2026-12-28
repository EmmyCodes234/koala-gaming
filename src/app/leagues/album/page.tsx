import type { Metadata } from "next";
import { Tiles } from "@/components/blog/Prose";
import { listLeagueRegistrationsPublic, type PublicLeagueTeam } from "@/server/leagueStore";

export const metadata: Metadata = {
  title: "The Album — Koala League Season 1 teams",
  description:
    "The official sticker album of Koala League Season 1: all 12 team slots, confirmed squads, captains, and the waitlist. First 12 complete squads are in.",
  alternates: { canonical: "/leagues/album" },
};

// Registrations change between deploys — never prerender the Album.
export const dynamic = "force-dynamic";

function initialsOf(name: string): string {
  const letters = name
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
  return letters || "K";
}

function TeamSticker({ team, stickerNo }: { team: PublicLeagueTeam; stickerNo: number }) {
  const waitlist = team.status === "waitlist";
  return (
    <article
      className="lg-card relative bg-white p-6"
      style={{ transform: `rotate(${stickerNo % 2 === 0 ? 0.6 : -0.6}deg)` }}
    >
      <span
        className={`absolute right-4 top-4 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide text-white ${
          team.status === "registered" ? "bg-[#005A37]" : "bg-[#732500]"
        }`}
      >
        {team.status === "interest"
          ? `INTEREST ${team.playerHandles.length}/6`
          : waitlist
            ? "WAITLIST"
            : `STICKER No. ${stickerNo}`}
      </span>
      <div className="flex items-center gap-3 pr-24">
        {team.logoUrl ? (
          <img src={team.logoUrl} alt="" className="h-14 w-14 shrink-0 rounded-2xl border border-[#111111]/10 bg-white object-contain p-1" />
        ) : (
          <Tiles word={initialsOf(team.teamName)} size={48} />
        )}
        <div>
          <h3 className="lg-display text-2xl leading-tight">{team.teamName}</h3>
          <p className="mt-0.5 text-[13px] font-semibold text-[#111111]/55">
            Captain <span className="text-[#111111]">@{team.captainHandle}</span>
          </p>
        </div>
      </div>
      <ol className="mt-4 space-y-1.5">
        {team.playerHandles.map((h, i) => {
          const isCaptain = h.toLowerCase() === team.captainHandle.toLowerCase();
          return (
            <li
              key={h}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[14px] font-semibold ${
                isCaptain ? "bg-[#FFF3C4] text-[#111111]" : "bg-[#FCFCFC] text-[#111111]/75"
              }`}
            >
              <span className="lg-num w-5 text-[#111111]/40">{i + 1}</span>
              <span className="flex-1 truncate">@{h}</span>
              {isCaptain ? (
                <span className="rounded-full bg-[#F1D100] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#111111]">
                  CAPTAIN
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="lg-oblique mt-4 text-[13px] text-[#111111]/50">
        Coefficient published at the draw · logo locks 15 January
      </p>
    </article>
  );
}

export default async function LeagueAlbumPage() {
  const teams = await listLeagueRegistrationsPublic();
  const registered = teams.filter((t) => t.status === "registered");
  const waitlist = teams.filter((t) => t.status === "waitlist");
  const interest = teams.filter((t) => t.status === "interest");
  const emptySlots = Math.max(0, 12 - registered.length);

  return (
    <main>
      <section className="mx-auto w-full max-w-6xl px-4 pb-6 pt-12 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="max-w-xl">
            <span className="lg-burst inline-block -rotate-3 bg-[#FF3980] px-5 py-3 text-xs font-bold tracking-widest text-white">
              STICKER ALBUM
            </span>
            <h1 className="lg-display mt-6 text-6xl leading-[0.95] sm:text-7xl">
              The Album<span className="text-[#FF3980]">.</span>
            </h1>
            <p className="mt-5 text-lg font-semibold leading-relaxed">
              Twelve slots. Every confirmed squad, stuck in place — in the order it registered.
            </p>
            <p className="mt-3 text-[16px] leading-relaxed text-[#111111]/70">
              First 12 complete squads of six take the league. After that, you’re on the waitlist —
              in order — until the draw. Logos land here once approved; until then, teams wear
              their tile crest.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="lg-sticker -rotate-2 rounded-full bg-[#F1D100] px-4 py-2 text-sm font-bold">
                {registered.length} of 12 stuck
              </span>
              <a href="/leagues/register" className="rounded-full bg-[#08251A] px-5 py-2.5 text-sm font-bold text-white">
                Add your sticker →
              </a>
            </div>
          </div>
          <img
            src="/illustrations/league-album-cutout.webp"
            alt="The koala opening a sticker album book with stickers flying out"
            className="w-full [filter:drop-shadow(0_18px_28px_rgba(17,17,17,0.18))]"
          />
        </div>
        <div className="mt-6 h-3 overflow-hidden rounded-full bg-[#111111]/10" role="progressbar" aria-valuenow={registered.length} aria-valuemin={0} aria-valuemax={12}>
          <div className="h-full rounded-full bg-[#005A37] transition-all" style={{ width: `${Math.min(100, (registered.length / 12) * 100)}%` }} />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6" aria-label="Registered teams">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {registered.map((team, i) => (
            <TeamSticker key={`${team.teamName}-${i}`} team={team} stickerNo={i + 1} />
          ))}
          {Array.from({ length: emptySlots }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="flex min-h-[220px] flex-col items-start justify-between rounded-[26px] border-2 border-dashed border-[#111111]/15 p-6 text-[#111111]/35"
            >
              <span className="lg-display text-3xl">No. {registered.length + i + 1}</span>
              <p className="text-sm font-semibold">
                Empty — for now. Be sticker No. {registered.length + i + 1} before 10 January.
              </p>
            </div>
          ))}
        </div>
        {registered.length === 0 ? (
          <p className="mt-6 text-[15px] text-[#111111]/60">
            The album is still blank — the first captain to register gets sticker No. 1 and permanent bragging rights.
          </p>
        ) : null}
      </section>

      {waitlist.length > 0 ? (
        <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6" aria-label="Waitlist">
          <h2 className="lg-display text-3xl">The Waitlist</h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[#111111]/65">
            In order. If a place opens before the draw, the director promotes the next team and messages its captain —
            logos then lock at the draw like everyone else’s.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {waitlist.map((team, i) => (
              <TeamSticker key={`${team.teamName}-w-${i}`} team={team} stickerNo={registered.length + i + 1} />
            ))}
          </div>
        </section>
      ) : null}

      {interest.length > 0 ? (
        <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6" aria-label="Showing interest">
          <h2 className="lg-display text-3xl">Showing interest</h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[#111111]/65">
            Squads still being assembled. An interest sticker holds nobody’s league spot — complete all six by
            10 January to join the Album proper.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {interest.map((team, i) => (
              <TeamSticker key={`${team.teamName}-i-${i}`} team={team} stickerNo={registered.length + i + 1} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6" aria-label="How the album works">
        <div className="rounded-[26px] bg-[#FBF0D3] p-6 sm:p-8">
          <h2 className="lg-display text-3xl">How stickers work</h2>
          <ul className="mt-4 grid gap-2 text-[15px] leading-relaxed text-[#111111]/75 md:grid-cols-2">
            <li>• Sticker numbers are registration order — No. 1 really is first come, first served.</li>
            <li>• Tile crests show until a logo is approved; approved logos lock with the squad at the draw.</li>
            <li>• Coefficients (average rating of each squad’s top four) publish at the draw — pot placement is earned, not gifted.</li>
            <li>• Player photos are opt-in and approved; until then, squads wear their DiceBear avatars in match coverage.</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
