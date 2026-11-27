// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { CardGrid } from '../components/CardGrid';
import { Layout } from '../components/Layout';
import { CARD_BOX, PokemonCard } from '../components/PokemonCard';
import { CardGridSkeleton, DetailSkeleton } from '../components/Skeletons';
import { TypeBadges } from '../components/TypeBadges';

afterEach(cleanup);

const inRouter = (ui: React.ReactNode, url = '/') => render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>);

describe('PokemonCard', () => {
  it('is one link to the detail page with number, name, types and a lazy image', () => {
    inRouter(
      <CardGrid size="lg">
        <PokemonCard id={1} name="bulbasaur" image="/api/images/pokemon/1?w=200" types={['grass', 'poison']} />
      </CardGrid>,
    );
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/pokemon/bulbasaur');
    expect(within(link).getByText('#001')).toBeTruthy();
    expect(within(link).getByText('Bulbasaur')).toBeTruthy();
    expect(within(link).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['grass', 'poison']);

    const img = within(link).getByRole('img', { name: 'Bulbasaur' });
    expect(img.getAttribute('width')).toBe('200');
    expect(img.getAttribute('height')).toBe('200');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
  });

  it('tints the card with the first type and falls back for unknown types', () => {
    inRouter(
      <CardGrid size="lg">
        <PokemonCard id={4} name="charmander" image="x" types={['fire', 'flying']} />
        <PokemonCard id={9} name="mystery" image="x" types={['stellar']} />
      </CardGrid>,
    );
    const [fire, unknown] = screen.getAllByRole('link');
    expect(fire!.className).toContain('from-type-fire');
    expect(fire!.className).not.toContain('from-type-flying');
    expect(unknown!.className).toContain('from-type-normal');
  });

  it('the small size uses a 96px image', () => {
    inRouter(
      <CardGrid size="sm">
        <PokemonCard id={25} name="pikachu" image="/api/images/pokemon/25?w=96" size="sm" />
      </CardGrid>,
    );
    expect(screen.getByRole('img').getAttribute('width')).toBe('96');
  });
});

describe('TypeBadges', () => {
  it('uses the full lookup-map class for each type', () => {
    render(<TypeBadges types={['electric', 'psychic']} />);
    const badges = screen.getAllByText(/electric|psychic/);
    expect(badges[0]!.className).toContain('bg-type-electric');
    expect(badges[1]!.className).toContain('bg-type-psychic');
  });
});

describe('skeletons', () => {
  it('card grid skeleton: busy container, hidden blocks, visually hidden label', () => {
    const { container } = render(<CardGridSkeleton count={3} />);
    const busy = container.querySelector('[aria-busy="true"]')!;
    expect(busy).toBeTruthy();
    expect(within(busy as HTMLElement).getByText('Loading…').className).toContain('sr-only');
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(3);
    items.forEach((li) => expect(li.getAttribute('aria-hidden')).toBe('true'));
  });

  it('uses exactly the real card frame, image box and line heights (no layout shift)', () => {
    const { container } = render(<CardGridSkeleton count={1} />);
    const html = container.innerHTML;
    for (const cls of [CARD_BOX.frame, CARD_BOX.body.lg, CARD_BOX.image.lg, CARD_BOX.number, CARD_BOX.name.lg, CARD_BOX.types]) {
      for (const c of cls.split(' ')) expect(html).toContain(c);
    }
    // Same grid as the real cards.
    const realGrid = render(<CardGrid size="lg">{null}</CardGrid>).container.querySelector('ul')!.className;
    expect(container.querySelector('ul')!.className).toBe(realGrid);
  });

  it('shimmer is motion-safe only (static under reduced motion)', () => {
    const { container } = render(<DetailSkeleton />);
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(5);
    expect(container.innerHTML).not.toMatch(/(?<!motion-safe:)\banimate-/);
  });
});

describe('Layout', () => {
  it('renders Home / Search / Team links and marks the current one', () => {
    inRouter(<Layout>content</Layout>, '/search');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Home', '/'],
      ['Search', '/search'],
      ['Team', '/team'],
    ]);
    expect(within(nav).getByRole('link', { name: 'Search' }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('main').textContent).toBe('content');
  });
});
