import type { Article } from './articleAutoSave';

export type ArticleVersion = { title: string; body: string };

export function readVersion(article: Article, platform: string): ArticleVersion {
  return platform === 'original'
    ? { title: article.title, body: article.body }
    : (article.versions?.[platform] || { title: '', body: '' });
}

export function writeVersion(article: Article, platform: string, patch: Partial<ArticleVersion>): Article {
  if (platform === 'original') return { ...article, ...patch };
  const current = article.versions?.[platform] || { title: '', body: '' };
  const nextVersion = { ...current, ...patch };
  const versions = { ...article.versions };
  if (!nextVersion.title.trim() && !nextVersion.body.trim()) delete versions[platform];
  else versions[platform] = nextVersion;
  const fallbackTitle = !article.title.trim() && nextVersion.title.trim() ? nextVersion.title : article.title;
  return { ...article, title: fallbackTitle, versions };
}

export function hasVersionContent(article: Article, platform: string): boolean {
  const version = readVersion(article, platform);
  return !!(version.title.trim() || version.body.trim());
}

export function isVersionSameAsOriginal(article: Article, platform: string): boolean {
  if (platform === 'original' || !hasVersionContent(article, 'original')) return false;
  const version = article.versions?.[platform];
  if (!version) return false;
  return version.title.trim() === article.title.trim() && version.body === article.body;
}

export function overwrittenPlatforms(article: Article, platforms: string[]): string[] {
  const seen = new Set<string>();
  const overwritten: string[] = [];
  for (const platform of platforms) {
    if (!platform || platform === 'original' || seen.has(platform)) continue;
    seen.add(platform);
    if (hasVersionContent(article, platform) && !isVersionSameAsOriginal(article, platform)) {
      overwritten.push(platform);
    }
  }
  return overwritten;
}

export function applyOriginalToPlatforms(article: Article, platforms: string[]): { article: Article; applied: string[] } {
  if (!hasVersionContent(article, 'original')) return { article, applied: [] };
  const seen = new Set<string>();
  const applied: string[] = [];
  const nextVersions = { ...article.versions };
  const originalTitle = article.title.trim();
  const originalBody = article.body;

  for (const platform of platforms) {
    if (!platform || platform === 'original' || seen.has(platform)) continue;
    seen.add(platform);
    if (isVersionSameAsOriginal(article, platform)) continue;
    nextVersions[platform] = { title: originalTitle, body: originalBody };
    applied.push(platform);
  }

  if (!applied.length) return { article, applied: [] };
  return { article: { ...article, versions: nextVersions }, applied };
}
