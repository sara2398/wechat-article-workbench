// Generated single-file client; no runtime third-party dependencies.
window.__ModuleLoader__.load({ id: 'dsh-wechat-writing-local', factory: require => {
const React = require('react');
// No browser/DOM dependency: user input is only ever emitted as escaped text.
const THEMES = Object.freeze({ green: '#16745b', blue: '#2367a0', ink: '#303640', warm: '#a56336' });
const escapeHTML = (value) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function validate({ title, body, theme = 'green', fontSize = 16 } = {}) {
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || /\u0000/.test(title)) throw new TypeError('title must be non-empty text of at most 200 characters');
  if (typeof body !== 'string' || body.length > 200000 || /\u0000/.test(body)) throw new TypeError('body must be text of at most 200000 characters');
  if (!Object.hasOwn(THEMES, theme)) throw new TypeError('Unsupported theme');
  if (!Number.isInteger(fontSize) || fontSize < 12 || fontSize > 24) throw new TypeError('fontSize must be an integer from 12 to 24');
  return { title, body: body.replace(/\r\n?/g, '\n'), theme, fontSize };
}

function inline(text) {
  // Escaping first means even Markdown inside raw HTML cannot introduce markup.
  return escapeHTML(text).replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => `<strong style="font-weight:700;">${a ?? b}</strong>`);
}

function blocks(body) {
  const lines = body.split('\n');
  const result = [];
  let paragraph = [], list = null, quote = [];
  const flushParagraph = () => { if (paragraph.length) result.push({ type: 'p', text: paragraph.join('\n') }); paragraph = []; };
  const flushList = () => { if (list) result.push(list); list = null; };
  const flushQuote = () => { if (quote.length) result.push({ type: 'quote', text: quote.join('\n') }); quote = []; };
  for (const line of lines) {
    if (!line.trim()) { flushParagraph(); flushList(); flushQuote(); continue; }
    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    const item = /^\s{0,3}(?:([-+*])\s+|(\d+)[.)]\s+)(.+)$/.exec(line);
    const quoted = /^\s{0,3}>\s?(.*)$/.exec(line);
    if (/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line)) {
      flushParagraph(); flushList(); flushQuote(); result.push({ type: 'hr' });
    } else if (heading) {
      flushParagraph(); flushList(); flushQuote(); result.push({ type: 'heading', level: heading[1].length, text: heading[2] });
    } else if (item) {
      flushParagraph(); flushQuote();
      const type = item[2] ? 'ol' : 'ul';
      if (list && list.type !== type) flushList();
      list ??= { type, items: [] };
      list.items.push(item[3]);
    } else if (quoted) {
      flushParagraph(); flushList(); quote.push(quoted[1]);
    } else {
      flushList(); flushQuote(); paragraph.push(line);
    }
  }
  flushParagraph(); flushList(); flushQuote();
  return result;
}

/** Render a deliberately small, safe Markdown subset with inline styles only.
 * Links/images are inert literal text: no external resources or href/src exist.
 */
function renderArticle(input) {
  const { title, body, theme, fontSize } = validate(input);
  const color = THEMES[theme];
  const content = blocks(body).map((block) => {
    if (block.type === 'hr') return `<hr style="border:0;border-top:1px solid #dce4df;margin:28px 0;" />`;
    if (block.type === 'heading') return `<h${block.level} style="color:${color};font-size:${Math.max(fontSize, 27 - block.level * 2)}px;font-weight:700;line-height:1.5;margin:28px 0 14px;">${inline(block.text)}</h${block.level}>`;
    if (block.type === 'quote') return `<blockquote style="margin:20px 0;padding:12px 18px;border-left:3px solid ${color};background:#f5f7f6;color:#59645f;white-space:pre-wrap;">${inline(block.text)}</blockquote>`;
    if (block.items) return `<${block.type} style="padding-left:28px;margin:16px 0;">${block.items.map((item) => `<li style="margin:8px 0;">${inline(item)}</li>`).join('')}</${block.type}>`;
    return `<p style="margin:16px 0;white-space:pre-wrap;">${inline(block.text)}</p>`;
  }).join('\n');
  return `<section style="font-family:-apple-system,BlinkMacSystemFont,Arial,sans-serif;font-size:${fontSize}px;line-height:1.85;color:#303640;background:#ffffff;padding:24px;overflow-wrap:anywhere;"><h1 style="color:${color};font-size:28px;line-height:1.4;font-weight:700;margin:0 0 28px;">${escapeHTML(title)}</h1>\n${content}</section>`;
}

/** Plain text retains literal HTML as text, never parses it. */
function plainText({ title, body } = {}) {
  const checked = validate({ title, body });
  const strip = (text) => text.replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => a ?? b);
  const text = blocks(checked.body).map((block) => {
    if (block.type === 'hr') return '———';
    if (block.items) return block.items.map((item, i) => `${block.type === 'ol' ? `${i + 1}.` : '•'} ${strip(item)}`).join('\n');
    return strip(block.text);
  }).join('\n\n');
  return `${checked.title}${text ? `\n\n${text}` : ''}`;
}

// Bundled with core.mjs and style.css by scripts/build.mjs.
function installClient(ctx, React, renderArticle, plainText, css) {
  const h = React.createElement
  const fresh = () => ({ title: '', body: '', theme: 'green', fontSize: 16, revision: 0 })
  const rpc = async (payload) => {
    const result = await ctx.connection.rpc.call('/api', 'wechat-article-market/articles', payload)
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  async function openAssistant(service, entry, doc, task, request) {
    if (!service.isActive()) throw new Error('请先切换到微信公众号工作台')
    let sessionId = service.currentSession()
    if (!sessionId || !service.ownsSession(sessionId)) {
      const folder = await service.ctx.uiWorkspace.pickDirectory()
      if (!folder) return false
      if (!service.isActive()) return false
      sessionId = await service.ensureSession({ folder })
    }
    if (!service.isActive() || service.currentSession() !== sessionId || !service.ownsSession(sessionId)) return false
    const prompt = `请协助我${task}微信公众号文章。写作要求：${request || '先根据文章内容给出建议，不编造事实。'}\n\n文章标题：${doc.title || '待定'}\n${doc.id ? `本机文章 id：${doc.id}，revision：${doc.revision}。可用 wechat_market_article 工具读取最新版本，保存前检查 revision，不覆盖并发编辑。` : '尚未保存文章，请先在对话给出结果，不自行创建文章。'}\n\n当前正文：\n${doc.body}\n\n不要自动发布，不调用其他工作台工具；不确定的事实明确标注。`
    let prepared = false
    await service.ctx.sessions.using(sessionId, { source: 'controllerOperation' }, async reference => {
      const binding = await reference.ready
      if (!service.isActive() || service.currentSession() !== sessionId || !service.ownsSession(sessionId)) return
      const input = service.ctx.get('conversation')?.input
      if (!input?.requestDraftInitialization) throw new Error('当前客户端暂不支持准备 AI 草稿')
      const result = input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' })
      if (result !== 'applied') throw new Error('当前对话有未完成操作，请处理后重试；原草稿未被替换')
      prepared = true
    })
    return prepared
  }
  function Panel({ service, entry, active, conversation }) {
    const [docs, setDocs] = React.useState([])
    const [doc, setDoc] = React.useState(fresh)
    const [ready, setReady] = React.useState(false)
    const [busy, setBusy] = React.useState(false)
    const [reading, setReading] = React.useState(false)
    const [status, setStatus] = React.useState('正在读取本机草稿…')
    const [error, setError] = React.useState(false)
    const [dirty, setDirty] = React.useState(false)
    const [aiOpen, setAiOpen] = React.useState(false)
    const [request, setRequest] = React.useState('')
    const [aiBusy, setAiBusy] = React.useState(false)
    const aiPending = React.useRef(false)
    const current = React.useRef(doc)
    const saving = React.useRef(false)
    const mounted = React.useRef(true)
    const seq = React.useRef(0)
    const tell = (text, failed = false) => { setStatus(text); setError(failed) }
    React.useEffect(() => {
      mounted.current = true
      rpc({ action: 'list' }).then(({ docs }) => {
        if (!mounted.current) return
        setDocs(docs); setReady(true); tell('草稿只保存在本机；使用 AI 时，文章和要求会发送给当前配置的模型。')
      }).catch(e => { if (mounted.current) tell(`读取失败：${e.message}。请点击“重新读取”。`, true) })
      return () => { mounted.current = false }
    }, [])
    const change = (field, value) => {
      seq.current += 1
      if (typeof value === 'string') value = value.replace(/\u0000/g, '')
      const next = { ...current.current, [field]: value }
      current.current = next; setDoc(next); setDirty(true); tell(next.title.trim() ? '尚未保存，停止输入后自动保存。' : '填写标题后才能自动保存；也可以先复制正文备份。')
    }
    async function save() {
      if (saving.current) throw new Error('草稿正在保存，请稍后重试')
      const snapshot = current.current
      if (!snapshot.title.trim()) throw new Error('请先填写文章标题，再保存草稿')
      saving.current = true; setBusy(true)
      const at = seq.current
      try {
        const { doc: saved } = await rpc({ action: 'save', doc: { ...snapshot, expectedRevision: snapshot.revision } })
        if (!mounted.current) return saved
        setDocs(prev => [saved, ...prev.filter(x => x.id !== saved.id)])
        const next = at === seq.current ? saved : { ...current.current, id: saved.id, revision: saved.revision, updatedAt: saved.updatedAt }
        current.current = next; setDoc(next); setDirty(at !== seq.current)
        tell(at === seq.current ? `已保存 · ${new Date(saved.updatedAt).toLocaleTimeString()}` : '最新输入待保存。')
        return saved
      } finally { saving.current = false; if (mounted.current) setBusy(false) }
    }
    React.useEffect(() => {
      if (!dirty || !ready || busy || error || !doc.title.trim()) return
      const timer = setTimeout(() => save().catch(e => tell(`保存失败：${e.message}。当前内容仍保留在编辑器中；可复制正文备份，或点击重新读取查看本机版本。`, true)), 1200)
      return () => clearTimeout(timer)
    }, [doc, dirty, ready, busy])
    React.useEffect(() => {
      const handler = e => { if (dirty) { e.preventDefault(); e.returnValue = '' } }
      window.addEventListener('beforeunload', handler)
      return () => window.removeEventListener('beforeunload', handler)
    }, [dirty])
    async function switchDoc(id) {
      try {
        const before = seq.current
        if (dirty) await save()
        if (before !== seq.current) throw new Error('你在保存期间继续编辑了文章，请等待保存后再切换')
        if (id) {
          setBusy(true); setReading(true)
          const { doc: loaded } = await rpc({ action: 'get', id })
          if (!loaded) throw new Error('该草稿不存在，请重新读取')
          current.current = loaded; setDoc(loaded)
        } else { const next = fresh(); current.current = next; setDoc(next) }
        setDirty(false); seq.current += 1; tell(id ? '已打开草稿。' : '新文章：先填写标题和正文，也可以请 AI 协助。')
      } catch (e) { tell(e.message, true) }
      finally { setBusy(false); setReading(false) }
    }
    async function reload() {
      if (dirty && !window.confirm('重新读取会替换编辑器中尚未保存的内容。请先复制备份；确定继续吗？')) return
      setBusy(true); setReading(true)
      try {
        const result = await rpc({ action: 'list' }); setDocs(result.docs); setReady(true)
        const next = result.docs.find(x => x.id === current.current.id) || fresh()
        seq.current += 1; current.current = next; setDoc(next); setDirty(false); tell('已重新读取本机草稿。')
      } catch(e) { tell(`读取失败：${e.message}`, true) }
      finally { setBusy(false); setReading(false) }
    }
    async function copy(formatted) {
      try {
        const text = doc.title.trim() ? plainText(doc) : doc.body
        if (formatted) {
          if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('当前环境不支持富文本复制，请选择下方预览内容手动复制，或使用“复制正文”')
          await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([renderArticle(doc)], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
        } else { await navigator.clipboard.writeText(text) }
        tell(formatted ? '已复制排版内容。到公众号后台粘贴后，请再次检查标题、间距和手机预览。' : '已复制正文。')
      } catch(e) { tell(`复制未完成：${e.message}`, true) }
    }
    async function askAI(task) {
      if (aiPending.current || !active) return
      aiPending.current = true; setAiBusy(true)
      try {
        if (!request.trim() && !current.current.title.trim()) throw new Error('请先填写文章标题或写作要求')
        if (dirty && current.current.title.trim()) await save()
        const prepared = await openAssistant(service, entry, current.current, task, request)
        if (!prepared) { tell('已取消或已切换页面，未填入 AI 请求。'); return }
        if (mounted.current && service.isActive()) { setAiOpen(true); tell('已准备 AI 请求草稿，请在对话中检查后发送。AI 修改文章后，点击“重新读取”查看；未保存的本地编辑不会被静默覆盖。') }
      } catch(e) { tell(`AI 协助未开始：${e.message}`, true) }
      finally { aiPending.current = false; if (mounted.current) setAiBusy(false) }
    }
    function toggleAssistant() {
      if (aiOpen) { setAiOpen(false); return }
      const id = service.currentSession()
      if (id && service.ownsSession(id)) { setAiOpen(true); tell('已打开现有 AI 对话，没有追加新请求。'); return }
      askAI('协助写作')
    }
    const btn = (label, onClick, extra = {}) => h('button', { type: 'button', onClick, ...extra }, label)
    const article = renderArticle({ ...doc, title: doc.title.trim() || '在这里预览你的文章' })
    return h('section', { className: 'wca', 'aria-label': '微信公众号工作台' },
      h('style', null, css),
      h('header', { className: 'wca-toolbar' }, h('div', { className: 'wca-grow' }, h('h1', null, '微信公众号工作台'), h('span', { className: 'muted' }, '把想法写成文章，把文章排得好读。')), btn('新文章', () => switchDoc(''), { disabled: busy || aiBusy || !ready }), btn(aiOpen ? '收起 AI 对话' : 'AI 写作协助', toggleAssistant, { disabled: busy || aiBusy || !ready })),
      h('div', { className: `wca-status ${error ? 'wca-error' : 'muted'}`, role: 'status', 'aria-live': 'polite' }, status),
      h('div', { className: 'wca-main' },
        h('div', { className: 'wca-business' },
          h('div', { className: 'wca-actions' },
            h('select', { 'aria-label': '选择草稿', value: doc.id || '', disabled: busy || aiBusy || !ready, onChange: e => switchDoc(e.target.value) }, h('option', { value: '' }, '新文章 / 选择本机草稿'), ...docs.map(d => h('option', { key: d.id, value: d.id }, d.title))),
            btn(busy ? '保存中…' : '保存草稿', () => save().catch(e => tell(e.message, true)), { disabled: busy || aiBusy || !ready, className: 'primary' }),
            btn('重新读取', reload, { disabled: busy }), btn('复制排版', () => copy(true)), btn('复制正文', () => copy(false))),
          h('div', { className: 'wca-grid' },
            h('section', { className: 'wca-card' }, h('h2', null, '01 / 写文章'),
              h('label', { htmlFor: 'wca-title' }, '文章标题'), h('input', { id: 'wca-title', value: doc.title, maxLength: 200, disabled: !ready || reading, placeholder: '写一个让读者愿意点开的标题', onChange: e => change('title', e.target.value) }),
              h('label', { htmlFor: 'wca-body' }, '正文'), h('textarea', { id: 'wca-body', value: doc.body, maxLength: 200000, disabled: !ready || reading, placeholder: '从一句想法开始…\n\n## 小标题\n用 **文字** 标记重点\n> 引用或金句\n- 列表项目', onChange: e => change('body', e.target.value) }),
              h('p', { className: 'wca-help muted' }, `${doc.body.length.toLocaleString()} 字符 · 支持标题、引用、**重点**、列表。暂不支持图片、表格和链接。`),
              h('label', { htmlFor: 'wca-request' }, '给 AI 的写作要求'), h('textarea', { id: 'wca-request', className: 'request', value: request, placeholder: '例如：面向职场新人，语气自然，约 1200 字，不编造数据。', onChange: e => setRequest(e.target.value) }),
              h('div', { className: 'wca-actions' }, ...['拟标题', '列提纲', '写初稿', '润色正文'].map(t => btn(t, () => askAI(t), { key: t, disabled: busy || aiBusy || !ready }))),
              h('p', { className: 'wca-help muted' }, 'AI 使用 DSH 当前配置的模型。请求由你检查并发送；生成内容需核实事实。')),
            h('section', { className: 'wca-card' }, h('h2', null, '02 / 排版预览'),
              h('div', { className: 'wca-options' },
                h('label', null, '文章风格', h('select', { value: doc.theme, disabled: !ready || reading, onChange: e => change('theme', e.target.value) }, ...[['green','清新绿'],['blue','知性蓝'],['ink','简约黑'],['warm','暖调橙']].map(([value,label]) => h('option', { key: value, value }, label)))),
                h('label', null, '正文字号', h('select', { value: doc.fontSize, disabled: !ready || reading, onChange: e => change('fontSize', Number(e.target.value)) }, ...[14,15,16,17,18,20].map(x => h('option', { key: x, value: x }, `${x}px`))))),
              h('div', { className: 'wca-preview', 'aria-label': '公众号文章排版预览', dangerouslySetInnerHTML: { __html: article } }),
              h('p', { className: 'wca-help muted' }, '预览模拟公众号阅读样式，不等同于微信最终效果；粘贴后请在公众号后台手机预览。标题也可能需要单独填入标题栏。')))),
        aiOpen && active && h('aside', { className: 'wca-chat', 'aria-label': 'AI 写作对话' }, btn('收起对话，继续编辑', () => setAiOpen(false)), h('div', null, conversation || h('p', null, '会话正在准备；如未出现，请收起后重试。')))))
  }
  return ctx.desktopWorkbenches.register({ title: '微信公众号工作台', repository: 'https://github.com/sara2398/wechat-article-workbench', description: '本机写文章、保存草稿、实时排版，按需请 AI 协助。', customFrame: true }, Panel)
}

return { inject: ['desktopWorkbenches', 'connection'], apply(ctx) { ctx.effect(() => installClient(ctx, React, renderArticle, plainText, ".wca{height:100%;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;container-type:inline-size;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font:14px/1.5 system-ui,sans-serif}.wca *{box-sizing:border-box}.wca>header{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:18px 22px;border-bottom:1px solid var(--dsw-alias-border-l2);flex-shrink:0}.wca h1{font-size:19px;margin:0;overflow-wrap:anywhere}.wca :is(.wca-toolbar,.wca-business) button,.wca .wca-business select,.wca .wca-business input,.wca .wca-business textarea{font:inherit;color:inherit;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);border-radius:8px;padding:9px 12px;min-width:0}.wca :is(.wca-toolbar,.wca-business) button{cursor:pointer;white-space:nowrap;flex-shrink:0}.wca :is(.wca-toolbar,.wca-business) button:disabled{opacity:.5;cursor:wait}.wca :is(.wca-toolbar,.wca-business) button:focus-visible,.wca .wca-business input:focus-visible,.wca .wca-business textarea:focus-visible,.wca .wca-business select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.wca .primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted)}.wca .muted{color:var(--dsw-alias-label-secondary)}.wca-main{display:flex;flex:1;min-height:0;min-width:0}.wca-business{flex:1;min-width:0;min-height:0;overflow:auto;padding:20px;container-type:inline-size}.wca-status{padding:8px 22px;border-bottom:1px solid var(--dsw-alias-border-l2);overflow-wrap:anywhere;flex-shrink:0}.wca-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:16px}.wca-actions select{flex:1;min-width:150px;max-width:340px}.wca-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px}.wca-card{min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:18px;background:var(--dsw-alias-bg-layer-1)}.wca-card h2{font-size:15px;margin:0 0 14px}.wca .wca-business label{display:block;margin:12px 0 6px}.wca .wca-business input,.wca .wca-business textarea{width:100%}.wca .wca-business textarea{resize:vertical;min-height:330px;line-height:1.8}.wca .request{min-height:80px}.wca-help{margin:8px 0;font-size:12px;overflow-wrap:anywhere}.wca-preview{max-width:440px;margin:0 auto;overflow:hidden;border-radius:8px}.wca-options{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px;align-items:end}.wca-options label{margin:0;display:flex;flex-direction:column;gap:4px}.wca-options select{max-width:100%}.wca-chat{flex:0 0 42%;min-width:300px;min-height:0;display:flex;flex-direction:column;border-left:1px solid var(--dsw-alias-border-l2);overflow:hidden}.wca-chat>div{flex:1;min-height:0;overflow:hidden}.wca-chat>button{margin:10px;align-self:flex-end;font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l3);border-radius:8px;padding:9px 12px;cursor:pointer;white-space:nowrap}.wca-error{font-weight:600}.wca-empty{padding:20px 0;max-width:700px}.wca-empty p{overflow-wrap:anywhere}.wca-grow{flex:1}@container(max-width:850px){.wca-grid{grid-template-columns:minmax(0,1fr)}}@container(max-width:760px){.wca-main{flex-direction:column}.wca-chat{flex:0 0 65%;min-width:0;border-left:0;border-top:1px solid var(--dsw-alias-border-l2)}.wca-business{padding:12px}.wca>header{padding:12px}.wca-status{padding:8px 12px}}")); } };
} });
