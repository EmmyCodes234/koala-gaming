import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Rules and fair-play guidelines for playing on Koala.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-14 text-[#141413]">
      <Link href="/" className="text-xs font-bold text-[#555555] hover:text-[#111111]">
        &larr; Back to Koala.
      </Link>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight">Terms of Service</h1>
      <p className="mt-2 text-xs text-[#666666]">Effective December 2026 · koalas.lol</p>

      <div className="mt-8 space-y-5 text-sm leading-relaxed text-[#222222]">
        <section>
          <h2 className="font-bold text-[#111111]">1. Fair play</h2>
          <p className="mt-1">
            Rated games on Koala are strictly human vs. human. Using external solvers, automated
            play scripts, or multiple accounts to manipulate ratings is prohibited and may result in
            account suspension or rating adjustments.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-[#111111]">2. Community conduct</h2>
          <p className="mt-1">
            Keep clubroom, table, and crowd chat respectful. Harassment, hate speech, impersonation,
            or automated spam is not allowed.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-[#111111]">3. Service availability</h2>
          <p className="mt-1">
            Koala is provided &ldquo;as is&rdquo; without warranties of uninterrupted uptime. We may
            reset exhibition rooms or prune expired open tables to maintain performance.
          </p>
        </section>
      </div>
    </main>
  );
}
