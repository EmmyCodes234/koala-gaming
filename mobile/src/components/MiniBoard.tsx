import React from 'react';
import { View, StyleSheet } from 'react-native';
import { boardTheme } from '@/theme/tokens';

type BoardTile = { letter: string; points: number; isBlank?: boolean };
type BoardMap = Record<string, BoardTile>;

const BONUS_BG: Record<string, string> = {};
function addSymmetry(coords: [number, number][], color: string) {
  for (const [r, c] of coords) {
    for (const [sr, sc] of [[r, c], [r, 14 - c], [14 - r, c], [14 - r, 14 - c]] as [number, number][]) {
      BONUS_BG[`${sr},${sc}`] = color;
    }
  }
}
addSymmetry([[0, 0], [0, 7], [7, 0]], boardTheme.twBg);
addSymmetry([[1, 1], [2, 2], [3, 3], [4, 4]], boardTheme.dwBg);
addSymmetry([[1, 5], [5, 1], [5, 5]], boardTheme.tlBg);
addSymmetry([[0, 3], [2, 6], [3, 0], [3, 7], [6, 2], [6, 6], [7, 3]], boardTheme.dlBg);
BONUS_BG['7,7'] = boardTheme.dwBg;

/** Miniature live board for lobby/watch cards (web LiveMatchCard board). */
export function MiniBoard({ board, lastWordKeys = [], size = 150 }: { board: BoardMap; lastWordKeys?: string[]; size?: number }) {
  const cell = Math.floor(size / 15);
  const last = new Set(lastWordKeys);
  return (
    <View style={[styles.frame, { width: cell * 15 + 8, height: cell * 15 + 8 }]}>
      <View style={[styles.grid, { width: cell * 15, height: cell * 15 }]}>
        {Array.from({ length: 15 }, (_, r) => (
          <View key={r} style={styles.row}>
            {Array.from({ length: 15 }, (_, c) => {
              const key = `${r},${c}`;
              const tile = board?.[key];
              const isLast = last.has(key);
              return (
                <View
                  key={c}
                  style={[
                    styles.cell,
                    {
                      width: cell,
                      height: cell,
                      backgroundColor: tile ? boardTheme.gridBg : (BONUS_BG[key] ?? boardTheme.cellBg),
                    },
                  ]}
                >
                  {tile ? (
                    <View
                      style={[
                        styles.tile,
                        tile.isBlank ? styles.tileRound : styles.tileSquare,
                        { backgroundColor: isLast ? '#F5B800' : '#F5EBD4' },
                      ]}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: boardTheme.frameBg, borderRadius: 8, padding: 4, alignItems: 'center', justifyContent: 'center' },
  grid: { backgroundColor: boardTheme.gridBg, borderRadius: 4, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  cell: { alignItems: 'center', justifyContent: 'center', borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: 'rgba(0,0,0,0.12)' },
  tile: { width: '84%', height: '84%' },
  tileSquare: { borderRadius: 2 },
  tileRound: { borderRadius: 999 },
});
