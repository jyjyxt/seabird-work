import { useEffect, useRef, useState, type ReactNode } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { FileImage, X } from 'lucide-react';
import { useI18n } from './i18n';

export type LocalMedia = { path: string; name: string; kind: 'image' | 'video' };

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t } = useI18n();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);
  return <dialog ref={dialog} className="media-dialog" aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}><div className="media-dialog-header"><strong>{title}</strong><button type="button" aria-label={t('关闭')} onClick={onClose}><X size={18}/></button></div>{children}</dialog>;
}

export function MediaPreviewDialog({ media, onClose }: { media: LocalMedia; onClose: () => void }) {
  return <Dialog title={media.name} onClose={onClose}><div className="media-dialog-preview">{media.kind === 'image' ? <img src={convertFileSrc(media.path)} alt={media.name}/> : <video src={convertFileSrc(media.path)} controls autoPlay/>}</div></Dialog>;
}

export function MediaPickerDialog({ root, onSelect, onClose }: { root: string; onSelect: (media: LocalMedia) => void; onClose: () => void }) {
  const { t, tError } = useI18n();
  const [images, setImages] = useState<LocalMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    invoke<LocalMedia[]>('content_media_list', { root }).then(files => { if (active) setImages(files.filter(file => file.kind === 'image')); }).catch(e => { if (active) setError(t('读取文件失败：{0}', tError(e))); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [root, t, tError]);
  return <Dialog title={t('从本地媒体选择')} onClose={onClose}>{loading ? <div className="media-picker-empty">{t('正在读取文件…')}</div> : error ? <div className="media-picker-empty" role="alert">{error}</div> : images.length ? <div className="media-picker-grid">{images.map(image => <button type="button" key={image.path} onClick={() => onSelect(image)} title={image.name}><img src={convertFileSrc(image.path)} alt="" loading="lazy"/><span>{image.name}</span></button>)}</div> : <div className="media-picker-empty"><FileImage size={24}/>{t('还没有本地图片')}</div>}</Dialog>;
}
