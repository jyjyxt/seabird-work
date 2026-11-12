import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFormattedArticle } from '../src/articleClipboard.ts';
import { articleHtml } from '../src/articleFormat.ts';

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

  const html = articleHtml('标题', '正文 **加粗** [链接](https://example.com)');
  await copyFormattedArticle(html);
  assert.equal(element.innerHTML, html);
  assert.equal(await item.data['text/html'].text(), html);
  assert.match(html, /<strong>加粗<\/strong>/);
  assert.match(html, /<a href="https:\/\/example.com\/">链接<\/a>/);
  assert.equal(await item.data['text/plain'].text(), '标题\n\n正文');
  assert.equal(removed, true);
});
