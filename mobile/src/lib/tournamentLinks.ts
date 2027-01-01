import type { NavigationProp } from '@react-navigation/native';

/** Open a web-style next-up href on the closest matching mobile screen. */
export function openTournamentHref(navigation: NavigationProp<any>, href: string): boolean {
  const table = /\/tournaments\/([^/?#]+)\/table\/(\d+)/.exec(href);
  if (table) {
    navigation.navigate('TournamentTable', {
      slug: decodeURIComponent(table[1]),
      tableNumber: Number(table[2]),
    });
    return true;
  }
  const report = /\/tournaments\/([^/?#]+)\/report/.exec(href);
  if (report) {
    navigation.navigate('TournamentReport', { slug: decodeURIComponent(report[1]) });
    return true;
  }
  const game = /\/game\/([^/?#]+)/.exec(href);
  if (game) {
    navigation.navigate('Game', { gameId: decodeURIComponent(game[1]) });
    return true;
  }
  const detail = /\/tournaments\/([^/?#]+)/.exec(href);
  if (detail) {
    navigation.navigate('TournamentDetail', { slug: decodeURIComponent(detail[1]) });
    return true;
  }
  return false;
}
