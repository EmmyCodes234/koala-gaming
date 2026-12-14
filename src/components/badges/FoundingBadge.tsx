"use client";

import { BadgeTip } from "./BadgeTip";
import { FlairToken } from "./FlairIcons";

export const FOUNDING_TOOLTIP = "Founding Player — one of the first 116 registered players on Koala";

/**
 * The founding-player marker shown beside a name anywhere the shared name
 * components are used. Hover/focus/tap opens the info card; when an onClick
 * is supplied (name click opens the player peek) the card is hover/focus only.
 */
export function FoundingBadge({
  size = 16,
  onClick,
  className = "",
}: {
  size?: number;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <BadgeTip
      title="Founding Player"
      description="One of the first 116 registered players on Koala."
      footer="Founding 116"
      icon={<FlairToken type="founding" size={44} className="shrink-0" />}
      pinOnClick={!onClick}
    >
      <button
        type="button"
        aria-label={FOUNDING_TOOLTIP}
        onClick={
          onClick
            ? (event) => {
                event.stopPropagation();
                onClick();
              }
            : undefined
        }
        className={`inline-flex shrink-0 cursor-help items-center align-middle ${className}`}
      >
        <FlairToken type="founding" size={size} />
      </button>
    </BadgeTip>
  );
}
