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
export function renderArticle(input) {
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
export function plainText({ title, body } = {}) {
  const checked = validate({ title, body });
  const strip = (text) => text.replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => a ?? b);
  const text = blocks(checked.body).map((block) => {
    if (block.type === 'hr') return '———';
    if (block.items) return block.items.map((item, i) => `${block.type === 'ol' ? `${i + 1}.` : '•'} ${strip(item)}`).join('\n');
    return strip(block.text);
  }).join('\n\n');
  return `${checked.title}${text ? `\n\n${text}` : ''}`;
}
