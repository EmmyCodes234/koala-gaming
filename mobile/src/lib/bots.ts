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
  /** Personality-led greeting shown in the bot spotlight note. */
  greeting: string;
};

// Synced with web KOALA_BOTS (src/lib/scrabbleData.ts).
export const BOTS: Bot[] = [
  { id: 'pebble', name: 'Pebble', handle: 'PebbleBot', rating: 900, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-pebble.jpg`, color: '#C9A227', tag: 'Beginner', blurb: 'Your first friendly opponent. Plays honest words, misses the fancy stuff, and is genuinely happy to lose.', greeting: "No rush — play your best word. I like a friendly board, and I'm happy to lose one." },
  { id: 'baloney', name: 'Baloney', handle: 'BaloneyBot', rating: 1100, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-baloney.jpg`, color: '#A96A35', tag: 'Bluffer', blurb: 'Plays proper Scrabble, then occasionally invents a word and plays it with total conviction. Five-point challenge only — challenge at your own risk.', greeting: "Mostly real words. Occasionally pure confidence. I only play five-point challenge — bring your nerve." },
  { id: 'dozey', name: 'Dozey', handle: 'DozeyBot', rating: 1250, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-dozey.jpg`, color: '#87B3D1', tag: 'Chill', blurb: 'Casual club play. Takes the easy word, but punishes loose leaves now.', greeting: "Easy pace. I'll take what the board gives me, then poke at any loose leave you leave behind." },
  { id: 'bramble', name: 'Bramble', handle: 'BrambleBot', rating: 1600, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-bramble.jpg`, color: '#229968', tag: 'Tight', blurb: 'Blocks your lanes and protects the rack like a club regular.', greeting: "I don't chase shiny bingos. I close lanes, keep my rack tidy, and wait for your mistake." },
  { id: 'gumleaf', name: 'Gumleaf', handle: 'GumleafBot', rating: 1950, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-gumleaf.jpg`, color: '#F5B800', tag: 'Sharp', blurb: 'Tournament leaves, bingo awareness, and smart swaps.', greeting: "Sharp leaves and a nose for bingos. Blink and I'll turn one awkward rack into a 60-point swing." },
  { id: 'dropbear', name: 'Dropbear', handle: 'DropbearBot', rating: 2400, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-dropbear.jpg`, color: '#E03E52', tag: 'Boss', blurb: 'Reads the bag, blocks your bingos, and owns the endgame. Almost nobody beats it.', greeting: "I count the bag, block the bingo lanes, and squeeze the endgame until something cracks." },
  { id: 'mumin', name: 'Mumin', handle: 'MuminBot', rating: 2500, countryCode: 'NG', avatarUrl: `${API_BASE}/avatars/bot-mumin.jpg`, color: '#0E7A5F', tag: 'Champion', blurb: 'Took four series off Santa Koalaus in the Twelve Doors — the only human to take more than one. Now he plays for Koala, permanently. Beat him if you can.', greeting: "I took four series off Santa once. Now I'm here for good. Bring your best endgame." },
  { id: 'santa', name: 'Santa Koalaus', handle: 'SantaBot', rating: 2600, countryCode: 'AU', avatarUrl: `${API_BASE}/avatars/bot-santa.png`, color: '#C63548', tag: 'Boss', blurb: 'A deeper bag read and a longer endgame solve than Dropbear. He keeps the points.', greeting: "I see deeper into the bag than Dropbear. No ratings on the line — just a long, careful game." },
];

export function getBot(id?: string | null) {
  return BOTS.find((b) => b.id === id) ?? BOTS.find((b) => b.id === 'dozey') ?? BOTS[0];
}
