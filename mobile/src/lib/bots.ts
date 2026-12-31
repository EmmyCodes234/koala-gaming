import { API_BASE } from '@/api/client';

export type Bot = {
  id: string;
  name: string;
  handle: string;
  rating: number;
  countryCode: string;
  avatarUrl: string;
  color: string;
  tag: string;
  blurb: string;
};

// Synced with web KOALA_BOTS (src/lib/scrabbleData.ts).
export const BOTS: Bot[] = [
  { id: 'pebble', name: 'Pebble', handle: 'PebbleBot', rating: 900, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-pebble.jpg`, color: '#C9A227', tag: 'Beginner', blurb: 'Your first friendly opponent. Plays honest words, misses the fancy stuff, and is genuinely happy to lose.' },
  { id: 'baloney', name: 'Baloney', handle: 'BaloneyBot', rating: 1100, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-baloney.jpg`, color: '#A96A35', tag: 'Bluffer', blurb: 'Plays proper Scrabble, then occasionally invents a word and plays it with total conviction. Five-point challenge only — challenge at your own risk.' },
  { id: 'dozey', name: 'Dozey', handle: 'DozeyBot', rating: 1250, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-dozey.jpg`, color: '#87B3D1', tag: 'Chill', blurb: 'Casual club play. Takes the easy word, but punishes loose leaves now.' },
  { id: 'bramble', name: 'Bramble', handle: 'BrambleBot', rating: 1600, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-bramble.jpg`, color: '#229968', tag: 'Tight', blurb: 'Blocks your lanes and protects the rack like a club regular.' },
  { id: 'gumleaf', name: 'Gumleaf', handle: 'GumleafBot', rating: 1950, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-gumleaf.jpg`, color: '#F5B800', tag: 'Sharp', blurb: 'Tournament leaves, bingo awareness, and smart swaps.' },
  { id: 'dropbear', name: 'Dropbear', handle: 'DropbearBot', rating: 2400, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-dropbear.jpg`, color: '#E03E52', tag: 'Boss', blurb: 'Reads the bag, blocks your bingos, and owns the endgame. Almost nobody beats it.' },
  { id: 'mumin', name: 'Mumin', handle: 'MuminBot', rating: 2500, countryCode: 'NG', avatarUrl: `${API_BASE}/avatars/bot-mumin.jpg`, color: '#0E7A5F', tag: 'Champion', blurb: 'Took four series off Santa Koalaus in the Twelve Doors — the only human to take more than one. Now he plays for Koala, permanently. Beat him if you can.' },
  { id: 'santa', name: 'Santa Koalaus', handle: 'SantaBot', rating: 2600, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-santa.png`, color: '#C63548', tag: 'Boss', blurb: 'A deeper bag read and a longer endgame solve than Dropbear. He keeps the points.' },
];

export function getBot(id?: string | null) {
  return BOTS.find((b) => b.id === id) ?? BOTS.find((b) => b.id === 'dozey') ?? BOTS[0];
}
