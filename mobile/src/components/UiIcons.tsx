// SVG icon set replacing pictorial emojis across the UI (stroke icons in the
// Feather style, filled variants where the glyph is a solid shape).
import React from 'react';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';

type IconProps = { size?: number; color?: string };

function base(size: number, children: React.ReactNode) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {children}
    </Svg>
  );
}

export function FlameIcon({ size = 16, color = '#F97316' }: IconProps) {
  return base(size, (
    <>
      <Path
        d="M12 22c4.2 0 7-2.8 7-6.8 0-2.9-1.9-5.4-3.4-6.9C14.2 6.8 13.2 5.2 13 2c-2.9 2-4.9 4.4-4.9 6.8-1-.5-1.7-1.3-2.2-2.2C5.4 8.2 5 10.2 5 12.6 5 18.2 7.8 22 12 22z"
        fill={color}
      />
      <Path d="M12 22c2 0 3.4-1.4 3.4-3.4 0-1.6-1-2.8-1.9-3.9-.6.8-1 1.6-1.1 2.6-.9-.7-1.6-1.7-2-2.9-.6 1-1 2.3-1 3.6C9.4 20.4 10.4 22 12 22z" fill="#FCD34D" />
    </>
  ));
}

export function EyeIcon({ size = 18, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth="1.8" />
    </>
  ));
}

export function EyeOffIcon({ size = 18, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Path d="M9.9 5.2A9.5 9.5 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.9 3.9M6.6 6.6C3.8 8.6 2 12 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="3" y1="3" x2="21" y2="21" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ));
}

export function LockIcon({ size = 18, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Rect x="4" y="11" width="16" height="10" rx="2" stroke={color} strokeWidth="1.8" />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Circle cx="12" cy="16" r="1.4" fill={color} />
    </>
  ));
}

export function UserIcon({ size = 18, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth="1.8" />
      <Path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ));
}

export function MailIcon({ size = 18, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" stroke={color} strokeWidth="1.8" />
      <Path d="M3.5 7l8.5 6 8.5-6" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ));
}

export function GlobeIcon({ size = 16, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
      <Path d="M3 12h18" stroke={color} strokeWidth="1.8" />
      <Path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" stroke={color} strokeWidth="1.6" />
    </>
  ));
}

export function AtSignIcon({ size = 18, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="1.8" />
      <Path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ));
}

export function ClockIcon({ size = 16, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Circle cx="12" cy="13" r="8" stroke={color} strokeWidth="1.8" />
      <Path d="M12 9v4l2.5 2.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M9 2.5h6M12 2.5V5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ));
}

export function PawnIcon({ size = 16, color = '#9e998e' }: IconProps) {
  return base(size, (
    <Path
      d="M12 3a3.2 3.2 0 1 1 0 6.4A3.2 3.2 0 0 1 12 3zm-2.6 7.2h5.2l.7 2.6H8.7l.7-2.6zM7 14.5h10l1.2 4.1c.2.8-.4 1.4-1.2 1.4H7c-.8 0-1.4-.6-1.2-1.4L7 14.5z"
      fill={color}
      transform="translate(0 1)"
    />
  ));
}

export function BoltIcon({ size = 16, color = '#F5C642' }: IconProps) {
  return base(size, (
    <Polygon points="13 2 4.5 13.5 11 13.5 9.5 22 19 10 12.5 10" fill={color} stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
  ));
}

export function StarIcon({ size = 14, color = '#F5C642' }: IconProps) {
  return base(size, (
    <Polygon
      points="12 2.5l2.95 5.98 6.6.96-4.75 4.64 1.12 6.55L12 17.57l-5.92 3.06 1.12-6.55L2.45 9.44l6.6-.96z"
      fill={color}
      stroke={color}
      strokeWidth="1"
      strokeLinejoin="round"
    />
  ));
}

export function CloseIcon({ size = 16, color = '#9e998e' }: IconProps) {
  return base(size, (
    <>
      <Line x1="5" y1="5" x2="19" y2="19" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Line x1="19" y1="5" x2="5" y2="19" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ));
}

export function CheckIcon({ size = 16, color = '#4ee2a4' }: IconProps) {
  return base(size, (
    <Polyline points="20 6 9.5 17.5 4 12" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  ));
}

export function PlayGlyph({ size = 14, color = '#f5f3ee' }: IconProps) {
  return base(size, <Polygon points="7 4 20 12 7 20" fill={color} stroke={color} strokeWidth="1.4" strokeLinejoin="round" />);
}

export function PauseGlyph({ size = 14, color = '#f5f3ee' }: IconProps) {
  return base(size, (
    <>
      <Rect x="6" y="4" width="4" height="16" rx="1" fill={color} />
      <Rect x="14" y="4" width="4" height="16" rx="1" fill={color} />
    </>
  ));
}

export function PollIcon({ size = 20, color = '#f5f3ee' }: IconProps) {
  return base(size, (
    <>
      <Rect x="4" y="12" width="4" height="8" rx="1" fill={color} />
      <Rect x="10" y="4" width="4" height="16" rx="1" fill={color} />
      <Rect x="16" y="8" width="4" height="12" rx="1" fill={color} />
    </>
  ));
}

export function MicIcon({ size = 20, color = '#f5f3ee' }: IconProps) {
  return base(size, (
    <>
      <Rect x="9" y="2.5" width="6" height="11" rx="3" stroke={color} strokeWidth="1.9" />
      <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
    </>
  ));
}

export function ImageIcon({ size = 20, color = '#f5f3ee' }: IconProps) {
  return base(size, (
    <>
      <Rect x="3" y="4" width="18" height="16" rx="2" stroke={color} strokeWidth="1.9" />
      <Circle cx="9" cy="10" r="1.8" fill={color} />
      <Path d="M4 18l5-5 3.5 3.5L17 12l3 3" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ));
}

export function ChevronDownIcon({ size = 14, color = '#9e998e' }: IconProps) {
  return base(size, (
    <Polyline points="5 9 12 16 19 9" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  ));
}

export function BackspaceIcon({ size = 18, color = '#f5f3ee' }: IconProps) {
  return base(size, (
    <>
      <Path d="M21 5H9.5L3 12l6.5 7H21a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" stroke={color} strokeWidth="1.9" strokeLinejoin="round" />
      <Line x1="12" y1="9.5" x2="17" y2="14.5" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <Line x1="17" y1="9.5" x2="12" y2="14.5" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
    </>
  ));
}

export function RatingIcon({ bucket, size = 14, color = '#9e998e' }: { bucket: string; size?: number; color?: string }) {
  if (bucket === 'cswBlitz') return <BoltIcon size={size} color="#F5C642" />;
  if (bucket === 'nwlRapid') return <GlobeIcon size={size} color={color} />;
  if (bucket === 'cswRegular') return <PawnIcon size={size} color={color} />;
  return <ClockIcon size={size} color={color} />;
}

// Chat reaction glyphs. Reactions stay stored as emoji keys on the server,
// but the UI renders crisp SVG marks instead of emoji glyphs.
export function ReactionIcon({ emoji, size = 15 }: { emoji: string; size?: number }) {
  switch (emoji) {
    case '❤️':
      return base(size, <Path d="M12 20.5S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.5c0 6.1-8.5 11.2-8.5 11.2z" fill="#E5484D" />);
    case '🔥':
      return <FlameIcon size={size} />;
    case '👏':
      return base(size, (
        <>
          <Path d="M7.5 12.5l4.8-7.2a1.4 1.4 0 0 1 2.3 1.6l-2.5 4" stroke="#F5C642" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <Path d="M12 11l4.6-6.4a1.4 1.4 0 0 1 2.3 1.6l-3.6 5.4M16.5 13.5l2.8-3.3a1.4 1.4 0 0 1 2.2 1.7l-4.2 5.6a5 5 0 0 1-8.7-.6L5 12.2a1.4 1.4 0 0 1 2.3-1.6l2.3 3.2" stroke="#F5C642" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      ));
    case '😂':
      return base(size, (
        <>
          <Circle cx="12" cy="12" r="9.2" fill="#F5C642" />
          <Path d="M7.5 9.5l2 1.2M16.5 9.5l-2 1.2" stroke="#33363F" strokeWidth="1.7" strokeLinecap="round" />
          <Path d="M7.8 13.8c.7 3 2.4 4.4 4.2 4.4s3.5-1.4 4.2-4.4c-2.8.9-5.6.9-8.4 0z" fill="#33363F" />
        </>
      ));
    case '🎉':
      return base(size, (
        <>
          <Path d="M4 20l3.4-9.4 6 6L4 20z" fill="#F5C642" stroke="#33363F" strokeWidth="1.6" strokeLinejoin="round" />
          <Path d="M13 4.5c1.5 1.2 2.2 2.5 2.4 4M17.5 3c.6 1.1 1.3 1.8 2.5 2.2M17 9.5c.8.4 1.7.5 2.6.3" stroke="#E5484D" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <Circle cx="13.8" cy="11.2" r="1.1" fill="#5B9BF0" />
          <Circle cx="20.5" cy="7.2" r="1" fill="#4ee2a4" />
        </>
      ));
    case '👀':
      return base(size, (
        <>
          <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" stroke="#9e998e" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
          <Circle cx="9" cy="12" r="2.3" fill="#9e998e" />
          <Circle cx="15" cy="12" r="2.3" fill="#9e998e" />
        </>
      ));
    default:
      return base(size, <Circle cx="12" cy="12" r="8" fill="#9e998e" />);
  }
}

export function HandshakeArt({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Ellipse cx="48" cy="50" rx="34" ry="20" fill="none" stroke="#F5B800" strokeWidth="2" opacity="0.35" />
      <Path d="M18 38c10-8 22-12 30-12 6 0 10 2 14 5l4-3 12 10-8 7-4-3-6 6c-3 3-7 4-11 3l-6-1c-3-.5-5-2-6-5l-3-7H18z" fill="#F8EAC5" stroke="#33363F" strokeWidth="3" strokeLinejoin="round" />
      <Path d="M34 58l8 8c2 2 5 2 7 0l6-6" fill="none" stroke="#33363F" strokeWidth="3" strokeLinecap="round" />
      <Path d="M18 38l-4 10 8 5 6-6" fill="#C98B5A" stroke="#33363F" strokeWidth="3" strokeLinejoin="round" />
      <Path d="M78 38l4 10-8 5-6-6" fill="#A96A35" stroke="#33363F" strokeWidth="3" strokeLinejoin="round" />
    </Svg>
  );
}
