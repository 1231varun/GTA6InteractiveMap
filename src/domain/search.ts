export interface Searchable<T> {
  value: T;
  name: string;
  /** Other words that should match, with less weight than the name. */
  text?: string;
  boost?: number;
}

/** Every word must match. Names beat descriptions, and names that start with the query come first. */
export function search<T>(items: Iterable<Searchable<T>>, query: string, limit: number): T[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { value: T; score: number }[] = [];
  for (const { value, name, text = '', boost = 1 } of items) {
    const title = name.toLowerCase();
    const inName = words.every((w) => title.includes(w));
    const score = inName
      ? title.startsWith(words[0])
        ? 3
        : 2
      : words.every((w) => `${title} ${text.toLowerCase()}`.includes(w))
        ? 1
        : 0;
    if (score) scored.push({ value, score: score * boost });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.value);
}
