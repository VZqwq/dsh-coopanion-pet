import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createSharedPrefsStore, normalizePrefs } from '../lib/shared-prefs.js';

test('normalizePrefs 只接受普通对象并剥离不可序列化值', () => {
  assert.equal(normalizePrefs(null), null);
  assert.equal(normalizePrefs([]), null);
  assert.equal(normalizePrefs('x'), null);
  assert.equal(normalizePrefs({ a: 1, b: undefined, c: () => {} })?.a, 1);
  assert.deepEqual(Object.keys(normalizePrefs({ a: 1, b: undefined }) ?? {}), ['a']);
});

test('共享偏好存储：首次为空，set 后落盘，重新创建能读回', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'coopanion-prefs-'));
  const file = path.join(dir, 'prefs.json');
  try {
    const a = createSharedPrefsStore({ file });
    assert.equal(a.get(), null);
    const saved = a.set({ scheme: 'claude-maid', fpsIndex: 2 });
    assert.equal(saved.scheme, 'claude-maid');
    assert.equal(a.get().fpsIndex, 2);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).scheme, 'claude-maid');

    const b = createSharedPrefsStore({ file });
    assert.equal(b.get().scheme, 'claude-maid');
    assert.equal(b.get().fpsIndex, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('共享偏好存储：非法输入不覆盖已有配置', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'coopanion-prefs-'));
  const file = path.join(dir, 'prefs.json');
  try {
    const store = createSharedPrefsStore({ file });
    store.set({ scheme: 'claude-maid' });
    assert.equal(store.set(null), null);
    assert.equal(store.set([]), null);
    assert.equal(store.set('x'), null);
    assert.equal(store.get().scheme, 'claude-maid');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
