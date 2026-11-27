// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PokemonDetail, SpriteSet } from '../api/types';
import { BackToHome } from '../components/BackToHome';
import { SpriteToggle } from '../components/SpriteToggle';
import { TeamButton } from '../components/TeamButton';
import { RouteDataContext } from '../data/route-data';
import { TEAM_KEY } from '../hooks/useTeam';
import { DetailPage } from '../pages/DetailPage';
import { LAST_LIST_PAGE_KEY } from '../pages/HomePage';
import { pikachuDetail } from './fixtures';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

const inRouter = (ui: React.ReactNode) => <MemoryRouter initialEntries={['/pokemon/pikachu']}>{ui}</MemoryRouter>;
const FRONT = 'https://x.test/25.png';
const BACK = 'https://x.test/back/25.png';
const FRONT_GIF = 'https://x.test/showdown/25.gif';
const BACK_GIF = 'https://x.test/showdown/back/25.gif';
const NONE: SpriteSet = { front: null, back: null, frontAnimated: null, backAnimated: null };
const ALL: SpriteSet = { front: FRONT, back: BACK, frontAnimated: FRONT_GIF, backAnimated: BACK_GIF };

/** The <source> inside the sprite <picture>, if any. */
const gifSource = (container: HTMLElement) => container.querySelector('picture source');

describe('SpriteToggle', () => {
  it('front by default: GIF as a reduced-motion-gated <source>, static PNG as the <img>', () => {
    const { container } = render(<SpriteToggle name="Pikachu" sprites={ALL} />);
    const source = gifSource(container)!;
    expect(source.getAttribute('srcset')).toBe(FRONT_GIF);
    expect(source.getAttribute('type')).toBe('image/gif');
    expect(source.getAttribute('media')).toBe('(prefers-reduced-motion: no-preference)');

    const img = screen.getByRole('img');
    expect(img.getAttribute('src')).toBe(FRONT); // reduced motion → this PNG, GIF never fetched
    expect(img.getAttribute('alt')).toBe('Pikachu, front sprite');
    expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual(['192', '192']);
    expect([img.getAttribute('loading'), img.getAttribute('decoding')]).toEqual(['lazy', 'async']);
    expect(img.className).toContain('pixelated');
    expect(img.className).toContain('object-contain'); // GIFs vary in size: fixed 192 box
  });

  it('clicking Back switches alt, src and source; aria-pressed follows; a new <picture> is mounted', () => {
    const { container } = render(<SpriteToggle name="Pikachu" sprites={ALL} />);
    const pictureBefore = container.querySelector('picture');
    const front = screen.getByRole('button', { name: 'front' });
    const back = screen.getByRole('button', { name: 'back' });
    expect(screen.getByRole('group', { name: 'Sprite view' })).toBeTruthy();
    expect([front.getAttribute('aria-pressed'), back.getAttribute('aria-pressed')]).toEqual(['true', 'false']);

    fireEvent.click(back);
    const img = screen.getByRole('img');
    expect(img.getAttribute('alt')).toBe('Pikachu, back sprite');
    expect(img.getAttribute('src')).toBe(BACK);
    expect(gifSource(container)!.getAttribute('srcset')).toBe(BACK_GIF);
    expect([front.getAttribute('aria-pressed'), back.getAttribute('aria-pressed')]).toEqual(['false', 'true']);
    // key={side}: the browser re-selects the <source> on the new element.
    expect(container.querySelector('picture')).not.toBe(pictureBefore);
  });

  it('renders <source> only when a GIF exists (Gen 9 without Showdown GIFs → PNG only)', () => {
    const { container } = render(<SpriteToggle name="Iron Leaves" sprites={{ ...ALL, frontAnimated: null, backAnimated: null }} />);
    expect(gifSource(container)).toBeNull();
    expect(screen.getByRole('img').getAttribute('src')).toBe(FRONT);
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(gifSource(container)).toBeNull();
    expect(screen.getByRole('img').getAttribute('src')).toBe(BACK);
  });

  it('GIF but no PNG: the GIF is the <img> fallback too', () => {
    render(<SpriteToggle name="Pikachu" sprites={{ ...NONE, frontAnimated: FRONT_GIF }} />);
    expect(screen.getByRole('img').getAttribute('src')).toBe(FRONT_GIF);
  });

  it('hides the toggle when the back has no GIF and no PNG', () => {
    render(<SpriteToggle name="Pikachu" sprites={{ ...ALL, back: null, backAnimated: null }} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.getByRole('img').getAttribute('alt')).toBe('Pikachu, front sprite');
  });

  it('shows the toggle when only a back GIF exists', () => {
    render(<SpriteToggle name="Pikachu" sprites={{ ...ALL, back: null }} />);
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(screen.getByRole('img').getAttribute('src')).toBe(BACK_GIF);
  });

  it('hides the whole block when the front has neither GIF nor PNG', () => {
    expect(render(<SpriteToggle name="Pikachu" sprites={NONE} />).container.innerHTML).toBe('');
    cleanup();
    expect(render(<SpriteToggle name="Pikachu" sprites={{ ...NONE, back: BACK, backAnimated: BACK_GIF }} />).container.innerHTML).toBe('');
  });

  it('renders Front on the server (so hydration matches)', () => {
    const html = renderToString(<SpriteToggle name="Pikachu" sprites={ALL} />);
    expect(html).toContain(`srcSet="${FRONT_GIF}"`);
    expect(html).toContain(`src="${FRONT}"`);
    expect(html).toMatch(/aria-pressed="true"[^>]*>front</);
  });
});

describe('BackToHome', () => {
  it('SSR renders href="/"', () => {
    sessionStorage.setItem(LAST_LIST_PAGE_KEY, '/?page=4');
    expect(renderToString(inRouter(<BackToHome />))).toContain('href="/"');
  });

  it('after mount, upgrades to the remembered list page', () => {
    sessionStorage.setItem(LAST_LIST_PAGE_KEY, '/?page=4');
    render(inRouter(<BackToHome />));
    expect(screen.getByRole('link', { name: /Back to Pokédex/ }).getAttribute('href')).toBe('/?page=4');
  });

  it.each(['https://evil.test', '/team', '/?page=4&x=1', 'javascript:alert(1)'])('ignores a suspicious stored value %s', (v) => {
    sessionStorage.setItem(LAST_LIST_PAGE_KEY, v);
    render(inRouter(<BackToHome />));
    expect(screen.getByRole('link', { name: /Back to Pokédex/ }).getAttribute('href')).toBe('/');
  });
});

describe('TeamButton', () => {
  it('adds and removes', () => {
    render(<TeamButton id={25} name="Pikachu" />);
    fireEvent.click(screen.getByRole('button', { name: /Add Pikachu to team/ }));
    expect(localStorage.getItem(TEAM_KEY)).toBe('[25]');
    fireEvent.click(screen.getByRole('button', { name: /Remove Pikachu from team/ }));
    expect(localStorage.getItem(TEAM_KEY)).toBe('[]');
  });

  it('is disabled with a hint when the team already has 6', () => {
    localStorage.setItem(TEAM_KEY, '[1,2,3,4,5,6]');
    render(<TeamButton id={25} name="Pikachu" />);
    const button = screen.getByRole('button', { name: /Add Pikachu/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const hint = document.getElementById(button.getAttribute('aria-describedby')!);
    expect(hint?.textContent).toMatch(/already has 6/);
  });

  it('can still remove when the team is full and includes this Pokémon', () => {
    localStorage.setItem(TEAM_KEY, '[25,2,3,4,5,6]');
    render(<TeamButton id={25} name="Pikachu" />);
    expect((screen.getByRole('button', { name: /Remove Pikachu/ }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('DetailPage', () => {
  const renderDetail = (data: PokemonDetail = pikachuDetail) =>
    render(
      inRouter(
        <RouteDataContext.Provider value={{ data }}>
          <DetailPage />
        </RouteDataContext.Provider>,
      ),
    );

  it('shows hero, facts, abilities, stats, description, genus and evolution links', () => {
    renderDetail();
    const hero = screen.getByRole('img', { name: 'Official artwork of Pikachu' });
    expect(hero.getAttribute('fetchpriority')).toBe('high');
    expect(hero.getAttribute('loading')).toBeNull();
    expect([hero.getAttribute('width'), hero.getAttribute('height')]).toEqual(['475', '475']);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pikachu');
    expect(screen.getByText('#025')).toBeTruthy();
    expect(screen.getByText('Mouse Pokémon')).toBeTruthy();
    expect(screen.getByText('0.4 m')).toBeTruthy();
    expect(screen.getByText('6 kg')).toBeTruthy();
    expect(screen.getByText('Generation I')).toBeTruthy();
    expect(screen.getByText(/^When several of these POKéMON/)).toBeTruthy();

    const abilities = within(screen.getByRole('region', { name: 'Abilities' }));
    expect(abilities.getByText('Lightning Rod').parentElement?.textContent).toContain('Hidden');

    const stats = within(screen.getByRole('region', { name: 'Base stats' }));
    expect(stats.getByRole('rowheader', { name: 'HP' })).toBeTruthy();
    expect(stats.getByText('35')).toBeTruthy();

    const evo = within(screen.getByRole('region', { name: 'Evolution chain' }));
    expect(evo.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/pokemon/pichu',
      '/pokemon/pikachu',
      '/pokemon/raichu',
    ]);
    expect(evo.getByRole('link', { name: /Pikachu/ }).getAttribute('aria-current')).toBe('page');
  });

  it('every image has width, height and alt', () => {
    const { container } = renderDetail();
    for (const img of container.querySelectorAll('img')) {
      expect(img.hasAttribute('width') && img.hasAttribute('height') && img.hasAttribute('alt')).toBe(true);
    }
  });

  it('back-to-home is the first element, above the hero', () => {
    const { container } = renderDetail();
    expect(container.querySelector('article')?.firstElementChild?.textContent).toContain('Back to Pokédex');
  });

  it('hides the sprite block when the Pokémon has no sprites', async () => {
    renderDetail({ ...pikachuDetail, sprites: NONE });
    await act(async () => {});
    expect(screen.queryByText(/sprite/i)).toBeNull();
  });
});

describe('PokemonPager (prev / next)', () => {
  const renderPager = (neighbors: PokemonDetail['neighbors']) =>
    render(
      inRouter(
        <RouteDataContext.Provider value={{ data: { ...pikachuDetail, neighbors } }}>
          <DetailPage />
        </RouteDataContext.Provider>,
      ),
    );

  it('sits in the back-button row: back link left, prev/next group right', () => {
    const { container } = renderPager(pikachuDetail.neighbors);
    const row = container.querySelector('article')!.firstElementChild!;
    expect(row.className).toContain('justify-between');
    expect(row.firstElementChild?.textContent).toContain('Back to Pokédex');
    expect(row.lastElementChild?.getAttribute('aria-label')).toBe('Previous and next Pokémon');
  });

  it('links to the neighbours by canonical name, with descriptive labels', () => {
    renderPager(pikachuDetail.neighbors);
    const nav = within(screen.getByRole('navigation', { name: 'Previous and next Pokémon' }));
    const prev = nav.getByRole('link', { name: 'Previous Pokémon: Arbok (#024)' });
    const next = nav.getByRole('link', { name: 'Next Pokémon: Raichu (#026)' });
    expect(prev.getAttribute('href')).toBe('/pokemon/arbok');
    expect(next.getAttribute('href')).toBe('/pokemon/raichu');
    expect([prev.getAttribute('rel'), next.getAttribute('rel')]).toEqual(['prev', 'next']);
  });

  it('at the start of the Pokédex, "previous" is disabled (not a link) and keeps its slot', () => {
    renderPager({ prev: null, next: { id: 2, name: 'ivysaur' } });
    const nav = within(screen.getByRole('navigation', { name: 'Previous and next Pokémon' }));
    expect(nav.getAllByRole('link')).toHaveLength(1);
    expect(nav.getByText('No previous Pokémon').parentElement?.getAttribute('aria-disabled')).toBe('true');
  });

  it('renders the links on the server (works without JS)', () => {
    const html = renderToString(
      inRouter(
        <RouteDataContext.Provider value={{ data: pikachuDetail }}>
          <DetailPage />
        </RouteDataContext.Provider>,
      ),
    );
    expect(html).toContain('href="/pokemon/arbok"');
    expect(html).toContain('href="/pokemon/raichu"');
  });
});

describe('Style (forms)', () => {
  const VENUSAUR_FORMS = [
    { id: 3, name: 'venusaur', label: 'Venusaur' },
    { id: 10033, name: 'venusaur-mega', label: 'Mega Venusaur' },
    { id: 10195, name: 'venusaur-gmax', label: 'Gigantamax Venusaur' },
  ];
  const renderWith = (id: number, varieties: PokemonDetail['varieties']) =>
    render(
      inRouter(
        <RouteDataContext.Provider value={{ data: { ...pikachuDetail, id, varieties } }}>
          <DetailPage />
        </RouteDataContext.Provider>,
      ),
    );
  const styleRegion = () => within(screen.getByRole('region', { name: 'Style' }));

  it('sits directly above "Evolution chain" and lists every form, the current one included', () => {
    renderWith(3, VENUSAUR_FORMS);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.indexOf('Style') + 1).toBe(headings.indexOf('Evolution chain'));
    expect(styleRegion().getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Venusaur', '/pokemon/venusaur'],
      ['Mega Venusaur', '/pokemon/venusaur-mega'],
      ['Gigantamax Venusaur', '/pokemon/venusaur-gmax'],
    ]);
    for (const img of styleRegion().getAllByRole('presentation')) {
      expect([img.getAttribute('width'), img.getAttribute('height'), img.getAttribute('alt')]).toEqual(['96', '96', '']);
      expect(img.getAttribute('src')).toMatch(/^\/api\/images\/pokemon\/\d+\?w=96$/);
    }
  });

  it('marks the form being viewed as current (active state)', () => {
    renderWith(10033, VENUSAUR_FORMS);
    const current = styleRegion()
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page');
    expect(current.map((a) => a.textContent)).toEqual(['Mega Venusaur']);
    expect(current[0]!.className).toContain('ring-accent');
    expect(styleRegion().getByRole('link', { name: 'Venusaur' }).className).not.toContain('ring-accent');
  });

  it('cards share one height: equal grid rows, each link filling its cell', () => {
    renderWith(3, VENUSAUR_FORMS);
    const list = styleRegion().getByRole('list');
    expect(list.className).toContain('auto-rows-fr');
    for (const li of styleRegion().getAllByRole('listitem')) {
      expect(li.className).toContain('flex');
      expect(li.querySelector('a')!.className).toContain('w-full');
    }
  });

  it('shows the empty message when the species has only this one form', () => {
    renderWith(2, [{ id: 2, name: 'ivysaur', label: 'Ivysaur' }]);
    expect(styleRegion().getByText('This Pokémon does not have different form.')).toBeTruthy();
    expect(styleRegion().queryAllByRole('link')).toHaveLength(0);
  });

  it('hides a form image whose artwork fails to load (no broken icon)', () => {
    renderWith(3, VENUSAUR_FORMS);
    const img = styleRegion().getAllByRole('presentation')[1]!;
    expect(img.className).not.toContain('invisible');
    fireEvent.error(img);
    expect(img.className).toContain('invisible');
  });
});
