import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { CreateBoutForm } from "@/components/vegas/CreateBoutForm";
import { getCurrentUser } from "@/server/httpAuth";

export const metadata: Metadata = {
  title: "Create a bout — Koala Vegas",
  description:
    "Set up a best-of-X Scrabble bout: invite an opponent by handle or shareable link, agree the stake and Biggie value, and let the engine track every Biggie.",
};

export default async function NewVegasBoutPage() {
  const user = await getCurrentUser().catch(() => null);
  const registered = user && !user.isGuest ? user : null;

  return (
    <AppShell active="vegas">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-8 sm:px-7 sm:pt-10 lg:pb-20">
        <Link href="/vegas" className="text-[13px] font-bold text-muted underline-offset-4 hover:underline">
          ← All bouts
        </Link>
        <h1 className="mt-4 text-4xl font-black tracking-tight text-ink">Create a bout</h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">
          Conditions lock when both players accept the same version. After that, the board does the talking
          and the Biggies engine does the counting.
        </p>
        <div className="mt-8">
          {registered ? (
            <CreateBoutForm />
          ) : (
            <div className="rounded-[18px] border border-line bg-surface p-6">
              <h2 className="text-xl font-extrabold text-ink">Log in to create a bout</h2>
              <p className="mt-2 max-w-md text-[14.5px] leading-relaxed text-muted">
                Bouts are agreement-based, so the creator needs a registered Koala account. It’s free and takes a minute —
                then this form is yours.
              </p>
              <Link href="/" className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-extrabold">
                Create free account / Log in
              </Link>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
