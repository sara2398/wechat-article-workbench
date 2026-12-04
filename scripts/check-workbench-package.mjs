import { readFile, stat } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root = new URL('../', import.meta.url)
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
assert.equal(pkg.name, 'dsh-wechat-writing-local')
assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
assert.equal(pkg.dsh.client.platform, 'web')
assert(pkg.dsh.client.inject.includes('dsh-desktop-workbenches'))
assert.equal(pkg.repository.url, 'https://github.com/sara2398/wechat-article-workbench.git')
for (const f of [pkg.main, pkg.exports['./client'], pkg.dsh.bundle.patch, 'icon.svg', 'locale/zh.json', 'locale/en.json', 'README.md', 'src/core.mjs', 'src/store.mjs']) assert((await stat(new URL(f, root))).isFile(), f)
const patch = await readFile(new URL('cordis.patch.yml', root), 'utf8')
assert(patch.includes(`name: ${pkg.name}`))
const client = await readFile(new URL(pkg.exports['./client'], root), 'utf8')
assert(client.includes(`id: '${pkg.name}'`))
assert(client.includes('customFrame: true'))
assert(!/register\(\{\s*id:/.test(client))
assert(client.includes("repository: 'https://github.com/sara2398/wechat-article-workbench'"))
assert(!/require\(['"]@deepseek-ai\//.test(client))
assert((await stat(new URL(pkg.exports['./client'], root))).size < 500000)
for(const locale of ['zh', 'en']) {
  const data = JSON.parse(await readFile(new URL(`locale/${locale}.json`, root), 'utf8'))
  assert(data.meta.title && data.meta.description)
}
console.log('Workbench package structure passed; actual installed UI still requires separate verification.')
