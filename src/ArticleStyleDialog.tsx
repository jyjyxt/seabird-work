import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { styledArticleHtml } from './articleFormat';
import { allArticleStyles, resolveArticleStyle, type ArticleStyleId, type ArticleStylePreset, type CustomArticleStyleRecord } from './articleStyles';
import { useI18n } from './i18n';

const SAMPLE_TITLE = '好内容，值得清晰耐看的排版';
const SAMPLE_BODY = [
  '选好排版风格后，预览效果与复制到微信公众号的样式保持一致。',
  '',
  '## 章节小标题',
  '',
  '正文支持 **加粗强调**、*斜体*、`行内代码` 以及 [超链接](https://example.com)，段落间距与行高针对手机端阅读调整。',
  '',
  '> 好的排版减少阅读阻力，让观点和细节更自然地呈现出来。',
  '',
  '- 列表项保持清晰的缩进和行距',
  '- 代码块、表格与分割线都会内联保留样式',
].join('\n');

const SAMPLE_TITLE_EN = 'Clear typography makes good writing easier to read';
const SAMPLE_BODY_EN = [
  'Once you pick a style, the preview and the HTML copied to WeChat keep the same formatting.',
  '',
  '## Section heading',
  '',
  'Body text supports **bold**, *italic*, `inline code`, and [links](https://example.com) with comfortable line height and spacing.',
  '',
  '> Good layout removes visual friction so the argument stands out naturally.',
  '',
  '- Lists preserve spacing and hierarchy',
  '- Code blocks, tables, and dividers keep inline styles when pasted',
].join('\n');

type Props = {
  currentStyle: ArticleStyleId;
  customStyles: CustomArticleStyleRecord[];
  title: string;
  body: string;
  previewFile?: (url: string) => string;
  onApply: (styleId: ArticleStyleId) => void;
  onManage?: () => void;
  onClose: () => void;
};

function StyleSpecimen({ style }: { style: ArticleStylePreset }) {
  const { tokens: s } = style;
  const h2Style = s.h2Style === 'pill'
    ? { backgroundColor: s.accentColor, color: s.h2PillTextColor || '#ffffff', borderLeft: 'none', padding: '1px 5px', borderRadius: '3px', width: 'fit-content' as const }
    : s.h2Style === 'bottom-line'
      ? { color: s.h2Color, borderLeft: 'none', paddingLeft: 0, borderBottom: `1px solid ${s.accentColor}`, paddingBottom: '2px' }
      : s.h2Style === 'plain'
        ? { color: s.h2Color, borderLeft: 'none', paddingLeft: 0 }
        : { color: s.h2Color, borderColor: s.accentColor };
  return (
    <div className="style-card-specimen" style={{ backgroundColor: s.backgroundColor, borderColor: s.dividerColor }} aria-hidden="true">
      <div className="style-specimen-title" style={{ color: s.titleColor, fontFamily: s.titleFont }}>Aa 标题</div>
      <div className="style-specimen-h2" style={h2Style}>小节标题</div>
      <div className="style-specimen-lines">
        <span style={{ backgroundColor: s.bodyColor }}/>
        <span style={{ backgroundColor: s.bodyColor, width: '78%' }}/>
      </div>
      <div className="style-specimen-quote" style={{ backgroundColor: s.blockquoteBg, borderLeftColor: s.blockquoteBorderColor }}>
        <span style={{ backgroundColor: s.blockquoteColor }}/>
      </div>
    </div>
  );
}

export default function ArticleStyleDialog({ currentStyle, customStyles, title, body, previewFile, onApply, onManage, onClose }: Props) {
  const { t, language } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const styles = useMemo(() => allArticleStyles(customStyles), [customStyles]);
  const [selected, setSelected] = useState<ArticleStyleId>(currentStyle);
  const activeStyle = resolveArticleStyle(selected, customStyles);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  const previewHtml = useMemo(() => {
    const hasContent = !!(title.trim() || body.trim());
    const previewTitle = hasContent ? (title.trim() || t('未命名文章')) : (language === 'en' ? SAMPLE_TITLE_EN : SAMPLE_TITLE);
    const previewBody = body.trim() ? body : (language === 'en' ? SAMPLE_BODY_EN : SAMPLE_BODY);
    return styledArticleHtml(previewTitle, previewBody, selected, previewFile, customStyles);
  }, [title, body, selected, previewFile, customStyles, language, t]);

  return (
    <dialog
      ref={dialog}
      className="media-dialog style-dialog"
      aria-label={t('排版风格')}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="media-dialog-header">
        <div className="style-dialog-title">
          <strong>{t('排版风格')}</strong>
          <span>{t('共 {0} 种风格', styles.length)}</span>
        </div>
        <button type="button" aria-label={t('关闭')} onClick={onClose}><X size={18}/></button>
      </div>
      <div className="style-dialog-body">
        <div className="style-dialog-grid" role="radiogroup" aria-label={t('选择排版风格')}>
          {styles.map(style => {
            const isSelected = selected === style.id;
            const isCurrent = currentStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`style-dialog-card${isSelected ? ' is-selected' : ''}`}
                onClick={() => setSelected(style.id)}
                onDoubleClick={() => onApply(style.id)}
              >
                <StyleSpecimen style={style}/>
                <div className="style-card-meta">
                  <div className="style-card-name">
                    <b>{style.custom ? style.name : t(style.name)}</b>
                    {style.custom && <span className="style-card-badge">{t('自定义')}</span>}
                    {isCurrent && <span className="style-card-current">{t('当前')}</span>}
                    {isSelected && <Check size={14} className="style-card-check"/>}
                  </div>
                  <small>{style.custom ? (style.description || t('自定义文章排版风格')) : t(style.description)}</small>
                </div>
              </button>
            );
          })}
        </div>
        <div className="style-dialog-preview">
          <div className="style-dialog-preview-head">
            <b>{activeStyle.custom ? activeStyle.name : t(activeStyle.name)}</b>
            <span>{activeStyle.custom ? (activeStyle.description || t('自定义文章排版风格')) : t(activeStyle.description)}</span>
          </div>
          <div
            className="style-dialog-preview-canvas article-preview-styled"
            onClick={event => { if ((event.target as HTMLElement).closest('a')) event.preventDefault(); }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </div>
      </div>
      <div className="style-dialog-footer">
        <div className="style-dialog-footer-left">
          <span>{activeStyle.copyMode === 'semantic-body' ? t('仅复制正文为干净富文本，适合粘贴到 X 文章') : t('复制文章到公众号时会保留此风格')}</span>
          {onManage && <button type="button" className="content-link" onClick={onManage}>{t('管理或新建风格')}</button>}
        </div>
        <div className="style-dialog-actions">
          <button type="button" className="content-soft" onClick={onClose}>{t('取消')}</button>
          <button type="button" className="content-primary" onClick={() => onApply(selected)}>{t('使用这个风格')}</button>
        </div>
      </div>
    </dialog>
  );
}
