import { useI18n } from './i18n';
import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { AlertCircle, Check, Layers, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react';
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
type Props = { desktop: boolean; mode: 'settings' | 'article'; activePlatform?: string; filledPlatforms?: string[]; onSelectPlatform?: (platform: string) => void; onLookup?: (url: string) => Promise<{ name: string; image_url: string }>; onStopLookup?: () => void; onSettings?: () => void; onPublish?: (platforms: Platform[]) => Promise<string | void> };
const previewKey = 'seabird-social-platforms-preview';
const defaultStyleGuides: Record<string, string> = {
  微信公众号: '适合长文深度阅读，逻辑清楚、分段自然，小标题概括核心观点，少空话和套话。',
  小红书: '口语化、具体分享视角，开头直接给结论或真实场景，多用短段落和要点，结尾带 3-5 个相关话题标签，不要过度堆砌表情和感叹号。',
  X: '简洁直接，第一句亮出核心观点或结论，单条简短或分点串推，少铺垫、多具体事实。',
  知乎: '理性、有论据的回答或专栏风格，先给结论再展开推理、数据和具体案例。',
  今日头条: '通俗易懂、节奏紧凑，开头抓核心冲突或实用信息，段落短小方便手机阅读。',
};
const previewDefaults: Platform[] = [
  { id: 1, name: '微信公众号', image_url: 'https://mp.weixin.qq.com/favicon.ico', url: 'https://mp.weixin.qq.com/', types: ['article'], style_guide: defaultStyleGuides['微信公众号'] },
  { id: 2, name: '知乎', image_url: 'https://www.zhihu.com/favicon.ico', url: 'https://zhuanlan.zhihu.com/write', types: ['article'], style_guide: defaultStyleGuides['知乎'] },
  { id: 3, name: '小红书', image_url: 'https://www.xiaohongshu.com/favicon.ico', url: 'https://creator.xiaohongshu.com/', types: ['article', 'image', 'video'], style_guide: defaultStyleGuides['小红书'] },
  { id: 4, name: '今日头条', image_url: 'https://www.toutiao.com/favicon.ico', url: 'https://mp.toutiao.com/', types: ['article', 'image', 'video'], style_guide: defaultStyleGuides['今日头条'] },
  { id: 5, name: 'X', image_url: 'https://x.com/favicon.ico', url: 'https://x.com/compose/post', types: ['article', 'image', 'video'], style_guide: defaultStyleGuides['X'] },
  { id: 6, name: 'Instagram', image_url: 'https://www.instagram.com/favicon.ico', url: 'https://www.instagram.com/', types: ['article', 'image', 'video'] },
  { id: 7, name: 'YouTube', image_url: 'https://www.youtube.com/favicon.ico', url: 'https://studio.youtube.com/', types: ['article', 'image', 'video'] },
  { id: 8, name: 'Reddit', image_url: 'https://www.reddit.com/favicon.ico', url: 'https://www.reddit.com/submit', types: ['article', 'image', 'video'] },
  { id: 9, name: 'LinkedIn', image_url: 'https://www.linkedin.com/favicon.ico', url: 'https://www.linkedin.com/feed/', types: ['article', 'image', 'video'] },
  { id: 10, name: 'Facebook', image_url: 'https://www.facebook.com/favicon.ico', url: 'https://www.facebook.com/', types: ['article', 'image', 'video'] },
  { id: 11, name: 'TikTok', image_url: 'https://www.tiktok.com/favicon.ico', url: 'https://www.tiktok.com/upload', types: ['article', 'image', 'video'] },
  { id: 12, name: 'Threads', image_url: 'https://www.threads.com/favicon.ico', url: 'https://www.threads.com/', types: ['article', 'image', 'video'] },
  { id: 13, name: '微博', image_url: 'https://weibo.com/favicon.ico', url: 'https://weibo.com/', types: ['article', 'image', 'video'] },
  { id: 14, name: '哔哩哔哩', image_url: 'https://www.bilibili.com/favicon.ico', url: 'https://member.bilibili.com/', types: ['article', 'image', 'video'] },
  { id: 15, name: '抖音', image_url: 'https://www.douyin.com/favicon.ico', url: 'https://creator.douyin.com/', types: ['article', 'image', 'video'] },
  { id: 16, name: 'Medium', image_url: 'https://medium.com/favicon.ico', url: 'https://medium.com/new-story', types: ['article', 'image', 'video'] },
  { id: 17, name: 'Telegram', image_url: 'https://telegram.org/favicon.ico', url: 'https://web.telegram.org/', types: ['article', 'image', 'video'] },
];
const defaultEnabled = new Set(['微信公众号', '知乎', '小红书', 'X', 'YouTube']);
const bundledIcons: Record<string, string> = {
  'https://mp.weixin.qq.com/favicon.ico': wechatIcon,
  'https://www.zhihu.com/favicon.ico': zhihuIcon,
  'https://www.xiaohongshu.com/favicon.ico': xiaohongshuIcon,
  'https://www.toutiao.com/favicon.ico': toutiaoIcon,
  'https://x.com/favicon.ico': xIcon,
  'https://www.instagram.com/favicon.ico': instagramIcon,
  'https://www.youtube.com/favicon.ico': youtubeIcon,
  'https://www.reddit.com/favicon.ico': redditIcon,
  'https://www.linkedin.com/favicon.ico': linkedinIcon,
  'https://www.facebook.com/favicon.ico': facebookIcon,
  'https://www.tiktok.com/favicon.ico': tiktokIcon,
  'https://www.threads.com/favicon.ico': threadsIcon,
  'https://weibo.com/favicon.ico': sinaweiboIcon,
  'https://www.bilibili.com/favicon.ico': bilibiliIcon,
  'https://www.douyin.com/favicon.ico': douyinIcon,
  'https://medium.com/favicon.ico': mediumIcon,
  'https://telegram.org/favicon.ico': telegramIcon,
};
const empty = (): Platform => ({ id: 0, name: '', image_url: '', url: '', types: ['article'], enabled: true, style_guide: '' });
export async function loadSocialPlatforms(desktop: boolean): Promise<Platform[]> {
  if (!desktop && localStorage.getItem(previewKey) === null) {
    localStorage.setItem(previewKey, JSON.stringify(previewDefaults));
    localStorage.setItem(`${previewKey}:defaults-v2`, '1');
  } else if (!desktop && localStorage.getItem(`${previewKey}:defaults-v2`) === null) {
    const saved = JSON.parse(localStorage.getItem(previewKey) || '[]') as Platform[];
    const additions = previewDefaults.slice(4).filter(item => !saved.some(existing => existing.name === item.name || existing.url === item.url));
    localStorage.setItem(previewKey, JSON.stringify([...saved, ...additions.map((item, index) => ({ ...item, id: Date.now() + index }))]));
    localStorage.setItem(`${previewKey}:defaults-v2`, '1');
  }
  if (!desktop && localStorage.getItem(`${previewKey}:selection-v1`) === null) {
    const saved = JSON.parse(localStorage.getItem(previewKey) || '[]') as Platform[];
    const updated = saved.map(item => {
      const preset = previewDefaults.find(p => p.name === item.name && p.url === item.url);
      return item.enabled === undefined && preset ? { ...item, enabled: defaultEnabled.has(item.name) } : item;
    });
    localStorage.setItem(previewKey, JSON.stringify(updated));
    localStorage.setItem(`${previewKey}:selection-v1`, '1');
  }
  const items = desktop ? await invoke<Platform[]>('social_platform_list') : JSON.parse(localStorage.getItem(previewKey) || '[]') as Platform[];
  return items.map(item => ({ ...item, style_guide: item.style_guide ?? defaultStyleGuides[item.name] ?? '' }));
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
  const src = platform.image_url ? (bundledIcons[platform.image_url] || platform.image_url) : '';
  return <span className="social-icon">{!src || failed ? (platform.name.trim().slice(0, 1) || '?') : <img src={src} alt="" onError={() => setFailed(true)}/>}</span>;
}

export default function SocialPlatforms({ desktop, mode, activePlatform, filledPlatforms = [], onSelectPlatform, onLookup, onStopLookup, onSettings }: Props) {
  const { t, tError, language } = useI18n();
  const displayName = (item: Platform) => previewDefaults.some(p => p.name === item.name && p.image_url === item.image_url) ? t(item.name) : item.name;
  const kinds: { value: Kind; label: string }[] = [{ value: 'article', label: language === 'zh' ? '文章' : t('文章类型') }, { value: 'image', label: t('图片') }, { value: 'video', label: t('视频') }];
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [form, setForm] = useState<Platform | null>(null);
  const [busy, setBusy] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useTransientMessage();
  const [error, setError] = useTransientMessage();
  const load = async () => {
    const items = await loadSocialPlatforms(desktop);
    setPlatforms(items);
  };
  useEffect(() => { const refresh = () => void load().catch(e => setError(t("无法读取平台：{0}", tError(e)))); refresh(); window.addEventListener('seabird-platforms-changed', refresh); return () => window.removeEventListener('seabird-platforms-changed', refresh); }, [desktop]);
  const updateForm = (next: Platform) => { setForm(next); if (formError) setFormError(''); };
  const findDetails = async () => {
    if (!form || lookingUp) return;
    if (!form.url.trim()) { setFormError(t("请先输入平台链接地址。")); return; }
    const normalized = normalizeUrl(form.url);
    if (!validUrl(normalized)) { setFormError(t("链接地址格式不正确，请使用 http 或 https 链接。")); return; }
    if (normalized !== form.url) setForm(current => current ? { ...current, url: normalized } : current);
    setLookingUp(true); setFormError(''); setError(''); setFeedback('');
    try {
      if (!onLookup) throw new Error(t("无法启动 Agent"));
      const result = await onLookup(normalized);
      setForm(current => current ? { ...current, url: normalized, name: result.name || current.name, image_url: result.image_url || current.image_url } : current);
      setFeedback(result.name && validUrl(result.image_url) ? t('请检查获取到的信息。') : t('部分信息未获取到，请补充后保存。'));
    } catch (e) { setFormError(t("获取失败：{0}。可重试或手动填写。", tError(e) || t("未知错误"))); }
    finally { setLookingUp(false); }
  };
  const save = async () => {
    if (!form || busy || lookingUp) return;
    const name = form.name.trim();
    if (!name) { setFormError(t("请输入平台名称。")); return; }
    if (platforms.some(item => item.id !== form.id && item.name.trim().toLowerCase() === name.toLowerCase())) {
      setFormError(t("已存在同名平台，请换一个名称。")); return;
    }
    const url = normalizeUrl(form.url);
    if (url && !validUrl(url)) { setFormError(t("链接地址格式不正确，请使用 http 或 https 链接。")); return; }
    const image_url = normalizeUrl(form.image_url);
    if (image_url && !validUrl(image_url)) { setFormError(t("Logo 地址格式不正确，请使用 http 或 https 链接。")); return; }
    if (!form.types.length) { setFormError(t("请至少选择一种适用类型。")); return; }
    const item = { ...form, name, image_url, url, style_guide: (form.style_guide || '').trim() };
    setBusy(true); setFormError(''); setError(''); setFeedback('');
    try {
      let warning: string | null = null;
      if (desktop) warning = (await invoke<{ backup_warning: string | null }>('social_platform_save', { item })).backup_warning;
      else { const id = item.id || Date.now(); localStorage.setItem(previewKey, JSON.stringify([...platforms.filter(p => p.id !== id), { ...item, id }])); }
      await load(); window.dispatchEvent(new Event('seabird-platforms-changed')); setForm(null); setFormError('');
      if (warning) setError(t("平台已保存，但备份失败：{0}", tError(warning))); else setFeedback(t('平台已保存。'));
    } catch (e) { setFormError(t("保存平台失败：{0}", tError(e) || t("未知错误"))); } finally { setBusy(false); }
  };
  const setEnabled = async (items: Platform[], enabled: boolean) => {
    if (busy || !items.length) return;
    const ids = items.map(item => item.id);
    setBusy(true); setError(''); setFeedback('');
    try {
      let warning: string | null = null;
      if (desktop) warning = await invoke<string | null>('social_platforms_set_enabled', { ids, enabled });
      else localStorage.setItem(previewKey, JSON.stringify(platforms.map(p => ids.includes(p.id) ? { ...p, enabled } : p)));
      await load(); window.dispatchEvent(new Event('seabird-platforms-changed'));
      if (warning) setError(t("选择已保存，但备份失败：{0}", tError(warning)));
    } catch (e) { setError(t("保存选择失败：{0}", tError(e))); } finally { setBusy(false); }
  };
  const remove = async (item: Platform) => {
    if (busy || !window.confirm(t("删除平台“{0}”？", displayName(item)))) return;
    setBusy(true); setFormError(''); setError(''); setFeedback('');
    try {
      let warning: string | null = null;
      if (desktop) warning = await invoke<string | null>('social_platform_delete', { id: item.id });
      else localStorage.setItem(previewKey, JSON.stringify(platforms.filter(p => p.id !== item.id)));
      await load(); window.dispatchEvent(new Event('seabird-platforms-changed')); if (form?.id === item.id) { setForm(null); setFormError(''); }
      if (warning) setError(t("平台已删除，但备份失败：{0}", tError(warning))); else setFeedback(t('平台已删除。'));
    } catch (e) { setFormError(t("删除平台失败：{0}", tError(e) || t("未知错误"))); } finally { setBusy(false); }
  };
  const articlePlatforms = platforms.filter(item => item.enabled !== false && item.types.includes('article'));
  const filledSet = new Set(filledPlatforms);
  const allEnabled = platforms.length > 0 && platforms.every(item => item.enabled !== false);
  return <section className={`social-platforms${mode === 'settings' ? ' social-platforms-settings' : ''}`} aria-label={t("风格平台")}>
    {mode === 'article' ? <><div className="content-aside-title"><Layers size={15}/><b>{t("风格平台")}</b><button type="button" className="social-manage" onClick={onSettings}><Settings2 size={13}/> {t("设置")}</button></div>
      {articlePlatforms.length ? <div className="social-options">{articlePlatforms.map(item => { const active = activePlatform === item.name; const filled = filledSet.has(item.name); const label = displayName(item); return <button type="button" className={`social-option${active ? ' is-active' : ''}${filled ? ' has-content' : ''}`} key={item.id} aria-label={label} aria-pressed={active} title={filled ? t("{0}（已有内容）", label) : label} onClick={() => onSelectPlatform?.(item.name)}><Icon platform={item}/>{filled && <span className="social-check" aria-hidden="true"><Check size={9} strokeWidth={3}/></span>}</button>; })}</div> : <p>{t("没有启用适用于文章的平台，请前往设置选择。")}</p>}
    </> : <>
      <div className="section-head"><div><h2>{t("风格平台")}</h2><p>{t("勾选文章写作时支持的风格平台。")}</p></div><button type="button" className="social-select-all" disabled={!platforms.length || busy || lookingUp || !!form} onClick={() => void setEnabled(platforms, !allEnabled)}>{allEnabled ? t("取消全选") : t("全选")}</button></div>
      <div className="social-admin-list">{platforms.map(item => <div className="social-admin-row" key={item.id}><label title={t("{0}（{1}）", displayName(item), kinds.filter(k => item.types.includes(k.value)).map(k => k.label).join(t("、")))}><input type="checkbox" aria-label={t("显示 {0}", displayName(item))} checked={item.enabled !== false} disabled={busy || lookingUp || !!form} onChange={e => void setEnabled([item], e.target.checked)}/><Icon platform={item}/><b>{displayName(item)}</b></label><button type="button" aria-label={t("编辑平台 {0}", displayName(item))} title={t("编辑")} disabled={busy || lookingUp} onClick={() => { setForm({ ...item, types: [...item.types] }); setFormError(''); setError(''); setFeedback(''); }}><Pencil size={13}/></button></div>)}</div>
      {!form && <button type="button" className="content-link social-add" onClick={() => { setForm(empty()); setFormError(''); setError(''); setFeedback(''); }}><Plus size={14}/> {t("添加平台")}</button>}
      {form && <form className="social-form" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="social-form-heading"><b>{form.id ? t("编辑平台") : t("添加平台")}</b><button type="button" aria-label={t("关闭")} disabled={lookingUp} onClick={() => { setForm(null); setFormError(''); }}><X size={14}/></button></div>
        <label>{t("名称")}<input value={form.name} maxLength={100} disabled={lookingUp} placeholder={t("例如：即刻、个人博客")} onChange={e => updateForm({ ...form, name: e.target.value })}/></label>
        <label>{t("链接地址（可选）")}<input type="url" placeholder="https://" value={form.url} disabled={lookingUp} onChange={e => updateForm({ ...form, url: e.target.value })}/></label>
        {!form.id && <div className="social-lookup-row"><button type="button" className="content-soft social-lookup" disabled={lookingUp} onClick={() => void findDetails()}>{lookingUp ? t("Agent 获取中…") : t("从链接获取名称和 Logo")}</button>{lookingUp && <button type="button" className="content-link social-add" onClick={onStopLookup}>{t("停止获取")}</button>}</div>}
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
