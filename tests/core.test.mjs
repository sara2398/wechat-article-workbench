import test from 'node:test';
import assert from 'node:assert/strict';
import { renderArticle, plainText } from '../src/core.mjs';

const article = { title: '我的文章', body: '# 章节\n\n正文 **粗体** 与 __强调__\n第二行\n\n> 引用\n> 继续\n\n- 苹果\n- 香蕉\n\n1. 第一\n2. 第二\n\n---\n\n结束' };
test('renders supported Markdown blocks with only inline styles', () => {
  const html = renderArticle(article);
  assert.match(html, /^<section style=/);
  for (const tag of ['h1', 'p', 'strong', 'blockquote', 'ul', 'ol', 'li', 'hr']) assert.match(html, new RegExp(`<${tag}[ >]`));
  assert.match(html, /font-size:16px/);
  assert.match(html, /color:#16745b/);
  assert.doesNotMatch(html, /<(?:style|script|link)\b|class=/);
  assert.equal((html.match(/<li /g) ?? []).length, 4);
});
test('raw HTML, attributes and external/javascript resources are inert', () => {
  const html = renderArticle({ title: '<img src=x onerror="alert(1)">', body: '<script>alert(1)</script>\n\n![x](https://evil.test/x) [x](javascript:alert(1))\n\n<iframe src="https://evil.test"></iframe>\n\n**<svg onload=alert(1)>** & &#60;' });
  assert.doesNotMatch(html, /<(?:img|svg|script|iframe|a)\b/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&amp; &amp;#60;/);
});
test('theme and font values cannot inject CSS or HTML', () => {
  for (const theme of ['red;}</style>', '__proto__', 'constructor', '', null]) assert.throws(() => renderArticle({ ...article, theme }), TypeError);
  for (const fontSize of [11, 25, 16.2, '16', NaN, Infinity, null]) assert.throws(() => renderArticle({ ...article, fontSize }), TypeError);
  assert.match(renderArticle({ ...article, theme: 'blue', fontSize: 20 }), /font-size:20px/);
  for (const theme of ['green', 'blue', 'ink', 'warm']) assert.ok(renderArticle({ ...article, theme }));
});
test('plain text removes supported formatting and retains raw HTML as text', () => {
  assert.equal(plainText({ title: '标题', body: '# 小节\r\n\r\n**重点**\r\n\r\n> 引用\r\n\r\n- 一\r\n- 二\r\n\r\n1. 首\r\n\r\n---' }), '标题\n\n小节\n\n重点\n\n引用\n\n• 一\n• 二\n\n1. 首\n\n———');
  assert.equal(plainText({ title: 'T', body: '<script>x</script>' }), 'T\n\n<script>x</script>');
  assert.equal(plainText({ title: 'T', body: '' }), 'T');
});
test('validates text types and length limits', () => {
  for (const value of [undefined, null, {}, { title: '', body: '' }, { title: ' ', body: '' }, { title: 42, body: '' }, { title: 'T', body: null }, { title: 'T'.repeat(201), body: '' }, { title: 'T', body: 'a'.repeat(200001) }, { title: 'T', body: '\0' }]) {
    assert.throws(() => renderArticle(value), TypeError);
    assert.throws(() => plainText(value), TypeError);
  }
  assert.ok(renderArticle({ title: 'T'.repeat(200), body: 'a'.repeat(200000) }));
});
test('handles list type transitions, quotes and paragraphs without blank lines', () => {
  const html = renderArticle({ title: 'T', body: '- a\n1. b\n> c\nplain\n## d\n***\nend' });
  assert.match(html, /<\/ul>\n<ol/);
  assert.match(html, /<\/ol>\n<blockquote/);
  assert.match(html, /<\/blockquote>\n<p/);
  assert.match(html, /<h2 /);
  assert.match(html, /<hr /);
});
