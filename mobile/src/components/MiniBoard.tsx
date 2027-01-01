import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { fonts } from '@/theme/tokens';
import { StarIcon } from '@/components/UiIcons';

type BoardTile = { letter: string; points: number; isBlank?: boolean };
type BoardMap = Record<string, BoardTile>;

// Bonus layout ported from web src/lib/scrabbleData.ts BONUS_MAP.
const BONUS: Record<string, 'TW' | 'DW' | 'TL' | 'DL' | 'STAR'> = {};
function addSymmetry(coords: [number, number][], type: 'TW' | 'DW' | 'TL' | 'DL') {
  for (const [r, c] of coords) {
    for (const [sr, sc] of [[r, c], [r, 14 - c], [14 - r, c], [14 - r, 14 - c]] as [number, number][]) {
      BONUS[`${sr},${sc}`] = type;
    }
  }
}
addSymmetry([[0, 0], [0, 7], [7, 0]], 'TW');
addSymmetry([[1, 1], [2, 2], [3, 3], [4, 4]], 'DW');
addSymmetry([[1, 5], [5, 1], [5, 5]], 'TL');
addSymmetry([[0, 3], [2, 6], [3, 0], [3, 7], [6, 2], [6, 6], [7, 3]], 'DL');
BONUS['7,7'] = 'STAR';

// Cell colors ported from web src/components/RealtimeBoardCard.tsx.
function cellBg(bonus?: string): string {
  if (bonus === 'TW') return '#BD4B4B';
  if (bonus === 'DW' || bonus === 'STAR') return '#DC9993';
  if (bonus === 'TL') return '#326F9E';
  if (bonus === 'DL') return '#86B6D4';
  return '#E4DDD0';
}

/**
 * Flush full-bleed live board (web RealtimeBoardCard): fills `size` px square,
 * played tiles inset with letters, last word in gold, star on center.
 * `size` should be the exact card/board width.
 */
export function MiniBoard({ board, lastWordKeys = [], size = 300 }: { board: BoardMap; lastWordKeys?: string[]; size?: number }) {
  const cell = size / 15;
  const last = new Set(lastWordKeys);
  const letterSize = Math.max(7, Math.round(cell * 0.44));

  return (
    <View style={[styles.board, { width: size, height: size, backgroundColor: '#C7BFAE' }]}>
      {Array.from({ length: 15 }, (_, r) => (
        <View key={r} style={styles.row}>
          {Array.from({ length: 15 }, (_, c) => {
            const key = `${r},${c}`;
            const tile = board?.[key];
            const bonus = BONUS[key];
            const isLast = last.has(key);
            return (
              <View
                key={c}
                style={{
                  width: cell,
                  height: cell,
                  backgroundColor: tile ? '#B8AF9C' : cellBg(bonus),
                  borderRightWidth: c < 14 ? 0.5 : 0,
                  borderBottomWidth: r < 14 ? 0.5 : 0,
                  borderColor: 'rgba(0,0,0,0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {tile ? (
                  <View
                    style={[
                      styles.tile,
                      isLast
                        ? { backgroundColor: '#F5B800', borderColor: '#C58E00' }
                        : tile.isBlank
                          ? { backgroundColor: '#E2D6BA', borderColor: '#BFB192' }
                          : { backgroundColor: '#F3E9D2', borderColor: '#CFC1A4' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.letter,
                        { fontSize: letterSize, lineHeight: letterSize },
                        isLast
                          ? { color: '#161411' }
                          : tile.isBlank
                            ? { color: '#4B4439' }
                            : { color: '#1A1815' },
                      ]}
                    >
                      {tile.isBlank ? tile.letter.toLowerCase() : tile.letter}
                    </Text>
                  </View>
                ) : bonus === 'STAR' ? (
                  <StarIcon size={Math.max(6, cell * 0.55)} color="rgba(92,27,27,0.75)" />
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { overflow: 'hidden' },
  row: { flexDirection: 'row' },
  tile: {
    width: '100%',
    height: '100%',
    borderRadius: 1.5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { fontFamily: fonts.extraBold, letterSpacing: -0.3 },
});
