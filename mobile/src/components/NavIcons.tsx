import React from 'react';
import Svg, { Rect, Path, Circle, G, Defs, LinearGradient, Stop } from 'react-native-svg';

// Ported from web Nav*3DIcon components (src/components/ScrabbleIcons.tsx)
// and NavClubsIcon (src/components/AppShell.tsx).

export function NavPlayIcon({ size = 23 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id="navPlayBack" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#FFE16A" />
          <Stop offset="100%" stopColor="#D99B00" />
        </LinearGradient>
        <LinearGradient id="navPlayFront" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFFDF7" />
          <Stop offset="100%" stopColor="#EFE1BE" />
        </LinearGradient>
      </Defs>
      <G transform="rotate(-10 12 13)">
        <Rect x={4} y={4.5} width={16} height={17} rx={3.8} fill="#8C6200" />
        <Rect x={4} y={3} width={16} height={16.5} rx={3.8} fill="url(#navPlayBack)" />
        <Rect x={4.6} y={3.6} width={14.8} height={15.3} rx={3.2} stroke="white" strokeOpacity={0.45} fill="none" />
      </G>
      <G transform="rotate(6 20 18)">
        <Rect x={10} y={9.5} width={18} height={18.5} rx={4.2} fill="#A89773" />
        <Rect x={10} y={7.5} width={18} height={18} rx={4.2} fill="url(#navPlayFront)" />
        <Rect x={10.6} y={8.1} width={16.8} height={16.8} rx={3.6} stroke="white" strokeOpacity={0.85} fill="none" />
        <Path d="M15.3 12.3V20.7M15.3 16.7L20.3 12.3M17.2 15.1L20.7 20.7" stroke="#181715" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Circle cx={24} cy={22} r={1.15} fill="#7A6D53" />
      </G>
    </Svg>
  );
}

export function NavWatchIcon({ size = 23 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id="navWatchRed" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FF6B7D" />
          <Stop offset="55%" stopColor="#E03E52" />
          <Stop offset="100%" stopColor="#B82438" />
        </LinearGradient>
      </Defs>
      <Rect x={3} y={8} width={26} height={19.5} rx={6.5} fill="#7A1826" />
      <Rect x={3} y={5.5} width={26} height={19.5} rx={6.5} fill="url(#navWatchRed)" />
      <Rect x={3.7} y={6.2} width={24.6} height={18.1} rx={5.8} stroke="white" strokeOpacity={0.38} strokeWidth={1.1} fill="none" />
      <Path d="M13 10.6L21.5 15.25L13 19.9V10.6Z" fill="#7A1826" transform="translate(0,1)" />
      <Path d="M13 10.6L21.5 15.25L13 19.9V10.6Z" fill="#FFFDF8" />
      <Circle cx={23.5} cy={9.8} r={1.9} fill="#FFE16A" />
    </Svg>
  );
}

export function NavBotsIcon({ size = 23 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id="navBotsBlue" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#8FD0FF" />
          <Stop offset="55%" stopColor="#3B89C9" />
          <Stop offset="100%" stopColor="#235B8C" />
        </LinearGradient>
      </Defs>
      <Rect x={14.7} y={2.5} width={2.6} height={4} rx={1.3} fill="#6BB8F2" />
      <Circle cx={16} cy={3} r={2.2} fill="#F5B800" />
      <Circle cx={4.8} cy={16} r={3.4} fill="#235B8C" />
      <Circle cx={27.2} cy={16} r={3.4} fill="#235B8C" />
      <Rect x={5} y={7.5} width={22} height={20.5} rx={6.5} fill="#173D5E" />
      <Rect x={5} y={5.5} width={22} height={20.5} rx={6.5} fill="url(#navBotsBlue)" />
      <Rect x={5.7} y={6.2} width={20.6} height={19.1} rx={5.8} stroke="white" strokeOpacity={0.4} strokeWidth={1.1} fill="none" />
      <Rect x={8.2} y={11} width={15.6} height={7.5} rx={3.75} fill="#142233" />
      <Circle cx={12.5} cy={14.75} r={1.9} fill="#4EE2A4" />
      <Circle cx={19.5} cy={14.75} r={1.9} fill="#4EE2A4" />
      <Rect x={12.5} y={20.8} width={7} height={1.8} rx={0.9} fill="#142233" fillOpacity={0.65} />
    </Svg>
  );
}

export function NavClubsIcon({ size = 23, color = '#9e998e' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M8.5 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" fill={color} fillOpacity={0.9} />
      <Path d="M15.5 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" fill={color} fillOpacity={0.65} />
      <Path d="M3.5 18.25c0-2.35 1.9-3.75 5-3.75s5 1.4 5 3.75V19.5h-10v-1.25Z" fill={color} fillOpacity={0.9} />
      <Path d="M13.2 19.5v-1.35c0-1.3-.45-2.37-1.28-3.16.84-.53 1.9-.79 3.08-.79 2.86 0 5 1.26 5 3.75v1.55h-6.8Z" fill={color} fillOpacity={0.55} />
    </Svg>
  );
}
