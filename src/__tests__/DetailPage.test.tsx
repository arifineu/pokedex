// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PokemonDetail } from '../api/types';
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

describe('SpriteToggle', () => {
  it('defaults to Front, toggles to Back with aria-pressed, crisp pixel art at 2×', () => {
    render(<SpriteToggle name="Pikachu" sprites={{ front: FRONT, back: BACK }} />);
    const img = screen.getByRole('img');
    expect(img.getAttribute('src')).toBe(FRONT);
    expect(img.getAttribute('alt')).toBe('Pikachu, front sprite');
    expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual(['192', '192']);
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.className).toContain('pixelated');

    const front = screen.getByRole('button', { name: 'front' });
    const back = screen.getByRole('button', { name: 'back' });
    expect([front.getAttribute('aria-pressed'), back.getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    fireEvent.click(back);
    expect(screen.getByRole('img').getAttribute('src')).toBe(BACK);
    expect(screen.getByRole('img').getAttribute('alt')).toBe('Pikachu, back sprite');
    expect(back.getAttribute('aria-pressed')).toBe('true');
  });

  it('hides the toggle when there is no back sprite', () => {
    render(<SpriteToggle name="Pikachu" sprites={{ front: FRONT, back: null }} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('img').getAttribute('src')).toBe(FRONT);
  });

  it('hides the whole block when there are no sprites', () => {
    const { container } = render(<SpriteToggle name="Pikachu" sprites={{ front: null, back: null }} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders Front on the server (so hydration matches)', () => {
    const html = renderToString(<SpriteToggle name="Pikachu" sprites={{ front: FRONT, back: BACK }} />);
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
    renderDetail({ ...pikachuDetail, sprites: { front: null, back: null } });
    await act(async () => {});
    expect(screen.queryByText(/sprite/i)).toBeNull();
  });
});
