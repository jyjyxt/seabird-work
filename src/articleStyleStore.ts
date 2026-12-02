import { invoke } from '@tauri-apps/api/core';
import {
  normalizeCustomStyleConfig,
  type CustomArticleStyleRecord,
  type CustomStyleConfig,
} from './articleStyles';

type StyleSaveResult = { style: CustomArticleStyleRecord; backup_warning: string | null };

export function notifyStylesChanged(): void {
  window.dispatchEvent(new CustomEvent('seabird-styles-changed'));
}

export async function loadCustomArticleStyles(): Promise<CustomArticleStyleRecord[]> {
  const list = await invoke<CustomArticleStyleRecord[]>('article_style_list');
  return list.map(item => ({
    ...item,
    config: normalizeCustomStyleConfig(item.config),
  }));
}

export async function saveCustomArticleStyle(
  item: { id: string; name: string; description: string; config: CustomStyleConfig },
): Promise<StyleSaveResult> {
  const result = await invoke<StyleSaveResult>('article_style_save', {
    item: { ...item, updated_at: 0 },
  });
  notifyStylesChanged();
  return {
    style: { ...result.style, config: normalizeCustomStyleConfig(result.style.config) },
    backup_warning: result.backup_warning,
  };
}

export async function deleteCustomArticleStyle(id: string): Promise<string | null> {
  const warning = await invoke<string | null>('article_style_delete', { id });
  notifyStylesChanged();
  return warning;
}
