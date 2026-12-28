import type { Metadata } from "next";
import { RegisterTeamForm } from "@/components/leagues/RegisterTeamForm";
import { getCurrentUser } from "@/server/httpAuth";
import { listLeagueRegistrationsPublic } from "@/server/leagueStore";

export const metadata: Metadata = {
  title: "Register your team — The Koala League",
  description:
    "Captains: register your squad of six for Koala League Season 1. Free entry, pre-formed teams, signups close 10 January. Logos due 13 January, locked at the draw.",
  alternates: { canonical: "/leagues/register" },
};

export default async function LeagueRegisterPage() {
  const user = await getCurrentUser();
  const teams = await listLeagueRegistrationsPublic();
  const captainTeam = user
    ? teams.find((t) => t.captainHandle.toLowerCase() === user.handle.toLowerCase()) ?? null
    : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <span className="lg-burst inline-block -rotate-2 bg-[#F1D100] px-5 py-3 text-xs font-bold tracking-widest text-[#111111]">
            FREE ENTRY
          </span>
          <h1 className="lg-display mt-5 text-5xl leading-[0.95] sm:text-6xl">
            Bring
            <br />
            your six<span className="text-[#FF3980]">.</span>
          </h1>
          <ul className="mt-6 max-w-md space-y-3 text-[15px] leading-relaxed text-[#111111]/70">
            <li>• A complete squad of six registered Koala players — captain included.</li>
            <li>• One registration per captain. First 12 complete squads take the spots.</li>
            <li>• Logos due by 13 January, locked at the draw — or we assign you a tile crest, permanently.</li>
            <li>• Captain contact stays private. It’s never published on this site.</li>
          </ul>
          <p className="mt-6 max-w-md text-[14px] leading-relaxed text-[#111111]/55">
            New to Koala? Create your free account first, then come back as captain. Player photos are
            opt-in later from your profile — they never block a signup.
          </p>
        </div>
        <RegisterTeamForm
          captainHandle={user && !user.isGuest ? user.handle : null}
          isGuest={Boolean(user?.isGuest)}
          registeredTeamName={captainTeam?.teamName ?? null}
          registeredStatus={captainTeam?.status ?? null}
        />
      </div>
    </main>
  );
}
