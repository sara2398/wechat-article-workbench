import { constants } from 'node:fs';
import { open, mkdir, lstat, rename, unlink } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { renderArticle } from './core.mjs';

const queues = new Map();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function failure(code, message) { return Object.assign(new Error(message), { code }); }
function validId(id) {
  if (typeof id !== 'string' || !UUID.test(id)) throw failure('INVALID_ID', 'id must be a UUID');
  return id.toLowerCase();
}
function documentFields(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw failure('INVALID_DOCUMENT', 'Expected a document object');
  const { title, body, theme = 'green', fontSize = 16 } = input;
  try { renderArticle({ title, body, theme, fontSize }); }
  catch (error) { throw failure('INVALID_DOCUMENT', error.message); }
  return { title, body, theme, fontSize };
}
async function assertDirectory(root) {
  try {
    const stat = await lstat(root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw failure('UNSAFE_PATH', 'Store root must be a real directory');
    return true;
  } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
function enqueue(root, task) {
  const before = queues.get(root) ?? Promise.resolve();
  const result = before.then(task);
  const settled = result.then(() => {}, () => {});
  queues.set(root, settled);
  settled.then(() => { if (queues.get(root) === settled) queues.delete(root); });
  return result;
}

/** A lazy, single-file store. Serializes all operations across instances in this
 * process for the same resolved root. Not a cross-process database/lock manager.
 */
export function createStore(root) {
  if (typeof root !== 'string' || !root.trim() || root.includes('\0')) throw new TypeError('root must be a non-empty directory path');
  root = resolve(root);
  const file = join(root, 'articles.json');

  async function load() {
    if (!await assertDirectory(root)) return [];
    let handle;
    try {
      // Never follow a symlink for the data file.
      handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
      if (!(await handle.stat()).isFile()) throw failure('CORRUPT_STORE', 'Store data is not a regular file');
      const raw = await handle.readFile('utf8');
      let data;
      try {
        data = JSON.parse(raw);
        if (!data || data.version !== 1 || !Array.isArray(data.docs)) throw new Error('Unsupported store format');
        const ids = new Set();
        for (const doc of data.docs) {
          const id = validId(doc.id);
          if (id !== doc.id || ids.has(id)) throw new Error('Invalid or duplicate id');
          ids.add(id);
          const fields = documentFields(doc);
          if (fields.theme !== doc.theme || fields.fontSize !== doc.fontSize) throw new Error('Missing document fields');
          if (!Number.isSafeInteger(doc.revision) || doc.revision < 1 || typeof doc.updatedAt !== 'string' || !Number.isFinite(Date.parse(doc.updatedAt))) throw new Error('Invalid metadata');
        }
      } catch (error) { throw failure('CORRUPT_STORE', `Refusing to overwrite damaged store: ${error.message}`); }
      return data.docs;
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      if (error.code === 'ELOOP') throw failure('UNSAFE_PATH', 'Store file cannot be a symlink');
      throw error;
    } finally { await handle?.close(); }
  }

  return Object.freeze({
    list() { return enqueue(root, async () => structuredClone(await load())); },
    get(id) {
      return enqueue(root, async () => {
        id = validId(id);
        return structuredClone((await load()).find((doc) => doc.id === id) ?? null);
      });
    },
    save(input) {
      return enqueue(root, async () => {
        const fields = documentFields(input);
        const id = input.id === undefined ? randomUUID() : validId(input.id);
        const expected = input.expectedRevision;
        if (expected !== undefined && (!Number.isSafeInteger(expected) || expected < 0)) throw failure('INVALID_REVISION', 'expectedRevision must be a nonnegative safe integer');
        const docs = await load();
        const index = docs.findIndex((doc) => doc.id === id);
        const old = docs[index];
        if ((old && expected !== old.revision) || (!old && expected !== undefined && expected !== 0)) throw failure('REVISION_CONFLICT', 'Document has changed; reload before saving');
        if (old && old.revision === Number.MAX_SAFE_INTEGER) throw failure('INVALID_REVISION', 'Revision exhausted');
        const doc = { id, ...fields, revision: (old?.revision ?? 0) + 1, updatedAt: new Date().toISOString() };
        if (old) docs[index] = doc; else docs.push(doc);
        await mkdir(root, { recursive: true });
        await assertDirectory(root);
        const temporary = join(root, `.articles-${randomUUID()}.tmp`);
        // Temporary and final paths are fixed children of verified root, so the
        // rename is same-directory atomic and cleanup cannot target user data.
        if (dirname(temporary) !== root || !temporary.startsWith(`${root}/.articles-`) || !temporary.endsWith('.tmp')) throw failure('UNSAFE_PATH', 'Invalid temporary path');
        let handle;
        let ownedTemporary = false;
        try {
          handle = await open(temporary, 'wx', 0o600);
          ownedTemporary = true;
          await handle.writeFile(`${JSON.stringify({ version: 1, docs }, null, 2)}\n`, 'utf8');
          await handle.sync();
          await handle.close(); handle = undefined;
          await rename(temporary, file);
        } finally {
          await handle?.close();
          if (ownedTemporary) await unlink(temporary).catch((error) => { if (error.code !== 'ENOENT') throw error; });
        }
        return structuredClone(doc);
      });
    },
  });
}
