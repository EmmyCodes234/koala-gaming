// Colourful flat glyphs for the Play screen's seat cards — our own icon
// language (paired with KoalaIcon / Tile icons), never emojis.
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export function TrophyGlyph({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <Path d="M8.5 5h11v6.5a5.5 5.5 0 0 1-11 0V5Z" fill="#F5B800" />
      <Path
        d="M8.5 7H5.2v1.6c0 2.4 1.4 4 3.3 4.4M19.5 7h3.3v1.6c0 2.4-1.4 4-3.3 4.4"
        stroke="#F5B800"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x={11.5} y={16.5} width={5} height={4} fill="#C99600" />
      <Rect x={8.5} y={20.5} width={11} height={3} rx={1.5} fill="#C99600" />
      <Path d="M11.2 8.2h5.6" stroke="#FFE08A" strokeWidth={1.6} strokeLinecap="round" opacity={0.9} />
    </Svg>
  );
}

export function FriendsGlyph({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <Circle cx={18.4} cy={9.2} r={4.1} fill="#87B3D1" />
      <Path d="M11.7 22.2c0-3.6 3-6.2 6.7-6.2s6.7 2.6 6.7 6.2H11.7Z" fill="#87B3D1" />
      <Circle cx={10.8} cy={11.2} r={4.6} fill="#F5C642" />
      <Path d="M3.2 23.2c0-3.9 3.4-6.8 7.6-6.8s7.6 2.9 7.6 6.8H3.2Z" fill="#F5C642" />
      <Path d="M8.2 12.6c1.5 1.6 3.7 1.6 5.2 0" stroke="#C99600" strokeWidth={1.4} strokeLinecap="round" opacity={0.6} />
    </Svg>
  );
}

export function TableGlyph({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <Rect x={6} y={7} width={16} height={16} rx={4} fill="#C8BCA4" />
      <Rect x={6} y={4.5} width={16} height={16} rx={4} fill="#F6EFDF" stroke="#D9CDB4" strokeWidth={1.2} />
      <Path d="M14 8.2v8.6M9.7 12.5h8.6" stroke="#229968" strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

export function AnalyzeGlyph({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <Circle cx={12.4} cy={12.4} r={6.8} fill="#87B3D1" opacity={0.28} />
      <Circle cx={12.4} cy={12.4} r={6.8} stroke="#87B3D1" strokeWidth={2.4} />
      <Path d="M12.4 9v6.8M9 12.4h6.8" stroke="#87B3D1" strokeWidth={2} strokeLinecap="round" />
      <Path d="M17.6 17.6L23.4 23.4" stroke="#87B3D1" strokeWidth={2.8} strokeLinecap="round" />
    </Svg>
  );
}
