import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createStore } from '../src/store.mjs'

export const name = 'wechat-article-market'
export const inject = ['connection', 'tools', 'desktopWorkbenchOwnership']
export const Config = Schema.object({ root: Schema.string().required() })
const OWNER = 'sara2398/wechat-article-workbench'

export function apply(ctx, config) {
  const store = createStore(config.root)
  const operation = async (args) => {
    if (!args || typeof args !== 'object') throw new Error('无效请求')
    if (args.action === 'list') return { docs: await store.list() }
    if (args.action === 'get') return { doc: await store.get(args.id) }
    if (args.action === 'save') return { doc: await store.save(args.doc) }
    throw new Error('不支持的操作')
  }
  // Shared exact API routes retain Connection's authentication and owner fence.
  // Avoid a separate webServer route, which is unavailable in some Desktop contexts.
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/wechat-article-market/articles', methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      let rpcId
      try {
        request.signal.throwIfAborted()
        const message = await request.json()
        rpcId = message.rpcId
        if (typeof rpcId !== 'string' || message.type !== 'client-request') throw new Error('无效请求')
        return Response.json({ type: 'server-response', rpcId, result: { ok: true, value: await operation(message.payload) } })
      } catch (error) {
        return Response.json({ type: 'server-response', rpcId, result: { ok: false, error: { code: 'wechat-article/error', message: error.message, details: {} } } })
      }
    }
  }))
  const owns = async (agent) => {
    const id = agent?.session?.id
    if (!id) return false
    const state = await ctx.desktopWorkbenchOwnership.read()
    return state.sessionBindings[id] === OWNER
  }
  ctx.tools.register(defineTool({
    name: 'wechat_market_article',
    description: '微信公众号工作台文章草稿。先 list/get 阅读当前文章及 revision；save 保存完整内容并传 expectedRevision，不能覆盖并发编辑。仅本工作台所属会话可用。正文支持 Markdown 标题、引用、粗体与列表；不负责公众号发布。',
    parameters: {
      action: { type: 'string', enum: ['list', 'get', 'save'], required: true },
      id: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' },
      theme: { type: 'string', enum: ['green', 'blue', 'ink', 'warm'] },
      fontSize: { type: 'integer' }, expectedRevision: { type: 'integer' }
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (_, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      if (!await owns(exec.agent)) throw new Error('请在微信公众号工作台的 AI 会话中操作文章')
      if (args.action !== 'save') return operation(args)
      const { action, ...doc } = args
      return operation({ action, doc })
    }
  }), { when: ({ agent }) => owns(agent) })
}
