import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { CreateBoutForm } from "@/components/vegas/CreateBoutForm";
import { getCurrentUser } from "@/server/httpAuth";

export const metadata: Metadata = {
  title: "Create a bout — Koala Vegas",
  description:
    "Set up a head-to-head Scrabble bout: invite an opponent by handle or shareable link, agree the stake and Biggie value, and let Koala count every Biggie.",
};

export default async function NewVegasBoutPage() {
  const user = await getCurrentUser().catch(() => null);
  const registered = user && !user.isGuest ? user : null;

  return (
    <AppShell active="vegas">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-8 sm:px-7 sm:pt-10 lg:pb-20">
        <Link href="/vegas" className="text-[13px] font-bold text-muted underline-offset-4 hover:text-ink hover:underline">
          ← All bouts
        </Link>
        <h1 className="mt-4 text-[34px] leading-[1.1] font-black tracking-tight text-ink sm:text-[40px]">Create a bout</h1>
        <p className="mt-2.5 max-w-xl text-[15.5px] leading-relaxed text-muted">
          Set the terms, invite your opponent, and play. The terms lock when you both accept the same version — after that, Koala
          counts the Biggies as you go.
        </p>
        <div className="mt-8">
          {registered ? (
            <CreateBoutForm />
          ) : (
            <div className="rounded-[20px] border border-line-strong bg-surface p-6 shadow-card">
              <h2 className="text-xl font-extrabold text-ink">Log in to create a bout</h2>
              <p className="mt-2 max-w-md text-[14.5px] leading-relaxed text-muted">
                A bout is an agreement between two players, so you need a Koala account to create one. It is free and takes a minute.
              </p>
              <Link href="/" className="koala-btn-amber mt-4 inline-flex min-h-[46px] items-center rounded-full px-5 text-sm font-extrabold">
                Log in to play
              </Link>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
