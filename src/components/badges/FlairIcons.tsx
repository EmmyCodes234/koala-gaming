import { useId } from "react";

/**
 * Koala flair tokens: who a player is, as distinct from medals (what a
 * player has done). Every token is bespoke mascot art on the shared token
 * anatomy — deep-green field, gold inner ring, sampled mascot palette
 * (tile cream #F8EAC5, rack gold #FDC705, ink #33363F, fur #7A8599) — so
 * the set reads as one family at 16px and as illustration at 60px.
 *
 * Roadmap tokens (same anatomy, own motifs): patron (gum blossom),
 * contributor (gum leaf), staff (boomerang). Add as those roles exist;
 * never reuse a medal glyph (star/shield/crown stay competition-only).
 */
export type FlairType = "founding";

function FoundingFlair({ size, className = "" }: { size: number; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const fieldId = `flair-field-${uid}`;
  const furId = `flair-fur-${uid}`;
  const goldId = `flair-gold-${uid}`;

  const leaves: { x: number; y: number; r: number; fill: string }[] = [
    { x: 19, y: 33, r: -52, fill: "#2FA876" },
    { x: 27, y: 24, r: -28, fill: "#229968" },
    { x: 38, y: 18, r: -6, fill: "#37B97E" },
    { x: 50, y: 16, r: 16, fill: "#229968" },
    { x: 61, y: 19, r: 38, fill: "#2FA876" },
    { x: 70, y: 25, r: 58, fill: "#37B97E" },
    { x: 77, y: 34, r: 78, fill: "#229968" },
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className={className}
      role="img"
      aria-label="Founding Player"
    >
      <defs>
        <linearGradient id={fieldId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1E5A44" />
          <stop offset="1" stopColor="#0E3B2C" />
        </linearGradient>
        <linearGradient id={furId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8B96A8" />
          <stop offset="1" stopColor="#6E7889" />
        </linearGradient>
        <linearGradient id={goldId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD83D" />
          <stop offset="1" stopColor="#F5B800" />
        </linearGradient>
      </defs>

      {/* Token field */}
      <circle cx="48" cy="48" r="45" fill={`url(#${fieldId})`} stroke="#33363F" strokeWidth="3.5" />
      <circle cx="48" cy="48" r="39.5" fill="none" stroke="#F5B800" strokeOpacity="0.5" strokeWidth="1.6" />

      {/* Eucalyptus garland across the top */}
      <path d="M15 38 Q48 9 81 38" fill="none" stroke="#175C40" strokeWidth="3" strokeLinecap="round" />
      {leaves.map((leaf, i) => (
        <ellipse
          key={i}
          cx={leaf.x}
          cy={leaf.y}
          rx="7"
          ry="3"
          fill={leaf.fill}
          stroke="#33363F"
          strokeWidth="1.6"
          transform={`rotate(${leaf.r} ${leaf.x} ${leaf.y})`}
        />
      ))}
      <circle cx="16" cy="40" r="2" fill="#F5B800" />
      <circle cx="80" cy="40" r="2" fill="#F5B800" />

      {/* Ears, behind the head */}
      <circle cx="26" cy="47" r="13" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="3.2" />
      <circle cx="70" cy="47" r="13" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="3.2" />
      <ellipse cx="26" cy="47" rx="6.5" ry="6.5" fill="#EFE6CF" stroke="#33363F" strokeWidth="2" />
      <ellipse cx="70" cy="47" rx="6.5" ry="6.5" fill="#EFE6CF" stroke="#33363F" strokeWidth="2" />

      {/* Head */}
      <ellipse cx="48" cy="52" rx="23.5" ry="22.5" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="3.4" />

      {/* Muzzle, nose, smile */}
      <ellipse cx="48" cy="63" rx="11.5" ry="8.6" fill="#F1E7D0" />
      <ellipse cx="48" cy="56" rx="6.2" ry="8.2" fill="#33363F" />
      <ellipse cx="45.8" cy="52.4" rx="1.7" ry="2.6" fill="#FFFFFF" opacity="0.45" transform="rotate(-14 45.8 52.4)" />
      <path d="M41.5 66.8 Q48 71.4 54.5 66.8" fill="none" stroke="#33363F" strokeWidth="2.6" strokeLinecap="round" />

      {/* Eyes */}
      <circle cx="38.5" cy="51" r="2.8" fill="#232733" />
      <circle cx="57.5" cy="51" r="2.8" fill="#232733" />
      <circle cx="39.4" cy="50" r="0.95" fill="#FFFFFF" />
      <circle cx="58.4" cy="50" r="0.95" fill="#FFFFFF" />

      {/* The founding tile, standing in the rack */}
      <rect x="43" y="63" width="10" height="15" rx="2.5" fill="#F8EAC5" stroke="#33363F" strokeWidth="2.4" />

      {/* Rack the tile sits in */}
      <path
        d="M24 74 L72 74 L68.5 85 Q68 87.2 65.5 87.2 L30.5 87.2 Q28 87.2 27.5 85 Z"
        fill={`url(#${goldId})`}
        stroke="#33363F"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Paws holding the rack */}
      <ellipse cx="28" cy="77.5" rx="5.2" ry="3.6" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="2.4" transform="rotate(-18 28 77.5)" />
      <ellipse cx="68" cy="77.5" rx="5.2" ry="3.6" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="2.4" transform="rotate(18 68 77.5)" />
    </svg>
  );
}

export function FlairToken({
  type = "founding",
  size = 18,
  className = "",
}: {
  type?: FlairType;
  size?: number;
  className?: string;
}) {
  if (type === "founding") return <FoundingFlair size={size} className={className} />;
  return null;
}
