import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const source = await readFile(new URL('../src/client.js', import.meta.url), 'utf8')
const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8')
const built = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')

test('client keeps local identity and on-demand native conversation', () => {
  assert(built.includes("id: 'dsh-wechat-writing-local'"))
  assert(source.includes('customFrame: true'))
  assert(!/initialization\s*:/.test(source))
  assert(source.includes("repository: 'https://github.com/sara2398/wechat-article-workbench'"))
  assert(source.includes('aiOpen && active'))
  assert(source.includes('whenDraftExists: \'append\''))
  assert(source.includes('if (!folder) return false'))
  assert(!/\.send\(|\.followup\(/.test(source))
})
test('editor control styles do not directly target native conversation controls', () => {
  assert(!/\.wca\s+(?:textarea|input|select|button|label|header)(?=[\s:{,.])/.test(css))
  assert(css.includes('.wca .wca-business textarea'))
  assert(css.includes('@container'))
  assert(source.includes('disabled: !ready || reading'))
})
test('copy backup supports untitled article and save checks request generation', () => {
  assert(source.includes('doc.title.trim() ? plainText(doc) : doc.body'))
  assert(source.includes('before !== seq.current'))
  assert(source.includes('error || !doc.title.trim()'))
  assert(source.includes('expectedRevision: snapshot.revision'))
})
