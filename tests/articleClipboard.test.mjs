import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFormattedArticle } from '../src/articleClipboard.ts';
import { styledArticleHtml } from '../src/articleFormat.ts';

test('copies rendered article HTML and plain text together', async t => {
  let removed = false;
  let item;
  const element = { style: {}, innerHTML: '', innerText: '标题\n\n正文', remove() { removed = true; } };
  for (const [key, value] of Object.entries({
    document: { createElement: () => element, body: { appendChild: () => {} } },
    navigator: { clipboard: { write: async items => { [item] = items; } } },
    ClipboardItem: class { constructor(data) { this.data = data; } },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }

  const html = styledArticleHtml('标题', '正文 **加粗** [链接](https://example.com)');
  await copyFormattedArticle(html);
  assert.equal(element.innerHTML, html);
  assert.equal(await item.data['text/html'].text(), html);
  assert.match(html, /<strong style="[^"]*">加粗<\/strong>/);
  assert.match(html, /<a href="https:\/\/example\.com\/" style="[^"]*">链接<\/a>/);
  assert.equal(await item.data['text/plain'].text(), '标题\n\n正文');
  assert.equal(removed, true);
});

test('falls back to copy event when Clipboard API write fails', async t => {
  let removed = false;
  let listener = null;
  const clipboard = {};
  const element = { style: {}, innerHTML: '', innerText: '标题\n\n正文', remove() { removed = true; } };
  for (const [key, value] of Object.entries({
    document: {
      createElement: () => element,
      body: { appendChild: () => {} },
      addEventListener: (event, fn) => { if (event === 'copy') listener = fn; },
      removeEventListener: (event, fn) => { if (event === 'copy' && listener === fn) listener = null; },
      execCommand: cmd => {
        if (cmd !== 'copy' || !listener) return false;
        let prevented = false;
        listener({
          preventDefault() { prevented = true; },
          clipboardData: { setData(type, data) { clipboard[type] = data; } },
        });
        return prevented;
      },
    },
    navigator: { clipboard: { write: async () => { throw new Error('blocked'); } } },
    ClipboardItem: class { constructor(data) { this.data = data; } },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }

  const html = styledArticleHtml('标题', '正文 **加粗**', 'tech');
  await copyFormattedArticle(html);
  assert.equal(clipboard['text/html'], html);
  assert.equal(clipboard['text/plain'], '标题\n\n正文');
  assert.equal(listener, null);
  assert.equal(removed, true);
});

test('uses native HTML clipboard writer when available and falls back on false', async t => {
  let removed = false;
  let webCalled = false;
  let nativePayload = null;
  const element = { style: {}, innerHTML: '', innerText: '正文内容', remove() { removed = true; } };
  for (const [key, value] of Object.entries({
    document: { createElement: () => element, body: { appendChild: () => {} } },
    navigator: { clipboard: { write: async () => { webCalled = true; } } },
    ClipboardItem: class { constructor(data) { this.data = data; } },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }

  await copyFormattedArticle('<p>正文内容</p>', async (html, plainText) => {
    nativePayload = { html, plainText };
    return true;
  });
  assert.deepEqual(nativePayload, { html: '<p>正文内容</p>', plainText: '正文内容' });
  assert.equal(webCalled, false);
  assert.equal(removed, true);

  await copyFormattedArticle('<p>正文内容</p>', async () => false);
  assert.equal(webCalled, true);
});
