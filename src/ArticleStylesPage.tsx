import { useCallback, useMemo, useRef, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { ArrowLeft, Check, Copy, Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { styledArticleHtml } from './articleFormat';
import {
  allArticleStyles,
  ARTICLE_STYLES,
  buildCustomStylePreset,
  DEFAULT_CUSTOM_STYLE_CONFIG,
  extractStyleConfig,
  loadSavedArticleStyle,
  parseImportedStyleJson,
  resolveArticleStyle,
  saveArticleStyle,
  serializeStyleForExport,
  type ArticleCodeTheme,
  type ArticleFontKind,
  type ArticleH2Style,
  type ArticleStyleId,
  type ArticleStylePreset,
  type CustomArticleStyleRecord,
  type CustomStyleConfig,
} from './articleStyles';
import { deleteCustomArticleStyle, saveCustomArticleStyle } from './articleStyleStore';
import { useI18n } from './i18n';
import type { Article } from './articleAutoSave';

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
  '### 细节示例',
  '',
  '- 列表项保持清晰的缩进和行距',
  '- 代码块、表格与分割线都会内联保留样式',
  '',
  '```ts',
  'const style = "inline-wechat";',
  '```',
  '',
  '| 项目 | 说明 |',
  '| :--- | :--- |',
  '| 内联样式 | 粘贴到公众号保留配色与排版 |',
  '| 自定义风格 | 支持可视化调整并重复使用 |',
].join('\n');

const SAMPLE_TITLE_EN = 'Clear typography makes good writing easier to read';
const SAMPLE_BODY_EN = [
  'Once you pick a style, the preview and the HTML copied to WeChat keep the same formatting.',
  '',
  '## Section heading',
  '',
  'Body text supports **bold**, *italic*, `inline code`, and [links](https://example.com) with comfortable spacing.',
  '',
  '> Good layout removes visual friction so the argument stands out naturally.',
  '',
  '### Details',
  '',
  '- Lists preserve spacing and hierarchy',
  '- Code blocks, tables, and dividers keep inline styles when pasted',
  '',
  '```ts',
  'const style = "inline-wechat";',
  '```',
  '',
  '| Feature | Behavior |',
  '| :--- | :--- |',
  '| Inline styles | Preserved when pasted into WeChat |',
  '| Custom styles | Reusable across all articles |',
].join('\n');

const COLOR_PRESETS: { name: string; patch: Partial<CustomStyleConfig> }[] = [
  { name: '清爽蓝白', patch: { backgroundColor: '#ffffff', accentColor: '#4f6fb8', titleColor: '#243554', bodyColor: '#3f4f66', blockquoteBg: '#f4f7fc', blockquoteBorderColor: '#4f6fb8', codeTheme: 'light' } },
  { name: '暖纸陶橙', patch: { backgroundColor: '#faf9f7', accentColor: '#c15f3c', titleColor: '#c15f3c', bodyColor: '#2b2b2b', blockquoteBg: '#f5ece7', blockquoteBorderColor: '#c15f3c', codeTheme: 'dark' } },
  { name: '复古纸书', patch: { backgroundColor: '#f4f1ea', accentColor: '#8b6914', titleColor: '#2c2416', bodyColor: '#3d3426', blockquoteBg: '#ebe6da', blockquoteBorderColor: '#c9b896', codeTheme: 'light' } },
  { name: '森绿清爽', patch: { backgroundColor: '#ffffff', accentColor: '#00875a', titleColor: '#172b24', bodyColor: '#33443d', blockquoteBg: '#f2faf6', blockquoteBorderColor: '#00875a', codeTheme: 'dark' } },
  { name: '深灰夜读', patch: { backgroundColor: '#1d1d1f', accentColor: '#0a84ff', titleColor: '#ffffff', bodyColor: '#e5e5e7', blockquoteBg: '#2a2a2d', blockquoteBorderColor: '#525257', codeTheme: 'dark' } },
];

type DraftStyle = {
  id: string;
  name: string;
  description: string;
  config: CustomStyleConfig;
};

type Props = {
  desktop: boolean;
  customStyles: CustomArticleStyleRecord[];
  articles: Article[];
  activeArticle?: { id: number; title: string; body: string; style?: string } | null;
  onBack: () => void;
  onApplyToArticle?: (styleId: ArticleStyleId) => void;
  onMessage: (message: string) => void;
  onError: (error: string) => void;
};

function StyleCardSpecimen({ style }: { style: ArticleStylePreset }) {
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

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="style-color-field">
      <span>{label}</span>
      <div>
        <input type="color" value={value} onChange={event => onChange(event.target.value)}/>
        <input
          type="text"
          value={value}
          maxLength={7}
          spellCheck={false}
          onChange={event => {
            const next = event.target.value.trim();
            if (/^#[0-9a-fA-F]{6}$/.test(next)) onChange(next.toLowerCase());
          }}
        />
      </div>
    </label>
  );
}

export default function ArticleStylesPage({
  desktop,
  customStyles,
  articles,
  activeArticle,
  onBack,
  onApplyToArticle,
  onMessage,
  onError,
}: Props) {
  const { t, tError, language } = useI18n();
  const styles = useMemo(() => allArticleStyles(customStyles), [customStyles]);
  const customPresets = useMemo(() => styles.filter(style => style.custom), [styles]);
  const [defaultStyleId, setDefaultStyleId] = useState<ArticleStyleId>(() => loadSavedArticleStyle(customStyles));
  const [selectedId, setSelectedId] = useState<ArticleStyleId>(() =>
    resolveArticleStyle(activeArticle?.style || loadSavedArticleStyle(customStyles), customStyles).id,
  );
  const [previewSource, setPreviewSource] = useState<string>(() =>
    activeArticle && (activeArticle.title.trim() || activeArticle.body.trim()) ? 'active' : 'sample',
  );
  const [draft, setDraft] = useState<DraftStyle | null>(null);
  const [saving, setSaving] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);

  const selectedPreset = useMemo(() => resolveArticleStyle(selectedId, customStyles), [selectedId, customStyles]);
  const previewPreset = useMemo(() => {
    if (!draft) return selectedPreset;
    return buildCustomStylePreset({
      id: draft.id || 'custom-preview',
      name: draft.name.trim() || t('未命名风格'),
      description: draft.description.trim(),
      config: draft.config,
      updated_at: 0,
    });
  }, [draft, selectedPreset, t]);

  const previewFile = useCallback((url: string) => {
    if (!desktop) return url;
    const path = decodeURIComponent(new URL(url).pathname).replace(/^\/(\w:)/, '$1');
    return convertFileSrc(path);
  }, [desktop]);

  const previewContent = useMemo(() => {
    if (previewSource === 'active' && activeArticle) {
      return {
        title: activeArticle.title.trim() || t('未命名文章'),
        body: activeArticle.body.trim() ? activeArticle.body : (language === 'en' ? SAMPLE_BODY_EN : SAMPLE_BODY),
      };
    }
    if (previewSource.startsWith('article:')) {
      const id = Number(previewSource.slice('article:'.length));
      const found = articles.find(item => item.id === id);
      if (found) {
        return {
          title: found.title.trim() || t('未命名文章'),
          body: found.body.trim() ? found.body : (language === 'en' ? SAMPLE_BODY_EN : SAMPLE_BODY),
        };
      }
    }
    return {
      title: language === 'en' ? SAMPLE_TITLE_EN : SAMPLE_TITLE,
      body: language === 'en' ? SAMPLE_BODY_EN : SAMPLE_BODY,
    };
  }, [previewSource, activeArticle, articles, language, t]);

  const previewHtml = useMemo(
    () => styledArticleHtml(previewContent.title, previewContent.body, previewPreset, previewFile),
    [previewContent, previewPreset, previewFile],
  );

  const startNewStyle = () => {
    setDraft({
      id: '',
      name: '',
      description: '',
      config: { ...DEFAULT_CUSTOM_STYLE_CONFIG },
    });
  };

  const duplicateStyle = (source: ArticleStylePreset) => {
    const baseName = source.custom ? source.name : t(source.name);
    setDraft({
      id: '',
      name: t('{0} 副本', baseName).slice(0, 40),
      description: source.custom ? source.description : t(source.description),
      config: extractStyleConfig(source),
    });
  };

  const editStyle = (source: ArticleStylePreset) => {
    if (!source.custom) return;
    setDraft({
      id: source.id,
      name: source.name,
      description: source.description,
      config: extractStyleConfig(source),
    });
  };

  const patchConfig = (patch: Partial<CustomStyleConfig>) => {
    setDraft(current => current ? { ...current, config: { ...current.config, ...patch } } : current);
  };

  const handleSaveDraft = async () => {
    if (!draft || saving) return;
    if (!draft.name.trim()) {
      onError(t('请输入风格名称'));
      return;
    }
    setSaving(true);
    try {
      const result = await saveCustomArticleStyle(desktop, draft);
      setSelectedId(result.style.id);
      setDraft(null);
      if (result.backup_warning) onError(t('风格已保存，但备份失败：{0}', tError(result.backup_warning)));
      else onMessage(t('风格已保存'));
    } catch (error) {
      onError(t('保存风格失败：{0}', tError(error)));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStyle = async (preset: ArticleStylePreset) => {
    if (!preset.custom || saving) return;
    if (!window.confirm(t('删除风格“{0}”？已使用此风格的文章会回退为默认风格。', preset.name))) return;
    setSaving(true);
    try {
      const warning = await deleteCustomArticleStyle(desktop, preset.id);
      if (defaultStyleId === preset.id) {
        saveArticleStyle('default');
        setDefaultStyleId('default');
      }
      if (selectedId === preset.id) setSelectedId('default');
      if (warning) onError(t('风格已删除，但备份更新失败：{0}', tError(warning)));
      else onMessage(t('风格已删除'));
    } catch (error) {
      onError(t('删除风格失败：{0}', tError(error)));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = (styleId: ArticleStyleId) => {
    saveArticleStyle(styleId);
    setDefaultStyleId(styleId);
    onMessage(t('已设为新建文章默认风格'));
  };

  const handleExport = (preset: ArticleStylePreset) => {
    const json = serializeStyleForExport(preset);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(preset.custom ? preset.name : t(preset.name)).replace(/[\\/:*?"<>|]/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onMessage(t('风格 JSON 已导出'));
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedStyleJson(text);
      if (!imported) {
        onError(t('无法识别风格文件，请选择 Seabird 导出的 JSON 文件。'));
        return;
      }
      setDraft({ id: '', name: imported.name, description: imported.description, config: imported.config });
      onMessage(t('已载入风格配置，确认后保存即可'));
    } catch {
      onError(t('读取风格文件失败，请重试。'));
    }
  };

  const renderCard = (style: ArticleStylePreset) => {
    const active = selectedPreset.id === style.id;
    const isDefault = defaultStyleId === style.id;
    const displayName = style.custom ? style.name : t(style.name);
    const displayDesc = style.custom ? style.description : t(style.description);
    return (
      <button
        key={style.id}
        type="button"
        className={`style-dialog-card${active ? ' is-selected' : ''}`}
        aria-pressed={active}
        onClick={() => setSelectedId(style.id)}
      >
        <StyleCardSpecimen style={style}/>
        <div className="style-card-meta">
          <div className="style-card-name">
            <b>{displayName}</b>
            {style.custom && <span className="style-card-badge">{t('自定义')}</span>}
            {isDefault && <span className="style-card-current">{t('默认')}</span>}
            {active && <Check size={14} className="style-card-check"/>}
          </div>
          <small>{displayDesc || t('自定义文章排版风格')}</small>
        </div>
      </button>
    );
  };

  const previewToolbar = (
    <div className="styles-preview-source">
      <label>
        <span>{t('预览文章')}</span>
        <select value={previewSource} onChange={event => setPreviewSource(event.target.value)}>
          <option value="sample">{t('示例文章')}</option>
          {activeArticle && <option value="active">{t('当前文章：{0}', activeArticle.title.trim() || t('未命名文章'))}</option>}
          {articles.filter(item => item.id !== activeArticle?.id).map(item => (
            <option key={item.id} value={`article:${item.id}`}>{item.title.trim() || t('未命名文章')}</option>
          ))}
        </select>
      </label>
    </div>
  );

  if (draft) {
    return (
      <>
        <div className="content-editor-heading">
          <button type="button" className="content-back" onClick={() => setDraft(null)}>
            <ArrowLeft size={16}/> {t('返回风格列表')}
          </button>
          <div>
            <button type="button" className="content-soft" disabled={saving} onClick={() => setDraft(null)}>{t('取消')}</button>
            <button type="button" className="content-primary" disabled={saving || !draft.name.trim()} onClick={() => void handleSaveDraft()}>
              {saving ? t('保存中…') : t('保存风格')}
            </button>
          </div>
        </div>
        <div className="styles-page-layout is-editing">
          <div className="styles-editor-panel">
            <h2>{draft.id ? t('编辑自定义风格') : t('新建自定义风格')}</h2>
            <div className="styles-editor-section">
              <label className="styles-field">
                <span>{t('风格名称')}</span>
                <input
                  value={draft.name}
                  maxLength={40}
                  placeholder={t('例如：我的公众号红黑')}
                  onChange={event => setDraft(current => current ? { ...current, name: event.target.value } : current)}
                />
              </label>
              <label className="styles-field">
                <span>{t('简介（可选）')}</span>
                <input
                  value={draft.description}
                  maxLength={160}
                  placeholder={t('例如：宋体标题配暖白底色，适合深度长文')}
                  onChange={event => setDraft(current => current ? { ...current, description: event.target.value } : current)}
                />
              </label>
            </div>

            <div className="styles-editor-section">
              <div className="styles-section-title">{t('快捷配色')}</div>
              <div className="styles-quick-palettes">
                {COLOR_PRESETS.map(preset => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => patchConfig(preset.patch)}
                  >
                    <span
                      className="article-style-swatch"
                      style={{ backgroundColor: preset.patch.backgroundColor, borderColor: preset.patch.accentColor }}
                      aria-hidden="true"
                    >
                      <span style={{ backgroundColor: preset.patch.accentColor }}/>
                    </span>
                    {t(preset.name)}
                  </button>
                ))}
              </div>
              <div className="styles-color-grid">
                <ColorField label={t('页面背景')} value={draft.config.backgroundColor} onChange={backgroundColor => patchConfig({ backgroundColor })}/>
                <ColorField label={t('主强调色')} value={draft.config.accentColor} onChange={accentColor => patchConfig({ accentColor })}/>
                <ColorField label={t('标题颜色')} value={draft.config.titleColor} onChange={titleColor => patchConfig({ titleColor })}/>
                <ColorField label={t('正文颜色')} value={draft.config.bodyColor} onChange={bodyColor => patchConfig({ bodyColor })}/>
                <ColorField label={t('引用底色')} value={draft.config.blockquoteBg} onChange={blockquoteBg => patchConfig({ blockquoteBg })}/>
                <ColorField label={t('引用边框')} value={draft.config.blockquoteBorderColor} onChange={blockquoteBorderColor => patchConfig({ blockquoteBorderColor })}/>
              </div>
            </div>

            <div className="styles-editor-section">
              <div className="styles-section-title">{t('字体与排版')}</div>
              <div className="styles-option-grid">
                <div className="styles-option-row">
                  <span>{t('标题字体')}</span>
                  <div className="styles-segmented">
                    {([['sans', t('无衬线')], ['serif', t('衬线宋体')]] as [ArticleFontKind, string][]).map(([value, label]) => (
                      <button key={value} type="button" className={draft.config.titleFont === value ? 'active' : ''} onClick={() => patchConfig({ titleFont: value })}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="styles-option-row">
                  <span>{t('正文字体')}</span>
                  <div className="styles-segmented">
                    {([['sans', t('无衬线')], ['serif', t('衬线宋体')]] as [ArticleFontKind, string][]).map(([value, label]) => (
                      <button key={value} type="button" className={draft.config.bodyFont === value ? 'active' : ''} onClick={() => patchConfig({ bodyFont: value })}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="styles-option-row">
                  <span>{t('正文字号')}</span>
                  <div className="styles-segmented">
                    {[14, 15, 16, 17, 18].map(size => (
                      <button key={size} type="button" className={draft.config.bodySize === size ? 'active' : ''} onClick={() => patchConfig({ bodySize: size })}>{size}px</button>
                    ))}
                  </div>
                </div>
                <div className="styles-option-row">
                  <span>{t('行距')}</span>
                  <div className="styles-segmented">
                    {([[1.65, t('紧凑')], [1.85, t('标准')], [2.05, t('宽松')]] as [number, string][]).map(([value, label]) => (
                      <button key={value} type="button" className={Math.abs(draft.config.bodyLineHeight - value) < 0.05 ? 'active' : ''} onClick={() => patchConfig({ bodyLineHeight: value })}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="styles-option-row">
                  <span>{t('段间距')}</span>
                  <div className="styles-segmented">
                    {[12, 16, 20, 24].map(space => (
                      <button key={space} type="button" className={draft.config.paragraphSpacing === space ? 'active' : ''} onClick={() => patchConfig({ paragraphSpacing: space })}>{space}px</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="styles-editor-section">
              <div className="styles-section-title">{t('版式细节')}</div>
              <div className="styles-option-grid">
                <div className="styles-option-row">
                  <span>{t('二级标题')}</span>
                  <div className="styles-segmented">
                    {([['left-bar', t('左侧色条')], ['bottom-line', t('底部细线')], ['pill', t('色块底纹')], ['plain', t('纯文字')]] as [ArticleH2Style, string][]).map(([value, label]) => (
                      <button key={value} type="button" className={draft.config.h2Style === value ? 'active' : ''} onClick={() => patchConfig({ h2Style: value })}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="styles-option-row">
                  <span>{t('代码块')}</span>
                  <div className="styles-segmented">
                    {([['light', t('浅色')], ['dark', t('深色')]] as [ArticleCodeTheme, string][]).map(([value, label]) => (
                      <button key={value} type="button" className={draft.config.codeTheme === value ? 'active' : ''} onClick={() => patchConfig({ codeTheme: value })}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="styles-option-row">
                  <span>{t('图片圆角')}</span>
                  <div className="styles-segmented">
                    {([[0, t('直角')], [4, '4px'], [8, '8px'], [12, '12px']] as [number, string][]).map(([value, label]) => (
                      <button key={value} type="button" className={draft.config.imageRadius === value ? 'active' : ''} onClick={() => patchConfig({ imageRadius: value })}>{label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <section className="styles-page-preview">
            <div className="styles-preview-header">
              <div>
                <b>{draft.name.trim() || t('未命名风格')}</b>
                <span>{t('实时预览 · 复制到公众号保持一致')}</span>
              </div>
            </div>
            {previewToolbar}
            <div
              className="styles-preview-canvas article-preview-styled"
              onClick={event => { if ((event.target as HTMLElement).closest('a')) event.preventDefault(); }}
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </section>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="content-editor-heading">
        <button type="button" className="content-back" onClick={onBack}>
          <ArrowLeft size={16}/> {t('返回文章')}
        </button>
        <div>
          <input ref={importInput} type="file" accept=".json,application/json" hidden onChange={event => void handleImportFile(event)}/>
          <button type="button" className="content-soft" onClick={() => importInput.current?.click()}>
            <Upload size={14}/> {t('导入风格')}
          </button>
          <button type="button" className="content-primary" onClick={startNewStyle}>
            <Plus size={15}/> {t('新建风格')}
          </button>
        </div>
      </div>

      <div className="content-page-heading">
        <div>
          <span className="content-kicker">TYPOGRAPHY STYLES</span>
          <h1>{t('排版风格')}</h1>
          <p>{t('浏览全部文章排版风格，或创建自己的专属风格。')}</p>
        </div>
      </div>

      <div className="styles-page-layout">
        <div className="styles-page-list">
          {customPresets.length > 0 && (
            <section className="styles-group">
              <div className="styles-group-head">
                <h2>{t('自定义风格')}</h2>
                <span>{customPresets.length}</span>
              </div>
              <div className="styles-card-grid">
                {customPresets.map(renderCard)}
              </div>
            </section>
          )}
          <section className="styles-group">
            <div className="styles-group-head">
              <h2>{t('内置风格')}</h2>
              <span>{ARTICLE_STYLES.length}</span>
            </div>
            <div className="styles-card-grid">
              {ARTICLE_STYLES.map(renderCard)}
            </div>
          </section>
        </div>

        <section className="styles-page-preview">
          <div className="styles-preview-header">
            <div>
              <b>{selectedPreset.custom ? selectedPreset.name : t(selectedPreset.name)}</b>
              <span>{selectedPreset.custom ? (selectedPreset.description || t('自定义文章排版风格')) : t(selectedPreset.description)}</span>
            </div>
            <div className="styles-preview-actions">
              {onApplyToArticle && (
                <button type="button" className="content-primary" onClick={() => onApplyToArticle(selectedPreset.id)}>
                  {t('应用到当前文章')}
                </button>
              )}
              <button
                type="button"
                className="content-soft"
                disabled={defaultStyleId === selectedPreset.id}
                onClick={() => handleSetDefault(selectedPreset.id)}
              >
                {defaultStyleId === selectedPreset.id ? t('已是默认') : t('设为默认')}
              </button>
              <button type="button" className="content-soft" onClick={() => duplicateStyle(selectedPreset)}>
                <Copy size={13}/> {t('复制并修改')}
              </button>
              {selectedPreset.custom && (
                <>
                  <button type="button" className="content-soft" onClick={() => editStyle(selectedPreset)}>
                    <Pencil size={13}/> {t('编辑')}
                  </button>
                  <button type="button" className="content-soft" onClick={() => handleExport(selectedPreset)}>
                    <Download size={13}/> {t('导出')}
                  </button>
                  <button type="button" className="content-delete" disabled={saving} onClick={() => void handleDeleteStyle(selectedPreset)}>
                    <Trash2 size={13}/> {t('删除')}
                  </button>
                </>
              )}
            </div>
          </div>
          {previewToolbar}
          <div
            className="styles-preview-canvas article-preview-styled"
            onClick={event => { if ((event.target as HTMLElement).closest('a')) event.preventDefault(); }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </section>
      </div>
    </>
  );
}
