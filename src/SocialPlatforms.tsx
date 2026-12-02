import { useI18n } from './i18n';
import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { AlertCircle, Check, FileText, GripVertical, Layers, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react';
import wechatIcon from './assets/platforms/wechat.svg';
import zhihuIcon from './assets/platforms/zhihu.svg';
import xiaohongshuIcon from './assets/platforms/xiaohongshu.svg';
import toutiaoIcon from './assets/platforms/toutiao.svg';
import xIcon from './assets/platforms/x.svg';
import instagramIcon from './assets/platforms/instagram.svg';
import youtubeIcon from './assets/platforms/youtube.svg';
import redditIcon from './assets/platforms/reddit.svg';
import linkedinIcon from './assets/platforms/linkedin.svg';
import facebookIcon from './assets/platforms/facebook.svg';
import tiktokIcon from './assets/platforms/tiktok.svg';
import threadsIcon from './assets/platforms/threads.svg';
import sinaweiboIcon from './assets/platforms/sinaweibo.svg';
import bilibiliIcon from './assets/platforms/bilibili.svg';
import douyinIcon from './assets/platforms/douyin.svg';
import mediumIcon from './assets/platforms/medium.svg';
import telegramIcon from './assets/platforms/telegram.svg';
import { useTransientMessage } from './useTransientMessage';

type Kind = 'article' | 'image' | 'video';
export type SocialPlatform = { id: number; name: string; image_url: string; url: string; types: Kind[]; enabled?: boolean; style_guide?: string };
type Platform = SocialPlatform;
type PlatformLookupResult = { name: string; image_url: string; types?: Kind[]; style_guide?: string };
type Props = { mode: 'settings' | 'article'; activePlatform?: string; filledPlatforms?: string[]; onSelectPlatform?: (platform: string) => void; onLookup?: (url: string) => Promise<PlatformLookupResult>; onStopLookup?: () => void; onSettings?: () => void; onPublish?: (platforms: Platform[]) => Promise<string | void> };
const builtInIcons: Record<string, { name: string; icon: string }> = {
  'https://mp.weixin.qq.com/favicon.ico': { name: '微信公众号', icon: wechatIcon },
  'https://www.zhihu.com/favicon.ico': { name: '知乎', icon: zhihuIcon },
  'https://www.xiaohongshu.com/favicon.ico': { name: '小红书', icon: xiaohongshuIcon },
  'https://www.toutiao.com/favicon.ico': { name: '今日头条', icon: toutiaoIcon },
  'https://x.com/favicon.ico': { name: 'X', icon: xIcon },
  'https://www.instagram.com/favicon.ico': { name: 'Instagram', icon: instagramIcon },
  'https://www.youtube.com/favicon.ico': { name: 'YouTube', icon: youtubeIcon },
  'https://www.reddit.com/favicon.ico': { name: 'Reddit', icon: redditIcon },
  'https://www.linkedin.com/favicon.ico': { name: 'LinkedIn', icon: linkedinIcon },
  'https://www.facebook.com/favicon.ico': { name: 'Facebook', icon: facebookIcon },
  'https://www.tiktok.com/favicon.ico': { name: 'TikTok', icon: tiktokIcon },
  'https://www.threads.com/favicon.ico': { name: 'Threads', icon: threadsIcon },
  'https://weibo.com/favicon.ico': { name: '微博', icon: sinaweiboIcon },
  'https://www.bilibili.com/favicon.ico': { name: '哔哩哔哩', icon: bilibiliIcon },
  'https://www.douyin.com/favicon.ico': { name: '抖音', icon: douyinIcon },
  'https://medium.com/favicon.ico': { name: 'Medium', icon: mediumIcon },
  'https://telegram.org/favicon.ico': { name: 'Telegram', icon: telegramIcon },
};
const empty = (): Platform => ({ id: 0, name: '', image_url: '', url: '', types: ['article'], enabled: true, style_guide: '' });
export async function loadSocialPlatforms(): Promise<Platform[]> {
  return invoke<Platform[]>('social_platform_list');
}
const normalizeUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && !/\s/.test(trimmed) && trimmed.includes('.')) {
    return `https://${trimmed}`;
  }
  return trimmed;
};
const validUrl = (value: string) => { try { const parsed = new URL(value.trim()); return ['http:', 'https:'].includes(parsed.protocol) && !!parsed.hostname; } catch { return false; } };
function Icon({ platform }: { platform: Platform }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [platform.image_url]);
  const src = platform.image_url ? (builtInIcons[platform.image_url]?.icon || platform.image_url) : '';
  return <span className="social-icon">{!src || failed ? (platform.name.trim().slice(0, 1) || '?') : <img src={src} alt="" onError={() => setFailed(true)}/>}</span>;
}

export default function SocialPlatforms({ mode, activePlatform, filledPlatforms = [], onSelectPlatform, onLookup, onStopLookup, onSettings }: Props) {
  const { t, tError, language } = useI18n();
  const displayName = (item: Platform) => builtInIcons[item.image_url]?.name === item.name ? t(item.name) : item.name;
  const kinds: { value: Kind; label: string }[] = [{ value: 'article', label: language === 'zh' ? '文章' : t('文章类型') }, { value: 'image', label: t('图片') }, { value: 'video', label: t('视频') }];
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [form, setForm] = useState<Platform | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useTransientMessage();
  const [error, setError] = useTransientMessage();
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverlay, setDragOverlay] = useState<{ item: Platform; width: number; height: number; x: number; y: number } | null>(null);
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const suppressClick = useRef(false);
  const dragCleanup = useRef<(() => void) | null>(null);
  const load = async () => {
    const items = await loadSocialPlatforms();
    setPlatforms(items);
  };
  useEffect(() => { const refresh = () => void load().catch(e => setError(t("无法读取平台：{0}", tError(e)))); refresh(); window.addEventListener('seabird-platforms-changed', refresh); return () => window.removeEventListener('seabird-platforms-changed', refresh); }, []);
  useEffect(() => () => { dragCleanup.current?.(); }, []);
  const updateForm = (next: Platform) => { setForm(next); if (formError) setFormError(''); };
  const persistPlatform = async (candidate: Platform, successMessage: string) => {
    const name = candidate.name.trim();
    if (!name) { setFormError(t("请输入平台名称。")); return false; }
    if (platforms.some(item => item.id !== candidate.id && item.name.trim().toLowerCase() === name.toLowerCase())) {
      setFormError(t("已存在同名平台，请换一个名称。")); return false;
    }
    const url = normalizeUrl(candidate.url);
    if (url && !validUrl(url)) { setFormError(t("链接地址格式不正确，请使用 http 或 https 链接。")); return false; }
    const image_url = normalizeUrl(candidate.image_url);
    if (image_url && !validUrl(image_url)) { setFormError(t("Logo 地址格式不正确，请使用 http 或 https 链接。")); return false; }
    if (!candidate.types.length) { setFormError(t("请至少选择一种适用类型。")); return false; }
    const item = { ...candidate, name, image_url, url, style_guide: (candidate.style_guide || '').trim() };
    setBusy(true); setFormError(''); setError(''); setFeedback('');
    try {
      const warning = (await invoke<{ backup_warning: string | null }>('social_platform_save', { item })).backup_warning;
      await load(); window.dispatchEvent(new Event('seabird-platforms-changed')); setForm(null); setManualMode(false); setFormError('');
      if (warning) setError(t("平台已保存，但备份失败：{0}", tError(warning))); else setFeedback(successMessage);
      return true;
    } catch (e) { setFormError(t("保存平台失败：{0}", tError(e) || t("未知错误"))); return false; } finally { setBusy(false); }
  };
  const lookupFromUrl = async (autoSave: boolean) => {
    if (!form || lookingUp || busy) return;
    if (!form.url.trim()) { setFormError(t("请先输入平台链接地址。")); return; }
    const normalized = normalizeUrl(form.url);
    if (!validUrl(normalized)) { setFormError(t("链接地址格式不正确，请使用 http 或 https 链接。")); return; }
    if (normalized !== form.url) setForm(current => current ? { ...current, url: normalized } : current);
    setLookingUp(true); setFormError(''); setError(''); setFeedback('');
    try {
      if (!onLookup) throw new Error(t("无法启动 Agent"));
      const result = await onLookup(normalized);
      const imageUrl = result.image_url ? normalizeUrl(result.image_url) : '';
      const safeImageUrl = imageUrl && validUrl(imageUrl) ? imageUrl : '';
      const next: Platform = {
        ...form,
        url: normalized,
        name: result.name || form.name,
        image_url: safeImageUrl || form.image_url,
        types: result.types?.length ? result.types : form.types,
        style_guide: result.style_guide || form.style_guide || '',
      };
      setForm(next);
      setLookingUp(false);
      if (autoSave) {
        if (!next.name.trim()) {
          setManualMode(true);
          setFormError(t("Agent 未获取到平台名称，请补充后保存。"));
          return;
        }
        const ok = await persistPlatform(next, t("已添加平台“{0}”。", next.name.trim()));
        if (!ok) setManualMode(true);
      } else {
        setFeedback(next.name && validUrl(next.image_url) ? t('请检查获取到的信息。') : t('部分信息未获取到，请补充后保存。'));
      }
    } catch (e) {
      setLookingUp(false);
      setManualMode(true);
      setFormError(t("获取失败：{0}。可重试或手动填写。", tError(e) || t("未知错误")));
    }
  };
  const save = async () => {
    if (!form || busy || lookingUp) return;
    await persistPlatform(form, t('平台已保存。'));
  };
  const setEnabled = async (items: Platform[], enabled: boolean) => {
    if (busy || !items.length) return;
    const ids = items.map(item => item.id);
    setBusy(true); setError(''); setFeedback('');
    try {
      const warning = await invoke<string | null>('social_platforms_set_enabled', { ids, enabled });
      await load(); window.dispatchEvent(new Event('seabird-platforms-changed'));
      if (warning) setError(t("选择已保存，但备份失败：{0}", tError(warning)));
    } catch (e) { setError(t("保存选择失败：{0}", tError(e))); } finally { setBusy(false); }
  };
  const remove = async (item: Platform) => {
    if (busy || !window.confirm(t("删除平台“{0}”？", displayName(item)))) return;
    setBusy(true); setFormError(''); setError(''); setFeedback('');
    try {
      const warning = await invoke<string | null>('social_platform_delete', { id: item.id });
      await load(); window.dispatchEvent(new Event('seabird-platforms-changed')); if (form?.id === item.id) { setForm(null); setFormError(''); }
      if (warning) setError(t("平台已删除，但备份失败：{0}", tError(warning))); else setFeedback(t('平台已删除。'));
    } catch (e) { setFormError(t("删除平台失败：{0}", tError(e) || t("未知错误"))); } finally { setBusy(false); }
  };
  const reorder = async (next: Platform[], previous: Platform[]) => {
    const ids = next.map(item => item.id);
    setBusy(true); setError(''); setFeedback('');
    try {
      const warning = await invoke<string | null>('social_platforms_reorder', { ids });
      window.dispatchEvent(new Event('seabird-platforms-changed'));
      if (warning) setError(t("排序已保存，但备份失败：{0}", tError(warning)));
    } catch (e) {
      setPlatforms(previous);
      setError(t("保存排序失败：{0}", tError(e) || t("未知错误")));
    } finally { setBusy(false); }
  };
  const startDrag = (item: Platform, event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || busy || lookingUp || !!form || platforms.length < 2) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input')) return;
    const row = rowRefs.current.get(item.id);
    if (!row) return;
    const rect = row.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const offsetX = startX - rect.left;
    const offsetY = startY - rect.top;
    const initialOrder = platforms;
    let currentOrder = platforms;
    let active = false;
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    const finish = (cancelled: boolean) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      dragCleanup.current = null;
      if (active) {
        document.body.style.userSelect = prevUserSelect;
        document.body.style.cursor = prevCursor;
        setDraggingId(null);
        setDragOverlay(null);
        suppressClick.current = true;
        window.setTimeout(() => { suppressClick.current = false; }, 0);
        if (cancelled) {
          setPlatforms(initialOrder);
        } else if (currentOrder.some((entry, index) => entry.id !== initialOrder[index]?.id)) {
          void reorder(currentOrder, initialOrder);
        }
      }
    };
    const onMove = (moveEvent: PointerEvent) => {
      if (!active) {
        if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 5) return;
        active = true;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
        setDraggingId(item.id);
      }
      setDragOverlay({ item, width: rect.width, height: rect.height, x: moveEvent.clientX - offsetX, y: moveEvent.clientY - offsetY });
      let hitId: number | null = null;
      for (const [id, element] of rowRefs.current.entries()) {
        if (id === item.id) continue;
        const box = element.getBoundingClientRect();
        if (moveEvent.clientX >= box.left && moveEvent.clientX <= box.right && moveEvent.clientY >= box.top && moveEvent.clientY <= box.bottom) {
          hitId = id;
          break;
        }
      }
      if (hitId !== null) {
        const fromIndex = currentOrder.findIndex(entry => entry.id === item.id);
        const toIndex = currentOrder.findIndex(entry => entry.id === hitId);
        if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
          const updated = [...currentOrder];
          const [moved] = updated.splice(fromIndex, 1);
          updated.splice(toIndex, 0, moved);
          currentOrder = updated;
          setPlatforms(updated);
        }
      }
    };
    const onUp = () => finish(false);
    const onCancel = () => finish(true);
    dragCleanup.current?.();
    dragCleanup.current = () => finish(true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };
  const articlePlatforms = platforms.filter(item => item.enabled !== false && item.types.includes('article'));
  const filledSet = new Set(filledPlatforms);
  const allEnabled = platforms.length > 0 && platforms.every(item => item.enabled !== false);
  const canDrag = !busy && !lookingUp && !form && platforms.length > 1;
  return <section className={`social-platforms${mode === 'settings' ? ' social-platforms-settings' : ''}`} aria-label={t("风格平台")}>
    {mode === 'article' ? <><div className="content-aside-title"><Layers size={15}/><b>{t("风格平台")}</b><button type="button" className="social-manage" onClick={onSettings}><Settings2 size={13}/> {t("设置")}</button></div>
      <div className="social-options"><button type="button" className={`social-option social-option-original${activePlatform === 'original' ? ' is-active' : ''}${filledSet.has('original') ? ' has-content' : ''}`} aria-label={t("原稿")} aria-pressed={activePlatform === 'original'} title={filledSet.has('original') ? t("{0}（已有内容）", t("原稿")) : t("原稿")} onClick={() => onSelectPlatform?.('original')}><span className="social-icon"><FileText size={16}/></span>{filledSet.has('original') && <span className="social-check" aria-hidden="true"><Check size={9} strokeWidth={3}/></span>}</button>{articlePlatforms.map(item => { const active = activePlatform === item.name; const filled = filledSet.has(item.name); const label = displayName(item); return <button type="button" className={`social-option${active ? ' is-active' : ''}${filled ? ' has-content' : ''}`} key={item.id} aria-label={label} aria-pressed={active} title={filled ? t("{0}（已有内容）", label) : label} onClick={() => onSelectPlatform?.(item.name)}><Icon platform={item}/>{filled && <span className="social-check" aria-hidden="true"><Check size={9} strokeWidth={3}/></span>}</button>; })}</div>
      {!articlePlatforms.length && <p>{t("没有启用适用于文章的平台，请前往设置选择。")}</p>}
    </> : <>
      <div className="section-head"><div><h2>{t("风格平台")}</h2><p>{t("勾选文章写作时支持的风格平台，拖动卡片可调整顺序。")}</p></div><button type="button" className="social-select-all" disabled={!platforms.length || busy || lookingUp || !!form} onClick={() => void setEnabled(platforms, !allEnabled)}>{allEnabled ? t("取消全选") : t("全选")}</button></div>
      <div className={`social-admin-list${draggingId !== null ? ' is-reordering' : ''}`}>{platforms.map(item => <div className={`social-admin-row${canDrag ? ' is-draggable' : ''}${draggingId === item.id ? ' is-drag-placeholder' : ''}`} key={item.id} ref={node => { if (node) rowRefs.current.set(item.id, node); else rowRefs.current.delete(item.id); }} onPointerDown={e => startDrag(item, e)} onClickCapture={e => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); } }}><span className="social-drag-handle" aria-hidden="true" title={t("拖动排序")}><GripVertical size={12}/></span><label title={t("{0}（{1}）", displayName(item), kinds.filter(k => item.types.includes(k.value)).map(k => k.label).join(t("、")))}><input type="checkbox" aria-label={t("显示 {0}", displayName(item))} checked={item.enabled !== false} disabled={busy || lookingUp || !!form} onChange={e => void setEnabled([item], e.target.checked)}/><Icon platform={item}/><b>{displayName(item)}</b></label><button type="button" aria-label={t("编辑平台 {0}", displayName(item))} title={t("编辑")} disabled={busy || lookingUp} onClick={() => { setForm({ ...item, types: [...item.types] }); setManualMode(true); setFormError(''); setError(''); setFeedback(''); }}><Pencil size={13}/></button></div>)}</div>
      {dragOverlay && <div className="social-admin-row is-drag-overlay" style={{ width: dragOverlay.width, height: dragOverlay.height, transform: `translate3d(${dragOverlay.x}px, ${dragOverlay.y}px, 0)` }} aria-hidden="true"><span className="social-drag-handle"><GripVertical size={12}/></span><label><input type="checkbox" checked={dragOverlay.item.enabled !== false} readOnly tabIndex={-1}/><Icon platform={dragOverlay.item}/><b>{displayName(dragOverlay.item)}</b></label><span className="social-overlay-edit"><Pencil size={13}/></span></div>}
      {!form && <button type="button" className="content-link social-add" onClick={() => { setForm(empty()); setManualMode(false); setFormError(''); setError(''); setFeedback(''); }}><Plus size={14}/> {t("添加平台")}</button>}
      {form && !form.id && !manualMode && <form className="social-form" noValidate onSubmit={e => { e.preventDefault(); void lookupFromUrl(true); }}>
        <div className="social-form-heading"><b>{t("添加平台")}</b><button type="button" aria-label={t("关闭")} disabled={lookingUp} onClick={() => { setForm(null); setManualMode(false); setFormError(''); }}><X size={14}/></button></div>
        <label>{t("平台链接")}<input type="url" autoFocus placeholder="https://" value={form.url} disabled={lookingUp || busy} onChange={e => updateForm({ ...form, url: e.target.value })}/></label>
        <p className="social-form-hint">{t("提交链接后，由 Agent 自动补充名称、Logo 和写作风格。")}</p>
        {formError && <p className="social-error" role="alert"><AlertCircle size={14}/><span>{formError}</span></p>}
        <div className="social-lookup-row">
          <button type="submit" className="content-primary social-publish" disabled={lookingUp || busy}>{lookingUp ? t("Agent 正在补充信息…") : busy ? t("保存中…") : t("添加平台")}</button>
          {lookingUp ? <button type="button" className="content-link social-add" onClick={onStopLookup}>{t("停止获取")}</button> : <button type="button" className="content-link social-add" onClick={() => { setManualMode(true); setFormError(''); }}>{t("手动填写")}</button>}
        </div>
      </form>}
      {form && (form.id > 0 || manualMode) && <form className="social-form" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="social-form-heading"><b>{form.id ? t("编辑平台") : t("添加平台")}</b><button type="button" aria-label={t("关闭")} disabled={lookingUp} onClick={() => { setForm(null); setManualMode(false); setFormError(''); }}><X size={14}/></button></div>
        <label>{t("链接地址（可选）")}<input type="url" placeholder="https://" value={form.url} disabled={lookingUp} onChange={e => updateForm({ ...form, url: e.target.value })}/></label>
        {!form.id && <div className="social-lookup-row"><button type="button" className="content-soft social-lookup" disabled={lookingUp} onClick={() => void lookupFromUrl(false)}>{lookingUp ? t("Agent 获取中…") : t("由 Agent 补充信息")}</button>{lookingUp && <button type="button" className="content-link social-add" onClick={onStopLookup}>{t("停止获取")}</button>}</div>}
        <label>{t("名称")}<input value={form.name} maxLength={100} disabled={lookingUp} placeholder={t("例如：即刻、个人博客")} onChange={e => updateForm({ ...form, name: e.target.value })}/></label>
        <label>{t("Logo 地址（可选）")}<input type="url" placeholder="https://" value={form.image_url} disabled={lookingUp} onChange={e => updateForm({ ...form, image_url: e.target.value })}/></label>
        {validUrl(normalizeUrl(form.image_url)) && <div className="social-logo-preview"><Icon platform={{ ...form, image_url: normalizeUrl(form.image_url) }}/><small>{t("Logo 预览")}</small></div>}
        <div className="social-types"><span>{t("适用类型")}</span><div>{kinds.map(kind => <label key={kind.value}><input type="checkbox" checked={form.types.includes(kind.value)} disabled={lookingUp} onChange={e => updateForm({ ...form, types: e.target.checked ? [...form.types, kind.value] : form.types.filter(value => value !== kind.value) })}/>{kind.label}</label>)}</div></div>
        <label>{t("写作风格")}<textarea rows={4} value={form.style_guide || ''} disabled={lookingUp} placeholder={t("写下该平台的语气、结构要求，也可贴 1-2 段范文")} onChange={e => updateForm({ ...form, style_guide: e.target.value })}/></label>
        {formError && <p className="social-error" role="alert"><AlertCircle size={14}/><span>{formError}</span></p>}
        <button type="submit" className="content-primary social-publish" disabled={busy || lookingUp}>{busy ? t("保存中…") : t("保存平台")}</button>
        {form.id > 0 && <button type="button" className="social-delete-platform" disabled={busy || lookingUp} onClick={() => void remove(form)}><Trash2 size={13}/> {t("删除平台")}</button>}
      </form>}
    </>}
    {error && <p className="social-error" role="alert"><AlertCircle size={14}/><span>{error}</span></p>}{feedback && <p role="status">{feedback}</p>}
  </section>;
}
