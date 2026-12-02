import { invoke } from '@tauri-apps/api/core';
import {
  CUSTOM_STYLES_STORAGE_KEY,
  normalizeCustomStyleConfig,
  type CustomArticleStyleRecord,
  type CustomStyleConfig,
} from './articleStyles';

type StyleSaveResult = { style: CustomArticleStyleRecord; backup_warning: string | null };

function readBrowserStyles(): CustomArticleStyleRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_STYLES_STORAGE_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is CustomArticleStyleRecord => !!item && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({
        id: item.id,
        name: item.name,
        description: typeof item.description === 'string' ? item.description : '',
        config: normalizeCustomStyleConfig(item.config),
        updated_at: typeof item.updated_at === 'number' ? item.updated_at : 0,
      }))
      .sort((a, b) => b.updated_at - a.updated_at || a.id.localeCompare(b.id));
  } catch {
    return [];
  }
}

function writeBrowserStyles(styles: CustomArticleStyleRecord[]): void {
  localStorage.setItem(CUSTOM_STYLES_STORAGE_KEY, JSON.stringify(styles));
}

export function notifyStylesChanged(): void {
  window.dispatchEvent(new CustomEvent('seabird-styles-changed'));
}

export async function loadCustomArticleStyles(desktop: boolean): Promise<CustomArticleStyleRecord[]> {
  if (!desktop) return readBrowserStyles();
  const list = await invoke<CustomArticleStyleRecord[]>('article_style_list');
  return list.map(item => ({
    ...item,
    config: normalizeCustomStyleConfig(item.config),
  }));
}

export async function saveCustomArticleStyle(
  desktop: boolean,
  item: { id: string; name: string; description: string; config: CustomStyleConfig },
): Promise<StyleSaveResult> {
  if (desktop) {
    const result = await invoke<StyleSaveResult>('article_style_save', {
      item: { ...item, updated_at: 0 },
    });
    notifyStylesChanged();
    return {
      style: { ...result.style, config: normalizeCustomStyleConfig(result.style.config) },
      backup_warning: result.backup_warning,
    };
  }
  const name = item.name.trim();
  if (!name) throw new Error('请输入有效的风格名称');
  const existing = readBrowserStyles();
  const id = item.id.trim() || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const saved: CustomArticleStyleRecord = {
    id,
    name,
    description: item.description.trim(),
    config: normalizeCustomStyleConfig(item.config),
    updated_at: Date.now(),
  };
  writeBrowserStyles([saved, ...existing.filter(entry => entry.id !== id)]);
  notifyStylesChanged();
  return { style: saved, backup_warning: null };
}

export async function deleteCustomArticleStyle(desktop: boolean, id: string): Promise<string | null> {
  if (desktop) {
    const warning = await invoke<string | null>('article_style_delete', { id });
    notifyStylesChanged();
    return warning;
  }
  writeBrowserStyles(readBrowserStyles().filter(entry => entry.id !== id));
  notifyStylesChanged();
  return null;
}
