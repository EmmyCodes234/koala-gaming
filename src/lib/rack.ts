/** Group letters into alphabetical runs, e.g. ["A","A","B"] -> ["AA","B"]. */
export function groupAlphabetical(letters: string[]): string[] {
  const counts: Record<string, number> = {};
  for (const ch of letters) counts[ch] = (counts[ch] ?? 0) + 1;
  const order = "?ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const groups: string[] = [];
  for (const ch of order) {
    if (counts[ch]) groups.push(ch.repeat(counts[ch]));
  }
  return groups;
}
