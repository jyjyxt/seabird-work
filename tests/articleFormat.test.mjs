import test from 'node:test';
import assert from 'node:assert/strict';
import { articleCopyHtml, articleMediaLink, articleImages, semanticArticleHtml, styledArticleHtml } from '../src/articleFormat.ts';
import {
  allArticleStyles,
  ARTICLE_STYLES,
  ARTICLE_STYLE_STORAGE_KEY,
  buildCustomStylePreset,
  DEFAULT_CUSTOM_STYLE_CONFIG,
  extractStyleConfig,
  loadSavedArticleStyle,
  parseImportedStyleJson,
  resolveArticleStyle,
  saveArticleStyle,
  serializeStyleForExport,
} from '../src/articleStyles.ts';

test('finds article images in markdown while ignoring code and repeated sources', () => {
  const body = '![local](<file:///tmp/one%20image.png>)\n\n![remote][photo]\n\n![again][photo]\n\n`![code](ignored.png)`\n\n[photo]: https://example.com/photo.jpg';
  assert.deepEqual(articleImages(body), ['file:///tmp/one%20image.png', 'https://example.com/photo.jpg']);
});

test('inserts and renders direct image and video URLs safely', () => {
  const image = articleMediaLink('image', 'https://example.com/image.png?a=1&b=2');
  const video = articleMediaLink('video', 'https://example.com/video.mp4?a=1&b=2');
  assert.match(styledArticleHtml('', image), /<img src="https:\/\/example\.com\/image\.png\?a=1&amp;b=2" alt="" style="[^"]*">/);
  assert.match(styledArticleHtml('', video), /<video controls src="https:\/\/example\.com\/video\.mp4\?a=1&amp;b=2" style="[^"]*"><\/video>/);
  const quoted = articleMediaLink('video', 'https://example.com/video.mp4?x="onerror=alert(1)"');
  assert.match(styledArticleHtml('', quoted), /%22onerror=alert\(1\)%22/);
});

test('rejects invalid or non-web media links', () => {
  for (const url of ['', 'example.com/a.png', 'javascript:alert(1)', 'file:///tmp/a.png', 'https://example.com/\nimage.png']) {
    assert.equal(articleMediaLink('image', url), null);
    assert.equal(articleMediaLink('video', url), null);
  }
});

test('renders self-contained inline-styled HTML for WeChat across styles', () => {
  const body = [
    '## 小节标题',
    '',
    '普通段落 **加粗** *斜体* ~~删除~~ `a < b` [链接](https://example.com)',
    '',
    '> 引用段落',
    '',
    '- [x] 已完成任务',
    '- [ ] 待办任务',
    '',
    '```js',
    'const ok = a < b && c > d;',
    '```',
    '',
    '| 列A | 列B |',
    '| :--- | ---: |',
    '| 1 | 2 |',
    '| 3 | 4 |',
    '',
    '![配图](https://example.com/a.png)',
    '',
    '---',
    '',
    '<script>alert(1)</script>',
  ].join('\n');

  const warm = styledArticleHtml('文章标题', body, 'claude-warm');
  assert.match(warm, /^<section style="background-color: #faf9f7;/);
  assert.match(warm, /<h1 style="[^"]*color: #c15f3c;/);
  assert.match(warm, /<h2 style="[^"]*color: #c15f3c;/);
  assert.match(warm, /<strong style="[^"]*color: #c15f3c;/);
  assert.match(warm, /<blockquote style="[^"]*border-left: 4px solid #c15f3c;/);
  assert.match(warm, /<blockquote[^>]*>\s*<p style="[^"]*color: #443c37;/);
  assert.match(warm, /<code style="[^"]*background-color: #f2e8e2;[^"]*">a &lt; b<\/code>/);
  assert.match(warm, /<pre style="[^"]*background-color: #2b2b2b;[^"]*"><code style="[^"]*background-color: transparent;[^"]*">const ok = a &lt; b &amp;&amp; c &gt; d;<\/code><\/pre>/);
  assert.match(warm, /☑/);
  assert.match(warm, /☐/);
  assert.doesNotMatch(warm, /<input\b/);
  assert.match(warm, /<th style="[^"]*text-align: right;/);
  assert.match(warm, /<td style="[^"]*background-color: #fdfcfb;/);
  assert.match(warm, /<img src="https:\/\/example\.com\/a\.png" alt="配图" style="[^"]*max-width: 100%;/);
  assert.match(warm, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(warm, /<script>/);
  assert.doesNotMatch(warm, /\bclass="/);
  assert.doesNotMatch(warm, /var\(--/);
  assert.doesNotMatch(warm, /&#39;/);

  const dark = styledArticleHtml('文章标题', '正文', 'apple-dark');
  assert.match(dark, /^<section style="background-color: #1d1d1f;/);
  assert.match(dark, /color: #e5e5e7;/);
});

test('resolves and persists article style preferences safely', t => {
  assert.equal(resolveArticleStyle('unknown').id, 'default');
  assert.equal(resolveArticleStyle('tech').id, 'tech');
  assert.ok(ARTICLE_STYLES.length >= 6);

  const store = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => { store.set(key, String(value)); },
    },
    configurable: true,
  });
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage);

  assert.equal(loadSavedArticleStyle(), 'default');
  saveArticleStyle('wechat-elegant');
  assert.equal(store.get(ARTICLE_STYLE_STORAGE_KEY), 'wechat-elegant');
  assert.equal(loadSavedArticleStyle(), 'wechat-elegant');
});

test('builds, resolves, renders, and exports/imports custom styles safely', () => {
  const customRecord = {
    id: 'custom-brand',
    name: '品牌定制',
    description: '自定义红白底纹',
    config: {
      ...DEFAULT_CUSTOM_STYLE_CONFIG,
      backgroundColor: '#fcfaf7',
      accentColor: '#c41e3a',
      titleColor: '#1a1a1a',
      bodyColor: '#2d2d2d',
      h2Style: 'pill',
      codeTheme: 'dark',
    },
    updated_at: 100,
  };
  const customList = [customRecord];
  assert.equal(allArticleStyles(customList)[0].id, 'custom-brand');
  const resolved = resolveArticleStyle('custom-brand', customList);
  assert.equal(resolved.custom, true);

  const html = styledArticleHtml('标题', '## 章节\n\n正文', 'custom-brand', undefined, customList);
  assert.match(html, /^<section style="background-color: #fcfaf7;/);
  assert.match(html, /<h2 style="[^"]*"><span style="[^"]*background-color: #c41e3a; color: #ffffff;[^"]*">章节<\/span><\/h2>/);

  const preset = buildCustomStylePreset(customRecord);
  const extracted = extractStyleConfig(preset);
  assert.equal(extracted.h2Style, 'pill');
  assert.equal(extracted.codeTheme, 'dark');

  const exported = serializeStyleForExport(preset);
  const imported = parseImportedStyleJson(exported);
  assert.ok(imported);
  assert.equal(imported.name, '品牌定制');
  assert.equal(imported.config.accentColor, '#c41e3a');
  assert.equal(parseImportedStyleJson('not json'), null);
  assert.equal(parseImportedStyleJson('{"name":"","config":{}}'), null);
});

test('renders clean body-only semantic HTML for X Article style', () => {
  const body = [
    '# 一级小标题',
    '',
    '## 二级小标题',
    '',
    '### 三级小标题',
    '',
    '正文含 **加粗**、*斜体*、~~删除~~、`code` 和 [链接](https://example.com)。',
    '',
    '> 第一段引用',
    '>',
    '> 第二段引用',
    '',
    '- 列表一',
    '',
    '- 列表二',
    '',
    '```ts',
    'const x = 1 < 2;',
    '```',
    '',
    '| 列A | 列B |',
    '| :--- | :--- |',
    '| 1 | 2 |',
    '',
    '![本地图](<file:///tmp/local.png>)',
    '',
    '![外链图](https://example.com/pic.png)',
    '',
    '<script>alert(1)</script>',
  ].join('\n');

  const html = articleCopyHtml('文章主标题不应出现', body, 'x-article');
  assert.equal(html, semanticArticleHtml(body));
  assert.doesNotMatch(html, /文章主标题不应出现/);
  assert.doesNotMatch(html, /<section\b/);
  assert.doesNotMatch(html, /\bstyle="/);
  assert.doesNotMatch(html, /<h1\b/);
  assert.match(html, /<h2>一级小标题<\/h2>/);
  assert.match(html, /<h2>二级小标题<\/h2>/);
  assert.match(html, /<h3>三级小标题<\/h3>/);
  assert.match(html, /<strong>加粗<\/strong>/);
  assert.match(html, /<em>斜体<\/em>/);
  assert.match(html, /<del>删除<\/del>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com\/">链接<\/a>/);
  assert.match(html, /<blockquote>第一段引用<br>第二段引用<\/blockquote>/);
  assert.match(html, /<ul>\n<li>列表一<\/li>\n<li>列表二<\/li>\n<\/ul>/);
  assert.doesNotMatch(html, /<li><p>/);
  assert.match(html, /<pre><code>const x = 1 &lt; 2;<\/code><\/pre>/);
  assert.match(html, /<p><strong>列A<\/strong> \| <strong>列B<\/strong><br>1 \| 2<\/p>/);
  assert.doesNotMatch(html, /<table\b/);
  assert.doesNotMatch(html, /file:\/\//);
  assert.match(html, /<img src="https:\/\/example\.com\/pic\.png" alt="外链图">/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);

  // Other styles still include styled <section> and <h1> title.
  const styled = articleCopyHtml('文章主标题', '正文', 'default');
  assert.match(styled, /^<section style="/);
  assert.match(styled, /<h1 style="[^"]*">文章主标题<\/h1>/);
});
