import { Marked, Renderer, type Tokens } from 'marked';
import { MONO_FONT, resolveArticleStyle, type ArticleStylePreset, type CustomArticleStyleRecord } from './articleStyles.ts';

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const inlineStyle = (css: string) => css.replace(/"/g, "'").replace(/\s+/g, ' ').trim().replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));

export function mediaFileUrl(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const encoded = normalized.split('/').map((part, index) => index === 0 && /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)).join('/');
  return `file://${normalized.startsWith('/') ? '' : '/'}${encoded}`;
}

export function articleMediaLink(kind: 'image' | 'video', value: string): string | null {
  const input = value.trim();
  if (!input || /[\u0000-\u001f\u007f]/.test(input)) return null;
  try {
    const url = new URL(input);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return null;
    return kind === 'image' ? `![](<${url.href}>)` : `<video controls src="${url.href}"></video>`;
  } catch {
    return null;
  }
}

function safeUrl(url: string, link = false): string {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:', 'file:', ...(link ? ['mailto:'] : [])].includes(parsed.protocol) ? parsed.href : '';
  } catch {
    // Preserve normal relative links while rejecting protocol-relative URLs and control characters.
    return /^(?!\/\/)(?![^/]*:)[^\\\u0000-\u001f]+$/.test(url) ? url : '';
  }
}

export function articleMarkdown(title: string, body: string): string {
  const heading = title.trim().replace(/\s*\n\s*/g, ' ').replace(/[\\`*_{}\[\]<>#!]/g, '\\$&');
  return [heading ? `# ${heading}` : '', body.replace(/^\n+|\n+$/g, '')].filter(Boolean).join('\n\n');
}

export function articleImages(body: string): string[] {
  const markdown = new Marked();
  const images: string[] = [];
  markdown.walkTokens(markdown.lexer(body), token => {
    if (token.type === 'image' && token.href && !images.includes(token.href)) images.push(token.href);
  });
  return images;
}

function mediaUrlResolver(previewUrl?: (fileUrl: string) => string) {
  return (url: string, link = false) => {
    const safe = safeUrl(url, link);
    return safe && previewUrl && safe.startsWith('file:') && !link ? previewUrl(safe) : safe;
  };
}

function articleVideoExtension(urlFor: (url: string, link?: boolean) => string, style?: string) {
  const stylePart = style ? ` style="${style}"` : '';
  return {
    name: 'articleVideo',
    level: 'inline' as const,
    start(src: string) { return src.indexOf('<video '); },
    tokenizer(src: string) {
      const match = /^<video controls src="([^"<>]+)"><\/video>/.exec(src);
      if (match) return { type: 'articleVideo', raw: match[0], src: match[1] };
    },
    renderer(token: { src?: unknown }) {
      const src = urlFor(String(token.src));
      return src ? `<video controls src="${escapeHtml(src)}"${stylePart}></video>` : '';
    },
  };
}

// Self-contained inline-styled HTML so pasted articles keep formatting in WeChat and other rich-text editors.
export function styledArticleHtml(
  title: string,
  body: string,
  styleOrId?: string | ArticleStylePreset | null,
  previewUrl?: (fileUrl: string) => string,
  customStyles: CustomArticleStyleRecord[] = [],
): string {
  const preset = styleOrId && typeof styleOrId === 'object' ? styleOrId : resolveArticleStyle(styleOrId, customStyles);
  const t = preset.tokens;
  const urlFor = mediaUrlResolver(previewUrl);

  const containerStyle = inlineStyle(`
    background-color: ${t.backgroundColor};
    padding: ${t.surfacePadding};
    ${t.surfaceRadius !== '0' ? `border-radius: ${t.surfaceRadius};` : ''}
    font-family: ${t.bodyFont};
    font-size: ${t.bodySize};
    color: ${t.bodyColor};
    line-height: ${t.bodyLineHeight};
    letter-spacing: 0.02em;
    word-wrap: break-word;
    overflow-wrap: break-word;
    box-sizing: border-box;
  `);
  const headingStyles: Record<number, string> = {
    1: inlineStyle(`font-family: ${t.titleFont}; font-size: ${t.titleSize}; font-weight: ${t.titleWeight}; color: ${t.titleColor}; line-height: 1.35; margin: 0 0 ${t.titleMarginBottom} 0;`),
    2: inlineStyle(`font-family: ${t.h2Font}; font-size: ${t.h2Size}; font-weight: ${t.h2Weight}; color: ${t.h2Color}; line-height: 1.4; margin: 28px 0 14px 0; ${t.h2Extra}`),
    3: inlineStyle(`font-size: ${t.h3Size}; font-weight: ${t.h3Weight}; color: ${t.h3Color}; line-height: 1.45; margin: 22px 0 10px 0;`),
    4: inlineStyle(`font-size: 16px; font-weight: 600; color: ${t.h3Color}; line-height: 1.45; margin: 18px 0 8px 0;`),
    5: inlineStyle(`font-size: 15px; font-weight: 600; color: ${t.h3Color}; line-height: 1.45; margin: 16px 0 8px 0;`),
    6: inlineStyle(`font-size: 14px; font-weight: 600; color: ${t.emColor}; line-height: 1.45; margin: 16px 0 8px 0;`),
  };
  const h2PillSpanStyle = inlineStyle(`display: inline-block; background-color: ${t.accentColor}; color: ${t.h2PillTextColor || '#ffffff'}; padding: 4px 12px; border-radius: 4px;`);
  const paragraphStyle = inlineStyle(`margin: 0 0 ${t.paragraphSpacing} 0; font-size: ${t.bodySize}; line-height: ${t.bodyLineHeight}; color: ${t.bodyColor}; letter-spacing: 0.02em;`);
  const blockquoteParagraphStyle = inlineStyle(`margin: 6px 0; font-size: 15px; line-height: 1.75; color: ${t.blockquoteColor};`);
  const listParagraphStyle = inlineStyle(`margin: 4px 0; font-size: ${t.bodySize}; line-height: ${t.bodyLineHeight}; color: ${t.bodyColor};`);
  const mediaParagraphStyle = inlineStyle(`margin: 18px 0; text-align: center; line-height: 1;`);
  const strongStyle = inlineStyle(`font-weight: 700; color: ${t.strongColor};`);
  const emStyle = inlineStyle(`font-style: italic; color: ${t.emColor};`);
  const delStyle = inlineStyle(`text-decoration: line-through; opacity: 0.7;`);
  const linkStyle = inlineStyle(`color: ${t.linkColor}; text-decoration: none; border-bottom: 1px solid ${t.linkColor};`);
  const ulStyle = inlineStyle(`margin: 0 0 ${t.paragraphSpacing} 0; padding-left: 24px; list-style-type: disc; color: ${t.bodyColor};`);
  const olStyle = inlineStyle(`margin: 0 0 ${t.paragraphSpacing} 0; padding-left: 24px; list-style-type: decimal; color: ${t.bodyColor};`);
  const liStyle = inlineStyle(`margin: 6px 0; font-size: ${t.bodySize}; line-height: ${t.bodyLineHeight}; color: ${t.bodyColor};`);
  const blockquoteStyle = inlineStyle(`margin: 18px 0; padding: 12px 16px; border-left: 4px solid ${t.blockquoteBorderColor}; background-color: ${t.blockquoteBg}; color: ${t.blockquoteColor}; border-radius: 0 6px 6px 0; font-size: 15px; line-height: 1.75;`);
  const codespanStyle = inlineStyle(`font-family: ${MONO_FONT}; font-size: 0.9em; background-color: ${t.codeBg}; color: ${t.codeColor}; padding: 2px 6px; border-radius: 4px;`);
  const preStyle = inlineStyle(`margin: 18px 0; padding: 16px 18px; background-color: ${t.codeBlockBg}; color: ${t.codeBlockColor}; border: 1px solid ${t.codeBlockBorder}; border-radius: 8px; overflow-x: auto; font-family: ${MONO_FONT}; font-size: 14px; line-height: 1.6; white-space: pre-wrap; word-break: break-word;`);
  const preCodeStyle = inlineStyle(`font-family: inherit; font-size: inherit; color: inherit; background-color: transparent; padding: 0; border-radius: 0; display: block;`);
  const hrStyle = inlineStyle(`border: none; border-top: 1px solid ${t.dividerColor}; margin: 28px 0;`);
  const imgStyle = inlineStyle(`display: block; max-width: 100%; height: auto; margin: 18px auto; border-radius: ${t.imageRadius};`);
  const videoStyle = inlineStyle(`display: block; max-width: 100%; max-height: 420px; margin: 18px auto; border-radius: ${t.imageRadius};`);
  const tableStyle = inlineStyle(`width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 14px; line-height: 1.6;`);
  const checkboxStyle = inlineStyle(`margin-right: 6px; color: ${t.accentColor};`);

  let blockquoteDepth = 0;
  let listItemDepth = 0;
  const renderer = new Renderer();

  renderer.html = ({ text }) => escapeHtml(text);
  renderer.heading = function ({ tokens, depth }: Tokens.Heading) {
    const level = Math.min(6, Math.max(1, depth));
    const text = this.parser.parseInline(tokens);
    if (level === 2 && t.h2Style === 'pill') {
      return `<h2 style="${headingStyles[2]}"><span style="${h2PillSpanStyle}">${text}</span></h2>\n`;
    }
    return `<h${level} style="${headingStyles[level]}">${text}</h${level}>\n`;
  };
  renderer.paragraph = function ({ tokens }: Tokens.Paragraph) {
    const mediaOnly = tokens.length > 0 && tokens.every(token => token.type === 'image' || token.type === 'articleVideo' || (token.type === 'text' && !token.text.trim()));
    const text = this.parser.parseInline(tokens);
    const style = mediaOnly ? mediaParagraphStyle : blockquoteDepth > 0 ? blockquoteParagraphStyle : listItemDepth > 0 ? listParagraphStyle : paragraphStyle;
    return `<p style="${style}">${text}</p>\n`;
  };
  renderer.strong = function ({ tokens }: Tokens.Strong) {
    return `<strong style="${strongStyle}">${this.parser.parseInline(tokens)}</strong>`;
  };
  renderer.em = function ({ tokens }: Tokens.Em) {
    return `<em style="${emStyle}">${this.parser.parseInline(tokens)}</em>`;
  };
  renderer.del = function ({ tokens }: Tokens.Del) {
    return `<del style="${delStyle}">${this.parser.parseInline(tokens)}</del>`;
  };
  renderer.link = function ({ href, title: linkTitle, tokens }: Tokens.Link) {
    const text = this.parser.parseInline(tokens);
    const target = urlFor(href, true);
    return target ? `<a href="${escapeHtml(target)}" style="${linkStyle}"${linkTitle ? ` title="${escapeHtml(linkTitle)}"` : ''}>${text}</a>` : text;
  };
  renderer.image = ({ href, text, title: imgTitle }: Tokens.Image) => {
    const src = urlFor(href);
    return src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(text)}" style="${imgStyle}"${imgTitle ? ` title="${escapeHtml(imgTitle)}"` : ''}>` : escapeHtml(text);
  };
  renderer.blockquote = function ({ tokens }: Tokens.Blockquote) {
    blockquoteDepth++;
    try {
      return `<blockquote style="${blockquoteStyle}">${this.parser.parse(tokens)}</blockquote>\n`;
    } finally {
      blockquoteDepth--;
    }
  };
  renderer.list = function (token: Tokens.List) {
    const items = token.items.map(item => this.listitem(item)).join('');
    const tag = token.ordered ? 'ol' : 'ul';
    const startAttr = token.ordered && token.start !== 1 && token.start !== '' ? ` start="${token.start}"` : '';
    return `<${tag}${startAttr} style="${token.ordered ? olStyle : ulStyle}">\n${items}</${tag}>\n`;
  };
  renderer.checkbox = ({ checked }: Tokens.Checkbox) => `<span style="${checkboxStyle}">${checked ? '☑' : '☐'}</span>`;
  renderer.listitem = function (item: Tokens.ListItem) {
    listItemDepth++;
    try {
      let content = this.parser.parse(item.tokens, !!item.loose);
      if (item.task) {
        const box = this.checkbox({ checked: !!item.checked });
        content = item.loose && /^<p\b/.test(content) ? content.replace(/^<p([^>]*)>/, `<p$1>${box} `) : `${box} ${content}`;
      }
      return `<li style="${liStyle}">${content}</li>\n`;
    } finally {
      listItemDepth--;
    }
  };
  renderer.codespan = ({ text }: Tokens.Codespan) => `<code style="${codespanStyle}">${escapeHtml(text)}</code>`;
  renderer.code = ({ text, escaped }: Tokens.Code) => {
    const code = text.replace(/\n$/, '');
    return `<pre style="${preStyle}"><code style="${preCodeStyle}">${escaped ? code : escapeHtml(code)}</code></pre>\n`;
  };
  renderer.hr = () => `<hr style="${hrStyle}">\n`;
  renderer.table = function (token: Tokens.Table) {
    const cellHtml = (cell: Tokens.TableCell, striped: boolean) => {
      const tag = cell.header ? 'th' : 'td';
      const align = cell.align ? ` text-align: ${cell.align};` : ' text-align: left;';
      const style = cell.header
        ? inlineStyle(`padding: 10px 12px; border: 1px solid ${t.tableBorderColor}; background-color: ${t.tableHeaderBg}; color: ${t.tableHeaderColor}; font-weight: 600;${align}`)
        : inlineStyle(`padding: 10px 12px; border: 1px solid ${t.tableBorderColor}; color: ${t.bodyColor};${striped ? ` background-color: ${t.tableStripeBg};` : ''}${align}`);
      return `<${tag} style="${style}">${this.parser.parseInline(cell.tokens)}</${tag}>`;
    };
    const headerRow = `<tr>${token.header.map(cell => cellHtml(cell, false)).join('')}</tr>`;
    const bodyRows = token.rows.map((row, index) => `<tr>${row.map(cell => cellHtml(cell, index % 2 === 1)).join('')}</tr>`).join('\n');
    return `<table style="${tableStyle}">\n<thead>\n${headerRow}\n</thead>\n${bodyRows ? `<tbody>\n${bodyRows}\n</tbody>\n` : ''}</table>\n`;
  };

  const markdown = new Marked({ renderer, gfm: true, breaks: true });
  markdown.use({ extensions: [articleVideoExtension(urlFor, videoStyle)] });
  const heading = title.trim() ? `<h1 style="${headingStyles[1]}">${escapeHtml(title.trim())}</h1>\n` : '';
  const content = heading + markdown.parse(body, { async: false });
  return `<section style="${containerStyle}">\n${content}</section>`;
}

function unwrapBlockParagraphs(html: string): string {
  return html
    .trim()
    .replace(/<\/p>\s*<p>/g, '<br>')
    .replace(/^<p>/, '')
    .replace(/<\/p>$/, '')
    .replace(/<p>([\s\S]*?)<\/p>/g, '$1')
    .trim();
}

// Clean semantic HTML without wrapper <section> or inline styles, tailored for X Articles (Draft.js) body pasting.
export function semanticArticleHtml(body: string): string {
  const webUrl = (url: string, link = false) => {
    const safe = safeUrl(url, link);
    if (!safe) return '';
    if (!link && /^file:/i.test(safe)) return '';
    return safe;
  };
  const renderer = new Renderer();

  renderer.html = ({ text }) => escapeHtml(text);
  renderer.heading = function ({ tokens, depth }: Tokens.Heading) {
    const tag = depth <= 2 ? 'h2' : 'h3';
    return `<${tag}>${this.parser.parseInline(tokens)}</${tag}>\n`;
  };
  renderer.paragraph = function ({ tokens }: Tokens.Paragraph) {
    const text = this.parser.parseInline(tokens).trim();
    return text ? `<p>${text}</p>\n` : '';
  };
  renderer.strong = function ({ tokens }: Tokens.Strong) {
    return `<strong>${this.parser.parseInline(tokens)}</strong>`;
  };
  renderer.em = function ({ tokens }: Tokens.Em) {
    return `<em>${this.parser.parseInline(tokens)}</em>`;
  };
  renderer.del = function ({ tokens }: Tokens.Del) {
    return `<del>${this.parser.parseInline(tokens)}</del>`;
  };
  renderer.link = function ({ href, title: linkTitle, tokens }: Tokens.Link) {
    const text = this.parser.parseInline(tokens);
    const target = webUrl(href, true);
    return target ? `<a href="${escapeHtml(target)}"${linkTitle ? ` title="${escapeHtml(linkTitle)}"` : ''}>${text}</a>` : text;
  };
  renderer.image = ({ href, text, title: imgTitle }: Tokens.Image) => {
    const src = webUrl(href);
    return src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(text)}"${imgTitle ? ` title="${escapeHtml(imgTitle)}"` : ''}>` : '';
  };
  renderer.blockquote = function ({ tokens }: Tokens.Blockquote) {
    const inner = unwrapBlockParagraphs(this.parser.parse(tokens));
    return inner ? `<blockquote>${inner}</blockquote>\n` : '';
  };
  renderer.list = function (token: Tokens.List) {
    const items = token.items.map(item => this.listitem(item)).join('');
    const tag = token.ordered ? 'ol' : 'ul';
    const startAttr = token.ordered && token.start !== 1 && token.start !== '' ? ` start="${token.start}"` : '';
    return `<${tag}${startAttr}>\n${items}</${tag}>\n`;
  };
  renderer.checkbox = ({ checked }: Tokens.Checkbox) => (checked ? '☑' : '☐');
  renderer.listitem = function (item: Tokens.ListItem) {
    const parsed = this.parser.parse(item.tokens, !!item.loose);
    const nestedListIndex = parsed.search(/<(?:ul|ol)\b/);
    const content = nestedListIndex === -1
      ? unwrapBlockParagraphs(parsed)
      : `${unwrapBlockParagraphs(parsed.slice(0, nestedListIndex))}\n${parsed.slice(nestedListIndex).trim()}`;
    const prefix = item.task ? `${this.checkbox({ checked: !!item.checked })} ` : '';
    return `<li>${prefix}${content}</li>\n`;
  };
  renderer.codespan = ({ text }: Tokens.Codespan) => `<code>${escapeHtml(text)}</code>`;
  renderer.code = ({ text, escaped }: Tokens.Code) => {
    const code = text.replace(/\n$/, '');
    return `<pre><code>${escaped ? code : escapeHtml(code)}</code></pre>\n`;
  };
  renderer.hr = () => '<hr>\n';
  renderer.table = function (token: Tokens.Table) {
    const header = token.header.map(cell => `<strong>${this.parser.parseInline(cell.tokens).trim()}</strong>`).join(' | ');
    const rows = token.rows.map(row => row.map(cell => this.parser.parseInline(cell.tokens).trim()).join(' | '));
    const lines = [header, ...rows].filter(Boolean);
    return lines.length ? `<p>${lines.join('<br>')}</p>\n` : '';
  };

  const markdown = new Marked({ renderer, gfm: true, breaks: true });
  markdown.use({
    extensions: [{
      name: 'articleVideo',
      level: 'inline' as const,
      start(src: string) { return src.indexOf('<video '); },
      tokenizer(src: string) {
        const match = /^<video controls src="([^"<>]+)"><\/video>/.exec(src);
        if (match) return { type: 'articleVideo', raw: match[0], src: match[1] };
      },
      renderer() { return ''; },
    }],
  });
  return markdown.parse(body, { async: false }).trim();
}

export function articleCopyHtml(
  title: string,
  body: string,
  styleOrId?: string | ArticleStylePreset | null,
  customStyles: CustomArticleStyleRecord[] = [],
): string {
  const preset = styleOrId && typeof styleOrId === 'object' ? styleOrId : resolveArticleStyle(styleOrId, customStyles);
  if (preset.copyMode === 'semantic-body') return semanticArticleHtml(body);
  return styledArticleHtml(title, body, preset, undefined, customStyles);
}
