export const metadata = {
  title: "Koala is taking a short break",
};

export default function PausedPage() {
  return (
    <main className="min-h-screen bg-[#1a1a18] text-[#f5f1e8] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-[560px]">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#7a6a3a] bg-[#2a2618] px-3 py-1 text-[11px] font-bold tracking-[0.08em] uppercase text-[#e7c66a]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#e7c66a]" />
          Temporary pause
        </div>

        <h1 className="mt-6 text-[34px] leading-[1.1] font-extrabold tracking-[-0.02em] text-[#f7f3ea]">
          Koala is taking a short break.
        </h1>

        <p className="mt-4 text-[16px] leading-7 text-[#d8d2c3]">
          We ran a great Christmas tournament today. Right now Koala is temporarily
          offline while we sort out a service issue.
        </p>

        <p className="mt-4 text-[15px] leading-7 text-[#bdb7a8]">
          We&apos;re working on getting things back up. Thanks for the patience and for
          showing up to play.
        </p>

        <div className="mt-8 rounded-2xl border border-[#3a372f] bg-[#232320] px-5 py-4">
          <p className="text-[13px] leading-6 text-[#cfc8b8]">
            <span className="font-semibold text-[#f0eadc]">Players:</span> your accounts,
            ratings, and game history are safe. Once we&apos;re back, you can pick up
            right where you left off.
          </p>
        </div>

        <p className="mt-8 text-[12px] text-[#8f8a7d]">koalas.lol</p>
      </div>
    </main>
  );
}
