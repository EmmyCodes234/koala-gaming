import { type CSSProperties, type SVGProps, useId } from "react";

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  className?: string;
  style?: CSSProperties;
}

export function StarSquareIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M12 2.4L14.85 8.2L21.25 9.13L16.62 13.64L17.71 20L12 17L6.29 20L7.38 13.64L2.75 9.13L9.15 8.2L12 2.4Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="3.25"
        y="3.25"
        width="17.5"
        height="17.5"
        rx="4.25"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <path
        d="M8.5 15.5V8.5M8.5 12L12.75 8.5M10.4 10.5L13.25 15.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16.5" cy="15.75" r="1.15" fill="currentColor" />
    </svg>
  );
}

export function BlankTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="3.25"
        y="3.25"
        width="17.5"
        height="17.5"
        rx="4.25"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <rect
        x="7.25"
        y="7.25"
        width="9.5"
        height="9.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeDasharray="2.5 2.5"
      />
    </svg>
  );
}

export function RackIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="5" width="5.2" height="9" rx="1.6" fill="currentColor" />
      <rect x="9.4" y="5" width="5.2" height="9" rx="1.6" fill="currentColor" />
      <rect x="15.8" y="5" width="5.2" height="9" rx="1.6" fill="currentColor" />
      <path
        d="M2.5 16.5H21.5L20 19.5H4L2.5 16.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TileBagIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M8.5 4.5C9.5 3.5 14.5 3.5 15.5 4.5L14.2 7.5H9.8L8.5 4.5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 7.5H15.5C18.5 9.8 19.8 13 19.3 16.5C18.9 19 16.6 20.5 12 20.5C7.4 20.5 5.1 19 4.7 16.5C4.2 13 5.5 9.8 8.5 7.5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <rect x="9.8" y="11.5" width="4.4" height="4.4" rx="1.1" fill="currentColor" />
    </svg>
  );
}

export function BoardGridIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="3.25"
        y="3.25"
        width="17.5"
        height="17.5"
        rx="3.5"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M9.1 3.5V20.5M14.9 3.5V20.5M3.5 9.1H20.5M3.5 14.9H20.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.8" fill="currentColor" />
    </svg>
  );
}

export function CheckTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" />
      <path
        d="M7.8 12.4L10.7 15.3L16.4 9.1"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SearchTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="4"
        y="4"
        width="12.5"
        height="12.5"
        rx="4"
        stroke="currentColor"
        strokeWidth="2.3"
      />
      <path
        d="M15 15L20 20"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PairArrowsIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M4.5 8.5H19M19 8.5L15.2 4.7M19 8.5L15.2 12.3"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 15.5H5M5 15.5L8.8 11.7M5 15.5L8.8 19.3"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ClockTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="3.25"
        y="4.25"
        width="17.5"
        height="16.5"
        rx="4.25"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <path
        d="M8.5 2.5H10.5M13.5 2.5H15.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M12 8.5V12.5L15 14.2"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ScorePadIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="4.25"
        y="3.25"
        width="15.5"
        height="17.5"
        rx="3.5"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M8.5 8.5H15.5M8.5 12.5H15.5M8.5 16.5H12.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PayChipIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="2.75"
        y="5.25"
        width="18.5"
        height="13.5"
        rx="3.5"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <path d="M3.2 9.8H20.8" stroke="currentColor" strokeWidth="2.2" />
      <rect x="6" y="13" width="4.5" height="2.4" rx="1" fill="currentColor" />
    </svg>
  );
}

export function TrophyTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M7 4.5H17V10.5C17 13.26 14.76 15.5 12 15.5C9.24 15.5 7 13.26 7 10.5V4.5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M7 6.5H4.5C4.5 9.2 5.4 10.8 7 11.2M17 6.5H19.5C19.5 9.2 18.6 10.8 17 11.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 15.5V19.5M8.5 19.5H15.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ArrowTileIcon({
  size = 24,
  direction = "right",
  className,
  style,
  ...props
}: IconProps & { direction?: "right" | "left" | "down" | "up" | "up-right" }) {
  const rotateMap = {
    right: "0deg",
    left: "180deg",
    down: "90deg",
    up: "-90deg",
    "up-right": "-45deg",
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={{ transform: `rotate(${rotateMap[direction]})`, ...style }}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M4.5 12H19M19 12L13.2 6.2M19 12L13.2 17.8"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TableTagIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="3.5"
        y="5"
        width="17"
        height="14"
        rx="3.5"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path d="M12 5.5V18.5" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="7.75" cy="12" r="1.5" fill="currentColor" />
      <circle cx="16.25" cy="12" r="1.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function PlusTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M12 5V19M5 12H19"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function KoalaIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <circle cx="5.5" cy="9" r="3.5" fill="currentColor" />
      <circle cx="18.5" cy="9" r="3.5" fill="currentColor" />
      <circle cx="5.5" cy="9" r="1.6" fill="#FFFFFF" />
      <circle cx="18.5" cy="9" r="1.6" fill="#FFFFFF" />
      <rect x="5" y="6.2" width="14" height="12.6" rx="6.3" fill="currentColor" />
      <circle cx="9.2" cy="11.4" r="1.05" fill="#FFFFFF" />
      <circle cx="14.8" cy="11.4" r="1.05" fill="#FFFFFF" />
      <rect x="10.4" y="12.1" width="3.2" height="4.4" rx="1.6" fill="#FFFFFF" />
    </svg>
  );
}

export function EyeTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M2.5 12C4.6 7.8 8.1 5.75 12 5.75C15.9 5.75 19.4 7.8 21.5 12C19.4 16.2 15.9 18.25 12 18.25C8.1 18.25 4.6 16.2 2.5 12Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

export function ShuffleTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M16 4.5H20.5V9M20 5L14.2 10.8M4 18.5L9.8 12.7M16 19.5H20.5V15M20 19L4 5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChatTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M4.5 6.5C4.5 4.84 5.84 3.5 7.5 3.5H16.5C18.16 3.5 19.5 4.84 19.5 6.5V13.5C19.5 15.16 18.16 16.5 16.5 16.5H10.5L6 20.5V16.5H7.5C5.84 16.5 4.5 15.16 4.5 13.5V6.5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="9.2" cy="10" r="1.15" fill="currentColor" />
      <circle cx="12" cy="10" r="1.15" fill="currentColor" />
      <circle cx="14.8" cy="10" r="1.15" fill="currentColor" />
    </svg>
  );
}

export function NoteTileIcon({ size = 24, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="4.25"
        y="3.5"
        width="15.5"
        height="17"
        rx="3.5"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M8.5 8.5H15.5M8.5 12H15.5M8.5 15.5H12.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SoundWaveIcon({
  size = 18,
  muted = false,
  className,
  style,
  ...props
}: IconProps & { muted?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M4.5 9.5H8.5L13.5 5.2V18.8L8.5 14.5H4.5C3.67 14.5 3 13.83 3 13V11C3 10.17 3.67 9.5 4.5 9.5Z"
        fill="currentColor"
      />
      {muted ? (
        <path
          d="M16.5 9.5L21 14M21 9.5L16.5 14"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d="M16.5 8.5C17.8 9.6 18.5 10.8 18.5 12C18.5 13.2 17.8 14.4 16.5 15.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M19 6C20.9 7.6 22 9.7 22 12C22 14.3 20.9 16.4 19 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function NavKoalaLogo3D({ size = 30, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-g`} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE159" />
          <stop offset="65%" stopColor="#F5B800" />
          <stop offset="100%" stopColor="#D69500" />
        </linearGradient>
        <linearGradient id={`${id}-ear`} x1="8" y1="4" x2="8" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD23F" />
          <stop offset="100%" stopColor="#C98A00" />
        </linearGradient>
      </defs>
      {/* Bottom 3D shadow lip */}
      <rect x="2.5" y="4.5" width="27" height="25.5" rx="8" fill="#8C6200" />
      {/* Ears */}
      <circle cx="7" cy="11.5" r="5" fill={`url(#${id}-ear)`} />
      <circle cx="25" cy="11.5" r="5" fill={`url(#${id}-ear)`} />
      <circle cx="7" cy="11.8" r="2.5" fill="#181715" fillOpacity="0.22" />
      <circle cx="25" cy="11.8" r="2.5" fill="#181715" fillOpacity="0.22" />
      {/* Main glossy tile face */}
      <rect x="3" y="3" width="26" height="24.5" rx="7.5" fill={`url(#${id}-g)`} />
      <rect
        x="3.75"
        y="3.75"
        width="24.5"
        height="23"
        rx="6.75"
        stroke="white"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {/* Koala features */}
      <circle cx="11.4" cy="14" r="2" fill="#181715" />
      <circle cx="20.6" cy="14" r="2" fill="#181715" />
      <circle cx="10.8" cy="13.3" r="0.65" fill="white" />
      <circle cx="20" cy="13.3" r="0.65" fill="white" />
      <rect x="13.5" y="15.2" width="5" height="6.2" rx="2.5" fill="#181715" />
      <ellipse cx="15.3" cy="16.5" rx="0.9" ry="0.6" fill="white" fillOpacity="0.35" />
    </svg>
  );
}

export function NavPlay3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-back`} x1="6" y1="3" x2="22" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE16A" />
          <stop offset="100%" stopColor="#D99B00" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="16" y1="8" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="100%" stopColor="#EFE1BE" />
        </linearGradient>
      </defs>
      {/* Back tilted Koala Gold 3D tile */}
      <g transform="rotate(-10 12 13)">
        <rect x="4" y="4.5" width="16" height="17" rx="3.8" fill="#8C6200" />
        <rect x="4" y="3" width="16" height="16.5" rx="3.8" fill={`url(#${id}-back)`} />
        <rect x="4.6" y="3.6" width="14.8" height="15.3" rx="3.2" stroke="white" strokeOpacity="0.45" />
      </g>
      {/* Front 3D Ivory Scrabble Tile */}
      <g transform="rotate(6 20 18)">
        <rect x="10" y="9.5" width="18" height="18.5" rx="4.2" fill="#A89773" />
        <rect x="10" y="7.5" width="18" height="18" rx="4.2" fill={`url(#${id}-front)`} />
        <rect x="10.6" y="8.1" width="16.8" height="16.8" rx="3.6" stroke="white" strokeOpacity="0.85" />
        <path
          d="M15.3 12.3V20.7M15.3 16.7L20.3 12.3M17.2 15.1L20.7 20.7"
          stroke="#181715"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="22" r="1.15" fill="#7A6D53" />
      </g>
    </svg>
  );
}

export function NavWatch3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-red`} x1="16" y1="5" x2="16" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B7D" />
          <stop offset="60%" stopColor="#E03E52" />
          <stop offset="100%" stopColor="#B82438" />
        </linearGradient>
      </defs>
      {/* Bottom 3D lip */}
      <rect x="3" y="8" width="26" height="19.5" rx="6.5" fill="#7A1826" />
      {/* Glossy Crimson screen */}
      <rect x="3" y="5.5" width="26" height="19.5" rx="6.5" fill={`url(#${id}-red)`} />
      <rect
        x="3.7"
        y="6.2"
        width="24.6"
        height="18.1"
        rx="5.8"
        stroke="white"
        strokeOpacity="0.38"
        strokeWidth="1.1"
      />
      {/* White dimensional play triangle (optically shifted right 1px) */}
      <path d="M13 10.6L21.5 15.25L13 19.9V10.6Z" fill="#7A1826" transform="translate(0,1)" />
      <path d="M13 10.6L21.5 15.25L13 19.9V10.6Z" fill="#FFFDF8" />
      {/* Live beacon dot */}
      <circle cx="23.5" cy="9.8" r="1.9" fill="#FFE16A" />
    </svg>
  );
}

export function NavBots3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-blue`} x1="16" y1="5" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8FD0FF" />
          <stop offset="55%" stopColor="#3B89C9" />
          <stop offset="100%" stopColor="#235B8C" />
        </linearGradient>
      </defs>
      {/* Antenna */}
      <rect x="14.7" y="2.5" width="2.6" height="4" rx="1.3" fill="#6BB8F2" />
      <circle cx="16" cy="3" r="2.2" fill="#F5B800" />
      {/* Side Koala bot ears */}
      <circle cx="4.8" cy="16" r="3.4" fill="#235B8C" />
      <circle cx="27.2" cy="16" r="3.4" fill="#235B8C" />
      {/* Bottom 3D lip */}
      <rect x="5" y="7.5" width="22" height="20.5" rx="6.5" fill="#173D5E" />
      {/* Main robot face */}
      <rect x="5" y="5.5" width="22" height="20.5" rx="6.5" fill={`url(#${id}-blue)`} />
      <rect
        x="5.7"
        y="6.2"
        width="20.6"
        height="19.1"
        rx="5.8"
        stroke="white"
        strokeOpacity="0.4"
        strokeWidth="1.1"
      />
      {/* Visor */}
      <rect x="8.2" y="11" width="15.6" height="7.5" rx="3.75" fill="#142233" />
      <circle cx="12.5" cy="14.75" r="1.9" fill="#4EE2A4" />
      <circle cx="19.5" cy="14.75" r="1.9" fill="#4EE2A4" />
      {/* Smile bar */}
      <rect x="12.5" y="20.8" width="7" height="1.8" rx="0.9" fill="#142233" fillOpacity="0.65" />
    </svg>
  );
}

export function NavEvents3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-gold`} x1="16" y1="3" x2="16" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE87A" />
          <stop offset="60%" stopColor="#F5B800" />
          <stop offset="100%" stopColor="#C48800" />
        </linearGradient>
        <linearGradient id={`${id}-base`} x1="16" y1="22" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2EB87D" />
          <stop offset="100%" stopColor="#166A47" />
        </linearGradient>
      </defs>
      {/* Cup handles */}
      <path
        d="M8.5 7.5H5.5C4.4 7.5 3.5 8.4 3.5 9.5V11C3.5 13.4 5.5 15.2 8.2 15.2"
        stroke="#D49600"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M23.5 7.5H26.5C27.6 7.5 28.5 8.4 28.5 9.5V11C28.5 13.4 26.5 15.2 23.8 15.2"
        stroke="#D49600"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Pedestal base */}
      <rect x="8.5" y="23.5" width="15" height="5.5" rx="2.4" fill="#0F472F" />
      <rect x="8.5" y="22.2" width="15" height="5.2" rx="2.2" fill={`url(#${id}-base)`} />
      {/* Cup stem */}
      <rect x="14" y="18.2" width="4" height="4.8" fill="#C48800" />
      {/* Cup shadow + body */}
      <path
        d="M8 5.2H24V12.2C24 16.6 20.4 19.8 16 19.8C11.6 19.8 8 16.6 8 12.2V5.2Z"
        fill="#9C6B00"
        transform="translate(0,1.2)"
      />
      <path
        d="M8 4.2H24V11.4C24 15.8 20.4 19 16 19C11.6 19 8 15.8 8 11.4V4.2Z"
        fill={`url(#${id}-gold)`}
      />
      {/* Specular gleam */}
      <path d="M11 6.8V12.5" stroke="white" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function NavStreams3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="4" y1="6" x2="24" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B7D" />
          <stop offset="100%" stopColor="#C92238" />
        </linearGradient>
        <linearGradient id={`${id}-wing`} x1="21" y1="9" x2="29" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD84D" />
          <stop offset="100%" stopColor="#D49600" />
        </linearGradient>
      </defs>
      {/* 3D shadow */}
      <rect x="3" y="8" width="19" height="17" rx="4.5" fill="#7E1422" />
      <path d="M21 13.5L28 9.2V22.8L21 18.5V13.5Z" fill="#9C6B00" transform="translate(0,1)" />
      {/* Camera tile */}
      <rect x="3" y="6.8" width="19" height="17" rx="4.5" fill={`url(#${id}-body)`} />
      <path d="M21 12.6L28 8.4V22L21 17.8V12.6Z" fill={`url(#${id}-wing)`} />
      {/* Center lens */}
      <circle cx="12.5" cy="15.3" r="4.2" fill="#FFFDF8" />
      <circle cx="12.5" cy="15.3" r="2.1" fill="#181715" />
      <circle cx="13.4" cy="14.3" r="0.8" fill="#FFFFFF" />
    </svg>
  );
}

export function NavSeeks3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-violet`} x1="16" y1="5" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C7A6FF" />
          <stop offset="55%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#5B34B8" />
        </linearGradient>
        <linearGradient id={`${id}-seat`} x1="10" y1="15" x2="22" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF8" />
          <stop offset="100%" stopColor="#D8CFF2" />
        </linearGradient>
      </defs>
      {/* Table shadow / 3D lip */}
      <rect x="5" y="8" width="22" height="18.5" rx="6.5" fill="#3A2470" />
      {/* Table top */}
      <rect x="5" y="6" width="22" height="18.5" rx="6.5" fill={`url(#${id}-violet)`} />
      <rect
        x="5.7"
        y="6.7"
        width="20.6"
        height="17.1"
        rx="5.8"
        stroke="white"
        strokeOpacity="0.38"
        strokeWidth="1.1"
      />
      {/* Two seats around the table */}
      <circle cx="12" cy="19" r="3.1" fill={`url(#${id}-seat)`} />
      <circle cx="20" cy="19" r="3.1" fill={`url(#${id}-seat)`} />
      <path
        d="M7.4 25.5c0-2.4 2.1-4.2 4.6-4.2s4.6 1.8 4.6 4.2"
        stroke={`url(#${id}-seat)`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M15.4 25.5c0-2.4 2.1-4.2 4.6-4.2s4.6 1.8 4.6 4.2"
        stroke={`url(#${id}-seat)`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Open seat beacon */}
      <circle cx="24.5" cy="8" r="4.2" fill="#229968" stroke="#173D2B" strokeWidth="1.2" />
      <path
        d="M24.5 5.8v4.4M22.3 8h4.4"
        stroke="#FFFDF8"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NavDaily3DIcon({ size = 28, className, style, ...props }: IconProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={`${id}-gold`} x1="16" y1="4" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="55%" stopColor="#F5B800" />
          <stop offset="100%" stopColor="#C98A00" />
        </linearGradient>
      </defs>
      <rect x="4.5" y="7" width="23" height="20" rx="6.5" fill="#7A5200" />
      <rect x="4.5" y="5" width="23" height="20" rx="6.5" fill={`url(#${id}-gold)`} />
      <rect
        x="5.2"
        y="5.7"
        width="21.6"
        height="18.6"
        rx="5.8"
        stroke="white"
        strokeOpacity="0.45"
        strokeWidth="1.1"
      />
      <path
        d="M16 9.5L17.9 13.4L22.2 14L19.1 17L19.8 21.3L16 19.3L12.2 21.3L12.9 17L9.8 14L14.1 13.4L16 9.5Z"
        fill="#181715"
      />
    </svg>
  );
}

export function SettingsGearIcon({ size = 18, className, style, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M19.4 13.4a7.7 7.7 0 0 0 .06-2.8l2-1.5-2-3.4-2.3.8a7.8 7.8 0 0 0-2.4-1.4L14.2 2.7h-4l-.6 2.4a7.8 7.8 0 0 0-2.4 1.4l-2.3-.8-2 3.4 2 1.5a7.7 7.7 0 0 0 0 2.8l-2 1.5 2 3.4 2.3-.8a7.8 7.8 0 0 0 2.4 1.4l.6 2.4h4l.6-2.4a7.8 7.8 0 0 0 2.4-1.4l2.3.8 2-3.4-2.06-1.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}



