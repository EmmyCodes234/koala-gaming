// Chunky 3D-style glyphs for the Ways to play bento, matching the glossy
// gradient + bevel language of the bottom navigation icons.
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export function Tournament3D({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Defs>
        <LinearGradient id="bentoGoldCup" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFF3AE" />
          <Stop offset="45%" stopColor="#F5C642" />
          <Stop offset="100%" stopColor="#C48700" />
        </LinearGradient>
        <LinearGradient id="bentoGoldBase" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFE16A" />
          <Stop offset="100%" stopColor="#B57C00" />
        </LinearGradient>
      </Defs>
      <Ellipse cx={20} cy={35.6} rx={10.5} ry={2.4} fill="#000000" opacity={0.25} />

      {/* handles */}
      <Path d="M11.2 12.5H7.8c0 5 1.8 7.8 5.4 8.8" stroke="#E0A100" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M28.8 12.5h3.4c0 5-1.8 7.8-5.4 8.8" stroke="#E0A100" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />

      {/* cup depth + face */}
      <Path d="M11 10.8h18v7.2c0 5.4-3.6 9-9 9s-9-3.6-9-9v-7.2Z" fill="#8C5E00" />
      <Path d="M11 8.6h18v7.2c0 5.4-3.6 9-9 9s-9-3.6-9-9V8.6Z" fill="url(#bentoGoldCup)" />
      <Path d="M13.2 11h13.6v4.6c0 4-2.6 6.8-6.8 6.8s-6.8-2.8-6.8-6.8V11Z" stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={0.9} fill="none" />
      <Path d="M13.2 11.2c1.8 1 9 1 10.8 0.4" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.3} strokeLinecap="round" />

      {/* stem + base */}
      <Rect x={18} y={25.6} width={4} height={5.4} rx={1.3} fill="#C48700" />
      <Rect x={13.4} y={30.4} width={13.2} height={3.6} rx={1.8} fill="#8C5E00" />
      <Rect x={13.4} y={28.9} width={13.2} height={3.6} rx={1.8} fill="url(#bentoGoldBase)" />
      <Path d="M15.4 30.4h9.2" stroke="#FFFFFF" strokeOpacity={0.42} strokeWidth={0.9} strokeLinecap="round" />

      <Circle cx={31} cy={9.6} r={1.3} fill="#FFF3B0" opacity={0.95} />
    </Svg>
  );
}

export function Friends3D({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Defs>
        <LinearGradient id="bentoFriendsBlue" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#9BD9FF" />
          <Stop offset="55%" stopColor="#3B89C9" />
          <Stop offset="100%" stopColor="#235B8C" />
        </LinearGradient>
        <LinearGradient id="bentoFriendsGold" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFF3A6" />
          <Stop offset="55%" stopColor="#F5C642" />
          <Stop offset="100%" stopColor="#C98A00" />
        </LinearGradient>
      </Defs>
      <Ellipse cx={20} cy={36.2} rx={12} ry={2.3} fill="#000000" opacity={0.22} />

      {/* back friend (blue) */}
      <Circle cx={26.4} cy={15} r={6} fill="#173D5E" />
      <Path d="M15.8 30.6c0-5.2 4.4-8.6 10.4-8.6s10.4 3.4 10.4 8.6c0 2.6-1.2 4-3.6 4H19.4c-2.4 0-3.6-1.4-3.6-4Z" fill="#173D5E" />
      <Circle cx={26.4} cy={13.4} r={6} fill="url(#bentoFriendsBlue)" />
      <Path d="M17.4 29.4c0-4.8 3.9-7.6 8.8-7.6s8.8 2.8 8.8 7.6c0 2.2-1 3.4-3 3.4H20.4c-2 0-3-1.2-3-3.4Z" fill="url(#bentoFriendsBlue)" />
      <Circle cx={26.4} cy={13.4} r={6} stroke="#FFFFFF" strokeOpacity={0.4} fill="none" />
      <Circle cx={24.3} cy={11.3} r={1.6} fill="#FFFFFF" opacity={0.45} />

      {/* front friend (gold) */}
      <Circle cx={13.4} cy={17.6} r={7.4} fill="#8C5E00" />
      <Path d="M2.4 34c0-6.4 5-10.4 11-10.4s11 4 11 10.4c0 2.6-1.2 3.8-3.4 3.8H5.8C3.6 37.8 2.4 36.6 2.4 34Z" fill="#8C5E00" />
      <Circle cx={13.4} cy={15.8} r={7.4} fill="url(#bentoFriendsGold)" />
      <Path d="M3.8 33.2c0-5.8 4.6-9.4 9.6-9.4s9.6 3.6 9.6 9.4c0 2.2-1 3.2-2.8 3.2H6.6c-1.8 0-2.8-1-2.8-3.2Z" fill="url(#bentoFriendsGold)" />
      <Circle cx={13.4} cy={15.8} r={7.4} stroke="#FFFFFF" strokeOpacity={0.5} fill="none" />
      <Circle cx={10.8} cy={12.8} r={2} fill="#FFFFFF" opacity={0.45} />
      <Path d="M10.7 15.8c.5 2 1.6 3 2.7 3s2.2-1 2.7-3" stroke="#8C5E00" strokeWidth={1.5} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function KoalaBot3D({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Defs>
        <LinearGradient id="bentoBotGreen" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#8BE8B0" />
          <Stop offset="55%" stopColor="#2FA073" />
          <Stop offset="100%" stopColor="#156644" />
        </LinearGradient>
        <LinearGradient id="bentoBotEar" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#4FB58B" />
          <Stop offset="100%" stopColor="#1F6E4C" />
        </LinearGradient>
      </Defs>
      <Ellipse cx={20} cy={36} rx={11.5} ry={2.3} fill="#000000" opacity={0.22} />

      {/* koala ears */}
      <Circle cx={8.2} cy={10.4} r={5.4} fill="#124A32" />
      <Circle cx={8.2} cy={9} r={5.2} fill="url(#bentoBotEar)" />
      <Circle cx={8.2} cy={9} r={2.5} fill="#A9F2CC" opacity={0.75} />
      <Circle cx={31.8} cy={10.4} r={5.4} fill="#124A32" />
      <Circle cx={31.8} cy={9} r={5.2} fill="url(#bentoBotEar)" />
      <Circle cx={31.8} cy={9} r={2.5} fill="#A9F2CC" opacity={0.75} />

      {/* head depth + face */}
      <Rect x={8} y={11.4} width={24} height={21.2} rx={9.6} fill="#124A32" />
      <Rect x={8} y={9.2} width={24} height={21.2} rx={9.6} fill="url(#bentoBotGreen)" />
      <Rect x={8.8} y={10} width={22.4} height={19.6} rx={8.8} stroke="#FFFFFF" strokeOpacity={0.36} strokeWidth={1} fill="none" />
      <Path d="M12.2 12.6c2-1.4 5.8-1.9 8.8-1.4" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={1.2} strokeLinecap="round" />

      {/* glowing eyes + nose */}
      <Circle cx={15.4} cy={19} r={2.5} fill="#142233" />
      <Circle cx={24.6} cy={19} r={2.5} fill="#142233" />
      <Circle cx={15.4} cy={19} r={1.1} fill="#F5C642" />
      <Circle cx={24.6} cy={19} r={1.1} fill="#F5C642" />
      <Rect x={17.4} y={22.2} width={5.2} height={4.4} rx={2.6} fill="#142233" />
      <Rect x={17.4} y={22.2} width={5.2} height={2.1} rx={1.05} fill="#FFFFFF" opacity={0.22} />
    </Svg>
  );
}

export function Table3D({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Defs>
        <LinearGradient id="bentoTableGold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#FFE16A" />
          <Stop offset="100%" stopColor="#D99B00" />
        </LinearGradient>
        <LinearGradient id="bentoTableIvory" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFFDF7" />
          <Stop offset="100%" stopColor="#EFE1BE" />
        </LinearGradient>
      </Defs>

      <G transform="rotate(-10 13 14)">
        <Rect x={4.5} y={6.6} width={18} height={19} rx={4.6} fill="#8C6200" />
        <Rect x={4.5} y={4.4} width={18} height={18.6} rx={4.6} fill="url(#bentoTableGold)" />
        <Rect x={5.2} y={5.1} width={16.6} height={17.2} rx={3.8} stroke="#FFFFFF" strokeOpacity={0.5} fill="none" />
      </G>
      <G transform="rotate(6 22 20)">
        <Rect x={10.8} y={12.6} width={20.8} height={21.2} rx={5.2} fill="#A89773" />
        <Rect x={10.8} y={10} width={20.8} height={20.8} rx={5.2} fill="url(#bentoTableIvory)" />
        <Rect x={11.6} y={10.8} width={19.2} height={19.2} rx={4.4} stroke="#FFFFFF" strokeOpacity={0.88} fill="none" />
        <Path d="M21.2 15.2V25.6M16 20.4H26.4" stroke="#229968" strokeWidth={2.8} strokeLinecap="round" />
        <Circle cx={28.3} cy={26.4} r={1.15} fill="#7A6D53" />
      </G>
    </Svg>
  );
}
