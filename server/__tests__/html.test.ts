import { describe, expect, it } from 'vitest';
import { escapeHtml, headToHtml } from '../../src/lib/head';
import { fillTemplate, serialize } from '../html';

describe('serialize (inline <script> payload)', () => {
  it('escapes everything that could break out of the script tag, and still round-trips', () => {
    const value = { name: '</script><script>alert(1)</script>', amp: 'a&b', ls: '\u2028\u2029', comment: '<!--' };
    const out = serialize(value);
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(out).toContain('\\u003c/script\\u003e');
    expect(JSON.parse(out)).toEqual(value);
  });
});

describe('head tags', () => {
  it('escapes titles and attribute values', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    const html = headToHtml({
      title: 'A <b>',
      meta: [
        { property: 'og:title', content: '"quoted"' },
        { name: 'description', content: '</title><script>x</script>' },
      ],
    });
    expect(html).toContain('<title>A &lt;b&gt;</title>');
    expect(html).toContain('<meta property="og:title" content="&quot;quoted&quot;" />');
    expect(html).not.toContain('<script>');
  });
});

describe('fillTemplate', () => {
  it('does not interpret $ patterns in the replacement', () => {
    const out = fillTemplate('<!--app-head--><!--app-root--><!--app-data-->', { head: "$'", root: '$&', data: '$1' });
    expect(out).toBe("$'$&$1");
  });
});
