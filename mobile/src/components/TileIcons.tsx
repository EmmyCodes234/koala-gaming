import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

// Ported from web src/components/ScrabbleIcons.tsx (stroke icons).
// Web uses currentColor; here pass `color`.

export function TrophyTileIcon({ size = 24, color = '#f5f3ee' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7 4.5H17V10.5C17 13.26 14.76 15.5 12 15.5C9.24 15.5 7 13.26 7 10.5V4.5Z" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
      <Path d="M7 6.5H4.5C4.5 9.2 5.4 10.8 7 11.2M17 6.5H19.5C19.5 9.2 18.6 10.8 17 11.2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M12 15.5V19.5M8.5 19.5H15.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

export function ClockTileIcon({ size = 24, color = '#9e998e' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3.25} y={4.25} width={17.5} height={16.5} rx={4.25} stroke={color} strokeWidth={2.2} />
      <Path d="M8.5 2.5H10.5M13.5 2.5H15.5" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
      <Path d="M12 8.5V12.5L15 14.2" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function EyeTileIcon({ size = 24, color = '#f5f3ee' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2.5 12C4.6 7.8 8.1 5.75 12 5.75C15.9 5.75 19.4 7.8 21.5 12C19.4 16.2 15.9 18.25 12 18.25C8.1 18.25 4.6 16.2 2.5 12Z" stroke={color} strokeWidth={2.1} strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={3} fill={color} />
    </Svg>
  );
}

export function PlusTileIcon({ size = 24, color = '#f5f3ee' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5V19M5 12H19" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
    </Svg>
  );
}

export function XIcon({ size = 15, color = '#f5f3ee' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5V19M5 12H19" stroke={color} strokeWidth={2.6} strokeLinecap="round" transform="rotate(45 12 12)" />
    </Svg>
  );
}

export function ArrowRightIcon({ size = 14, color = '#181715' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4.5 12H19M19 12L13.2 6.2M19 12L13.2 17.8" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function KoalaIcon({ size = 24, color = '#f5f3ee' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={5.5} cy={9} r={3.5} fill={color} />
      <Circle cx={18.5} cy={9} r={3.5} fill={color} />
      <Circle cx={5.5} cy={9} r={1.6} fill="#FFFFFF" />
      <Circle cx={18.5} cy={9} r={1.6} fill="#FFFFFF" />
      <Rect x={5} y={6.2} width={14} height={12.6} rx={6.3} fill={color} />
      <Circle cx={9.2} cy={11.4} r={1.05} fill="#FFFFFF" />
      <Circle cx={14.8} cy={11.4} r={1.05} fill="#FFFFFF" />
      <Rect x={10.4} y={12.1} width={3.2} height={4.4} rx={1.6} fill="#FFFFFF" />
    </Svg>
  );
}

export function SettingsGearIcon({ size = 18, color = '#f5f3ee' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" stroke={color} strokeWidth={2} />
      <Path d="M19.4 13.4a7.7 7.7 0 0 0 .06-2.8l2-1.5-2-3.4-2.3.8a7.8 7.8 0 0 0-2.4-1.4L14.2 2.7h-4l-.6 2.4a7.8 7.8 0 0 0-2.4 1.4l-2.3-.8-2 3.4 2 1.5a7.7 7.7 0 0 0 0 2.8l-2 1.5 2 3.4 2.3-.8a7.8 7.8 0 0 0 2.4 1.4l.6 2.4h4l.6-2.4a7.8 7.8 0 0 0 2.4-1.4l2.3.8 2-3.4-2.06-1.5Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}
