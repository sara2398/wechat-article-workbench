import { readdir, readFile, lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const badNames = /^(?:\.env(?:\..*)?|\.DS_Store|articles\.json|credentials.*|VERIFICATION\.md)$/i
const badContent = /\/Users\/|\/Applications\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{16,}/
let count=0
async function scan(dir) {
  for (const name of await readdir(dir)) {
    if (name.endsWith('.tgz')) continue // archives are separately checked from their explicit pack list
    const path=join(dir,name), info=await lstat(path)
    if(info.isSymbolicLink()) throw new Error('Symlink not allowed: '+name)
    if(badNames.test(name)) throw new Error('Excluded filename: '+name)
    if(info.isDirectory()) {
      if(['node_modules','.git'].includes(name)) throw new Error('Unexpected directory: '+name)
      await scan(path)
    } else {
      const text=await readFile(path,'utf8')
      // The scanner itself contains signatures; never treat its rule text as a credential.
      if(!path.endsWith('check-public-content.mjs') && badContent.test(text)) throw new Error('Sensitive content signature: '+name)
      count++
    }
  }
}
await scan(root)
console.log(`PASS: ${count} public source files scanned. Signature checks are not a complete security audit.`)
