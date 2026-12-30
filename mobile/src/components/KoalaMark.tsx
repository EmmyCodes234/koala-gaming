import React from 'react';
import Svg, { Circle, Rect } from 'react-native-svg';

export function KoalaMark({ size = 72, color = '#173d2f', inner = '#f7eed6' }: { size?: number; color?: string; inner?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={5.5} cy={9} r={3.5} fill={color} />
      <Circle cx={18.5} cy={9} r={3.5} fill={color} />
      <Circle cx={5.5} cy={9} r={1.6} fill={inner} />
      <Circle cx={18.5} cy={9} r={1.6} fill={inner} />
      <Rect x={5} y={6.2} width={14} height={12.6} rx={6.3} fill={color} />
      <Circle cx={9.2} cy={11.4} r={1.05} fill={inner} />
      <Circle cx={14.8} cy={11.4} r={1.05} fill={inner} />
      <Rect x={10.4} y={12.1} width={3.2} height={4.4} rx={1.6} fill={inner} />
    </Svg>
  );
}
