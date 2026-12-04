import { readFile, writeFile, mkdir } from 'node:fs/promises'
const core = (await readFile(new URL('../src/core.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '')
const client = (await readFile(new URL('../src/client.js', import.meta.url), 'utf8')).replace(/^export /gm, '')
const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8')
await mkdir(new URL('../lib/', import.meta.url), { recursive: true })
await writeFile(new URL('../lib/client.js', import.meta.url), `// Generated single-file client; no runtime third-party dependencies.\nwindow.__ModuleLoader__.load({ id: 'dsh-wechat-writing-local', factory: require => {\nconst React = require('react');\n${core}\n${client}\nreturn { inject: ['desktopWorkbenches', 'connection'], apply(ctx) { ctx.effect(() => installClient(ctx, React, renderArticle, plainText, ${JSON.stringify(css)})); } };\n} });\n`)
console.log('Built lib/client.js')
