import { describe, expect, it } from 'vitest';
import {
  cleanFlavorText,
  findNeighbors,
  formLabel,
  toVarieties,
  decimetresToMetres,
  englishDescription,
  englishGenus,
  flattenEvolution,
  hectogramsToKg,
  idFromUrl,
  rankByName,
  slimPokemon,
  slimSpecies,
  toAbilities,
  toDetail,
  toSprites,
  toSummary,
  type RawChainLink,
  type RawEvolutionChain,
  type RawPokemon,
  type RawSpecies,
} from '../services/transform';
import { readFixture } from '../../tests/msw/handlers';

const pikachu = readFixture<RawPokemon>('pokemon/pikachu.json');

describe('unit conversion', () => {
  it('converts pikachu height 4 dm → 0.4 m and weight 60 hg → 6 kg', () => {
    expect([pikachu.height, pikachu.weight]).toEqual([4, 60]);
    expect(decimetresToMetres(pikachu.height)).toBe(0.4);
    expect(hectogramsToKg(pikachu.weight)).toBe(6);
  });

  it('avoids float noise', () => {
    expect(decimetresToMetres(3)).toBe(0.3); // 3 / 10 is fine, but 0.1 * 3 is not
    expect(hectogramsToKg(69)).toBe(6.9);
    expect(hectogramsToKg(9999)).toBe(999.9);
    expect(decimetresToMetres(0)).toBe(0);
  });
});

describe('description cleanup', () => {
  it('removes \\n, \\f, \\r and soft hyphens, collapses whitespace, trims', () => {
    const raw = ' When several of\nthese POKéMON\ngather, their\felectricity could\r\nbuild and cause­lightning  storms. ';
    expect(cleanFlavorText(raw)).toBe(
      'When several of these POKéMON gather, their electricity could build and cause lightning storms.',
    );
  });

  it('uses the first English entry (pikachu fixture has \\n and \\f)', () => {
    const species = readFixture<RawSpecies>('species/25.json');
    expect(species.flavor_text_entries[0]?.flavor_text).toMatch(/[\n\f]/);
    const text = englishDescription(species);
    expect(text).toMatch(/^When several of these POKéMON gather/);
    expect(text).not.toMatch(/[\n\f\r­]/);
  });

  it('skips non-English entries and returns null when there is none', () => {
    const entries = [
      { flavor_text: 'ピカチュウ', language: { name: 'ja' } },
      { flavor_text: 'Hello\nworld', language: { name: 'en' } },
    ];
    expect(englishDescription({ flavor_text_entries: entries })).toBe('Hello world');
    expect(englishDescription({ flavor_text_entries: entries.slice(0, 1) })).toBeNull();
    expect(englishDescription({ flavor_text_entries: [] })).toBeNull();
  });

  it('English genus or null', () => {
    expect(englishGenus(readFixture<RawSpecies>('species/25.json'))).toBe('Mouse Pokémon');
    expect(englishGenus({ genera: [{ genus: 'x', language: { name: 'fr' } }] })).toBeNull();
  });
});

describe('evolution flatten', () => {
  it('linear: pichu → pikachu → raichu', () => {
    const chain = readFixture<RawEvolutionChain>('evolution-chain/10.json');
    expect(flattenEvolution(chain.chain)).toEqual([
      { id: 172, name: 'pichu' },
      { id: 25, name: 'pikachu' },
      { id: 26, name: 'raichu' },
    ]);
  });

  it('branching: Eevee → 9 entries, breadth-first, no duplicates', () => {
    const chain = readFixture<RawEvolutionChain>('evolution-chain/67.json');
    const flat = flattenEvolution(chain.chain);
    expect(flat.map((e) => e.name)).toEqual([
      'eevee',
      'vaporeon',
      'jolteon',
      'flareon',
      'espeon',
      'umbreon',
      'leafeon',
      'glaceon',
      'sylveon',
    ]);
    expect(flat[0]).toEqual({ id: 133, name: 'eevee' });
    expect(new Set(flat.map((e) => e.id)).size).toBe(9);
  });

  it('orders by stage (not depth-first) and dedupes a shared descendant', () => {
    const link = (id: number, name: string, evolves_to: RawChainLink[] = []): RawChainLink => ({
      species: { name, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` },
      evolves_to,
    });
    // a → (b → d), (c → e, d): depth-first would give a b d c e.
    const tree = link(1, 'a', [link(2, 'b', [link(4, 'd')]), link(3, 'c', [link(5, 'e'), link(4, 'd')])]);
    expect(flattenEvolution(tree).map((e) => e.name)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('a Pokémon that does not evolve gives a single entry', () => {
    const chain = readFixture<RawEvolutionChain>('evolution-chain/535.json');
    expect(flattenEvolution(chain.chain)).toEqual([{ id: 1007, name: 'koraidon' }]);
  });
});

describe('sprites, abilities, ids', () => {
  const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

  it('(a) Showdown present: maps all four fields (pikachu fixture)', () => {
    expect(toSprites(pikachu.sprites)).toEqual({
      front: `${SPRITES}/25.png`,
      back: `${SPRITES}/back/25.png`,
      frontAnimated: `${SPRITES}/other/showdown/25.gif`,
      backAnimated: `${SPRITES}/other/showdown/back/25.gif`,
    });
  });

  it.each([
    ['other missing', { front_default: 'f.png', back_default: 'b.png' }],
    ['other null', { front_default: 'f.png', back_default: 'b.png', other: null }],
    ['other.showdown missing', { front_default: 'f.png', back_default: 'b.png', other: {} }],
    ['other.showdown null', { front_default: 'f.png', back_default: 'b.png', other: { showdown: null } }],
    ['showdown URLs null', { front_default: 'f.png', back_default: 'b.png', other: { showdown: { front_default: null, back_default: null } } }],
  ])('(b) %s: animated fields null, PNGs still set', (_label, raw) => {
    expect(toSprites(raw)).toEqual({ front: 'f.png', back: 'b.png', frontAnimated: null, backAnimated: null });
  });

  it('(b) Gen 9 without Showdown GIFs (iron-leaves fixture) keeps the PNGs', () => {
    const ironLeaves = readFixture<RawPokemon>('pokemon/iron-leaves.json');
    expect(toSprites(ironLeaves.sprites)).toEqual({
      front: `${SPRITES}/1010.png`,
      back: `${SPRITES}/back/1010.png`,
      frontAnimated: null,
      backAnimated: null,
    });
  });

  it('(c) back_default null and no Showdown back: both back fields null', () => {
    const raw = { front_default: 'f.png', back_default: null, other: { showdown: { front_default: 'f.gif', back_default: null } } };
    expect(toSprites(raw)).toEqual({ front: 'f.png', back: null, frontAnimated: 'f.gif', backAnimated: null });
  });

  it('never throws on missing input; a form with no sprites is all null', () => {
    const empty = { front: null, back: null, frontAnimated: null, backAnimated: null };
    expect(toSprites(undefined)).toEqual(empty);
    expect(toSprites(null)).toEqual(empty);
    expect(toSprites({})).toEqual(empty);
    expect(toSprites(readFixture<RawPokemon>('pokemon/koraidon-limited-build.json').sprites)).toEqual(empty);
  });

  it('keeps ability slot order and marks hidden ones', () => {
    const shuffled = { abilities: [...pikachu.abilities].reverse() };
    expect(toAbilities(shuffled)).toEqual([
      { name: 'static', hidden: false },
      { name: 'lightning-rod', hidden: true },
    ]);
  });

  it('parses ids from resource URLs', () => {
    expect(idFromUrl('https://pokeapi.co/api/v2/pokemon-species/133/')).toBe(133);
    expect(idFromUrl('https://pokeapi.co/api/v2/evolution-chain/67')).toBe(67);
    expect(() => idFromUrl('https://pokeapi.co/api/v2/pokemon-species/')).toThrow();
  });

  it('slimPokemon drops unused upstream fields', () => {
    const raw = { ...pikachu, moves: [{ move: { name: 'thunder' } }], base_experience: 112 } as RawPokemon;
    const slim = slimPokemon(raw);
    expect(slim).not.toHaveProperty('moves');
    expect(slim).toEqual(pikachu);
  });
});

describe('toDetail', () => {
  it('builds the full DTO from the three upstream responses', () => {
    const detail = toDetail(
      pikachu,
      readFixture<RawSpecies>('species/25.json'),
      readFixture<RawEvolutionChain>('evolution-chain/10.json'),
    );
    expect(detail).toEqual({
      id: 25,
      name: 'pikachu',
      types: ['electric'],
      height: 0.4,
      weight: 6,
      description: expect.stringMatching(/^When several of these POKéMON gather/),
      genus: 'Mouse Pokémon',
      generation: 'generation-i',
      abilities: [
        { name: 'static', hidden: false },
        { name: 'lightning-rod', hidden: true },
      ],
      stats: expect.arrayContaining([{ name: 'hp', value: 35 }]),
      evolution: [
        { id: 172, name: 'pichu' },
        { id: 25, name: 'pikachu' },
        { id: 26, name: 'raichu' },
      ],
      image: { url: '/api/images/pokemon/25?w=475', width: 475, height: 475 },
      sprites: {
        front: expect.stringMatching(/\/25\.png$/),
        back: expect.stringMatching(/\/back\/25\.png$/),
        frontAnimated: expect.stringMatching(/\/showdown\/25\.gif$/),
        backAnimated: expect.stringMatching(/\/showdown\/back\/25\.gif$/),
      },
      neighbors: { prev: null, next: null }, // default when no index is given
      varieties: expect.arrayContaining([{ id: 10080, name: 'pikachu-rock-star', label: 'Pikachu (Rock Star)' }]),
    });
    expect(detail.varieties[0]).toEqual({ id: 25, name: 'pikachu', label: 'Pikachu' }); // itself included, upstream order
    expect(detail.stats).toHaveLength(6);
  });
});

describe('search ranking', () => {
  const items = ['charmander', 'bulbasaur', 'pikachu', 'charizard', 'raichu', 'chimchar'].map((name) => ({ name }));

  it('puts prefix matches first, then substring matches, keeping upstream order', () => {
    expect(rankByName(items, 'char', 10).map((i) => i.name)).toEqual(['charmander', 'charizard', 'chimchar']);
    expect(rankByName(items, 'chu', 10).map((i) => i.name)).toEqual(['pikachu', 'raichu']);
  });

  it('applies the limit after ranking', () => {
    expect(rankByName(items, 'char', 2).map((i) => i.name)).toEqual(['charmander', 'charizard']);
    // "ch": 3 prefix matches, then substring matches (pikachu, raichu) fill up to the limit.
    expect(rankByName(items, 'ch', 4).map((i) => i.name)).toEqual(['charmander', 'charizard', 'chimchar', 'pikachu']);
  });
});

describe('toSummary', () => {
  it('maps to the card shape with a w=200 image', () => {
    expect(toSummary(pikachu)).toEqual({ id: 25, name: 'pikachu', types: ['electric'], image: '/api/images/pokemon/25?w=200' });
  });
});

describe('findNeighbors', () => {
  const index = [
    { id: 1, name: 'bulbasaur' },
    { id: 2, name: 'ivysaur' },
    { id: 1025, name: 'pecharunt' },
    { id: 10001, name: 'deoxys-attack' },
    { id: 10002, name: 'deoxys-defense' },
  ];

  it('returns the previous and next entries', () => {
    expect(findNeighbors(index, 2)).toEqual({ prev: { id: 1, name: 'bulbasaur' }, next: { id: 1025, name: 'pecharunt' } });
  });

  it('has no prev for the first and no next for the last entry', () => {
    expect(findNeighbors(index, 1).prev).toBeNull();
    expect(findNeighbors(index, 10002).next).toBeNull();
  });

  it('never crosses between the National Dex and alternate forms', () => {
    expect(findNeighbors(index, 1025)).toEqual({ prev: { id: 2, name: 'ivysaur' }, next: null });
    expect(findNeighbors(index, 10001)).toEqual({ prev: null, next: { id: 10002, name: 'deoxys-defense' } });
  });

  it('returns nulls for an id that is not in the index', () => {
    expect(findNeighbors(index, 99999)).toEqual({ prev: null, next: null });
  });

  it('works on the real index: pikachu sits between arbok and raichu', () => {
    const real = readFixture<{ results: { name: string; url: string }[] }>('name-index.json').results.map((r) => ({
      id: idFromUrl(r.url),
      name: r.name,
    }));
    expect(findNeighbors(real, 25)).toEqual({ prev: { id: 24, name: 'arbok' }, next: { id: 26, name: 'raichu' } });
    expect(findNeighbors(real, 1025).next).toBeNull();
  });
});

describe('forms ("Style")', () => {
  it.each([
    ['venusaur', 'venusaur', 'Venusaur'],
    ['venusaur', 'venusaur-mega', 'Mega Venusaur'],
    ['charizard', 'charizard-mega-x', 'Mega Charizard X'],
    ['venusaur', 'venusaur-gmax', 'Gigantamax Venusaur'],
    ['kyogre', 'kyogre-primal', 'Primal Kyogre'],
    ['raichu', 'raichu-alola', 'Alolan Raichu'],
    ['meowth', 'meowth-galar', 'Galarian Meowth'],
    ['growlithe', 'growlithe-hisui', 'Hisuian Growlithe'],
    ['tauros', 'tauros-paldea-combat-breed', 'Paldean Tauros (Combat Breed)'],
    ['pikachu', 'pikachu-rock-star', 'Pikachu (Rock Star)'],
    ['pikachu', 'pikachu-alola-cap', 'Pikachu (Alola Cap)'], // a cap, not an Alolan form
    ['pikachu', 'pikachu-kalos-cap', 'Pikachu (Kalos Cap)'],
    ['koraidon', 'koraidon-limited-build', 'Koraidon (Limited Build)'],
    ['mr-mime', 'mr-mime-galar', 'Galarian Mr Mime'],
    ['zygarde', 'zygarde-50', 'Zygarde (50)'],
    ['unrelated', 'something-else', 'Something Else'],
  ])('formLabel(%s, %s) → %s', (species, variety, label) => {
    expect(formLabel(species, variety)).toBe(label);
  });

  it('lists every form in upstream order, the default form included', () => {
    const venusaur = readFixture<RawSpecies>('species/3.json');
    expect(toVarieties(venusaur)).toEqual([
      { id: 3, name: 'venusaur', label: 'Venusaur' },
      { id: 10033, name: 'venusaur-mega', label: 'Mega Venusaur' },
      { id: 10195, name: 'venusaur-gmax', label: 'Gigantamax Venusaur' },
    ]);
  });

  it('a species with a single form has just itself (and missing varieties is tolerated)', () => {
    const ivysaur = readFixture<RawSpecies>('species/2.json');
    expect(toVarieties(ivysaur)).toEqual([{ id: 2, name: 'ivysaur', label: 'Ivysaur' }]);
    expect(toVarieties({ name: 'x', varieties: undefined as never })).toEqual([]);
  });

  it('slimSpecies keeps the varieties', () => {
    const venusaur = readFixture<RawSpecies>('species/3.json');
    expect(slimSpecies(venusaur).varieties).toHaveLength(3);
  });
});
