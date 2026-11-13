export type TextMatch = { start: number; end: number };

export function findMatches(text: string, query: string, matchCase: boolean): TextMatch[] {
  if (!query) return [];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Array.from(text.matchAll(new RegExp(escaped, matchCase ? 'gu' : 'giu')), match => ({ start: match.index, end: match.index + match[0].length }));
}

export function replaceMatches(text: string, matches: TextMatch[], replacement: string): string {
  let result = '', position = 0;
  for (const match of matches) {
    result += text.slice(position, match.start) + replacement;
    position = match.end;
  }
  return result + text.slice(position);
}
