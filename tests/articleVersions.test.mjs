import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOriginalToPlatforms,
  hasVersionContent,
  isVersionSameAsOriginal,
  overwrittenPlatforms,
  readVersion,
  writeVersion,
} from '../src/articleVersions.ts';

const baseArticle = {
  id: 1,
  title: '  原稿标题  ',
  body: '原稿正文内容',
  tags: '写作',
  versions: {
    微信公众号: { title: '公众号标题', body: '公众号改写正文' },
  },
  material_ids: [2],
  cover: null,
  style: 'default',
  updated_at: '2026-12-02T00:00:00Z',
};

test('reads, writes, and clears platform versions without mutating original state', () => {
  assert.deepEqual(readVersion(baseArticle, 'original'), { title: '  原稿标题  ', body: '原稿正文内容' });
  assert.deepEqual(readVersion(baseArticle, 'X'), { title: '', body: '' });
  assert.equal(hasVersionContent(baseArticle, 'X'), false);

  const withX = writeVersion(baseArticle, 'X', { title: 'X Title', body: 'X Body' });
  assert.equal(hasVersionContent(withX, 'X'), true);
  assert.equal(baseArticle.versions.X, undefined);

  const clearedX = writeVersion(withX, 'X', { title: '   ', body: '' });
  assert.equal(clearedX.versions.X, undefined);
  assert.equal(hasVersionContent(clearedX, 'X'), false);
});

test('applies original draft directly to one or multiple platforms and tracks synced status', () => {
  const { article: appliedOnce, applied } = applyOriginalToPlatforms(baseArticle, ['X', '知乎', 'X', 'original']);
  assert.deepEqual(applied, ['X', '知乎']);
  assert.deepEqual(appliedOnce.versions.X, { title: '原稿标题', body: '原稿正文内容' });
  assert.deepEqual(appliedOnce.versions['知乎'], { title: '原稿标题', body: '原稿正文内容' });
  assert.deepEqual(appliedOnce.versions['微信公众号'], baseArticle.versions['微信公众号']);
  assert.equal(isVersionSameAsOriginal(appliedOnce, 'X'), true);
  assert.equal(isVersionSameAsOriginal(appliedOnce, '微信公众号'), false);
  assert.equal(isVersionSameAsOriginal(appliedOnce, 'original'), false);

  // Re-applying to already synced platforms is a no-op.
  const second = applyOriginalToPlatforms(appliedOnce, ['X']);
  assert.deepEqual(second.applied, []);
  assert.equal(second.article, appliedOnce);
});

test('identifies only non-matching non-empty platforms as overwritten before applying', () => {
  const { article: withSyncedX } = applyOriginalToPlatforms(baseArticle, ['X']);
  assert.deepEqual(overwrittenPlatforms(withSyncedX, ['X', '知乎', '微信公众号', 'original', '微信公众号']), ['微信公众号']);

  const { article: overwritten, applied } = applyOriginalToPlatforms(withSyncedX, ['微信公众号', 'X']);
  assert.deepEqual(applied, ['微信公众号']);
  assert.equal(isVersionSameAsOriginal(overwritten, '微信公众号'), true);
});

test('does not apply when original draft is empty', () => {
  const emptyOriginal = { ...baseArticle, title: '  ', body: '\n' };
  assert.equal(hasVersionContent(emptyOriginal, 'original'), false);
  const result = applyOriginalToPlatforms(emptyOriginal, ['X']);
  assert.deepEqual(result.applied, []);
  assert.equal(result.article, emptyOriginal);
});
