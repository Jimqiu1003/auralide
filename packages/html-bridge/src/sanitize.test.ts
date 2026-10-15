import { describe, expect, it } from 'vitest';

import { isSafeStyleValue, isSafeUrl, sanitizeHtml } from './sanitize.js';

describe('sanitizeHtml — whitelist behaviour', () => {
  it('keeps whitelisted tags and their safe attributes', () => {
    expect(sanitizeHtml('<h1 class="title" data-id="3">Hi <em>there</em></h1>')).toBe(
      '<h1 class="title" data-id="3">Hi <em>there</em></h1>',
    );
  });

  it('keeps links, images and tables that only use whitelisted attributes', () => {
    expect(
      sanitizeHtml(
        '<a href="https://auralide.dev" target="_blank" rel="noopener">ok</a><img src="a.png" alt="a"><table><tr><td colspan="2">c</td></tr></table>',
      ),
    ).toBe(
      '<a href="https://auralide.dev" target="_blank" rel="noopener">ok</a><img src="a.png" alt="a"><table><tr><td colspan="2">c</td></tr></table>',
    );
  });

  it('drops non-whitelisted tags but keeps their text content', () => {
    expect(sanitizeHtml('<custom-box>hello</custom-box>')).toBe('hello');
  });

  it('lower-cases attribute names and escapes attribute values', () => {
    expect(sanitizeHtml('<div CLASS="a" title="x>y">t</div>')).toBe(
      '<div class="a" title="x&gt;y">t</div>',
    );
  });

  it('keeps a non-scripting CSS url() and drops the style attribute entirely when unsafe', () => {
    expect(sanitizeHtml('<div style="color:red">x</div>')).toBe('<div style="color:red">x</div>');
    expect(sanitizeHtml('<div style="background:url(//cdn.example/a.png)">x</div>')).toBe(
      '<div style="background:url(//cdn.example/a.png)">x</div>',
    );
    expect(sanitizeHtml('<div style="width:expression(alert(1))">x</div>')).toBe('<div>x</div>');
  });

  it('honours a caller-provided whitelist', () => {
    expect(sanitizeHtml('<p><b>a</b><i>b</i></p>', { allowedTags: ['b'] })).toBe('<b>a</b>b');
    expect(sanitizeHtml('<script>x</script>', { allowedTags: ['script'] })).toBe('');
  });
});

describe('sanitizeHtml — bypass attempts', () => {
  it('removes <script> elements together with their content', () => {
    expect(sanitizeHtml('<p>hi</p><script>alert(1)</script>')).toBe('<p>hi</p>');
  });

  it('removes case-mixed scripts and event handlers', () => {
    expect(sanitizeHtml('<ScRiPt>alert(1)</sCrIpT>')).toBe('');
    expect(sanitizeHtml('<IMG SRC=x ONERROR=alert(1)>')).toBe('<img src="x">');
  });

  it('does not rebuild a tag from nested markup', () => {
    const nested = sanitizeHtml('<scr<script>ipt>alert(1)</script>');
    const doubled = sanitizeHtml('<script<script>>alert(1)</script>');

    expect(nested).not.toContain('<');
    expect(nested).toBe('ipt&gt;alert(1)');
    expect(doubled).not.toContain('<');
    expect(doubled).not.toContain('script');
  });

  it('removes javascript: URLs hidden behind case, quotes and whitespace', () => {
    expect(sanitizeHtml('<a href="JaVaScRiPt:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="java\nscript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="jav\tascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml("<a href='javascript:alert(1)'>x</a>")).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href=javascript:alert(1)>x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<img src="jav&#x09;ascript:alert(1)">')).toBe('<img>');
    expect(sanitizeHtml('<a href="vbscript:msgbox(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="blob:https://evil.example/x">x</a>')).toBe('<a>x</a>');
  });

  it('removes javascript: URLs hidden behind entity encoding', () => {
    expect(sanitizeHtml('<a href="&#106;avascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="&#x6a;avascript&#58;alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="javascript&colon;alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="&#0000106;avascript:alert(1)">x</a>')).toBe('<a>x</a>');
  });

  it('removes entity-encoded and exotic event handler names', () => {
    expect(sanitizeHtml('<img src=x on&#x65;rror=alert(1)>')).toBe('<img src="x">');
    expect(sanitizeHtml('<img src=x onerror="alert(1)" ONLOAD=alert(2)>')).toBe('<img src="x">');
    expect(sanitizeHtml('<a xlink:href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<form action="javascript:alert(1)"><button>go</button></form>')).toBe(
      'go',
    );
  });

  it('removes style payloads that can execute or load remote content', () => {
    expect(sanitizeHtml('<div style="width:expression(alert(1))">x</div>')).toBe('<div>x</div>');
    expect(sanitizeHtml('<div style="background:url(javascript:alert(1))">x</div>')).toBe(
      '<div>x</div>',
    );
    expect(
      sanitizeHtml('<div style="background:url(data:text/html,<script>x</script>)">x</div>'),
    ).toBe('<div>x</div>');
    expect(sanitizeHtml('<div style="behavior:url(#default#time2)">x</div>')).toBe('<div>x</div>');
    expect(sanitizeHtml('<div style="-moz-binding:url(evil.xml#x)">x</div>')).toBe('<div>x</div>');
  });

  it('removes data:text/html URLs while keeping base64 images', () => {
    expect(sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">x</a>')).toBe(
      '<a>x</a>',
    );
    expect(sanitizeHtml('<img src="data:text/html;base64,PHNjcmlwdD4=">')).toBe('<img>');
    expect(sanitizeHtml('<img src="data:image/svg+xml;base64,PHN2Zz4=">')).toBe('<img>');
    expect(sanitizeHtml('<img src="data:image/png;base64,iVBORw0KGgo=">')).toBe(
      '<img src="data:image/png;base64,iVBORw0KGgo=">',
    );
  });

  it('removes iframe, object, embed and style elements with their content', () => {
    expect(sanitizeHtml('<iframe src="https://evil.example"></iframe>')).toBe('');
    expect(sanitizeHtml('<object data="evil.swf"></object>')).toBe('');
    expect(sanitizeHtml('<embed src="evil.swf"><p>after</p>')).toBe('<p>after</p>');
    expect(sanitizeHtml('<style>@import "evil.css";</style><p>after</p>')).toBe('<p>after</p>');
  });

  it('removes SVG namespace escapes, including slash-attribute tricks', () => {
    expect(sanitizeHtml('<svg><script>alert(1)</script></svg>')).toBe('');
    expect(sanitizeHtml('<SVG><g onload=alert(1)></g></SVG>')).toBe('');
    expect(sanitizeHtml('<svg/onload=alert(1)>x</svg>')).toBe('');
    expect(sanitizeHtml('<svg/>x<p>after</p>')).toBe('x<p>after</p>');
  });

  it('removes MathML namespace escapes', () => {
    expect(sanitizeHtml('<math><mtext><script>alert(1)</script></mtext></math>')).toBe('');
  });

  it('never resurfaces markup that was written as text', () => {
    const escaped = sanitizeHtml('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    expect(escaped).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    expect(escaped).not.toContain('<script');
    expect(sanitizeHtml('<p>&amp;lt;script&amp;gt;</p>')).toBe('<p>&amp;lt;script&amp;gt;</p>');
  });

  it('drops comments, doctypes and stray closing tags', () => {
    expect(sanitizeHtml('<!-- <script>alert(1)</script> --><p>a</p>')).toBe('<p>a</p>');
    expect(sanitizeHtml('<!DOCTYPE html><p>a</blink>b</p>')).toBe('<p>ab</p>');
  });

  it('treats isolated "<" as text instead of a tag', () => {
    expect(sanitizeHtml('<p>1 < 2 and <3</p>')).toBe('<p>1 &lt; 2 and &lt;3</p>');
  });
});

describe('isSafeUrl', () => {
  it('accepts relative, fragment, http(s), mailto and tel URLs', () => {
    for (const url of [
      'a.png',
      '#anchor',
      '/docs/x',
      'https://a.dev',
      'http://a.dev',
      'mailto:a@b.dev',
      'tel:+123',
    ]) {
      expect(isSafeUrl(url)).toBe(true);
    }
  });

  it('rejects scripting and non-image data schemes', () => {
    for (const url of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      '\u0000javascript:alert(1)',
      'vbscript:x',
      'data:text/html,x',
      'data:image/svg+xml,<svg/>',
      'blob:https://a.dev/x',
      'file:///etc/passwd',
    ]) {
      expect(isSafeUrl(url)).toBe(false);
    }
  });
});

describe('isSafeStyleValue', () => {
  it('allows plain declarations and rejects executable ones', () => {
    expect(isSafeStyleValue('color: red; font-size: 12px')).toBe(true);
    expect(isSafeStyleValue('width: expression(alert(1))')).toBe(false);
    expect(isSafeStyleValue('background: url("javascript:alert(1)")')).toBe(false);
  });
});
