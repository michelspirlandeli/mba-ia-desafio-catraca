import assert from 'node:assert/strict';
import { test } from 'node:test';
import { html, raw } from '../src/http/html.ts';

test('html escapa toda interpolação', () => {
  const value = `<script>alert("1")</script> & 'x'`;
  assert.equal(
    html`<p title="${value}">${value}</p>`.value,
    '<p title="&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt; &amp; &#39;x&#39;">' +
      '&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt; &amp; &#39;x&#39;</p>',
  );
});

test('html aceita trechos aninhados, listas, raw e valores vazios', () => {
  const items = ['a', '<b>'].map((item) => html`<li>${item}</li>`);
  assert.equal(html`<ul>${items}</ul>`.value, '<ul><li>a</li><li>&lt;b&gt;</li></ul>');
  assert.equal(html`${raw('<hr>')}${null}${undefined}${false}${0}`.value, '<hr>0');
});
