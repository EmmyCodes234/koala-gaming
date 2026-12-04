import type { CSSProperties, ReactNode } from "react";

export type SkeletonProps = {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  variant?: "rect" | "circle" | "pill" | "text";
  className?: string;
  label?: string;
};

export function Skeleton({
  width,
  height,
  radius,
  variant = "rect",
  className = "",
  label = "Loading…",
}: SkeletonProps) {
  const style: CSSProperties = {};
  if (width !== undefined) style.width = typeof width === "number" ? `${width}px` : width;
  if (height !== undefined) style.height = typeof height === "number" ? `${height}px` : height;
  if (radius !== undefined) style.borderRadius = typeof radius === "number" ? `${radius}px` : radius;
  const variantClass =
    variant === "circle"
      ? "koala-skeleton--circle"
      : variant === "pill"
        ? "koala-skeleton--pill"
        : variant === "text"
          ? "koala-skeleton--line"
          : "";
  return (
    <span
      className={`koala-skeleton ${variantClass} ${className}`.trim()}
      style={style}
      role="status"
      aria-label={label}
    />
  );
}

export function SkeletonText({
  lines = 3,
  widths,
  className = "",
}: {
  lines?: number;
  widths?: string[];
  className?: string;
}) {
  const arr = Array.from({ length: lines });
  const defaults = ["100%", "92%", "72%", "88%", "64%"];
  return (
    <div className={`koala-skeleton-text ${className}`.trim()} aria-hidden="true">
      {arr.map((_, i) => (
        <span
          key={i}
          className="koala-skeleton koala-skeleton--line"
          style={{ width: widths?.[i] ?? defaults[i % defaults.length] }}
        />
      ))}
    </div>
  );
}

export function SkeletonAvatar({ size = 36 }: { size?: number }) {
  return <span className="koala-skeleton koala-skeleton--circle shrink-0" style={{ width: size, height: size }} aria-hidden="true" />;
}

export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div className={`koala-skeleton-card ${className}`.trim()} aria-hidden="true">
      <SkeletonAvatar size={40} />
      <div className="koala-skeleton-card__body">
        <span className="koala-skeleton koala-skeleton--title" />
        <SkeletonText lines={2} widths={["90%", "60%"]} />
      </div>
      <span className="koala-skeleton koala-skeleton--pill" />
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="koala-skeleton-table" role="status" aria-label="Loading table">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="koala-skeleton-table__row"
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <span key={c} className="koala-skeleton koala-skeleton--cell" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <div className="koala-skeleton-list" role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export function SkeletonBoard() {
  return (
    <div className="koala-skeleton-board" role="status" aria-label="Loading board">
      {Array.from({ length: 225 }).map((_, i) => (
        <span key={i} className="koala-skeleton koala-skeleton--square" />
      ))}
    </div>
  );
}

/** Root light-page loading placeholder (for /, /terms, /privacy). */
export function SkeletonPage() {
  return (
    <div className="koala-skeleton-page min-h-screen bg-white" role="status" aria-label="Loading page">
      <div className="flex items-center justify-between border-b border-[#ECEAE4] pb-5">
        <span className="koala-skeleton" style={{ width: 92, height: 28, borderRadius: 10 }} />
        <div className="flex items-center gap-3">
          <span className="koala-skeleton" style={{ width: 72, height: 28, borderRadius: 999 }} />
          <span className="koala-skeleton" style={{ width: 88, height: 32, borderRadius: 999 }} />
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <span className="koala-skeleton" style={{ width: 120, height: 24, borderRadius: 999 }} />
          <span className="koala-skeleton" style={{ width: "86%", height: 38, borderRadius: 12 }} />
          <span className="koala-skeleton" style={{ width: "70%", height: 38, borderRadius: 12 }} />
          <SkeletonText lines={3} widths={["96%", "88%", "64%"]} className="pt-2" />
        </div>
        <div className="rounded-[24px] border border-[#ECEAE4] bg-[#FAF9F6] p-5 lg:col-span-7">
          <div className="aspect-square max-h-[380px] w-full rounded-[16px] border border-[#ECEAE4] bg-white p-4">
            <span className="koala-skeleton block h-full w-full" style={{ borderRadius: 12 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** App shell skeleton for /play, /watch, /bots, /events, /seeks, /profile, /settings. */
export function SkeletonAppShell() {
  return (
    <div
      className="koala-skeleton-dark min-h-dvh bg-[#2B2926] text-[#F5F3EE] antialiased"
      role="status"
      aria-label="Loading workspace"
    >
      <aside className="hidden shrink-0 flex-col justify-between border-r border-white/[0.06] bg-[#21201D] px-2.5 py-3.5 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-dvh lg:w-[178px]">
        <div className="space-y-3">
          <span className="koala-skeleton" style={{ width: 124, height: 34, borderRadius: 10 }} />
          <div className="space-y-2 pt-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i} className="koala-skeleton block" style={{ height: 38, borderRadius: 10 }} />
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <span className="koala-skeleton block" style={{ height: 36, borderRadius: 10 }} />
          <span className="koala-skeleton block" style={{ height: 36, borderRadius: 10 }} />
        </div>
      </aside>

      <div className="lg:pl-[178px]">
        <div className="mx-auto max-w-[1160px] px-4 py-5 sm:px-6 sm:py-6">
          <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
            <div className="flex items-center gap-3">
              <span className="koala-skeleton" style={{ width: 160, height: 28, borderRadius: 10 }} />
              <span className="koala-skeleton hidden sm:inline-block" style={{ width: 90, height: 22, borderRadius: 999 }} />
            </div>
            <span className="koala-skeleton" style={{ width: 110, height: 32, borderRadius: 10 }} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div className="rounded-[16px] border border-white/[0.06] bg-[#24221F] p-4 sm:p-5">
              <div className="space-y-4">
                <span className="koala-skeleton" style={{ width: "55%", height: 14, borderRadius: 6 }} />
                <span className="koala-skeleton" style={{ width: "80%", height: 24, borderRadius: 8 }} />
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <span className="koala-skeleton" style={{ height: 42, borderRadius: 10 }} />
                  <span className="koala-skeleton" style={{ height: 42, borderRadius: 10 }} />
                </div>
                <span className="koala-skeleton" style={{ height: 46, borderRadius: 12 }} />
              </div>
            </div>

            <div className="rounded-[16px] border border-white/[0.06] bg-[#24221F] p-4 sm:p-5">
              <SkeletonList rows={4} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Room body skeleton rendered inside AppShell or SkeletonRoomShell for /watch/[id] and /game/[id]. */
export function SkeletonRoomInner() {
  return (
    <div
      className="h-full overflow-hidden"
      role="status"
      aria-label="Loading match board"
    >
      <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-3 p-3 lg:h-full lg:grid-cols-12 lg:gap-4 lg:p-4">
        {/* Left Players & Chat column */}
        <aside className="hidden flex-col gap-2.5 lg:col-span-3 lg:flex">
          <div className="rounded-[14px] border border-white/[0.08] bg-[#262421] px-4 py-3">
            <span className="koala-skeleton" style={{ width: "62%", height: 16, borderRadius: 6 }} />
          </div>
          <div className="flex-1 space-y-3 rounded-[14px] border border-white/[0.08] bg-[#262421] p-4">
            <div className="grid grid-cols-2 gap-2 border-b border-white/[0.06] pb-3">
              <span className="koala-skeleton" style={{ height: 16, borderRadius: 6 }} />
              <span className="koala-skeleton" style={{ height: 16, borderRadius: 6 }} />
            </div>
            <SkeletonList rows={2} />
          </div>
        </aside>

        {/* Center Board & Rack */}
        <section className="flex flex-col items-center justify-center gap-3 lg:col-span-6">
          <div className="w-full max-w-[540px] rounded-[14px] border border-white/[0.08] bg-[#1C1B18] p-2.5">
            <div className="aspect-square w-full rounded-[10px] bg-[#252320] p-2">
              <span className="koala-skeleton block h-full w-full" style={{ borderRadius: 8 }} />
            </div>
          </div>
          <div className="flex w-full max-w-[420px] items-center justify-center gap-2 rounded-[14px] border border-white/[0.08] bg-[#262421] px-4 py-2.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <span key={i} className="koala-skeleton" style={{ width: 34, height: 34, borderRadius: 8 }} />
            ))}
          </div>
        </section>

        {/* Right HUD clocks & moves */}
        <aside className="flex flex-col gap-2.5 lg:col-span-3">
          <div className="space-y-3 rounded-[14px] border border-white/[0.08] bg-[#262421] p-3.5">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <div className="flex-1 rounded-[14px] border border-white/[0.08] bg-[#262421] p-3.5">
            <SkeletonTable rows={5} cols={3} />
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Full-viewport dark room shell skeleton for /watch/[id] and /game/[id]. */
export function SkeletonRoomShell() {
  return (
    <div className="koala-skeleton-dark min-h-dvh bg-[#2B2926] text-[#F5F3EE] antialiased lg:h-dvh lg:overflow-hidden">
      <aside className="hidden w-[72px] shrink-0 flex-col items-center justify-between border-r border-white/[0.06] bg-[#21201D] px-2 py-4 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-dvh">
        <div className="space-y-3">
          <span className="koala-skeleton block" style={{ width: 36, height: 36, borderRadius: 10 }} />
          <div className="space-y-2 pt-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <span key={i} className="koala-skeleton block" style={{ width: 38, height: 38, borderRadius: 10 }} />
            ))}
          </div>
        </div>
        <span className="koala-skeleton block" style={{ width: 36, height: 36, borderRadius: 10 }} />
      </aside>
      <div className="h-full lg:pl-[72px]">
        <SkeletonRoomInner />
      </div>
    </div>
  );
}

export function SkeletonOverlay({
  loading,
  fallback,
  children,
}: {
  loading: boolean;
  fallback: ReactNode;
  children: ReactNode;
}) {
  return loading ? <>{fallback}</> : <>{children}</>;
}
