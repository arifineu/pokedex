import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TYPE_STYLES } from '../lib/types';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(SRC, 'styles/main.css'), 'utf-8');

/** `--color-*` tokens from the @theme block. */
const theme = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]),
);

// WCAG 2.x relative luminance + contrast ratio.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

const typeTokens = Object.keys(theme).filter((k) => k.startsWith('type-'));
const backgrounds = ['canvas', 'surface', 'mist', 'accent', ...typeTokens];

describe('design tokens', () => {
  it('defines a pastel for all 18 types, matching the class lookup map', () => {
    expect(typeTokens).toHaveLength(18);
    expect(Object.keys(TYPE_STYLES).sort()).toEqual(typeTokens.map((t) => t.replace('type-', '')).sort());
  });

  it.each(backgrounds)('ink and ink-muted text on %s meet WCAG AA (4.5:1)', (bg) => {
    expect(contrast(theme.ink!, theme[bg]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme['ink-muted']!, theme[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('self-hosts the display font (no Google Fonts CDN)', () => {
    expect(css).toMatch(/@import "@fontsource\/fredoka\//);
    expect(css).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    expect(readFileSync(join(SRC, '../index.html'), 'utf-8')).not.toMatch(/fonts\.googleapis/);
  });
});

// ---- Source scans ----

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) ? [path] : [];
  });
}
const files = sourceFiles(SRC).map((path) => ({ path: path.slice(SRC.length + 1), text: readFileSync(path, 'utf-8') }));
const tsx = files.filter((f) => /\.tsx?$/.test(f.path));

/** Every whitespace-separated token inside a string literal in TS/TSX source. */
const classTokens = tsx.flatMap((f) =>
  [...f.text.matchAll(/(["'`])((?:(?!\1).)*)\1/g)].flatMap((m) => m[2]!.split(/\s+/).map((token) => ({ token, file: f.path }))),
);

describe('Tailwind usage rules', () => {
  it('never builds class names from strings (e.g. `bg-type-${type}`)', () => {
    const offenders = tsx.filter((f) =>
      /[\w-](?:type|bg|text|from|to|border)-\$\{/.test(f.text) || /className=\{`[^`]*\$\{/.test(f.text),
    );
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it('gates every animation/transition behind motion-safe:', () => {
    const animated = /^(transition(-[\w]+)?|animate-[\w-]+|fade-in-up|shimmer|duration-\d+)$/;
    const offenders = classTokens.filter(({ token }) => animated.test(token.replace(/^([\w-]+:)*?(group-[\w-]+:)?/, '')) && !token.includes('motion-safe:'));
    // Variants like `hover:` before the utility are fine as long as motion-safe: is in the chain.
    expect(offenders).toEqual([]);
    for (const line of css.split('\n').filter((l) => /@apply/.test(l))) {
      for (const token of line.split(/\s+/)) {
        if (/(^|:)(transition|animate-|shimmer|fade-in-up)/.test(token)) expect(token).toMatch(/motion-safe:/);
      }
    }
  });

  it('transitions only transform/opacity (no transition-all/colors/shadow, no bare `transition`)', () => {
    const tokens = [
      ...classTokens.map(({ token }) => token),
      ...(css.match(/@apply[^;]+;/g) ?? []).flatMap((rule) => rule.split(/\s+/)),
    ];
    const bad = tokens.filter((t) => /(^|:)transition(-(all|colors|shadow|\[[^\]]*\]))?$/.test(t));
    expect(bad).toEqual([]);
  });

  it('has no spinners as loading states (data loading uses skeletons)', () => {
    expect(files.filter((f) => /animate-spin|spinner/i.test(f.text)).map((f) => f.path)).toEqual([]);
  });

  it('the spinning Poké Ball is only the artwork-loading cue (used by Artwork.tsx alone, motion-safe)', () => {
    const users = tsx.filter((f) => f.text.includes('animate-pokeball-load')).map((f) => f.path);
    expect(users).toEqual(['components/Artwork.tsx']);
    expect(tsx.find((f) => f.path === 'components/Artwork.tsx')!.text).toContain("'motion-safe:animate-pokeball-load'");
  });

  it('keeps @apply inside main.css (small primitives only)', () => {
    expect(files.filter((f) => f.path !== 'styles/main.css' && /@apply/.test(f.text)).map((f) => f.path)).toEqual([]);
    const applyLines = css.match(/@apply[^;]+;/g) ?? [];
    for (const rule of applyLines) expect(rule.split(/\s+/).length).toBeLessThan(20);
  });

  it('only animates transform and opacity in custom keyframes', () => {
    for (const [, body] of css.matchAll(/@keyframes [\w-]+\s*\{([\s\S]*?)\n\}/g)) {
      const props = [...body!.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
      expect(props.every((p) => p === 'opacity' || p === 'transform')).toBe(true);
    }
  });
});
