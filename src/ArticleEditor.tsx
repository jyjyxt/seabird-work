import { useI18n } from './i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { Heading2, Heading3, ImagePlus, Sparkles, Video } from 'lucide-react';
import { articleCopyHtml, articleMarkdown, articleMediaLink, mediaFileUrl, styledArticleHtml } from './articleFormat';
import { resolveArticleStyle, type ArticleStyleId, type CustomArticleStyleRecord } from './articleStyles';
import { copyFormattedArticle } from './articleClipboard';
import { useTransientMessage } from './useTransientMessage';
import { clipboardImage, imageBase64 } from './pastedCover';
import FindReplace from './FindReplace';
import ArticleStyleDialog from './ArticleStyleDialog';

type MediaFile = { path: string; name: string; kind: 'image' | 'video' };
type Props = { root: string; busy: boolean; articleId: number; title: string; body: string; styleId: ArticleStyleId; customStyles: CustomArticleStyleRecord[]; preview: boolean; onTitle: (value: string) => void; onBody: (value: string) => void; onStyle: (value: ArticleStyleId) => void; onManageStyles: () => void; onBusy: (busy: boolean) => void; onMessage: (value: string) => void; onError: (value: string) => void; onOpenLink: (url: string) => void; isCurrent: () => boolean; onEditSelection: (selection: { start: number; end: number; text: string }, body: string) => void };

export default function ArticleEditor({ root, busy, articleId, title, body, styleId, customStyles, preview, onTitle, onBody, onStyle, onManageStyles, onBusy, onMessage, onError, onOpenLink, isCurrent, onEditSelection }: Props) {
  const { t, tError } = useI18n();
  const input = useRef<HTMLTextAreaElement>(null);
  const pastingImage = useRef(false);
  const currentBody = useRef(body);
  currentBody.current = body;
  const [hasSelection, setHasSelection] = useState(false);
  const [styleDialogOpen, setStyleDialogOpen] = useState(false);
  const [mediaPicker, setMediaPicker] = useState<{ kind: 'image' | 'video'; range: { start: number; end: number }; body: string } | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaError, setMediaError] = useTransientMessage();
  const activeStyle = resolveArticleStyle(styleId, customStyles);
  useEffect(() => { if (preview) { setHasSelection(false); setMediaPicker(null); setMediaError(''); } }, [preview]);
  const selection = () => ({ start: input.current?.selectionStart ?? currentBody.current.length, end: input.current?.selectionEnd ?? currentBody.current.length });
  const insert = (text: string, range = selection(), block = false) => {
    const value = currentBody.current;
    const before = value.slice(0, range.start), after = value.slice(range.end);
    const prefix = block && before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const suffix = block && after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : '';
    const updated = before + prefix + text + suffix + after;
    currentBody.current = updated;
    onBody(updated);
    requestAnimationFrame(() => { if (input.current) { input.current.focus(); const pos = before.length + prefix.length + text.length; input.current.setSelectionRange(pos, pos); } });
  };
  const heading = (level: number) => {
    const range = selection(), value = currentBody.current;
    const start = range.start === 0 ? 0 : value.lastIndexOf('\n', range.start - 1) + 1;
    const lineEnd = value.indexOf('\n', range.start);
    const end = lineEnd === -1 ? value.length : lineEnd;
    const line = value.slice(start, end).replace(/^#{1,6}\s+/, '');
    insert(`${'#'.repeat(level)} ${line}`, { start, end });
  };
  const openMediaPicker = (kind: 'image' | 'video') => {
    setMediaPicker({ kind, range: selection(), body: currentBody.current });
    setMediaUrl(''); setMediaError('');
  };
  const insertMediaUrl = () => {
    if (!mediaPicker) return;
    const markdown = articleMediaLink(mediaPicker.kind, mediaUrl);
    if (!markdown) { setMediaError(t("请输入有效的 HTTP 或 HTTPS 链接。")); return; }
    if (currentBody.current !== mediaPicker.body) { setMediaError(t("文章内容已改变，请重新选择插入位置。")); return; }
    insert(markdown, mediaPicker.range, true); setMediaPicker(null); setMediaError('');
  };
  const importFile = async () => {
    if (!mediaPicker) return;
    const { kind, range, body: originalBody } = mediaPicker;
    onBusy(true);
    try {
      const path = await open({ multiple: false, filters: [{ name: kind === 'image' ? t("图片") : t("视频"), extensions: kind === 'image' ? ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'] : ['mp4', 'mov', 'm4v', 'webm'] }] });
      if (typeof path !== 'string' || !isCurrent()) return;
      const media = await invoke<MediaFile>('content_import_media', { root, path, context: { kind: 'article', id: articleId, title } });
      if (!isCurrent()) { onError(t("文件已导入，但文章已切换，请重新插入。")); return; }
      if (currentBody.current !== originalBody) { setMediaError(t("文章内容已改变，请重新选择插入位置。")); return; }
      const url = mediaFileUrl(media.path);
      const label = media.name.replace(/[\r\n]+/g, ' ').replace(/[\[\]\\]/g, '\\$&');
      insert(media.kind === 'image' ? `![${label}](<${url}>)` : `<video controls src="${url}"></video>`, range, true);
      setMediaPicker(null); setMediaError('');
      onMessage(t("文件已添加，请保存文章"));
    } catch (error) { onError(t("添加文件失败：{0}", tError(error))); }
    finally { onBusy(false); }
  };
  const pasteImage = async (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const file = clipboardImage(event.clipboardData);
    if (!file) return;
    event.preventDefault();
    if (busy || pastingImage.current) { onError(t("正在处理，请稍后再粘贴图片。")); return; }
    if (file.size > 45 * 1024 * 1024) { onError(t("图片超过 45 MB，请选择较小的图片。")); return; }
    const range = { start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd };
    const originalBody = currentBody.current;
    pastingImage.current = true; onBusy(true);
    try {
      const encoded = await imageBase64(file);
      if (!isCurrent()) return;
      if (currentBody.current !== originalBody) { onError(t("文章内容已改变，请重新选择插入位置。")); return; }
      const media = await invoke<MediaFile>('content_import_pasted_article_image', { root, encoded, context: { kind: 'article', id: articleId, title } });
      if (!isCurrent()) { onError(t("文件已导入，但文章已切换，请重新插入。")); return; }
      if (currentBody.current !== originalBody) { onError(t("图片已保存，但文章内容已改变，请重新粘贴。")); return; }
      const label = media.name.replace(/[\r\n]+/g, ' ').replace(/[\[\]\\]/g, '\\$&');
      insert(`![${label}](<${mediaFileUrl(media.path)}>)`, range, true);
      onMessage(t("图片已添加，请保存文章"));
    } catch (error) { onError(t("粘贴图片失败：{0}", tError(error))); }
    finally { pastingImage.current = false; onBusy(false); }
  };
  const copy = async (format: 'formatted' | 'markdown' | 'html') => {
    try {
      const isSemanticBody = activeStyle.copyMode === 'semantic-body';
      const html = format === 'markdown' ? '' : articleCopyHtml(title, body, styleId, customStyles);
      if (format === 'formatted') {
        await copyFormattedArticle(html, (value, plainText) => invoke<boolean>('content_copy_html', { html: value, plainText }));
      } else {
        await navigator.clipboard.writeText(format === 'markdown' ? articleMarkdown(title, body) : html);
      }
      const localFileNote = /file:\/\//i.test(body) ? t('；本地文件需另行上传') : '';
      if (format === 'formatted' && isSemanticBody) {
        onMessage(t('已复制正文（{0}格式）{1}', activeStyle.custom ? activeStyle.name : t(activeStyle.name), localFileNote));
      } else {
        const label = format === 'formatted' ? t('文章') : format === 'markdown' ? 'Markdown' : 'HTML';
        onMessage(t("已复制 {0}{1}", label, localFileNote));
      }
    } catch { onError(t("复制失败，请检查剪贴板权限。")); }
  };
  const previewFile = useCallback((url: string) => {
    const path = decodeURIComponent(new URL(url).pathname).replace(/^\/(\w:)/, '$1');
    return convertFileSrc(path);
  }, []);
  const previewHtml = useMemo(() => {
    if (!preview) return '';
    return styledArticleHtml(title || t('未命名文章'), body, styleId, previewFile, customStyles);
  }, [preview, title, body, styleId, previewFile, customStyles, t]);
  const styleTrigger = (
    <button type="button" className="article-style-trigger" onClick={() => setStyleDialogOpen(true)} title={t("查看全部排版风格")}>
      <span className="article-style-swatch" style={{ backgroundColor: activeStyle.swatch.background, borderColor: activeStyle.swatch.accent }} aria-hidden="true">
        <span style={{ backgroundColor: activeStyle.swatch.accent }}/>
      </span>
      <span>{t("排版风格")}：{activeStyle.custom ? activeStyle.name : t(activeStyle.name)}</span>
    </button>
  );
  return <>
    {!preview && <input className="content-title-input" aria-label={t("文章标题")} placeholder={t("文章标题")} value={title} onChange={e => onTitle(e.target.value)}/>}
    <div className="article-editor-toolbar" role="toolbar" aria-label={t("文章编辑工具")}>
      {preview ? styleTrigger : <><button type="button" onMouseDown={e => e.preventDefault()} onClick={() => heading(2)} title={t("二级标题")}><Heading2 size={16}/> {t("标题")}</button>
      <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => heading(3)} title={t("三级标题")}><Heading3 size={16}/> {t("小标题")}</button>
      <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => openMediaPicker('image')}><ImagePlus size={16}/> {t("图片")}</button>
      <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => openMediaPicker('video')}><Video size={16}/> {t("视频")}</button>
      <button type="button" onMouseDown={e => e.preventDefault()} disabled={!hasSelection} onClick={() => { const range = selection(); const text = currentBody.current.slice(range.start, range.end); if (text) onEditSelection({ ...range, text }, currentBody.current); }}><Sparkles size={16}/> {t("修改选中内容")}</button></>}
      <span className="article-editor-spacer"/>
      {!preview && styleTrigger}
      <button type="button" onClick={() => void copy('formatted')}>{activeStyle.copyMode === 'semantic-body' ? t("复制正文") : t("复制文章")}</button>
      <button type="button" onClick={() => void copy('markdown')}>{t("复制 Markdown")}</button>
      <button type="button" onClick={() => void copy('html')}>{t("复制 HTML")}</button>
    </div>
    {!preview && <FindReplace value={body} onChange={onBody} target={input} scope={t('文章正文')}/>}
    {!preview && mediaPicker && <form className="article-media-picker" onSubmit={event => { event.preventDefault(); insertMediaUrl(); }} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setMediaPicker(null); input.current?.focus(); } }}>
      <div className="article-media-picker-heading"><b>{mediaPicker.kind === 'image' ? t("插入图片") : t("插入视频")}</b><button type="button" className="content-link" onClick={() => { setMediaPicker(null); input.current?.focus(); }}>{t("取消")}</button></div>
      <div className="article-media-picker-controls"><input autoFocus type="url" aria-label={mediaPicker.kind === 'image' ? t("图片链接") : t("视频链接")} placeholder="https://" value={mediaUrl} onChange={event => { setMediaUrl(event.target.value); setMediaError(''); }}/><button type="submit" className="content-primary">{t("插入链接")}</button><button type="button" className="content-soft" onClick={() => void importFile()}>{t("选择本地文件")}</button></div>
      {mediaPicker.kind === 'video' && <p>{t("请输入视频文件直链，例如 MP4 链接。")}</p>}{mediaError && <p className="article-media-picker-error" role="alert">{mediaError}</p>}
    </form>}
    {preview ? <div className="article-preview article-preview-styled" onClick={e => { const link = (e.target as HTMLElement).closest('a'); if (!link) return; e.preventDefault(); const href = link.getAttribute('href') || ''; if (/^https?:\/\//i.test(href)) onOpenLink(href); }} dangerouslySetInnerHTML={{ __html: previewHtml }}/> : <textarea ref={input} className="content-body-input" aria-label={t("文章正文")} placeholder={t("写下你的想法……")} value={body} onPaste={event => void pasteImage(event)} onSelect={e => setHasSelection(e.currentTarget.selectionStart !== e.currentTarget.selectionEnd)} onChange={e => onBody(e.target.value)}/>}
    {styleDialogOpen && <ArticleStyleDialog currentStyle={styleId} customStyles={customStyles} title={title} body={body} previewFile={previewFile} onApply={next => { onStyle(next); setStyleDialogOpen(false); }} onManage={() => { setStyleDialogOpen(false); onManageStyles(); }} onClose={() => setStyleDialogOpen(false)}/>}
  </>;
}
