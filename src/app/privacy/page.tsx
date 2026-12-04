import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Koala collects, uses, and protects your account and match data.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-14 text-[#141413]">
      <Link href="/" className="text-xs font-bold text-[#555555] hover:text-[#111111]">
        &larr; Back to Koala.
      </Link>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight">Privacy Policy</h1>
      <p className="mt-2 text-xs text-[#666666]">Effective December 2026 · koalas.lol</p>

      <div className="mt-8 space-y-5 text-sm leading-relaxed text-[#222222]">
        <section>
          <h2 className="font-bold text-[#111111]">1. Information we store</h2>
          <p className="mt-1">
            When you create a Koala account, we store your handle, display name, email address,
            country code, avatar selection, salted scrypt password hash, match history, and clubroom
            chat messages. Passwords are never stored in plaintext.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-[#111111]">2. Cookies &amp; sessions</h2>
          <p className="mt-1">
            Koala uses an HttpOnly session cookie (<code>koala_session</code>) to keep you signed
            in and an anonymous viewer cookie (<code>koala_vid</code>) to count live spectators.
            We do not sell personal data or run third-party ad trackers.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-[#111111]">3. Public visibility</h2>
          <p className="mt-1">
            Your handle, display name, country flag, avatar, ratings, and live/completed games are
            visible to other players and spectators. Your email address and private in-game table
            chat are never shared publicly. Live racks are hidden until a match finishes.
          </p>
        </section>

        <section>
          <h2 className="font-bold text-[#111111]">4. Security</h2>
          <p className="mt-1">
            You can update your password or revoke all active sessions at any time from your{" "}
            <Link href="/profile" className="underline">
              Profile
            </Link>{" "}
            page.
          </p>
        </section>
      </div>
    </main>
  );
}
