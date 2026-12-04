import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, readdir, stat, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, dirname, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createStore } from '../src/store.mjs';

async function setup(t) {
  const base = resolve(await mkdtemp(join(tmpdir(), 'wechat-store-test-')));
  const tempRoot = resolve(tmpdir());
  t.after(async () => {
    // Check the exact resolved absolute deletion target before recursive cleanup.
    assert.equal(dirname(base), tempRoot);
    assert.ok(basename(base).startsWith('wechat-store-test-'));
    assert.notEqual(base, tempRoot);
    await rm(base, { recursive: true, force: true });
  });
  const root = join(base, 'data');
  return { base, root, store: createStore(root) };
}
const input = { title: '测试文章', body: '# 内容\n\n正文 **加粗**', theme: 'green', fontSize: 16 };
const hasCode = (code) => (error) => error.code === code;

test('empty reads and invalid saves do not create root', async (t) => {
  const { root, store } = await setup(t);
  assert.deepEqual(await store.list(), []);
  assert.equal(await store.get(randomUUID()), null);
  await assert.rejects(store.save({ title: '', body: '' }), hasCode('INVALID_DOCUMENT'));
  await assert.rejects(stat(root), { code: 'ENOENT' });
  assert.equal(store.delete, undefined);
});
test('round trip stores full content, defaults, revision and private single JSON', async (t) => {
  const { root, store } = await setup(t);
  const doc = await store.save({ title: input.title, body: input.body });
  assert.match(doc.id, /^[0-9a-f-]{36}$/);
  assert.equal(doc.revision, 1);
  assert.equal(doc.theme, 'green');
  assert.equal(doc.fontSize, 16);
  assert.equal(new Date(doc.updatedAt).toISOString(), doc.updatedAt);
  assert.deepEqual(await store.get(doc.id), doc);
  assert.deepEqual(await createStore(root).list(), [doc]);
  assert.deepEqual(await readdir(root), ['articles.json']);
  const data = JSON.parse(await readFile(join(root, 'articles.json'), 'utf8'));
  assert.deepEqual(data, { version: 1, docs: [doc] });
  assert.equal((await stat(join(root, 'articles.json'))).mode & 0o777, 0o600);
  const changed = await store.save({ ...doc, body: '更新', expectedRevision: 1 });
  assert.equal(changed.revision, 2);
  assert.equal(changed.body, '更新');
  assert.equal((await store.list()).length, 1);
});
test('optimistic concurrency rejects stale or absent revisions without data loss', async (t) => {
  const { store } = await setup(t);
  const id = randomUUID();
  const first = await store.save({ ...input, id, expectedRevision: 0 });
  for (const expectedRevision of [undefined, 0, 2]) await assert.rejects(store.save({ ...first, expectedRevision }), hasCode('REVISION_CONFLICT'));
  for (const expectedRevision of [-1, 0.5, '1', null]) await assert.rejects(store.save({ ...first, expectedRevision }), hasCode('INVALID_REVISION'));
  await assert.rejects(store.save({ ...input, id: randomUUID(), expectedRevision: 1 }), hasCode('REVISION_CONFLICT'));
  assert.deepEqual(await store.get(id), first);
});
test('concurrent writes serialize across store instances, rejected writes do not poison queue', async (t) => {
  const { root, store } = await setup(t);
  await Promise.all(Array.from({ length: 30 }, (_, i) => createStore(root).save({ ...input, title: `文档${i}` })));
  assert.equal((await store.list()).length, 30);
  const doc = (await store.list())[0];
  const outcomes = await Promise.allSettled(Array.from({ length: 10 }, () => createStore(root).save({ ...doc, expectedRevision: 1 })));
  assert.equal(outcomes.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter((item) => item.status === 'rejected' && item.reason.code === 'REVISION_CONFLICT').length, 9);
  await store.save(input);
  assert.equal((await store.list()).length, 31);
  assert.deepEqual(await readdir(root), ['articles.json']);
});
test('invalid IDs, document types, CSS values and long text are rejected', async (t) => {
  const { store } = await setup(t);
  for (const id of ['../secret', '', null, '123', `${randomUUID()}/x`]) {
    await assert.rejects(store.get(id), hasCode('INVALID_ID'));
    await assert.rejects(store.save({ ...input, id }), hasCode('INVALID_ID'));
  }
  for (const fields of [null, [], { ...input, title: 1 }, { ...input, title: 'x'.repeat(201) }, { ...input, body: 'x'.repeat(200001) }, { ...input, body: '\0' }, { ...input, theme: 'bad' }, { ...input, fontSize: '16' }]) await assert.rejects(store.save(fields), hasCode('INVALID_DOCUMENT'));
  assert.deepEqual(await store.list(), []);
});
test('corrupt and structurally invalid stores cannot be overwritten', async (t) => {
  const { root, store } = await setup(t);
  const doc = await store.save(input);
  const file = join(root, 'articles.json');
  for (const raw of ['{broken', '{}', JSON.stringify({ version: 2, docs: [] }), JSON.stringify({ version: 1, docs: [{ ...doc, revision: 0 }] }), JSON.stringify({ version: 1, docs: [doc, doc] }), JSON.stringify({ version: 1, docs: [{ ...doc, body: null }] })]) {
    await writeFile(file, raw);
    await assert.rejects(store.list(), hasCode('CORRUPT_STORE'));
    await assert.rejects(store.save(input), hasCode('CORRUPT_STORE'));
    assert.equal(await readFile(file, 'utf8'), raw);
  }
});
test('root and data-file symlinks are rejected, outside data untouched', async (t) => {
  const { base, root, store } = await setup(t);
  const outside = join(base, 'outside.json');
  await writeFile(outside, 'sentinel');
  await store.save(input);
  const linkedRoot = join(base, 'linked-root');
  await symlink(root, linkedRoot);
  await assert.rejects(createStore(linkedRoot).save(input), hasCode('UNSAFE_PATH'));
  // Replace only a known absolute file inside the verified test directory.
  const file = resolve(root, 'articles.json');
  assert.equal(dirname(file), root);
  assert.equal(basename(file), 'articles.json');
  await rm(file);
  await symlink(outside, file);
  await assert.rejects(store.list(), hasCode('UNSAFE_PATH'));
  await assert.rejects(store.save(input), hasCode('UNSAFE_PATH'));
  assert.equal(await readFile(outside, 'utf8'), 'sentinel');
});
test('returned documents cannot mutate store state', async (t) => {
  const { store } = await setup(t);
  const doc = await store.save(input);
  doc.title = 'mutated';
  const list = await store.list();
  list[0].body = 'mutated';
  list.push(doc);
  const actual = await store.get(doc.id);
  assert.equal(actual.title, input.title);
  assert.equal(actual.body, input.body);
  assert.equal((await store.list()).length, 1);
});
