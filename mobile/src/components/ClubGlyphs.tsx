// Decorative club-house art and small utility glyphs for the Clubs screens.
import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '@/theme/tokens';

export function ClubhouseArt({ width = 180, height = 130 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 180 130" fill="none">
      {/* floor */}
      <Ellipse cx={90} cy={118} rx={64} ry={8.5} fill="#000000" opacity={0.22} />
      <Circle cx={28} cy={112} r={11} fill="#229968" opacity={0.28} />
      <Circle cx={154} cy={114} r={9} fill="#229968" opacity={0.22} />

      {/* flag */}
      <Line x1={90} y1={26} x2={90} y2={8} stroke="#D8D3C8" strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M90 9 L111 14.5 L90 20 Z" fill="#2FA073" />

      {/* roof */}
      <Path d="M30 63 L90 26 L150 63 Z" fill="#F5B800" />
      <Path d="M90 26 L150 63 L90 63 Z" fill="#DB9E00" opacity={0.55} />
      <Path d="M30 63 L90 26 L150 63" stroke="#C99600" strokeWidth={3} strokeLinejoin="round" />
      <Rect x={26} y={60} width={128} height={7} rx={3.5} fill="#C99600" />

      {/* house */}
      <Rect x={40} y={68} width={100} height={50} rx={10} fill="#BFAF90" />
      <Rect x={40} y={65} width={100} height={50} rx={10} fill="#F6EFDF" stroke="#D9CDB4" strokeWidth={1.5} />

      {/* letter-tile windows */}
      <G>
        <Rect x={51} y={78} width={19} height={19} rx={5} fill="#F5B800" stroke="#C99600" strokeWidth={1.2} />
        <SvgText x={60.5} y={92} textAnchor="middle" fill="#3A2A05" fontSize={12} fontFamily={fonts.extraBold}>K</SvgText>
      </G>
      <G>
        <Rect x={110} y={78} width={19} height={19} rx={5} fill="#F6EFDF" stroke="#D9CDB4" strokeWidth={1.2} />
        <SvgText x={119.5} y={92} textAnchor="middle" fill="#1E1A13" fontSize={12} fontFamily={fonts.extraBold}>O</SvgText>
      </G>

      {/* door */}
      <Rect x={79} y={84} width={22} height={31} rx={6} fill="#2F7A54" />
      <Rect x={82} y={87} width={16} height={4} rx={2} fill="#5AAE82" opacity={0.5} />
      <Circle cx={96.5} cy={100} r={1.7} fill="#F5C642" />

      {/* tiny sparks */}
      <Circle cx={38} cy={34} r={2} fill="#F5C642" opacity={0.5} />
      <Circle cx={146} cy={40} r={1.6} fill="#F5F3EE" opacity={0.28} />
      <Circle cx={158} cy={88} r={2.2} fill="#4EE2A4" opacity={0.35} />
    </Svg>
  );
}

export function SearchGlyph({ size = 16, color = '#9e998e' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={10.8} cy={10.8} r={6.4} stroke={color} strokeWidth={2.1} />
      <Path d="M15.6 15.6L20.4 20.4" stroke={color} strokeWidth={2.3} strokeLinecap="round" />
    </Svg>
  );
}
