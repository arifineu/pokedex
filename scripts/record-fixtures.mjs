// One-off: records trimmed PokéAPI responses into tests/fixtures/.
// Tests never call the network (msw serves these). Run manually to refresh:
//   npm run fixtures:record
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'https://pokeapi.co/api/v2';
const OUT = new URL('../tests/fixtures/', import.meta.url);

async function get(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const write = (path, data) => writeFile(new URL(path, OUT), JSON.stringify(data, null, 2) + '\n');

// Keep only the fields the BFF reads (a full /pokemon response is ~300 KB because of `moves`).
const trimPokemon = (p) => ({
  id: p.id,
  name: p.name,
  height: p.height,
  weight: p.weight,
  types: p.types.map((t) => ({ slot: t.slot, type: { name: t.type.name } })),
  abilities: p.abilities.map((a) => ({ slot: a.slot, is_hidden: a.is_hidden, ability: { name: a.ability.name } })),
  stats: p.stats.map((s) => ({ base_stat: s.base_stat, stat: { name: s.stat.name } })),
  sprites: {
    front_default: p.sprites.front_default,
    back_default: p.sprites.back_default,
    // Animated Showdown GIFs (missing for many Gen 9 Pokémon).
    other: {
      showdown: {
        front_default: p.sprites.other?.showdown?.front_default ?? null,
        back_default: p.sprites.other?.showdown?.back_default ?? null,
      },
    },
  },
  species: { name: p.species.name, url: p.species.url },
});

// Keep a few languages so "first English entry" is really exercised.
const trimSpecies = (s) => ({
  id: s.id,
  name: s.name,
  generation: { name: s.generation.name },
  genera: s.genera.map((g) => ({ genus: g.genus, language: { name: g.language.name } })),
  flavor_text_entries: s.flavor_text_entries
    .filter((f) => ['en', 'ja', 'fr'].includes(f.language.name))
    .slice(0, 6)
    .map((f) => ({ flavor_text: f.flavor_text, language: { name: f.language.name } })),
  evolution_chain: { url: s.evolution_chain.url },
  varieties: s.varieties.map((v) => ({ is_default: v.is_default, pokemon: { name: v.pokemon.name, url: v.pokemon.url } })),
});

const trimChain = (link) => ({
  species: { name: link.species.name, url: link.species.url },
  evolves_to: link.evolves_to.map(trimChain),
});

for (const dir of ['pokemon', 'species', 'evolution-chain']) await mkdir(new URL(`${dir}/`, OUT), { recursive: true });

// List: first page + the full name index (search). Raw per-item responses for page 1 (types).
const list = await get('/pokemon?limit=20&offset=0');
await write('list-0-20.json', list);
const index = await get('/pokemon?limit=100000&offset=0');
await writeFile(new URL('name-index.json', OUT), JSON.stringify(index) + '\n');

// Detail: Pikachu line (linear chain), Eevee (branching), and a form with no sprites at all.
const pokemon = [
  ...list.results.map((r) => r.name),
  'pikachu',
  'pichu',
  'raichu',
  'eevee',
  'koraidon-limited-build', // no sprites at all
  'iron-leaves', // Gen 9: PNG sprites, no Showdown GIFs
  'venusaur-mega', // a form: its "Style" section lists Venusaur + Gigantamax
];
const speciesIds = new Set();
for (const name of pokemon) {
  const p = await get(`/pokemon/${name}`);
  await write(`pokemon/${p.name}.json`, trimPokemon(p));
  speciesIds.add(Number(p.species.url.match(/\/(\d+)\/?$/)[1]));
}

for (const id of speciesIds) {
  const s = await get(`/pokemon-species/${id}`);
  await write(`species/${id}.json`, trimSpecies(s));
  const chainId = s.evolution_chain.url.match(/\/(\d+)\/?$/)[1];
  const c = await get(`/evolution-chain/${chainId}`);
  await write(`evolution-chain/${chainId}.json`, { id: c.id, chain: trimChain(c.chain) });
}

console.log('fixtures recorded');
