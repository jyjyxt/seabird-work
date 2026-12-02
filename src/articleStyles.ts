export type BuiltInArticleStyleId =
  | 'default'
  | 'x-article'
  | 'apple-light'
  | 'apple-gray'
  | 'zen'
  | 'claude-warm'
  | 'wechat-elegant'
  | 'paper'
  | 'nytimes'
  | 'magazine'
  | 'guardian'
  | 'tech'
  | 'apple-dark';

export type ArticleCopyMode = 'styled' | 'semantic-body';

export type ArticleStyleId = string;
export type ArticleH2Style = 'left-bar' | 'bottom-line' | 'pill' | 'plain';
export type ArticleFontKind = 'sans' | 'serif';
export type ArticleCodeTheme = 'light' | 'dark';

export interface CustomStyleConfig {
  backgroundColor: string;
  accentColor: string;
  titleColor: string;
  bodyColor: string;
  blockquoteBg: string;
  blockquoteBorderColor: string;
  titleFont: ArticleFontKind;
  bodyFont: ArticleFontKind;
  bodySize: number;
  bodyLineHeight: number;
  paragraphSpacing: number;
  h2Style: ArticleH2Style;
  codeTheme: ArticleCodeTheme;
  imageRadius: number;
}

export interface CustomArticleStyleRecord {
  id: string;
  name: string;
  description: string;
  config: CustomStyleConfig;
  updated_at: number;
}

export interface ArticleStyleTokens {
  backgroundColor: string;
  surfacePadding: string;
  surfaceRadius: string;
  titleFont: string;
  titleSize: string;
  titleWeight: string;
  titleColor: string;
  titleMarginBottom: string;
  h2Font: string;
  h2Size: string;
  h2Weight: string;
  h2Color: string;
  h2Extra: string;
  h2Style?: ArticleH2Style;
  h2PillTextColor?: string;
  h3Size: string;
  h3Weight: string;
  h3Color: string;
  bodyFont: string;
  bodySize: string;
  bodyColor: string;
  bodyLineHeight: string;
  paragraphSpacing: string;
  linkColor: string;
  strongColor: string;
  emColor: string;
  blockquoteBorderColor: string;
  blockquoteBg: string;
  blockquoteColor: string;
  codeBg: string;
  codeColor: string;
  codeBlockBg: string;
  codeBlockColor: string;
  codeBlockBorder: string;
  tableBorderColor: string;
  tableHeaderBg: string;
  tableHeaderColor: string;
  tableStripeBg: string;
  dividerColor: string;
  imageRadius: string;
  accentColor: string;
}

export interface ArticleStylePreset {
  id: ArticleStyleId;
  name: string;
  description: string;
  copyMode?: ArticleCopyMode;
  custom?: boolean;
  config?: CustomStyleConfig;
  swatch: {
    background: string;
    accent: string;
    text: string;
  };
  tokens: ArticleStyleTokens;
}

const SANS_FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
const SERIF_FONT = "Georgia, 'Songti SC', 'Noto Serif SC', 'STSong', serif";
export const MONO_FONT = "Menlo, Monaco, Consolas, 'Courier New', monospace";

export const DEFAULT_ARTICLE_STYLE_ID: BuiltInArticleStyleId = 'default';
export const ARTICLE_STYLE_STORAGE_KEY = 'seabird-article-style';

export const ARTICLE_STYLES: ArticleStylePreset[] = [
  {
    id: 'default',
    name: '默认',
    description: '清爽灰蓝，适合日常长文',
    swatch: { background: '#ffffff', accent: '#7086c1', text: '#394a61' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SERIF_FONT,
      titleSize: '24px',
      titleWeight: '600',
      titleColor: '#394a61',
      titleMarginBottom: '20px',
      h2Font: SANS_FONT,
      h2Size: '19px',
      h2Weight: '700',
      h2Color: '#394a61',
      h2Extra: 'border-left: 4px solid #7086c1; padding-left: 10px;',
      h2Style: 'left-bar',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#394a61',
      bodyFont: SANS_FONT,
      bodySize: '15px',
      bodyColor: '#4d5c6e',
      bodyLineHeight: '1.85',
      paragraphSpacing: '16px',
      linkColor: '#5875ab',
      strongColor: '#2f3d50',
      emColor: '#5c6d82',
      blockquoteBorderColor: '#a7b8e0',
      blockquoteBg: '#f6f8fc',
      blockquoteColor: '#66768a',
      codeBg: '#f1f4f9',
      codeColor: '#475f94',
      codeBlockBg: '#f5f7fa',
      codeBlockColor: '#38475b',
      codeBlockBorder: '#e5ebf3',
      tableBorderColor: '#e2e8f0',
      tableHeaderBg: '#f5f7fb',
      tableHeaderColor: '#394a61',
      tableStripeBg: '#fafcff',
      dividerColor: '#e5ebf3',
      imageRadius: '8px',
      accentColor: '#7086c1',
    },
  },
  {
    id: 'x-article',
    name: 'X 文章',
    description: '干净语义格式，仅复制正文并保留 X Articles 排版',
    copyMode: 'semantic-body',
    swatch: { background: '#ffffff', accent: '#0f1419', text: '#0f1419' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SANS_FONT,
      titleSize: '28px',
      titleWeight: '800',
      titleColor: '#0f1419',
      titleMarginBottom: '22px',
      h2Font: SANS_FONT,
      h2Size: '22px',
      h2Weight: '700',
      h2Color: '#0f1419',
      h2Extra: '',
      h2Style: 'plain',
      h3Size: '18px',
      h3Weight: '700',
      h3Color: '#0f1419',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#0f1419',
      bodyLineHeight: '1.75',
      paragraphSpacing: '16px',
      linkColor: '#1d9bf0',
      strongColor: '#0f1419',
      emColor: '#536471',
      blockquoteBorderColor: '#cfd9de',
      blockquoteBg: '#ffffff',
      blockquoteColor: '#536471',
      codeBg: '#eff3f4',
      codeColor: '#0f1419',
      codeBlockBg: '#f7f9f9',
      codeBlockColor: '#0f1419',
      codeBlockBorder: '#eff3f4',
      tableBorderColor: '#eff3f4',
      tableHeaderBg: '#f7f9f9',
      tableHeaderColor: '#0f1419',
      tableStripeBg: '#ffffff',
      dividerColor: '#eff3f4',
      imageRadius: '12px',
      accentColor: '#0f1419',
    },
  },
  {
    id: 'apple-light',
    name: '极简白',
    description: '纯净白底，无衬线现代排版',
    swatch: { background: '#ffffff', accent: '#0071e3', text: '#1d1d1f' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SANS_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#1d1d1f',
      titleMarginBottom: '22px',
      h2Font: SANS_FONT,
      h2Size: '20px',
      h2Weight: '600',
      h2Color: '#1d1d1f',
      h2Extra: 'padding-bottom: 8px; border-bottom: 1px solid #e5e5ea;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#2c2c2e',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#333333',
      bodyLineHeight: '1.8',
      paragraphSpacing: '16px',
      linkColor: '#0071e3',
      strongColor: '#1d1d1f',
      emColor: '#6e6e73',
      blockquoteBorderColor: '#d2d2d7',
      blockquoteBg: '#f5f5f7',
      blockquoteColor: '#515154',
      codeBg: '#f5f5f7',
      codeColor: '#d9453b',
      codeBlockBg: '#f5f5f7',
      codeBlockColor: '#1d1d1f',
      codeBlockBorder: '#e5e5ea',
      tableBorderColor: '#e5e5ea',
      tableHeaderBg: '#f5f5f7',
      tableHeaderColor: '#1d1d1f',
      tableStripeBg: '#fbfbfd',
      dividerColor: '#e5e5ea',
      imageRadius: '8px',
      accentColor: '#0071e3',
    },
  },
  {
    id: 'apple-gray',
    name: '高级灰',
    description: '浅灰纸面，沉稳克制',
    swatch: { background: '#f5f5f7', accent: '#424245', text: '#1d1d1f' },
    tokens: {
      backgroundColor: '#f5f5f7',
      surfacePadding: '24px 18px',
      surfaceRadius: '8px',
      titleFont: SANS_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#1d1d1f',
      titleMarginBottom: '22px',
      h2Font: SANS_FONT,
      h2Size: '20px',
      h2Weight: '600',
      h2Color: '#2c2c2e',
      h2Extra: 'padding-bottom: 8px; border-bottom: 1px solid #d5d5d7;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#3a3a3c',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#424245',
      bodyLineHeight: '1.8',
      paragraphSpacing: '16px',
      linkColor: '#0071e3',
      strongColor: '#1d1d1f',
      emColor: '#6e6e73',
      blockquoteBorderColor: '#c7c7cc',
      blockquoteBg: '#ffffff',
      blockquoteColor: '#515154',
      codeBg: '#ffffff',
      codeColor: '#d9453b',
      codeBlockBg: '#ffffff',
      codeBlockColor: '#2c2c2e',
      codeBlockBorder: '#dcdce0',
      tableBorderColor: '#d5d5d7',
      tableHeaderBg: '#ffffff',
      tableHeaderColor: '#1d1d1f',
      tableStripeBg: '#fafafa',
      dividerColor: '#d5d5d7',
      imageRadius: '8px',
      accentColor: '#0071e3',
    },
  },
  {
    id: 'zen',
    name: '禅意留白',
    description: '衬线宽松行距，适合随笔与思考',
    swatch: { background: '#ffffff', accent: '#8e8e93', text: '#2c2c2c' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '16px 8px',
      surfaceRadius: '0',
      titleFont: SERIF_FONT,
      titleSize: '24px',
      titleWeight: '600',
      titleColor: '#2c2c2c',
      titleMarginBottom: '26px',
      h2Font: SERIF_FONT,
      h2Size: '19px',
      h2Weight: '600',
      h2Color: '#3a3a3a',
      h2Extra: 'padding-bottom: 6px; border-bottom: 1px solid #ececec;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#4a4a4a',
      bodyFont: SERIF_FONT,
      bodySize: '16px',
      bodyColor: '#4a4a4a',
      bodyLineHeight: '2.05',
      paragraphSpacing: '20px',
      linkColor: '#2c2c2c',
      strongColor: '#1f1f1f',
      emColor: '#6e6e6e',
      blockquoteBorderColor: '#d0d0d0',
      blockquoteBg: '#fafafa',
      blockquoteColor: '#6a6a6a',
      codeBg: '#f6f6f6',
      codeColor: '#333333',
      codeBlockBg: '#fafafa',
      codeBlockColor: '#4a4a4a',
      codeBlockBorder: '#e8e8e8',
      tableBorderColor: '#e8e8e8',
      tableHeaderBg: '#fafafa',
      tableHeaderColor: '#2c2c2c',
      tableStripeBg: '#fcfcfc',
      dividerColor: '#e8e8e8',
      imageRadius: '6px',
      accentColor: '#8e8e93',
    },
  },
  {
    id: 'claude-warm',
    name: '暖橙',
    description: '米白纸面配陶土橙强调，科技且温和',
    swatch: { background: '#faf9f7', accent: '#c15f3c', text: '#2b2b2b' },
    tokens: {
      backgroundColor: '#faf9f7',
      surfacePadding: '24px 18px',
      surfaceRadius: '8px',
      titleFont: SANS_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#c15f3c',
      titleMarginBottom: '22px',
      h2Font: SANS_FONT,
      h2Size: '20px',
      h2Weight: '600',
      h2Color: '#c15f3c',
      h2Extra: 'padding-bottom: 8px; border-bottom: 1px solid #ead8cf;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#a84f2f',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#2b2b2b',
      bodyLineHeight: '1.85',
      paragraphSpacing: '16px',
      linkColor: '#c15f3c',
      strongColor: '#c15f3c',
      emColor: '#665c56',
      blockquoteBorderColor: '#c15f3c',
      blockquoteBg: '#f5ece7',
      blockquoteColor: '#443c37',
      codeBg: '#f2e8e2',
      codeColor: '#b54f2b',
      codeBlockBg: '#2b2b2b',
      codeBlockColor: '#f7f7f8',
      codeBlockBorder: '#3a3a3a',
      tableBorderColor: '#e6ddd7',
      tableHeaderBg: '#f3ece7',
      tableHeaderColor: '#2b2b2b',
      tableStripeBg: '#fdfcfb',
      dividerColor: '#e6d6cc',
      imageRadius: '8px',
      accentColor: '#c15f3c',
    },
  },
  {
    id: 'wechat-elegant',
    name: '优雅',
    description: '暖白底色与棕金标题，经典公众号阅读感',
    swatch: { background: '#fefbf7', accent: '#9b6b47', text: '#3a3a3a' },
    tokens: {
      backgroundColor: '#fefbf7',
      surfacePadding: '24px 18px',
      surfaceRadius: '8px',
      titleFont: SERIF_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#2c2c2c',
      titleMarginBottom: '22px',
      h2Font: SERIF_FONT,
      h2Size: '20px',
      h2Weight: '600',
      h2Color: '#9b6b47',
      h2Extra: 'padding-bottom: 8px; border-bottom: 2px solid #e8d5c4;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#a87555',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#3a3a3a',
      bodyLineHeight: '1.9',
      paragraphSpacing: '18px',
      linkColor: '#9b6b47',
      strongColor: '#2c2c2c',
      emColor: '#9b6b47',
      blockquoteBorderColor: '#d4a89a',
      blockquoteBg: '#f8f2ea',
      blockquoteColor: '#5c524a',
      codeBg: '#f4ede4',
      codeColor: '#9b6b47',
      codeBlockBg: '#f8f2ea',
      codeBlockColor: '#3a3a3a',
      codeBlockBorder: '#e8d5c4',
      tableBorderColor: '#e8d5c4',
      tableHeaderBg: '#f5efe7',
      tableHeaderColor: '#2c2c2c',
      tableStripeBg: '#fffdfa',
      dividerColor: '#e8d5c4',
      imageRadius: '8px',
      accentColor: '#9b6b47',
    },
  },
  {
    id: 'paper',
    name: '纸质书',
    description: '复古米黄纸底，适合故事与长文阅读',
    swatch: { background: '#f4f1ea', accent: '#8b6914', text: '#2c2416' },
    tokens: {
      backgroundColor: '#f4f1ea',
      surfacePadding: '24px 18px',
      surfaceRadius: '8px',
      titleFont: SERIF_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#2c2416',
      titleMarginBottom: '22px',
      h2Font: SERIF_FONT,
      h2Size: '20px',
      h2Weight: '600',
      h2Color: '#3d3426',
      h2Extra: 'padding-bottom: 6px; border-bottom: 1px solid #d4cdb8;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#4e4436',
      bodyFont: SERIF_FONT,
      bodySize: '16px',
      bodyColor: '#3d3426',
      bodyLineHeight: '1.9',
      paragraphSpacing: '18px',
      linkColor: '#8b6914',
      strongColor: '#2c2416',
      emColor: '#8b6914',
      blockquoteBorderColor: '#c9b896',
      blockquoteBg: '#ebe6da',
      blockquoteColor: '#5e5446',
      codeBg: '#e8e3d6',
      codeColor: '#8b6914',
      codeBlockBg: '#ebe7dc',
      codeBlockColor: '#3d3426',
      codeBlockBorder: '#d4cdb8',
      tableBorderColor: '#d4cdb8',
      tableHeaderBg: '#e8e3d6',
      tableHeaderColor: '#2c2416',
      tableStripeBg: '#f9f7f2',
      dividerColor: '#d4cdb8',
      imageRadius: '6px',
      accentColor: '#8b6914',
    },
  },
  {
    id: 'nytimes',
    name: '报刊',
    description: '经典黑白衬线，严谨专业',
    swatch: { background: '#ffffff', accent: '#121212', text: '#121212' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SERIF_FONT,
      titleSize: '26px',
      titleWeight: '700',
      titleColor: '#121212',
      titleMarginBottom: '22px',
      h2Font: SERIF_FONT,
      h2Size: '20px',
      h2Weight: '700',
      h2Color: '#121212',
      h2Extra: 'padding-bottom: 6px; border-bottom: 1px solid #121212;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#222222',
      bodyFont: SERIF_FONT,
      bodySize: '16px',
      bodyColor: '#222222',
      bodyLineHeight: '1.9',
      paragraphSpacing: '16px',
      linkColor: '#326891',
      strongColor: '#000000',
      emColor: '#555555',
      blockquoteBorderColor: '#121212',
      blockquoteBg: '#f7f7f7',
      blockquoteColor: '#444444',
      codeBg: '#f2f2f2',
      codeColor: '#333333',
      codeBlockBg: '#f7f7f7',
      codeBlockColor: '#121212',
      codeBlockBorder: '#dddddd',
      tableBorderColor: '#d6d6d6',
      tableHeaderBg: '#f4f4f4',
      tableHeaderColor: '#121212',
      tableStripeBg: '#fafafa',
      dividerColor: '#cccccc',
      imageRadius: '4px',
      accentColor: '#326891',
    },
  },
  {
    id: 'magazine',
    name: '杂志',
    description: '红黑社论对比，适合观点与深度报道',
    swatch: { background: '#ffffff', accent: '#c41e3a', text: '#1a1a1a' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SERIF_FONT,
      titleSize: '26px',
      titleWeight: '700',
      titleColor: '#1a1a1a',
      titleMarginBottom: '20px',
      h2Font: SERIF_FONT,
      h2Size: '20px',
      h2Weight: '700',
      h2Color: '#1a1a1a',
      h2Extra: 'border-left: 4px solid #c41e3a; padding-left: 12px;',
      h2Style: 'left-bar',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#333333',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#333333',
      bodyLineHeight: '1.85',
      paragraphSpacing: '18px',
      linkColor: '#c41e3a',
      strongColor: '#1a1a1a',
      emColor: '#c41e3a',
      blockquoteBorderColor: '#c41e3a',
      blockquoteBg: '#fef2f2',
      blockquoteColor: '#4a4a4a',
      codeBg: '#f7f2f2',
      codeColor: '#c41e3a',
      codeBlockBg: '#f8f8f8',
      codeBlockColor: '#333333',
      codeBlockBorder: '#e5e5e5',
      tableBorderColor: '#dddddd',
      tableHeaderBg: '#f7f7f7',
      tableHeaderColor: '#1a1a1a',
      tableStripeBg: '#fafafa',
      dividerColor: '#e2d6d8',
      imageRadius: '6px',
      accentColor: '#c41e3a',
    },
  },
  {
    id: 'guardian',
    name: '卫报蓝',
    description: '深海蓝标题配醒目引用，适合新闻评论',
    swatch: { background: '#ffffff', accent: '#052962', text: '#121212' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SANS_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#052962',
      titleMarginBottom: '22px',
      h2Font: SANS_FONT,
      h2Size: '20px',
      h2Weight: '700',
      h2Color: '#052962',
      h2Extra: 'padding-bottom: 6px; border-bottom: 2px solid #c70000;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#052962',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#1f2937',
      bodyLineHeight: '1.8',
      paragraphSpacing: '16px',
      linkColor: '#0084c6',
      strongColor: '#052962',
      emColor: '#4b5563',
      blockquoteBorderColor: '#c70000',
      blockquoteBg: '#fff8db',
      blockquoteColor: '#052962',
      codeBg: '#f3f4f6',
      codeColor: '#c70000',
      codeBlockBg: '#052962',
      codeBlockColor: '#ffffff',
      codeBlockBorder: '#052962',
      tableBorderColor: '#cbd5e1',
      tableHeaderBg: '#052962',
      tableHeaderColor: '#ffffff',
      tableStripeBg: '#f8fafc',
      dividerColor: '#cbd5e1',
      imageRadius: '6px',
      accentColor: '#052962',
    },
  },
  {
    id: 'tech',
    name: '技术',
    description: '翠绿章节条与深色代码块，适合技术文档',
    swatch: { background: '#ffffff', accent: '#00a67d', text: '#1a1a1a' },
    tokens: {
      backgroundColor: '#ffffff',
      surfacePadding: '12px 6px',
      surfaceRadius: '0',
      titleFont: SANS_FONT,
      titleSize: '24px',
      titleWeight: '700',
      titleColor: '#1a1a1a',
      titleMarginBottom: '20px',
      h2Font: SANS_FONT,
      h2Size: '19px',
      h2Weight: '700',
      h2Color: '#1a1a1a',
      h2Extra: 'border-left: 4px solid #00a67d; padding-left: 10px;',
      h2Style: 'left-bar',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#262626',
      bodyFont: SANS_FONT,
      bodySize: '15px',
      bodyColor: '#333333',
      bodyLineHeight: '1.8',
      paragraphSpacing: '15px',
      linkColor: '#0066cc',
      strongColor: '#1a1a1a',
      emColor: '#555555',
      blockquoteBorderColor: '#00a67d',
      blockquoteBg: '#f3faf7',
      blockquoteColor: '#3d524b',
      codeBg: '#fff0f0',
      codeColor: '#d63031',
      codeBlockBg: '#1e1e1e',
      codeBlockColor: '#f8fafc',
      codeBlockBorder: '#333333',
      tableBorderColor: '#d6e4f0',
      tableHeaderBg: '#0066cc',
      tableHeaderColor: '#ffffff',
      tableStripeBg: '#f7fbff',
      dividerColor: '#dce6ee',
      imageRadius: '6px',
      accentColor: '#00a67d',
    },
  },
  {
    id: 'apple-dark',
    name: '暗黑',
    description: '深灰夜读风格，高亮清晰对比',
    swatch: { background: '#1d1d1f', accent: '#0a84ff', text: '#f5f5f7' },
    tokens: {
      backgroundColor: '#1d1d1f',
      surfacePadding: '24px 18px',
      surfaceRadius: '8px',
      titleFont: SANS_FONT,
      titleSize: '25px',
      titleWeight: '700',
      titleColor: '#ffffff',
      titleMarginBottom: '22px',
      h2Font: SANS_FONT,
      h2Size: '20px',
      h2Weight: '600',
      h2Color: '#f5f5f7',
      h2Extra: 'padding-bottom: 8px; border-bottom: 1px solid #3a3a3c;',
      h2Style: 'bottom-line',
      h3Size: '17px',
      h3Weight: '600',
      h3Color: '#e5e5e7',
      bodyFont: SANS_FONT,
      bodySize: '16px',
      bodyColor: '#e5e5e7',
      bodyLineHeight: '1.8',
      paragraphSpacing: '16px',
      linkColor: '#4da3ff',
      strongColor: '#ffffff',
      emColor: '#a1a1a6',
      blockquoteBorderColor: '#525257',
      blockquoteBg: '#2a2a2d',
      blockquoteColor: '#c7c7cc',
      codeBg: '#2c2c2e',
      codeColor: '#ff9f0a',
      codeBlockBg: '#141416',
      codeBlockColor: '#e5e5e7',
      codeBlockBorder: '#3a3a3c',
      tableBorderColor: '#3a3a3c',
      tableHeaderBg: '#2a2a2d',
      tableHeaderColor: '#ffffff',
      tableStripeBg: '#232326',
      dividerColor: '#3a3a3c',
      imageRadius: '8px',
      accentColor: '#0a84ff',
    },
  },
];

export const DEFAULT_CUSTOM_STYLE_CONFIG: CustomStyleConfig = {
  backgroundColor: '#ffffff',
  accentColor: '#7086c1',
  titleColor: '#2c3a4f',
  bodyColor: '#3d4a5c',
  blockquoteBg: '#f6f8fc',
  blockquoteBorderColor: '#7086c1',
  titleFont: 'sans',
  bodyFont: 'sans',
  bodySize: 16,
  bodyLineHeight: 1.85,
  paragraphSpacing: 16,
  h2Style: 'left-bar',
  codeTheme: 'light',
  imageRadius: 8,
};

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function hexLuminance(hex: string): number {
  const normalized = sanitizeHex(hex, '#ffffff');
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : fallback;
}

export function normalizeCustomStyleConfig(raw: unknown): CustomStyleConfig {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_CUSTOM_STYLE_CONFIG;
  return {
    backgroundColor: sanitizeHex(input.backgroundColor, d.backgroundColor),
    accentColor: sanitizeHex(input.accentColor, d.accentColor),
    titleColor: sanitizeHex(input.titleColor, d.titleColor),
    bodyColor: sanitizeHex(input.bodyColor, d.bodyColor),
    blockquoteBg: sanitizeHex(input.blockquoteBg, d.blockquoteBg),
    blockquoteBorderColor: sanitizeHex(input.blockquoteBorderColor, d.blockquoteBorderColor),
    titleFont: input.titleFont === 'serif' ? 'serif' : 'sans',
    bodyFont: input.bodyFont === 'serif' ? 'serif' : 'sans',
    bodySize: Math.round(clampNumber(input.bodySize, 14, 18, d.bodySize)),
    bodyLineHeight: Number(clampNumber(input.bodyLineHeight, 1.5, 2.2, d.bodyLineHeight).toFixed(2)),
    paragraphSpacing: Math.round(clampNumber(input.paragraphSpacing, 10, 28, d.paragraphSpacing)),
    h2Style: input.h2Style === 'bottom-line' || input.h2Style === 'pill' || input.h2Style === 'plain' ? input.h2Style : 'left-bar',
    codeTheme: input.codeTheme === 'dark' ? 'dark' : 'light',
    imageRadius: Math.round(clampNumber(input.imageRadius, 0, 16, d.imageRadius)),
  };
}

export function buildCustomStylePreset(record: CustomArticleStyleRecord): ArticleStylePreset {
  const config = normalizeCustomStyleConfig(record.config);
  const darkSurface = hexLuminance(config.backgroundColor) < 0.35;
  const tintedSurface = config.backgroundColor !== '#ffffff';
  const titleFont = config.titleFont === 'serif' ? SERIF_FONT : SANS_FONT;
  const bodyFont = config.bodyFont === 'serif' ? SERIF_FONT : SANS_FONT;
  const dividerColor = darkSurface ? '#3a3a3c' : '#e4e8ef';
  const tableBorderColor = darkSurface ? '#3a3a3c' : '#e2e8f0';
  const tableHeaderBg = darkSurface ? '#2a2a2d' : '#f5f7fb';
  const tableStripeBg = darkSurface ? '#242427' : '#fafbfd';
  const h2Extra = config.h2Style === 'left-bar'
    ? `border-left: 4px solid ${config.accentColor}; padding-left: 10px;`
    : config.h2Style === 'bottom-line'
      ? `padding-bottom: 8px; border-bottom: 1px solid ${config.accentColor};`
      : '';
  const h2PillTextColor = hexLuminance(config.accentColor) > 0.62 ? '#1a1a1a' : '#ffffff';

  return {
    id: record.id,
    name: record.name,
    description: record.description,
    custom: true,
    config,
    swatch: {
      background: config.backgroundColor,
      accent: config.accentColor,
      text: config.titleColor,
    },
    tokens: {
      backgroundColor: config.backgroundColor,
      surfacePadding: tintedSurface ? '24px 18px' : '12px 6px',
      surfaceRadius: tintedSurface ? '8px' : '0',
      titleFont,
      titleSize: `${Math.min(28, config.bodySize + 9)}px`,
      titleWeight: '700',
      titleColor: config.titleColor,
      titleMarginBottom: '22px',
      h2Font: titleFont,
      h2Size: `${Math.min(22, config.bodySize + 4)}px`,
      h2Weight: '700',
      h2Color: config.h2Style === 'plain' ? config.accentColor : config.titleColor,
      h2Extra,
      h2Style: config.h2Style,
      h2PillTextColor,
      h3Size: `${Math.min(19, config.bodySize + 2)}px`,
      h3Weight: '600',
      h3Color: config.titleColor,
      bodyFont,
      bodySize: `${config.bodySize}px`,
      bodyColor: config.bodyColor,
      bodyLineHeight: String(config.bodyLineHeight),
      paragraphSpacing: `${config.paragraphSpacing}px`,
      linkColor: config.accentColor,
      strongColor: config.titleColor,
      emColor: darkSurface ? '#a8a8ae' : '#64748b',
      blockquoteBorderColor: config.blockquoteBorderColor,
      blockquoteBg: config.blockquoteBg,
      blockquoteColor: darkSurface ? '#c7c7cc' : '#556272',
      codeBg: config.codeTheme === 'dark' ? '#2c2c2e' : (darkSurface ? '#2c2c2e' : '#f3f5f8'),
      codeColor: config.codeTheme === 'dark' ? '#ff9f0a' : config.accentColor,
      codeBlockBg: config.codeTheme === 'dark' ? '#1e1e1e' : (darkSurface ? '#161618' : '#f6f8fa'),
      codeBlockColor: config.codeTheme === 'dark' ? '#f8fafc' : (darkSurface ? '#e5e5e7' : '#2d3748'),
      codeBlockBorder: config.codeTheme === 'dark' ? '#333333' : dividerColor,
      tableBorderColor,
      tableHeaderBg,
      tableHeaderColor: config.titleColor,
      tableStripeBg,
      dividerColor,
      imageRadius: `${config.imageRadius}px`,
      accentColor: config.accentColor,
    },
  };
}

export function extractStyleConfig(preset: ArticleStylePreset): CustomStyleConfig {
  if (preset.config) return normalizeCustomStyleConfig(preset.config);
  const t = preset.tokens;
  const h2Style: ArticleH2Style = t.h2Style
    || (t.h2Extra.includes('border-left') ? 'left-bar' : t.h2Extra.includes('border-bottom') ? 'bottom-line' : 'plain');
  return normalizeCustomStyleConfig({
    backgroundColor: t.backgroundColor,
    accentColor: t.accentColor,
    titleColor: t.titleColor,
    bodyColor: t.bodyColor,
    blockquoteBg: t.blockquoteBg,
    blockquoteBorderColor: t.blockquoteBorderColor,
    titleFont: t.titleFont.includes('serif') && !t.titleFont.includes('sans-serif') ? 'serif' : 'sans',
    bodyFont: t.bodyFont.includes('serif') && !t.bodyFont.includes('sans-serif') ? 'serif' : 'sans',
    bodySize: parseInt(t.bodySize, 10),
    bodyLineHeight: parseFloat(t.bodyLineHeight),
    paragraphSpacing: parseInt(t.paragraphSpacing, 10),
    h2Style,
    codeTheme: hexLuminance(t.codeBlockBg) < 0.35 ? 'dark' : 'light',
    imageRadius: parseInt(t.imageRadius, 10),
  });
}

export function allArticleStyles(customStyles: CustomArticleStyleRecord[] = []): ArticleStylePreset[] {
  return [...customStyles.map(buildCustomStylePreset), ...ARTICLE_STYLES];
}

export function resolveArticleStyle(
  styleId?: string | null,
  customStyles: CustomArticleStyleRecord[] = [],
): ArticleStylePreset {
  const all = allArticleStyles(customStyles);
  return all.find(style => style.id === styleId) || ARTICLE_STYLES[0];
}

export function defaultStyleForPlatform(platform: string): BuiltInArticleStyleId | null {
  return platform.trim().toLowerCase() === 'x' ? 'x-article' : null;
}

export function serializeStyleForExport(preset: ArticleStylePreset): string {
  return JSON.stringify(
    {
      format: 'seabird-article-style-v1',
      name: preset.name,
      description: preset.description,
      config: extractStyleConfig(preset),
    },
    null,
    2,
  );
}

export function parseImportedStyleJson(raw: string): { name: string; description: string; config: CustomStyleConfig } | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const name = typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 40) : '';
    if (!name || !parsed.config || typeof parsed.config !== 'object') return null;
    const description = typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 160) : '';
    return { name, description, config: normalizeCustomStyleConfig(parsed.config) };
  } catch {
    return null;
  }
}

export function loadSavedArticleStyle(customStyles: CustomArticleStyleRecord[] = []): ArticleStyleId {
  try {
    const saved = globalThis.localStorage?.getItem(ARTICLE_STYLE_STORAGE_KEY);
    return resolveArticleStyle(saved, customStyles).id;
  } catch {
    return DEFAULT_ARTICLE_STYLE_ID;
  }
}

export function saveArticleStyle(styleId: ArticleStyleId): void {
  try {
    globalThis.localStorage?.setItem(ARTICLE_STYLE_STORAGE_KEY, styleId);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}
