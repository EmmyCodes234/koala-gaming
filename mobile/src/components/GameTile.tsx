// Physical Scrabble tile face matching the web .koala-tile-* styles:
// vertical gradient, inset top highlight, solid 2px bottom edge, 1px border.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { fonts } from '@/theme/tokens';
import type { TileStyle } from '@/lib/preferences';

type Palette = {
  gradient: readonly [string, string];
  border: string;
  edge: string;
  text: string;
  inset: string;
};

export const TILE_FACE: Record<TileStyle, Palette> = {
  ivory: {
    gradient: ['#fffdf8', '#f5ebd4'],
    border: '#d5c7aa',
    edge: '#c8bca4',
    text: '#181715',
    inset: 'rgba(255,255,255,0.92)',
  },
  onyx: {
    gradient: ['#32302c', '#1c1a17'],
    border: '#48443d',
    edge: '#0e0d0b',
    text: '#f7f4ec',
    inset: 'rgba(255,255,255,0.14)',
  },
  maple: {
    gradient: ['#f7dfad', '#e1b86d'],
    border: '#b58742',
    edge: '#9b6f2f',
    text: '#2b1b0a',
    inset: 'rgba(255,255,255,0.55)',
  },
};

export function GameTile({
  tileStyle,
  size,
  letter,
  points,
  blankGlyph = 'empty',
  radius = 10,
  letterSize = 14,
  pointsSize = 7,
  dim = false,
  ring = false,
  children,
}: {
  tileStyle: TileStyle;
  size: number;
  letter?: string;
  points?: number;
  /** "empty" hides the letter on a blank (rack/hand), "?" shows it (spectator racks). */
  blankGlyph?: 'empty' | '?';
  radius?: number;
  letterSize?: number;
  pointsSize?: number;
  dim?: boolean;
  ring?: boolean;
  children?: React.ReactNode;
}) {
  const p = TILE_FACE[tileStyle] ?? TILE_FACE.ivory;
  const isBlank = letter === '?';
  const shownLetter = isBlank ? (blankGlyph === '?' ? '?' : '') : (letter ?? '');
  const showPoints = !isBlank && typeof points === 'number';
  return (
    <View style={[styles.outer, { width: size, height: size, opacity: dim ? 0.7 : 1 }]}>
      {ring ? (
        <View
          pointerEvents="none"
          style={[
            styles.ring,
            { borderRadius: radius + 2 },
          ]}
        />
      ) : null}
      {/* Solid offset bottom edge (web box-shadow: 0 2px 0 edge). */}
      <View
        style={[
          styles.edge,
          { top: 2, borderRadius: radius, backgroundColor: p.edge },
        ]}
      />
      <LinearGradient
        colors={p.gradient as unknown as [string, string]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[
          styles.face,
          { bottom: 2, borderRadius: radius, borderColor: p.border },
        ]}
      >
        <View
          style={[
            styles.inset,
            {
              backgroundColor: p.inset,
              borderTopLeftRadius: Math.max(0, radius - 1),
              borderTopRightRadius: Math.max(0, radius - 1),
            },
          ]}
        />
        {shownLetter ? (
          <Text
            style={{
              color: p.text,
              fontSize: letterSize,
              lineHeight: Math.round(letterSize * 1.05),
              fontFamily: fonts.extraBold,
            }}
          >
            {shownLetter}
          </Text>
        ) : null}
        {showPoints ? (
          <Text
            style={{
              position: 'absolute',
              right: 3,
              bottom: 2,
              color: p.text,
              opacity: 0.65,
              fontSize: pointsSize,
              lineHeight: pointsSize + 1,
              fontFamily: fonts.bold,
              fontVariant: ['tabular-nums'],
            }}
          >
            {points}
          </Text>
        ) : null}
        {children}
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { position: 'relative' },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  face: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  inset: {
    position: 'absolute',
    left: 1,
    right: 1,
    top: 1,
    height: 1,
  },
  ring: {
    position: 'absolute',
    left: -2,
    right: -2,
    top: -2,
    bottom: -2,
    borderWidth: 2,
    borderColor: '#f5b800',
    zIndex: 2,
  },
});
