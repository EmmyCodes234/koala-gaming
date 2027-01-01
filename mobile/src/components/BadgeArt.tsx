import React, { useId } from 'react';
import { Image } from 'expo-image';
import Svg, { Circle, Ellipse, Rect, Path, Line, Text as SvgText, G, Defs, LinearGradient, Stop } from 'react-native-svg';
import { API_BASE } from '@/api/client';
import { BADGES } from '@/lib/badgeCatalog';

// RN port of web src/components/badges/BadgeArt.tsx (bespoke koala badge scenes).
const RING: Record<string, string> = {
  legendary: '#F5B800',
  epic: '#AFC2D2',
  rare: '#C98B5A',
  uncommon: '#5E9CC6',
  common: '#229968',
};

const INK = '#33363F';

type Mood = 'happy' | 'fierce' | 'sleepy' | 'surprised' | 'proud';
type Accessory = 'none' | 'garland' | 'santaHat' | 'antlers' | 'leafCrown' | 'headband';
type Prop =
  | 'none' | 'rack1' | 'rack2' | 'rack3' | 'rack4' | 'fan7' | 'stackRacks'
  | 'bigTile75' | 'bigTile100' | 'digits600' | 'brokenTile' | 'pile' | 'pileFlag'
  | 'blossomBronze' | 'blossomSilver' | 'blossomGold' | 'calendar7' | 'calendar30'
  | 'magnifier' | 'boomerang' | 'podium' | 'scroll' | 'doorArch' | 'sunrise' | 'twoTiles';

interface Scene { mood: Mood; accessory: Accessory; prop: Prop; redNose?: boolean }

const SCENES: Record<string, Scene> = {
  santa_slayer: { mood: 'fierce', accessory: 'santaHat', prop: 'brokenTile' },
  santa_legend: { mood: 'proud', accessory: 'leafCrown', prop: 'blossomGold' },
  santa_runner_up: { mood: 'proud', accessory: 'antlers', prop: 'scroll' },
  santa_third_place: { mood: 'happy', accessory: 'santaHat', prop: 'rack2' },
  santa_nice_list: { mood: 'happy', accessory: 'santaHat', prop: 'scroll' },
  santa_reindeer: { mood: 'surprised', accessory: 'antlers', prop: 'rack2', redNose: true },
  santa_twelve_days: { mood: 'happy', accessory: 'none', prop: 'doorArch' },
  first_game: { mood: 'happy', accessory: 'none', prop: 'rack1' },
  first_win: { mood: 'proud', accessory: 'none', prop: 'blossomBronze' },
  first_bingo: { mood: 'surprised', accessory: 'none', prop: 'fan7' },
  first_daily: { mood: 'sleepy', accessory: 'none', prop: 'sunrise' },
  games_10: { mood: 'happy', accessory: 'none', prop: 'rack2' },
  fifty_games: { mood: 'proud', accessory: 'headband', prop: 'rack3' },
  games_500: { mood: 'fierce', accessory: 'headband', prop: 'pile' },
  games_1000: { mood: 'proud', accessory: 'headband', prop: 'pileFlag' },
  ten_wins: { mood: 'happy', accessory: 'none', prop: 'blossomBronze' },
  wins_50: { mood: 'proud', accessory: 'garland', prop: 'rack2' },
  wins_200: { mood: 'fierce', accessory: 'leafCrown', prop: 'rack3' },
  bingo_25: { mood: 'surprised', accessory: 'headband', prop: 'fan7' },
  bingo_100: { mood: 'fierce', accessory: 'headband', prop: 'stackRacks' },
  best_play_75: { mood: 'proud', accessory: 'none', prop: 'bigTile75' },
  best_play_100: { mood: 'fierce', accessory: 'none', prop: 'bigTile100' },
  high_game_600: { mood: 'happy', accessory: 'none', prop: 'digits600' },
  rating_1600: { mood: 'happy', accessory: 'none', prop: 'blossomBronze' },
  rating_1800: { mood: 'proud', accessory: 'garland', prop: 'blossomSilver' },
  rating_2000: { mood: 'fierce', accessory: 'garland', prop: 'blossomGold' },
  daily_7: { mood: 'sleepy', accessory: 'headband', prop: 'calendar7' },
  daily_30: { mood: 'happy', accessory: 'headband', prop: 'calendar30' },
  forge_14: { mood: 'fierce', accessory: 'none', prop: 'magnifier' },
  all_formats: { mood: 'happy', accessory: 'none', prop: 'boomerang' },
  two_lexicons: { mood: 'happy', accessory: 'none', prop: 'twoTiles' },
  host_first: { mood: 'happy', accessory: 'none', prop: 'podium' },
  beta_tester: { mood: 'proud', accessory: 'headband', prop: 'blossomSilver' },
};

const PATRON_ART: Record<string, string> = {
  patron_joey: '/badges/patron-joey.png',
  patron_bilby: '/badges/patron-bilby.png',
  patron_quokka: '/badges/patron-quokka.png',
  patron_wombat: '/badges/patron-wombat.png',
  patron_guardian: '/badges/patron-guardian.png',
  patron_sponsor: '/badges/patron-sponsor.png',
};
const BADGE_ART: Record<string, string> = { ...PATRON_ART, beta_tester: '/badges/beta-tester.png' };

function Garland() {
  const leaves = [
    { x: 19, y: 33, r: -52, fill: '#2FA876' },
    { x: 27, y: 24, r: -28, fill: '#229968' },
    { x: 38, y: 18, r: -6, fill: '#37B97E' },
    { x: 50, y: 16, r: 16, fill: '#229968' },
    { x: 61, y: 19, r: 38, fill: '#2FA876' },
    { x: 70, y: 25, r: 58, fill: '#37B97E' },
    { x: 77, y: 34, r: 78, fill: '#229968' },
  ];
  return (
    <G>
      <Path d="M15 38 Q48 9 81 38" fill="none" stroke="#175C40" strokeWidth="3" strokeLinecap="round" />
      {leaves.map((leaf, i) => (
        <Ellipse
          key={i} cx={leaf.x} cy={leaf.y} rx="7" ry="3" fill={leaf.fill} stroke={INK} strokeWidth="1.6"
          transform={`rotate(${leaf.r} ${leaf.x} ${leaf.y})`}
        />
      ))}
    </G>
  );
}

function SantaHat() {
  return (
    <G>
      <Path d="M26 34 C30 16 50 8 66 14 C74 17 78 24 77 30 C64 24 44 25 30 38 Z" fill="#C63548" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <Circle cx="77" cy="29" r="6.5" fill="#F7F4EE" stroke={INK} strokeWidth="2.6" />
      <Path d="M24 36 Q48 28 72 36 L71 44 Q48 36 25 44 Z" fill="#F7F4EE" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
    </G>
  );
}

function Antlers() {
  const side = (flip: boolean) => {
    const s = flip ? -1 : 1;
    const bx = 48 + s * 17;
    return (
      <G>
        <Path d={`M${bx} 32 Q${bx + s * 4} 18 ${bx + s * 10} 10`} stroke="#8A5A2B" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <Path d={`M${bx + s * 3} 22 L${bx + s * 9} 18`} stroke="#8A5A2B" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <Path d={`M${bx + s * 6} 16 L${bx + s * 13} 15`} stroke="#8A5A2B" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      </G>
    );
  };
  return <G>{side(false)}{side(true)}</G>;
}

function LeafCrown() {
  return (
    <G>
      <Path d="M27 36 Q48 24 69 36" fill="none" stroke="#175C40" strokeWidth="5" strokeLinecap="round" />
      {[-38, -22, -6, 10, 26, 42].map((r, i) => {
        const x = 30 + i * 7.2;
        const y = 31 - Math.sin((i / 5) * Math.PI) * 5;
        return (
          <Ellipse
            key={i} cx={x} cy={y} rx="6" ry="2.7" fill={i % 2 ? '#229968' : '#37B97E'} stroke={INK} strokeWidth="1.5"
            transform={`rotate(${r - 90} ${x} ${y})`}
          />
        );
      })}
    </G>
  );
}

function Headband() {
  return (
    <G>
      <Path d="M26 41 Q48 33 70 41" fill="none" stroke="#C63548" strokeWidth="6" strokeLinecap="round" />
      <Circle cx="69" cy="40" r="3.2" fill="#F8EAC5" stroke={INK} strokeWidth="1.8" />
    </G>
  );
}

function KoalaPortrait({ scene, furId }: { scene: Scene; furId: string }) {
  const { mood, accessory, redNose } = scene;
  return (
    <G>
      {accessory === 'antlers' ? <Antlers /> : null}
      <Circle cx="26" cy="47" r="13" fill={`url(#${furId})`} stroke={INK} strokeWidth="3.2" />
      <Circle cx="70" cy="47" r="13" fill={`url(#${furId})`} stroke={INK} strokeWidth="3.2" />
      <Ellipse cx="26" cy="47" rx="6.5" ry="6.5" fill="#EFE6CF" stroke={INK} strokeWidth="2" />
      <Ellipse cx="70" cy="47" rx="6.5" ry="6.5" fill="#EFE6CF" stroke={INK} strokeWidth="2" />
      <Ellipse cx="48" cy="52" rx="23.5" ry="22.5" fill={`url(#${furId})`} stroke={INK} strokeWidth="3.4" />
      {accessory === 'garland' ? <Garland /> : null}
      {accessory === 'santaHat' ? <SantaHat /> : null}
      {accessory === 'leafCrown' ? <LeafCrown /> : null}
      {accessory === 'headband' ? <Headband /> : null}
      <Ellipse cx="48" cy="63" rx="11.5" ry="8.6" fill="#F1E7D0" />
      <Ellipse cx="48" cy="56" rx="6.2" ry="8.2" fill={redNose ? '#C63548' : INK} />
      <Ellipse cx="45.8" cy="52.4" rx="1.7" ry="2.6" fill="#FFFFFF" opacity="0.45" transform="rotate(-14 45.8 52.4)" />
      {mood === 'sleepy' ? (
        <G fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round">
          <Path d="M34 52 Q38.5 55 43 52" />
          <Path d="M53 52 Q57.5 55 62 52" />
        </G>
      ) : mood === 'proud' ? (
        <G fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round">
          <Path d="M34 53 Q38.5 48.5 43 53" />
          <Path d="M53 53 Q57.5 48.5 62 53" />
        </G>
      ) : mood === 'surprised' ? (
        <G>
          <Circle cx="38.5" cy="51" r="4.4" fill="#FFFFFF" stroke={INK} strokeWidth="1.8" />
          <Circle cx="57.5" cy="51" r="4.4" fill="#FFFFFF" stroke={INK} strokeWidth="1.8" />
          <Circle cx="38.5" cy="51.5" r="2" fill="#232733" />
          <Circle cx="57.5" cy="51.5" r="2" fill="#232733" />
        </G>
      ) : (
        <G>
          <Circle cx="38.5" cy="51" r="2.8" fill="#232733" />
          <Circle cx="57.5" cy="51" r="2.8" fill="#232733" />
          <Circle cx="39.4" cy="50" r="0.95" fill="#FFFFFF" />
          <Circle cx="58.4" cy="50" r="0.95" fill="#FFFFFF" />
        </G>
      )}
      {mood === 'fierce' ? (
        <G stroke={INK} strokeWidth="3" strokeLinecap="round">
          <Path d="M32.5 44.5 L43 48.5" />
          <Path d="M63.5 44.5 L53 48.5" />
        </G>
      ) : null}
      {mood === 'fierce' ? (
        <Path d="M42 68.5 L54 68.5" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      ) : mood === 'surprised' ? (
        <Ellipse cx="48" cy="67.5" rx="3" ry="3.8" fill="none" stroke={INK} strokeWidth="2.4" />
      ) : mood === 'sleepy' ? (
        <Circle cx="48" cy="67" r="2.2" fill="none" stroke={INK} strokeWidth="2.2" />
      ) : (
        <Path d="M41.5 66.8 Q48 71.4 54.5 66.8" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      )}
    </G>
  );
}

function Rack({ tiles, letters, goldId }: { tiles: number; letters?: string[]; goldId: string }) {
  const tileW = 11;
  const gap = 2;
  const total = tiles * tileW + (tiles - 1) * gap;
  const x0 = 48 - total / 2;
  return (
    <G>
      {Array.from({ length: tiles }).map((_, i) => (
        <Rect
          key={i} x={x0 + i * (tileW + gap)} y={66} width={tileW} height={14} rx="2.5"
          fill="#F8EAC5" stroke={INK} strokeWidth="2.4"
        />
      ))}
      {letters
        ? letters.map((letter, i) => (
            <SvgText
              key={i} x={x0 + i * (tileW + gap) + tileW / 2} y={76.5} textAnchor="middle"
              fontSize="8" fontWeight="800" fill={INK} fontFamily="Allo"
            >
              {letter}
            </SvgText>
          ))
        : null}
      <Path
        d={`M${x0 - 4} 79 L${x0 + total + 4} 79 L${x0 + total} 88.5 Q${x0 + total - 1} 90.5 ${x0 + total - 4} 90.5 L${x0 + 4} 90.5 Q${x0 + 1} 90.5 ${x0} 88.5 Z`}
        fill={`url(#${goldId})`} stroke={INK} strokeWidth="2.8" strokeLinejoin="round"
      />
    </G>
  );
}

function FanTiles() {
  return (
    <G>
      {[-28, -17, -6, 6, 17, 28].map((a) => (
        <Rect
          key={a} x="43" y="60" width="10" height="24" rx="2.5" fill="#F8EAC5" stroke={INK} strokeWidth="2.4"
          transform={`rotate(${a} 48 86)`}
        />
      ))}
      <Path d="M30 82 L66 82 L63 90.5 L33 90.5 Z" fill="#F5B800" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
    </G>
  );
}

function BigTile({ label }: { label: string }) {
  return (
    <G>
      <Rect x="32" y="56" width="32" height="34" rx="4" fill="#F8EAC5" stroke={INK} strokeWidth="3.2" />
      <SvgText x="48" y="80" textAnchor="middle" fontSize={label.length > 2 ? 15 : 19} fontWeight="800" fill={INK} fontFamily="Allo">
        {label}
      </SvgText>
      <Ellipse cx="36" cy="86" rx="5" ry="3.4" fill="#7A8599" stroke={INK} strokeWidth="2.2" transform="rotate(-18 36 86)" />
      <Ellipse cx="60" cy="86" rx="5" ry="3.4" fill="#7A8599" stroke={INK} strokeWidth="2.2" transform="rotate(18 60 86)" />
    </G>
  );
}

function BrokenTile() {
  return (
    <G>
      <G transform="rotate(-14 40 76)">
        <Rect x="33" y="64" width="13" height="24" rx="2.5" fill="#F8EAC5" stroke={INK} strokeWidth="2.6" />
        <Path d="M46 64 L41 76 L46 88" fill="none" stroke={INK} strokeWidth="2.2" />
      </G>
      <G transform="rotate(12 58 76)">
        <Rect x="51" y="64" width="13" height="24" rx="2.5" fill="#F8EAC5" stroke={INK} strokeWidth="2.6" />
        <Path d="M51 66 L56 77 L51 88" fill="none" stroke={INK} strokeWidth="2.2" />
      </G>
    </G>
  );
}

function Blossom({ color, big = false }: { color: string; big?: boolean }) {
  const r = big ? 7 : 5;
  return (
    <G transform="translate(48 82)">
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const x1 = Math.cos(a) * r;
        const y1 = Math.sin(a) * r;
        const x2 = Math.cos(a) * (r + (big ? 5 : 3.5));
        const y2 = Math.sin(a) * (r + (big ? 5 : 3.5));
        return <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={big ? 3 : 2.4} strokeLinecap="round" />;
      })}
      <Circle r={r} fill={color} stroke={INK} strokeWidth="2.2" />
      <Circle r="2" fill="#FDC705" />
    </G>
  );
}

function TilePile({ flag = false }: { flag?: boolean }) {
  const rows = [
    { y: 82, x: 30, w: 36 },
    { y: 74, x: 34, w: 30 },
    { y: 66, x: 38, w: 24 },
  ];
  return (
    <G>
      {flag ? (
        <G>
          <Line x1="50" y1="66" x2="50" y2="52" stroke={INK} strokeWidth="2.6" />
          <Path d="M50 52 Q58 50 62 54 Q57 58 50 57 Z" fill="#229968" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        </G>
      ) : null}
      {rows.map((row, i) => (
        <Rect key={i} x={row.x} y={row.y} width={row.w} height="7" rx="2" fill="#F8EAC5" stroke={INK} strokeWidth="2.2" />
      ))}
    </G>
  );
}

function CalendarDots({ cols, rowsCount, allFilled }: { cols: number; rowsCount: number; allFilled: boolean }) {
  const dots: React.ReactNode[] = [];
  for (let r = 0; r < rowsCount; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const filled = allFilled || r === 0;
      dots.push(
        <Circle key={`${r}-${c}`} cx={36 + c * 5.2} cy={72 + r * 5.2} r="1.7" fill={filled ? '#229968' : '#C9C2B5'} />,
      );
    }
  }
  return (
    <G>
      <Rect x="29" y="60" width="38" height="30" rx="3" fill="#FFFDF8" stroke={INK} strokeWidth="2.6" />
      <Rect x="29" y="60" width="38" height="7" rx="3" fill="#C63548" stroke={INK} strokeWidth="2.2" />
      {dots}
    </G>
  );
}

function PropScene({ prop, goldId }: { prop: Prop; goldId: string }) {
  switch (prop) {
    case 'rack1': return <Rack tiles={1} goldId={goldId} />;
    case 'rack2': return <Rack tiles={2} goldId={goldId} />;
    case 'rack3': return <Rack tiles={3} goldId={goldId} />;
    case 'rack4': return <Rack tiles={4} letters={['A', 'C', 'E', 'S']} goldId={goldId} />;
    case 'fan7': return <FanTiles />;
    case 'stackRacks':
      return (
        <G>
          <Rack tiles={3} letters={['B', 'I', 'N']} goldId={goldId} />
          <G transform="translate(0 -13) scale(0.92) translate(4 6)">
            <Rack tiles={3} letters={['G', 'O', 'S']} goldId={goldId} />
          </G>
        </G>
      );
    case 'bigTile75': return <BigTile label="75" />;
    case 'bigTile100': return <BigTile label="100" />;
    case 'digits600': return <Rack tiles={3} letters={['6', '0', '0']} goldId={goldId} />;
    case 'brokenTile': return <BrokenTile />;
    case 'pile': return <TilePile />;
    case 'pileFlag': return <TilePile flag />;
    case 'blossomBronze': return <Blossom color="#C98B5A" />;
    case 'blossomSilver': return <Blossom color="#AFC2D2" big />;
    case 'blossomGold': return <Blossom color="#F5B800" big />;
    case 'calendar7': return <CalendarDots cols={7} rowsCount={2} allFilled={false} />;
    case 'calendar30': return <CalendarDots cols={7} rowsCount={4} allFilled />;
    case 'magnifier':
      return (
        <G>
          <Rack tiles={3} goldId={goldId} />
          <G transform="rotate(-18 64 68)">
            <Circle cx="64" cy="68" r="10" fill="#FFFFFF" fillOpacity="0.28" stroke={INK} strokeWidth="3" />
            <Line x1="71" y1="75" x2="79" y2="84" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          </G>
        </G>
      );
    case 'boomerang':
      return (
        <G>
          <Path d="M58 14 Q86 22 80 50 Q76 34 62 28 Q52 22 58 14 Z" fill="#C98B5A" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <Rack tiles={1} goldId={goldId} />
        </G>
      );
    case 'podium':
      return (
        <G>
          <Path d="M34 72 L62 72 L58 90 L38 90 Z" fill="#8A5A2B" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <Line x1="37" y1="68" x2="44" y2="60" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          <Circle cx="45" cy="58" r="3.4" fill="#33363F" />
        </G>
      );
    case 'scroll':
      return (
        <G transform="rotate(7 68 72)">
          <Rect x="56" y="56" width="24" height="32" rx="3" fill="#FFFDF8" stroke={INK} strokeWidth="2.6" />
          <Line x1="61" y1="65" x2="75" y2="65" stroke="#229968" strokeWidth="2.6" strokeLinecap="round" />
          <Line x1="61" y1="72" x2="75" y2="72" stroke="#229968" strokeWidth="2.6" strokeLinecap="round" />
          <Line x1="61" y1="79" x2="71" y2="79" stroke="#C9C2B5" strokeWidth="2.6" strokeLinecap="round" />
        </G>
      );
    case 'twoTiles':
      return (
        <G>
          <Rect x="31" y="64" width="15" height="20" rx="3" fill="#B9D9EE" stroke={INK} strokeWidth="2.6" transform="rotate(-6 38 74)" />
          <Rect x="50" y="64" width="15" height="20" rx="3" fill="#9BE7C4" stroke={INK} strokeWidth="2.6" transform="rotate(6 57 74)" />
          <SvgText x="38" y="79" textAnchor="middle" fontSize="8" fontWeight="800" fill={INK} fontFamily="Allo" transform="rotate(-6 38 74)">CS</SvgText>
          <SvgText x="57" y="79" textAnchor="middle" fontSize="8" fontWeight="800" fill={INK} fontFamily="Allo" transform="rotate(6 57 74)">NW</SvgText>
        </G>
      );
    default:
      return null;
  }
}

// RN port of web FlairIcons FoundingFlair (founding-player identity token).
function FoundingFlairArt({ size }: { size: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fieldId = `ff-${uid}`;
  const furId = `ffur-${uid}`;
  const goldId = `fgold-${uid}`;
  const leaves: Array<{ x: number; y: number; r: number; fill: string }> = [
    { x: 19, y: 33, r: -52, fill: '#2FA876' },
    { x: 27, y: 24, r: -28, fill: '#229968' },
    { x: 38, y: 18, r: -6, fill: '#37B97E' },
    { x: 50, y: 16, r: 16, fill: '#229968' },
    { x: 61, y: 19, r: 38, fill: '#2FA876' },
    { x: 70, y: 25, r: 58, fill: '#37B97E' },
    { x: 77, y: 34, r: 78, fill: '#229968' },
  ];
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Defs>
        <LinearGradient id={fieldId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1E5A44" />
          <Stop offset="1" stopColor="#0E3B2C" />
        </LinearGradient>
        <LinearGradient id={furId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#8B96A8" />
          <Stop offset="1" stopColor="#6E7889" />
        </LinearGradient>
        <LinearGradient id={goldId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFD83D" />
          <Stop offset="1" stopColor="#F5B800" />
        </LinearGradient>
      </Defs>
      <Circle cx="48" cy="48" r="45" fill={`url(#${fieldId})`} stroke="#33363F" strokeWidth="3.5" />
      <Circle cx="48" cy="48" r="39.5" fill="none" stroke="#F5B800" strokeOpacity="0.5" strokeWidth="1.6" />
      <Path d="M15 38 Q48 9 81 38" fill="none" stroke="#175C40" strokeWidth="3" strokeLinecap="round" />
      {leaves.map((leaf, i) => (
        <Ellipse
          key={i}
          cx={leaf.x}
          cy={leaf.y}
          rx="7"
          ry="3"
          fill={leaf.fill}
          stroke="#33363F"
          strokeWidth="1.6"
          transform={`rotate(${leaf.r} ${leaf.x} ${leaf.y})`}
        />
      ))}
      <Circle cx="16" cy="40" r="2" fill="#F5B800" />
      <Circle cx="80" cy="40" r="2" fill="#F5B800" />
      <Circle cx="26" cy="47" r="13" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="3.2" />
      <Circle cx="70" cy="47" r="13" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="3.2" />
      <Ellipse cx="26" cy="47" rx="6.5" ry="6.5" fill="#EFE6CF" stroke="#33363F" strokeWidth="2" />
      <Ellipse cx="70" cy="47" rx="6.5" ry="6.5" fill="#EFE6CF" stroke="#33363F" strokeWidth="2" />
      <Ellipse cx="48" cy="52" rx="23.5" ry="22.5" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="3.4" />
      <Ellipse cx="48" cy="63" rx="11.5" ry="8.6" fill="#F1E7D0" />
      <Ellipse cx="48" cy="56" rx="6.2" ry="8.2" fill="#33363F" />
      <Ellipse cx="45.8" cy="52.4" rx="1.7" ry="2.6" fill="#FFFFFF" opacity="0.45" transform="rotate(-14 45.8 52.4)" />
      <Path d="M41.5 66.8 Q48 71.4 54.5 66.8" fill="none" stroke="#33363F" strokeWidth="2.6" strokeLinecap="round" />
      <Circle cx="38.5" cy="51" r="2.8" fill="#232733" />
      <Circle cx="57.5" cy="51" r="2.8" fill="#232733" />
      <Circle cx="39.4" cy="50" r="0.95" fill="#FFFFFF" />
      <Circle cx="58.4" cy="50" r="0.95" fill="#FFFFFF" />
      <Rect x="43" y="63" width="10" height="15" rx="2.5" fill="#F8EAC5" stroke="#33363F" strokeWidth="2.4" />
      <Path d="M24 74 L72 74 L68.5 85 Q68 87.2 65.5 87.2 L30.5 87.2 Q28 87.2 27.5 85 Z" fill={`url(#${goldId})`} stroke="#33363F" strokeWidth="3" strokeLinejoin="round" />
      <Ellipse cx="28" cy="77.5" rx="5.2" ry="3.6" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="2.4" transform="rotate(-18 28 77.5)" />
      <Ellipse cx="68" cy="77.5" rx="5.2" ry="3.6" fill={`url(#${furId})`} stroke="#33363F" strokeWidth="2.4" transform="rotate(18 68 77.5)" />
    </Svg>
  );
}

export function BadgeArt({ badgeId, size = 40 }: { badgeId: string; size?: number }) {
  const artSrc = BADGE_ART[badgeId];
  if (artSrc) {
    return (
      <Image
        source={{ uri: `${API_BASE}${artSrc}` }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={100}
        recyclingKey={artSrc}
        accessibilityLabel=""
      />
    );
  }
  const badge = BADGES[badgeId];
  const scene = SCENES[badgeId];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fieldId = `bf-${uid}`;
  const furId = `bfur-${uid}`;
  const goldId = `bgold-${uid}`;
  if (badgeId === 'founding_player') return <FoundingFlairArt size={size} />;
  if (!badge || !scene) return null;
  const ring = RING[badge.rarity] ?? '#F5B800';

  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Defs>
        <LinearGradient id={fieldId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1E5A44" />
          <Stop offset="1" stopColor="#0E3B2C" />
        </LinearGradient>
        <LinearGradient id={furId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#8B96A8" />
          <Stop offset="1" stopColor="#6E7889" />
        </LinearGradient>
        <LinearGradient id={goldId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFD83D" />
          <Stop offset="1" stopColor="#F5B800" />
        </LinearGradient>
      </Defs>

      <Circle cx="48" cy="48" r="45" fill={`url(#${fieldId})`} stroke={ring} strokeWidth="4" />
      <Circle cx="48" cy="48" r="39.5" fill="none" stroke={ring} strokeOpacity="0.45" strokeWidth="1.6" />

      {scene.prop === 'doorArch' ? (
        <Path d="M25 90 L25 44 Q25 22 48 22 Q71 22 71 44 L71 90" fill="none" stroke="#F5B800" strokeWidth="3.4" strokeLinecap="round" />
      ) : null}
      {scene.prop === 'sunrise' ? (
        <G>
          <Circle cx="48" cy="36" r="17" fill="#F5B800" opacity="0.9" />
          {[-50, -25, 0, 25, 50].map((a) => (
            <Line
              key={a} x1="48" y1="8" x2="48" y2="14" stroke="#F5B800" strokeWidth="2.6" strokeLinecap="round"
              transform={`rotate(${a} 48 36)`}
            />
          ))}
        </G>
      ) : null}

      <KoalaPortrait scene={scene} furId={furId} />
      <PropScene prop={scene.prop} goldId={goldId} />
    </Svg>
  );
}
