"use client";

import { useEffect, useState } from "react";
import { getCountryName } from "@/lib/countries";

export function CountryFlag({
  code,
  size = 16,
  className = "",
}: {
  code?: string;
  size?: number;
  className?: string;
}) {
  const [imgErr, setImgErr] = useState(false);
  const cc = (code ?? "NG").toUpperCase();
  useEffect(() => {
    setImgErr(false);
  }, [cc]);
  const label = getCountryName(cc);
  const h = Math.round(size * 0.72);

  // Crisp inline SVG for Nigeria so local default renders offline with zero network wait
  if (cc === "NG") {
    return (
      <svg
        width={size}
        height={h}
        viewBox="0 0 21 15"
        aria-label={label}
        role="img"
        className={`inline-block shrink-0 rounded-[2.5px] ring-1 ring-line-strong ${className}`}
      >
        <title>{label}</title>
        <rect width="7" height="15" x="0" fill="#188749" />
        <rect width="7" height="15" x="7" fill="#FFFFFF" />
        <rect width="7" height="15" x="14" fill="#188749" />
      </svg>
    );
  }

  if (cc === "AU") {
    return (
      <svg
        width={size}
        height={h}
        viewBox="0 0 21 15"
        aria-label={label}
        role="img"
        className={`inline-block shrink-0 rounded-[2.5px] ring-1 ring-line-strong ${className}`}
      >
        <title>{label}</title>
        <rect width="21" height="15" fill="#012169" />
        <rect width="9" height="7" fill="#012169" />
        <path d="M0 0L9 7M9 0L0 7" stroke="#FFFFFF" strokeWidth="1.2" />
        <path d="M4.5 0V7M0 3.5H9" stroke="#C8102E" strokeWidth="1.4" />
        <circle cx="15.5" cy="4.5" r="1" fill="#FFFFFF" />
        <circle cx="17.5" cy="8.5" r="1" fill="#FFFFFF" />
        <circle cx="14" cy="10.5" r="1" fill="#FFFFFF" />
        <circle cx="5" cy="11.5" r="1.4" fill="#FFFFFF" />
      </svg>
    );
  }

  if (imgErr) {
    return (
      <span
        title={label}
        className={`inline-flex shrink-0 items-center justify-center rounded-[3px] bg-surface-3 px-1 text-[8px] font-extrabold text-ink ring-1 ring-line-strong ${className}`}
      >
        {cc}
      </span>
    );
  }

  return (
    <img
      src={`https://flagcdn.com/w40/${cc.toLowerCase()}.png`}
      alt={label}
      title={label}
      width={size}
      height={h}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setImgErr(true)}
      className={`inline-block shrink-0 rounded-[2.5px] object-cover ring-1 ring-line-strong ${className}`}
      style={{ width: size, height: h }}
    />
  );
}

/**
 * Circular flag for compact pickers and chips. Falls back to the country code
 * in a round badge if the flag image cannot load.
 */
export function RoundFlag({
  code,
  label,
  size = 16,
  className = "",
}: {
  code: string;
  label?: string;
  size?: number;
  className?: string;
}) {
  const [imgErr, setImgErr] = useState(false);
  const cc = code.toUpperCase();
  useEffect(() => {
    setImgErr(false);
  }, [cc]);
  const name = label ?? getCountryName(cc);

  return (
    <span
      title={name}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-3 ring-1 ring-line-strong ${className}`}
      style={{ width: size, height: size }}
    >
      {imgErr ? (
        <span aria-label={name} role="img" className="text-[7px] font-extrabold uppercase text-ink">
          {cc}
        </span>
      ) : (
        <img
          src={`https://flagcdn.com/w80/${cc.toLowerCase()}.png`}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="h-full w-full object-cover"
        />
      )}
    </span>
  );
}
