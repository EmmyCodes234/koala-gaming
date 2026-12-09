import type { ReactNode } from "react";

const TILE_POINTS: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8,
  K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1,
  U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

const TILE_SHADOW = "0 2px 0 #E3DCCD, 0 4px 10px rgba(35,31,26,0.06)";

export function P({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 text-[17px] leading-[1.78] text-[#2b2b2b] sm:text-[18.5px]">
      {children}
    </p>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 text-[19px] leading-[1.62] text-[#111111] sm:text-[21px] sm:leading-[1.6]">
      {children}
    </p>
  );
}

export function H2({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2
      id={id}
      className="mt-14 scroll-mt-28 text-[clamp(1.6rem,3.4vw,2.15rem)] leading-[1.12] tracking-[-0.025em] text-[#111111]"
      style={{ fontVariationSettings: '"wght" 740, "ROND" 92' }}
    >
      {children}
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return (
    <h3
      className="mt-9 text-[19px] leading-tight tracking-[-0.01em] text-[#111111] sm:text-[21px]"
      style={{ fontVariationSettings: '"wght" 720, "ROND" 85' }}
    >
      {children}
    </h3>
  );
}

export function Em({ children }: { children: ReactNode }) {
  return <strong className="font-bold text-[#111111]">{children}</strong>;
}

export function Pull({ children }: { children: ReactNode }) {
  return (
    <blockquote className="my-10 border-l-[3px] border-[#FFD200] pl-5 text-[20px] leading-[1.45] tracking-[-0.01em] text-[#111111] sm:pl-7 sm:text-[24px]">
      {children}
    </blockquote>
  );
}

export function Note({
  title,
  children,
  tone = "paper",
}: {
  title?: string;
  children: ReactNode;
  tone?: "paper" | "gold";
}) {
  const skin =
    tone === "gold"
      ? "border-[#F3D98A] bg-[#FFF8E3]"
      : "border-[#EDE8DE] bg-[#F7F5F0]";
  return (
    <aside className={`my-9 rounded-[22px] border ${skin} px-5 py-6 sm:px-7`}>
      {title ? (
        <div
          className="mb-2 text-[13px] font-bold uppercase tracking-[0.14em] text-[#8a5a00]"
        >
          {title}
        </div>
      ) : null}
      <div className="text-[16px] leading-[1.7] text-[#33312d] sm:text-[17px]">{children}</div>
    </aside>
  );
}

export function Divider() {
  return <hr className="my-12 border-t border-[#EDE8DE]" />;
}

export function Figure({
  children,
  caption,
}: {
  children: ReactNode;
  caption?: ReactNode;
}) {
  return (
    <figure className="my-10">
      {children}
      {caption ? (
        <figcaption className="mt-3 text-center text-[13px] leading-relaxed text-[#7c7365]">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function Tiles({
  word,
  size = 44,
  className = "",
}: {
  word: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={word}
      className={`inline-flex align-middle ${className}`}
      style={{ gap: Math.max(3, Math.round(size * 0.09)) }}
    >
      {word.split("").map((char, index) => (
        <span
          key={`${char}-${index}`}
          aria-hidden="true"
          className="relative inline-flex items-center justify-center rounded-[6px] border border-[#E4DED1] bg-[#FFFDF8]"
          style={{ width: size, height: size, boxShadow: TILE_SHADOW }}
        >
          <span
            className="font-bold leading-none text-[#231f1a]"
            style={{ fontSize: size * 0.48 }}
          >
            {char}
          </span>
          <span
            className="absolute font-semibold leading-none text-[#8b8377]"
            style={{
              right: Math.max(2, Math.round(size * 0.07)),
              bottom: Math.max(1, Math.round(size * 0.05)),
              fontSize: Math.max(8, Math.round(size * 0.2)),
            }}
          >
            {TILE_POINTS[char] ?? ""}
          </span>
        </span>
      ))}
    </span>
  );
}

/** A hook letter rendered as a small gold-inked tile, as used in the PDF. */
export function HookLetters({ letters, size = 26 }: { letters: string; size?: number }) {
  return (
    <span className="inline-flex flex-wrap" style={{ gap: 4 }}>
      {letters.split("").map((char, index) => (
        <span
          key={`${char}-${index}`}
          className="inline-flex items-center justify-center rounded-[5px] border border-[#F0DCA4] bg-[#FFFAEA] font-bold text-[#8a5a00]"
          style={{ width: size, height: size, fontSize: size * 0.46 }}
        >
          {char}
        </span>
      ))}
    </span>
  );
}
