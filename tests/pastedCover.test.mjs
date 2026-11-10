import test from 'node:test';
import assert from 'node:assert/strict';
import { clipboardImage, imageBase64 } from '../src/pastedCover.ts';

test('selects the pasted image and ignores text or other files', () => {
  const file = { type: 'image/png' };
  const text = { kind: 'string', type: 'text/plain', getAsFile: () => null };
  const image = { kind: 'file', type: 'image/png', getAsFile: () => file };
  assert.equal(clipboardImage({ items: [text, image], files: [] }), file);
  assert.equal(clipboardImage({ items: [], files: [file] }), file);
  assert.equal(clipboardImage({ items: [text], files: [{ type: 'application/pdf' }] }), null);
});

test('reads the pasted image as base64 and reports read failures', async () => {
  const original = globalThis.FileReader;
  try {
    globalThis.FileReader = class {
      readAsDataURL() { this.result = 'data:image/png;base64,YWJj'; this.onload(); }
    };
    assert.equal(await imageBase64(new Blob(['abc'])), 'YWJj');
    globalThis.FileReader = class {
      readAsDataURL() { this.onerror(); }
    };
    await assert.rejects(imageBase64(new Blob()), /无法读取粘贴的图片/);
  } finally { globalThis.FileReader = original; }
});
