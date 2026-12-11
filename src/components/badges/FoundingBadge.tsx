import { BadgeMedal } from "./BadgeMedal";

export const FOUNDING_TOOLTIP = "Founding Player — one of the first 116 registered players on Koala";

/**
 * The founding-player marker shown beside a name anywhere the shared name
 * components are used. Native title carries the tooltip; the button keeps
 * it keyboard-focusable.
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
    <button
      type="button"
      title={FOUNDING_TOOLTIP}
      aria-label={FOUNDING_TOOLTIP}
      onClick={
        onClick
          ? (event) => {
              event.stopPropagation();
              onClick();
            }
          : undefined
      }
      className={`ml-1 inline-flex shrink-0 cursor-help items-center align-middle ${className}`}
    >
      <BadgeMedal badgeId="founding_player" size={size} />
    </button>
  );
}
