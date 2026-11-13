import test from 'node:test';
import assert from 'node:assert/strict';
import { findMatches, replaceMatches } from '../src/findReplaceText.ts';

test('finds literal non-overlapping matches with optional case sensitivity', () => {
  assert.deepEqual(findMatches('A.a a.A A.a', 'a.a', false), [{ start: 0, end: 3 }, { start: 4, end: 7 }, { start: 8, end: 11 }]);
  assert.deepEqual(findMatches('A.a a.A A.a', 'a.a', true), []);
  assert.deepEqual(findMatches('aaaa', 'aa', true), [{ start: 0, end: 2 }, { start: 2, end: 4 }]);
  assert.deepEqual(findMatches('text', '', false), []);
});

test('replaces selected or all matches literally, including deletion and emoji', () => {
  const text = '😀猫 and 猫';
  const matches = findMatches(text, '猫', true);
  assert.deepEqual(matches, [{ start: 2, end: 3 }, { start: 8, end: 9 }]);
  assert.equal(replaceMatches(text, [matches[0]], '$&'), '😀$& and 猫');
  assert.equal(replaceMatches(text, matches, ''), '😀 and ');
  assert.equal(replaceMatches(text, matches, '狗'), '😀狗 and 狗');
});
