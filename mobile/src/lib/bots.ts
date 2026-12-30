import { API_BASE } from '@/api/client';

export type Bot = {
  id: string;
  name: string;
  handle: string;
  rating: number;
  avatarUrl: string;
  color: string;
  tag: string;
  blurb: string;
};

export const BOTS: Bot[] = [
  { id: 'pebble', name: 'Pebble', handle: 'PebbleBot', rating: 900, avatarUrl: `${API_BASE}/avatars/bot-pebble.jpg`, color: '#C9A227', tag: 'Beginner', blurb: 'Your first friendly opponent. Plays honest words and is genuinely happy to lose.' },
  { id: 'baloney', name: 'Baloney', handle: 'BaloneyBot', rating: 1100, avatarUrl: `${API_BASE}/avatars/bot-baloney.jpg`, color: '#A96A35', tag: 'Bluffer', blurb: 'Plays proper Scrabble, then occasionally invents a word with total conviction. 5-point challenge only.' },
  { id: 'dozey', name: 'Dozey', handle: 'DozeyBot', rating: 1250, avatarUrl: `${API_BASE}/avatars/bot-dozey.jpg`, color: '#87B3D1', tag: 'Chill', blurb: 'Casual club play. Takes the easy word, but punishes loose leaves.' },
  { id: 'bramble', name: 'Bramble', handle: 'BrambleBot', rating: 1600, avatarUrl: `${API_BASE}/avatars/bot-bramble.jpg`, color: '#229968', tag: 'Tight', blurb: 'Blocks your lanes and protects the rack like a club regular.' },
  { id: 'gumleaf', name: 'Gumleaf', handle: 'GumleafBot', rating: 1950, avatarUrl: `${API_BASE}/avatars/bot-gumleaf.jpg`, color: '#F5B800', tag: 'Sharp', blurb: 'Tournament leaves, bingo awareness, and smart swaps.' },
  { id: 'dropbear', name: 'Dropbear', handle: 'DropbearBot', rating: 2400, avatarUrl: `${API_BASE}/avatars/bot-dropbear.jpg`, color: '#E03E52', tag: 'Boss', blurb: 'Reads the bag, blocks your bingos, and owns the endgame.' },
  { id: 'mumin', name: 'Mumin', handle: 'MuminBot', rating: 2500, avatarUrl: `${API_BASE}/avatars/bot-mumin.jpg`, color: '#0E7A5F', tag: 'Champion', blurb: 'Took four series off Santa Koalaus. Now he plays for Koala, permanently.' },
  { id: 'santa', name: 'Santa Koalaus', handle: 'SantaBot', rating: 2600, avatarUrl: `${API_BASE}/avatars/bot-santa.png`, color: '#C63548', tag: 'Boss', blurb: 'A deeper bag read and a longer endgame solve than Dropbear.' },
];

export function getBot(id?: string | null) {
  return BOTS.find(b => b.id === id) ?? BOTS[1];
}
