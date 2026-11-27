// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Artwork } from '../components/Artwork';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** jsdom never loads images: control what `img.complete` / `naturalWidth` report. */
function fakeImageState(complete: boolean, naturalWidth: number) {
  const proto = HTMLImageElement.prototype;
  const c = vi.spyOn(proto, 'complete', 'get').mockReturnValue(complete);
  const w = vi.spyOn(proto, 'naturalWidth', 'get').mockReturnValue(naturalWidth);
  return () => {
    c.mockRestore();
    w.mockRestore();
  };
}

const ui = <Artwork src="/api/images/pokemon/25?w=475" alt="Pikachu" width={475} height={475} watermarkClassName="inset-[8%]" />;
const SPIN = 'motion-safe:animate-pokeball-load';
const watermark = (root: ParentNode) => root.querySelector('.pokeball')!;

let restore: (() => void) | undefined;
afterEach(() => {
  restore?.();
  restore = undefined;
  cleanup();
});

describe('Artwork (spinning Poké Ball while the image loads)', () => {
  it('server HTML never spins (identical markup for hydration)', () => {
    const html = renderToString(ui);
    expect(html).not.toContain('animate-pokeball-load');
    expect(html).not.toContain('data-loading');
    expect(html).toContain('class="pokeball absolute inset-[8%]"');
  });

  it('spins after mount while the image is still loading, stops once it loads', () => {
    restore = fakeImageState(false, 0);
    const { container } = render(ui);
    expect(watermark(container).className).toContain(SPIN);
    expect(watermark(container).getAttribute('data-loading')).toBe('true');

    fireEvent.load(container.querySelector('img')!);
    expect(watermark(container).className).not.toContain(SPIN);
    expect(watermark(container).hasAttribute('data-loading')).toBe(false);
  });

  it('stops spinning when the image fails', () => {
    restore = fakeImageState(false, 0);
    const { container } = render(ui);
    fireEvent.error(container.querySelector('img')!);
    expect(watermark(container).className).not.toContain(SPIN);
  });

  it('never spins if the image already loaded before mount/hydration (missed load event)', () => {
    restore = fakeImageState(true, 475);
    const seen: boolean[] = [];
    const { container } = render(ui);
    const observer = new MutationObserver(() => seen.push(watermark(container).className.includes(SPIN)));
    observer.observe(container, { attributes: true, subtree: true });
    expect(watermark(container).className).not.toContain(SPIN);
    expect(seen.every((s) => !s)).toBe(true);
    observer.disconnect();
  });

  it('a broken image that already finished (complete, naturalWidth 0) does not spin', () => {
    restore = fakeImageState(true, 0);
    const { container } = render(ui);
    expect(watermark(container).className).not.toContain(SPIN);
  });

  it('hydrates SSR markup without a mismatch, then starts spinning if still loading', async () => {
    restore = fakeImageState(false, 0);
    const container = document.createElement('div');
    container.innerHTML = renderToString(ui);
    document.body.appendChild(container);
    const errors = vi.spyOn(console, 'error');
    const recoverable: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, ui, { onRecoverableError: (e) => recoverable.push(e) });
    });
    expect(recoverable).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    expect(watermark(container).className).toContain(SPIN);
    act(() => root?.unmount());
    errors.mockRestore();
    container.remove();
  });

  it('keeps width, height and alt on the image', () => {
    const { container } = render(ui);
    const img = container.querySelector('img')!;
    expect([img.getAttribute('width'), img.getAttribute('height'), img.getAttribute('alt')]).toEqual(['475', '475', 'Pikachu']);
  });
});
