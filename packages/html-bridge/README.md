# @auralide/html-bridge

Sandboxed boundary between untrusted imported HTML and the Auralide document model.

## `sanitizeHtml`

Pure-function HTML sanitizer: a single-pass tokenizer re-serialises only whitelisted
tags and attributes, so raw input text never reaches the output. No DOM and no Node.js
APIs, so it runs in the renderer, in the main process and in plain unit tests.

```ts
import { sanitizeHtml } from '@auralide/html-bridge';

sanitizeHtml('<h1 class="t">Hi</h1><script>alert(1)</script>');
// => '<h1 class="t">Hi</h1>'

sanitizeHtml('<a href="&#106;avascript:alert(1)">x</a>');
// => '<a>x</a>'

sanitizeHtml('<div style="width:expression(alert(1))">x</div>');
// => '<div>x</div>'
```

Also exported: `isSafeUrl`, `isSafeStyleValue`, `decodeEntities`, the default whitelists
(`DEFAULT_ALLOWED_TAGS`, `DEFAULT_ALLOWED_ATTRIBUTES`, `GLOBAL_ATTRIBUTES`) and the
`SanitizeOptions` type (`allowedTags`, `allowedAttributes`, `allowDataAttributes`).

Scripting and namespace-escaping tags (`script`, `style`, `svg`, `math`, `iframe`,
`object`, …) are dropped together with their content and cannot be re-enabled through
`allowedTags`.

## Boundary rules

- Everything that crosses this boundary must go through `sanitizeHtml` first.
- The sanitizer is a pure function; it never touches `document`, `window` or `fs`.
- Documented limits: the output is asserted against these unit tests, not against a real
  browser DOM. `style` values are checked with a deny-list (`expression()`,
  `javascript:`, `behavior:`, `-moz-binding`, `@import`, `url(data:`), so a remote
  `url(https://…)` in a declaration is intentionally kept.

## Tests

```powershell
pnpm --filter @auralide/html-bridge test
```
