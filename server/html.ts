/**
 * Serialise data for an inline <script>. JSON alone isn't safe: a string
 * containing "</script>" would close the tag. Escaping <, > and & as unicode
 * escapes (plus U+2028/U+2029, line terminators in older JS) keeps the payload
 * valid JSON *and* inert inside HTML.
 */
export function serialize(data: unknown): string {
  return JSON.stringify(data ?? null)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface TemplateParts {
  head: string;
  root: string;
  data: string;
}

/** Fill the three placeholders in index.html. Function replacers avoid `$&`-style surprises. */
export function fillTemplate(template: string, parts: TemplateParts): string {
  return template
    .replace('<!--app-head-->', () => parts.head)
    .replace('<!--app-root-->', () => parts.root)
    .replace('<!--app-data-->', () => parts.data);
}
