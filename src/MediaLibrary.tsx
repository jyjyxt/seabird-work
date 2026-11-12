import { useEffect, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { FileImage, Play, RefreshCw, Trash2 } from 'lucide-react';
import { useI18n } from './i18n';
import { MediaPreviewDialog } from './MediaDialogs';

type Reference = { kind: 'article' | 'material'; id: number; title: string; same_workspace: boolean };
type StoredMedia = { path: string; name: string; kind: 'image' | 'video'; size: number; references: Reference[] };
type Props = { root: string; desktop: boolean; blocked: boolean; busy: boolean; onOpen: (reference: Reference) => boolean };

const fileSize = (size: number) => size < 1024 ? `${size} B` : size < 1024 * 1024 ? `${(size / 1024).toFixed(1)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;

export default function MediaLibrary({ root, desktop, blocked, busy, onOpen }: Props) {
  const { t, tError } = useI18n();
  const [files, setFiles] = useState<StoredMedia[]>([]);
  const [filter, setFilter] = useState<'all' | 'unused'>('all');
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState('');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState<StoredMedia | null>(null);
  useEffect(() => {
    let active = true;
    setFiles([]); setError('');
    if (!desktop || !root) return;
    setLoading(true);
    invoke<StoredMedia[]>('content_media_list', { root }).then(items => { if (active) setFiles(items); }).catch(e => { if (active) setError(t('读取文件失败：{0}', tError(e))); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [root, desktop, reload, t, tError]);
  const unused = files.filter(file => !file.references.length);
  const visible = filter === 'unused' ? unused : files;
  const remove = async (file: StoredMedia) => {
    if (blocked || busy || deleting || file.references.length) return;
    if (!window.confirm(t('确定删除“{0}”？文件将从硬盘永久删除。', file.name))) return;
    setDeleting(file.path); setError('');
    try { await invoke('content_media_delete', { root, path: file.path }); setFiles(items => items.filter(item => item.path !== file.path)); }
    catch (e) { setError(t('删除文件失败：{0}', tError(e))); }
    finally { setDeleting(''); }
  };
  return <>
    <div className="content-page-heading"><div><span className="content-kicker">MEDIA</span><h1>{t('本地媒体')}</h1><p>{t('查看素材目录中的图片、视频及其关联，清理不再使用的文件。')}</p></div><button className="content-soft" disabled={loading || !!deleting} onClick={() => setReload(value => value + 1)}><RefreshCw size={14}/>{t('刷新')}</button></div>
    {!desktop ? <div className="content-empty">{t('请在桌面应用中管理本地文件。')}</div> : <>
      <div className="media-library-toolbar"><div role="group" aria-label={t('筛选文件')}><button type="button" className={filter === 'all' ? 'active' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('全部')} <span>{files.length}</span></button><button type="button" className={filter === 'unused' ? 'active' : ''} aria-pressed={filter === 'unused'} onClick={() => setFilter('unused')}>{t('未关联')} <span>{unused.length}</span></button></div><span>{t('未关联文件占用 {0}', fileSize(unused.reduce((sum, file) => sum + file.size, 0)))}</span></div>
      {(blocked || busy) && <p className="media-library-notice">{blocked ? t('有未保存的文章或素材，请先保存后再删除文件。') : t('Agent 正在工作，请结束后再删除文件。')}</p>}
      {error && <div className="content-feedback is-error" role="alert">{error}</div>}
      {loading ? <div className="content-empty">{t('正在读取文件…')}</div> : visible.length ? <div className="media-library-list">{visible.map(file => <div className="media-library-row" key={file.path}>
        <button type="button" className="media-library-preview" aria-label={t('查看 {0}', file.name)} onClick={() => setPreview(file)}>{file.kind === 'image' ? <img src={convertFileSrc(file.path)} alt="" loading="lazy"/> : <><video src={convertFileSrc(file.path)} muted preload="metadata"/><Play size={16} fill="currentColor"/></>}</button>
        <div className="media-library-info"><b title={file.name}>{file.name}</b><small>{file.kind === 'image' ? t('图片') : t('视频')} · {fileSize(file.size)}</small><div className="media-library-references">{file.references.length ? file.references.map(ref => ref.same_workspace ? <button type="button" key={`${ref.kind}-${ref.id}`} onClick={() => onOpen(ref)} title={ref.title}>{ref.kind === 'article' ? t('文章') : t('素材')} · {ref.title}</button> : <span key={`${ref.kind}-${ref.id}`} title={ref.title}>{t('其他工作目录')} · {ref.title}</span>) : <span>{t('未关联')}</span>}</div></div>
        <button type="button" className="media-library-delete" title={file.references.length ? t('请先移除文件关联') : t('删除文件')} aria-label={t('删除文件 {0}', file.name)} disabled={!!file.references.length || blocked || busy || !!deleting} onClick={() => void remove(file)}><Trash2 size={16}/></button>
      </div>)}</div> : <div className="content-empty"><FileImage size={24}/><strong>{filter === 'unused' ? t('没有未关联的文件') : t('还没有本地图片或视频')}</strong></div>}
    </>}
    {preview && <MediaPreviewDialog media={preview} onClose={() => setPreview(null)}/>}
  </>;
}
