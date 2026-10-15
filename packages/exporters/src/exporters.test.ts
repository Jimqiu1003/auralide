import { describe, expect, it } from 'vitest';

import { escapeHtml, toHtml, toMarkdown, toPlainText } from './index.js';

const doc = {
  id: 'doc-1',
  title: 'Quarterly Review',
  slides: [
    {
      id: 'slide-1',
      title: 'Intro',
      elements: [
        { id: 'el-1', kind: 'text', text: 'Hello world' },
        { id: 'el-2', kind: 'shape', text: null },
      ],
    },
  ],
};

describe('toMarkdown', () => {
  it('maps document to #, slide to ##, text to a paragraph and shape to a placeholder', () => {
    expect(toMarkdown(doc)).toBe(
      `${['# Quarterly Review', '## Intro', 'Hello world', '[shape #el-2]'].join('\n\n')}\n`,
    );
  });

  it('tolerates an empty document, missing slides and null input', () => {
    expect(toMarkdown({})).toBe('# Untitled presentation\n');
    expect(toMarkdown({ title: 'T', slides: [] })).toBe('# T\n');
    expect(toMarkdown(null)).toBe('# Untitled presentation\n');
    expect(toMarkdown(undefined)).toBe('# Untitled presentation\n');
  });

  it('renders unknown kinds as placeholders and skips text elements without text', () => {
    const markdown = toMarkdown({
      title: 'K',
      slides: [
        {
          elements: [
            { id: 'a', kind: 'image' },
            { id: 'b', kind: 'text', text: null },
          ],
        },
      ],
    });
    expect(markdown).toBe('# K\n\n## Slide 1\n\n[image #a]\n');
  });

  it('does not truncate long text and keeps duplicate ids', () => {
    const long = 'x'.repeat(5000);
    const markdown = toMarkdown({
      title: 'L',
      slides: [
        {
          elements: [
            { id: 'dup', kind: 'text', text: long },
            { id: 'dup', kind: 'shape' },
          ],
        },
      ],
    });
    expect(markdown).toContain(long);
    expect(markdown).toContain('[shape #dup]');
  });
});

describe('toHtml', () => {
  it('emits semantic markup that never copies element text verbatim', () => {
    const html = toHtml(doc);
    expect(html).toContain('<h1>Quarterly Review</h1>');
    expect(html).toContain('<h2>Intro</h2>');
    expect(html).toContain('<p data-element-id="el-1">Hello world</p>');
    expect(html).toContain(
      '<div class="placeholder" data-kind="shape" data-element-id="el-2">[shape #el-2]</div>',
    );
  });

  it('escapes every HTML-significant character in text, titles, kinds and attributes', () => {
    const html = toHtml({
      title: `A & B <c> "d" 'e'`,
      slides: [
        {
          id: 's',
          title: 'S & <T>',
          elements: [
            { id: `i"d'<`, kind: 'text', text: `<script>alert("x") & 'y'</script>` },
            { id: `i"d'<`, kind: `k&"ind`, text: `<b>raw</b>` },
          ],
        },
        { id: 's2', elements: [{ id: null, kind: null, text: null }] },
      ],
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('<title>A &amp; B &lt;c&gt; &quot;d&quot; &#39;e&#39;</title>');
    expect(html).toContain('<h1>A &amp; B &lt;c&gt; &quot;d&quot; &#39;e&#39;</h1>');
    expect(html).toContain('<h2>S &amp; &lt;T&gt;</h2>');
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;');
    expect(html).toContain('data-kind="k&amp;&quot;ind"');
    expect(html).toContain('data-element-id="i&quot;d&#39;&lt;"');
    // Elements with no id never produce an id (or empty data-element-id) attribute.
    expect(html).not.toContain('data-element-id=""');
    expect(html).toContain('<div class="placeholder" data-kind="unknown">[unknown]</div>');
  });

  it('preserves newlines and tabs inside escaped text', () => {
    const html = toHtml({ slides: [{ elements: [{ id: 'x', kind: 'text', text: 'a\n\tb' }] }] });
    expect(html).toContain('<p data-element-id="x">a\n\tb</p>');
  });

  it('renders an empty document without elements or slides', () => {
    expect(toHtml({})).toBe(
      [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8" />',
        '<title>Untitled presentation</title>',
        '</head>',
        '<body>',
        '<header>',
        '<h1>Untitled presentation</h1>',
        '</header>',
        '<main>',
        '</main>',
        '</body>',
        '</html>',
        '',
      ].join('\n'),
    );
  });

  it('escapeHtml covers the five significant characters and leaves the rest alone', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
    expect(escapeHtml('plain 文字 42')).toBe('plain 文字 42');
  });
});

describe('toPlainText', () => {
  it('renders titles, paragraphs and placeholders', () => {
    const text = toPlainText(doc);
    expect(text).toContain('Quarterly Review\n=========');
    expect(text).toContain('Intro\n-----');
    expect(text).toContain('Hello world');
    expect(text).toContain('[shape #el-2]');
  });

  it('handles empty, null and missing fields', () => {
    expect(toPlainText(null)).toBe(
      `${'Untitled presentation\n'}${'='.repeat('Untitled presentation'.length)}\n`,
    );
    expect(toPlainText({ slides: [{}] })).toContain('Slide 1\n-------');
  });

  it('keeps long text and special characters unchanged', () => {
    const long = 'y'.repeat(3000);
    const text = toPlainText({
      slides: [{ elements: [{ kind: 'text', text: `${long}\n\t&<>"'` }] }],
    });
    expect(text).toContain(long);
    expect(text).toContain('\t&<>"\'');
  });
});
