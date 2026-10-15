/**
 * Pure, dependency-free HTML sanitizer for the html-bridge trust boundary.
 *
 * Imported HTML is untrusted input. This module parses it with a single-pass
 * tokenizer and *re-serialises* only whitelisted tags and attributes, so no raw
 * input text is ever copied into the output. That construction is what makes the
 * classic bypasses fail:
 *
 * - case confusion (`<ScRiPt>`): tags and attribute names are lower-cased;
 * - tag reconstruction (`<scr<script>ipt>`): the input is never re-scanned after
 *   a strip, and a malformed tag name aborts that tag instead of degrading it;
 * - quoted / newline / entity-encoded `javascript:` (`java&#x0A;script:`,
 *   `&#106;avascript:`): values are entity-decoded and whitespace-stripped before
 *   the scheme check;
 * - SVG / MathML namespace escapes (`<svg><script>`): those subtrees are dropped
 *   together with their content;
 * - `on*` handlers, `style` expressions and `data:text/html` URLs are rejected
 *   by explicit per-attribute rules.
 *
 * It is intentionally free of DOM and Node.js APIs so it can run in the renderer,
 * in tests and in the main process (see ADR-0001).
 */

/** Attribute value that must pass the URL scheme check. */
const URL_ATTRIBUTES: ReadonlySet<string> = new Set([
  'href',
  'src',
  'cite',
  'poster',
  'action',
  'formaction',
  'background',
  'longdesc',
  'usemap',
  'xlink:href',
]);

/** Tags whose whole subtree is removed instead of only the tag itself. */
const DROP_CONTENT_TAGS: ReadonlySet<string> = new Set([
  'applet',
  'base',
  'embed',
  'frame',
  'frameset',
  'head',
  'iframe',
  'link',
  'math',
  'meta',
  'noframes',
  'noscript',
  'object',
  'script',
  'style',
  'svg',
  'template',
  'title',
]);

/** Tags that never have a closing tag. */
const VOID_TAGS: ReadonlySet<string> = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

/** Default element whitelist: document-oriented, no scripting or embedding. */
export const DEFAULT_ALLOWED_TAGS: readonly string[] = [
  'a',
  'abbr',
  'address',
  'article',
  'aside',
  'b',
  'bdi',
  'bdo',
  'blockquote',
  'br',
  'caption',
  'cite',
  'code',
  'col',
  'colgroup',
  'dd',
  'del',
  'details',
  'dfn',
  'div',
  'dl',
  'dt',
  'em',
  'figcaption',
  'figure',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'ins',
  'kbd',
  'li',
  'main',
  'mark',
  'ol',
  'p',
  'pre',
  'q',
  's',
  'samp',
  'section',
  'small',
  'span',
  'strong',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'time',
  'tr',
  'u',
  'ul',
  'wbr',
];

/** Attributes allowed on every whitelisted tag. `on*` is never allowed. */
export const GLOBAL_ATTRIBUTES: readonly string[] = [
  'class',
  'id',
  'role',
  'title',
  'dir',
  'lang',
  'style',
];

/** Per-tag attribute whitelist. */
export const DEFAULT_ALLOWED_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  a: ['href', 'name', 'rel', 'target', 'type'],
  blockquote: ['cite'],
  col: ['span', 'width'],
  colgroup: ['span', 'width'],
  del: ['cite', 'datetime'],
  details: ['open'],
  ins: ['cite', 'datetime'],
  img: ['alt', 'decoding', 'height', 'loading', 'src', 'width'],
  li: ['value'],
  ol: ['reversed', 'start', 'type'],
  q: ['cite'],
  table: ['border', 'cellpadding', 'cellspacing', 'summary', 'width'],
  td: ['align', 'colspan', 'headers', 'height', 'rowspan', 'valign', 'width'],
  th: ['align', 'colspan', 'headers', 'height', 'rowspan', 'scope', 'valign', 'width'],
  time: ['datetime'],
};

/** CSS constructs that can execute or exfiltrate. */
const UNSAFE_STYLE_PATTERNS: readonly string[] = [
  '/*',
  '@import',
  '-moz-binding',
  'behavior:',
  'expression(',
  'javascript:',
  'url(data:',
  'vbscript:',
  '\\',
];

/** `data:` image payloads that cannot execute script (note: no `image/svg+xml`). */
const SAFE_DATA_URL = /^data:image\/(?:avif|gif|jpe?g|png|webp);base64,[a-z0-9+/=]+$/;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  apos: "'",
  colon: ':',
  gt: '>',
  lt: '<',
  nbsp: '\u00a0',
  newline: '\n',
  quot: '"',
  sol: '/',
  tab: '\t',
};

/** Options accepted by {@link sanitizeHtml}. */
export interface SanitizeOptions {
  /** Replacement element whitelist (lower-case tag names). */
  readonly allowedTags?: readonly string[];
  /** Replacement per-tag attribute whitelist. */
  readonly allowedAttributes?: Readonly<Record<string, readonly string[]>>;
  /** Allow `aria-*` and `data-*` attributes (default `true`). */
  readonly allowDataAttributes?: boolean;
}

interface RawAttribute {
  readonly name: string;
  readonly value: string;
}

interface ParsedTag {
  readonly end: number;
  readonly attrs: readonly RawAttribute[];
  readonly selfClosing: boolean;
}

function isSpaceCode(code: number): boolean {
  return code === 9 || code === 10 || code === 11 || code === 12 || code === 13 || code === 32;
}

function isAsciiLetterCode(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/**
 * Drop ASCII whitespace/control characters and C1 controls. The browser's URL and
 * CSS parsers ignore them, so `java\nscript:` and `expression\0(` must be checked
 * in their stripped form.
 */
function stripControlAndSpace(value: string): string {
  let out = '';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const isControl = code <= 0x20 || (code >= 0x7f && code <= 0x9f);
    if (!isControl) {
      out += value.charAt(index);
    }
  }
  return out;
}

function isTagNameCode(code: number): boolean {
  return isAsciiLetterCode(code) || (code >= 48 && code <= 57) || code === 45;
}

/**
 * Decode HTML character references (`&amp;`, `&#106;`, `&#x6a;`) exactly once —
 * the same amount of decoding a browser applies to an attribute value.
 */
export function decodeEntities(input: string): string {
  let out = '';
  let i = 0;

  for (;;) {
    const amp = input.indexOf('&', i);
    if (amp === -1) {
      return out + input.slice(i);
    }
    out += input.slice(i, amp);

    const semi = input.indexOf(';', amp + 1);
    if (semi === -1 || semi - amp > 12) {
      out += '&';
      i = amp + 1;
      continue;
    }

    const decoded = decodeEntityBody(input.slice(amp + 1, semi));
    if (decoded === null) {
      out += '&';
      i = amp + 1;
      continue;
    }

    out += decoded;
    i = semi + 1;
  }
}

function decodeEntityBody(body: string): string | null {
  if (body.startsWith('#')) {
    const isHex = body[1] === 'x' || body[1] === 'X';
    const digits = isHex ? body.slice(2) : body.slice(1);
    if (digits === '') {
      return null;
    }
    const pattern = isHex ? /^[0-9a-fA-F]+$/ : /^[0-9]+$/;
    if (!pattern.test(digits)) {
      return null;
    }
    const code = Number.parseInt(digits, isHex ? 16 : 10);
    if (code <= 0 || code > 0x10ffff) {
      return null;
    }
    return String.fromCodePoint(code);
  }

  return NAMED_ENTITIES[body.toLowerCase()] ?? null;
}

function escapeText(value: string): string {
  return decodeEntities(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeAttributeValue(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * True when the value cannot navigate to a scripting scheme.
 *
 * Decoding and whitespace stripping mirror the browser's URL parser, which
 * ignores ASCII tab/newline characters inside a scheme.
 */
export function isSafeUrl(value: string): boolean {
  const normalized = stripControlAndSpace(decodeEntities(value)).toLowerCase();
  if (normalized === '') {
    return true;
  }

  const match = /^([a-z][a-z0-9+.-]*):/.exec(normalized);
  if (match === null) {
    return true;
  }

  const scheme = match[1];
  if (scheme === 'data') {
    return SAFE_DATA_URL.test(normalized);
  }
  if (scheme === 'http' || scheme === 'https' || scheme === 'mailto' || scheme === 'tel') {
    return true;
  }
  return false;
}

/** True when a CSS declaration list cannot execute or exfiltrate. */
export function isSafeStyleValue(value: string): boolean {
  const normalized = stripControlAndSpace(decodeEntities(value).toLowerCase());
  return !UNSAFE_STYLE_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Parse one tag body starting at `afterName`. Always returns where the tag ends so
 * the caller can never re-scan already-decided input.
 */
function parseTag(source: string, afterName: number): ParsedTag {
  const attrs: RawAttribute[] = [];
  let selfClosing = false;
  let p = afterName;

  while (p < source.length) {
    while (p < source.length && isSpaceCode(source.charCodeAt(p))) {
      p += 1;
    }
    if (p >= source.length) {
      break;
    }

    const current = source[p];
    if (current === '>') {
      p += 1;
      break;
    }
    if (current === '/') {
      // `/` only closes the tag when it is directly followed by `>`; otherwise the
      // HTML tokenizer ignores it (`<svg/onload=...>` is a real svg start tag).
      if (source[p + 1] === '>') {
        selfClosing = true;
        p += 2;
        break;
      }
      p += 1;
      continue;
    }

    const nameStart = p;
    while (p < source.length) {
      const code = source.charCodeAt(p);
      const char = source[p];
      if (isSpaceCode(code) || char === '=' || char === '>' || char === '/') {
        break;
      }
      p += 1;
    }
    const name = source.slice(nameStart, p).toLowerCase();

    while (p < source.length && isSpaceCode(source.charCodeAt(p))) {
      p += 1;
    }

    let value = '';
    if (source[p] === '=') {
      p += 1;
      while (p < source.length && isSpaceCode(source.charCodeAt(p))) {
        p += 1;
      }
      const quote = source[p];
      if (quote === '"' || quote === "'" || quote === '`') {
        const close = source.indexOf(quote, p + 1);
        if (close === -1) {
          value = source.slice(p + 1);
          p = source.length;
        } else {
          value = source.slice(p + 1, close);
          p = close + 1;
        }
      } else {
        const valueStart = p;
        while (p < source.length && !isSpaceCode(source.charCodeAt(p)) && source[p] !== '>') {
          p += 1;
        }
        value = source.slice(valueStart, p);
      }
    }

    if (name !== '') {
      attrs.push({ name, value });
    }
  }

  return { end: p, attrs, selfClosing };
}

function isAllowedAttribute(
  tag: string,
  name: string,
  tagAttributes: ReadonlyMap<string, ReadonlySet<string>>,
  allowDataAttributes: boolean,
): boolean {
  if (name.startsWith('on')) {
    return false;
  }
  if (GLOBAL_ATTRIBUTES.includes(name)) {
    return true;
  }
  if (tagAttributes.get(tag)?.has(name) === true) {
    return true;
  }
  return allowDataAttributes && (name.startsWith('aria-') || name.startsWith('data-'));
}

/**
 * Sanitize untrusted HTML into a string that only contains whitelisted tags and
 * attributes. Pure: no DOM, no globals, deterministic.
 */
export function sanitizeHtml(dirty: string, options: SanitizeOptions = {}): string {
  const allowedTags = new Set(
    (options.allowedTags ?? DEFAULT_ALLOWED_TAGS).map((tag) => tag.toLowerCase()),
  );
  // Scripting and namespace-escaping tags stay forbidden even when a caller
  // widens the whitelist by hand.
  for (const tag of DROP_CONTENT_TAGS) {
    allowedTags.delete(tag);
  }
  const tagAttributes = new Map<string, ReadonlySet<string>>();
  for (const [tag, names] of Object.entries(
    options.allowedAttributes ?? DEFAULT_ALLOWED_ATTRIBUTES,
  )) {
    tagAttributes.set(tag.toLowerCase(), new Set(names.map((name) => name.toLowerCase())));
  }
  const allowDataAttributes = options.allowDataAttributes ?? true;

  let out = '';
  let i = 0;
  let skipTag: string | null = null;
  let skipDepth = 0;

  const push = (text: string): void => {
    if (skipTag === null) {
      out += text;
    }
  };

  while (i < dirty.length) {
    const lt = dirty.indexOf('<', i);

    if (lt === -1) {
      push(escapeText(dirty.slice(i)));
      break;
    }
    if (lt > i) {
      push(escapeText(dirty.slice(i, lt)));
    }

    if (dirty.startsWith('<!--', lt)) {
      // Comments are dropped whole; their content is never scanned again.
      const end = dirty.indexOf('-->', lt + 4);
      i = end === -1 ? dirty.length : end + 3;
      continue;
    }
    if (dirty.startsWith('<!', lt) || dirty.startsWith('<?', lt)) {
      const gt = dirty.indexOf('>', lt);
      i = gt === -1 ? dirty.length : gt + 1;
      continue;
    }

    const closing = dirty[lt + 1] === '/';
    const nameStart = lt + (closing ? 2 : 1);

    if (!isAsciiLetterCode(dirty.charCodeAt(nameStart))) {
      push('&lt;');
      i = lt + 1;
      continue;
    }

    let p = nameStart;
    while (p < dirty.length && isTagNameCode(dirty.charCodeAt(p))) {
      p += 1;
    }
    const name = dirty.slice(nameStart, p).toLowerCase();

    const next = dirty[p];
    if (next !== undefined && next !== '>' && next !== '/' && !isSpaceCode(dirty.charCodeAt(p))) {
      // Malformed name such as `<scr<script>`: a browser keeps it as one bogus
      // element, so drop the whole tag instead of carving a tag out of it.
      const gt = dirty.indexOf('>', p);
      i = gt === -1 ? dirty.length : gt + 1;
      continue;
    }

    const parsed = parseTag(dirty, p);
    i = parsed.end;

    if (skipTag !== null) {
      if (name === skipTag) {
        if (closing) {
          skipDepth -= 1;
          if (skipDepth === 0) {
            skipTag = null;
          }
        } else if (!parsed.selfClosing) {
          skipDepth += 1;
        }
      }
      continue;
    }

    const isAllowed = allowedTags.has(name);
    const dropsContent = DROP_CONTENT_TAGS.has(name);

    if (closing) {
      if (isAllowed && !VOID_TAGS.has(name)) {
        out += `</${name}>`;
      }
      continue;
    }

    if (!isAllowed) {
      // Void drop-content tags (`embed`, `meta`, ...) have no subtree to skip.
      if (dropsContent && !parsed.selfClosing && !VOID_TAGS.has(name)) {
        skipTag = name;
        skipDepth = 1;
      }
      continue;
    }

    let attributes = '';
    const seen = new Set<string>();
    for (const attr of parsed.attrs) {
      if (seen.has(attr.name)) {
        continue;
      }
      if (!isAllowedAttribute(name, attr.name, tagAttributes, allowDataAttributes)) {
        continue;
      }
      if (URL_ATTRIBUTES.has(attr.name) && !isSafeUrl(attr.value)) {
        continue;
      }
      if (attr.name === 'style' && !isSafeStyleValue(attr.value)) {
        continue;
      }
      seen.add(attr.name);
      attributes += ` ${attr.name}="${escapeAttributeValue(attr.value)}"`;
    }

    const voidTag = VOID_TAGS.has(name);
    const selfClosing = parsed.selfClosing && !voidTag;
    out += `<${name}${attributes}${voidTag ? '' : selfClosing ? ' /' : ''}>`;
  }

  return out;
}
