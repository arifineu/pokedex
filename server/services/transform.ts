// PURE functions: PokéAPI shapes in, BFF DTOs out. No I/O, no caching.
import { imagePath } from '../../shared/images.js';
import type {
  Ability,
  EvolutionEntry,
  PokemonDetail,
  PokemonRef,
  PokemonSummary,
  PokemonVariety,
  SpriteSet,
  Stat,
} from '../../shared/types.js';

// ---- Upstream (PokéAPI) shapes: only the fields we read ----

export interface NamedResource {
  name: string;
  url: string;
}

export interface RawPokemon {
  id: number;
  name: string;
  height: number; // decimetres
  weight: number; // hectograms
  types: { slot: number; type: { name: string } }[];
  abilities: { slot: number; is_hidden: boolean; ability: { name: string } }[];
  stats: { base_stat: number; stat: { name: string } }[];
  sprites: RawSprites;
  species: NamedResource;
}

/** Upstream `sprites`. `other` / `other.showdown` / any URL can be missing or null. */
export interface RawSprites {
  front_default?: string | null;
  back_default?: string | null;
  other?: {
    showdown?: { front_default?: string | null; back_default?: string | null } | null;
  } | null;
}

export interface RawSpecies {
  id: number;
  name: string;
  generation: { name: string };
  genera: { genus: string; language: { name: string } }[];
  flavor_text_entries: { flavor_text: string; language: { name: string } }[];
  evolution_chain: { url: string };
  /** Every form of the species, the default one included. */
  varieties: { is_default: boolean; pokemon: NamedResource }[];
}

export interface RawChainLink {
  species: NamedResource;
  evolves_to: RawChainLink[];
}

export interface RawEvolutionChain {
  id: number;
  chain: RawChainLink;
}

/** /pokemon?limit&offset */
export interface RawNamedList {
  count: number;
  results: NamedResource[];
}

// ---- Helpers ----

/** "https://pokeapi.co/api/v2/pokemon-species/133/" → 133 */
export function idFromUrl(url: string): number {
  const match = /\/(\d+)\/?$/.exec(url);
  if (!match) throw new Error(`Cannot parse id from URL: ${url}`);
  return Number(match[1]);
}

/** Round to one decimal without float noise (e.g. 0.30000000000000004). */
const round1 = (x: number) => Math.round(x * 10) / 10;

export const decimetresToMetres = (dm: number) => round1(dm / 10);
export const hectogramsToKg = (hg: number) => round1(hg / 10);

/**
 * Game flavour text carries line breaks, form feeds and soft hyphens from the
 * original cartridges. Replace them with spaces, collapse whitespace, trim.
 */
export function cleanFlavorText(text: string): string {
  return text
    .replace(/[\n\f\r­]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function englishDescription(species: Pick<RawSpecies, 'flavor_text_entries'>): string | null {
  const entry = species.flavor_text_entries.find((e) => e.language.name === 'en');
  if (!entry) return null;
  return cleanFlavorText(entry.flavor_text) || null;
}

export function englishGenus(species: Pick<RawSpecies, 'genera'>): string | null {
  return species.genera.find((g) => g.language.name === 'en')?.genus ?? null;
}

/**
 * Flatten an evolution tree breadth-first by stage: the base form, then every
 * stage-1 evolution, then stage 2… Branches are included, duplicates removed.
 */
export function flattenEvolution(root: RawChainLink): EvolutionEntry[] {
  const out: EvolutionEntry[] = [];
  const seen = new Set<number>();
  let stage: RawChainLink[] = [root];
  while (stage.length > 0) {
    const next: RawChainLink[] = [];
    for (const link of stage) {
      const id = idFromUrl(link.species.url);
      if (!seen.has(id)) {
        seen.add(id);
        out.push({ id, name: link.species.name });
      }
      next.push(...link.evolves_to);
    }
    stage = next;
  }
  return out;
}

export const sortedTypes = (p: Pick<RawPokemon, 'types'>) =>
  [...p.types].sort((a, b) => a.slot - b.slot).map((t) => t.type.name);

/** Upstream slot order; `is_hidden` → `hidden`. */
export function toAbilities(p: Pick<RawPokemon, 'abilities'>): Ability[] {
  return [...p.abilities].sort((a, b) => a.slot - b.slot).map((a) => ({ name: a.ability.name, hidden: a.is_hidden }));
}

export function toStats(p: Pick<RawPokemon, 'stats'>): Stat[] {
  return p.stats.map((s) => ({ name: s.stat.name, value: s.base_stat }));
}

/** Upstream sprites → SpriteSet. Never throws: anything missing becomes null. */
export function toSprites(raw: RawSprites | null | undefined): SpriteSet {
  const showdown = raw?.other?.showdown;
  return {
    front: raw?.front_default ?? null,
    back: raw?.back_default ?? null,
    frontAnimated: showdown?.front_default ?? null,
    backAnimated: showdown?.back_default ?? null,
  };
}

/** Keep only what we use, so cached entries stay small (raw responses are ~300 KB with `moves`). */
export function slimPokemon(p: RawPokemon): RawPokemon {
  // Keep only the four sprite URLs we use (upstream `sprites` has dozens of versions).
  const sprites = toSprites(p.sprites);
  return {
    id: p.id,
    name: p.name,
    height: p.height,
    weight: p.weight,
    types: p.types.map((t) => ({ slot: t.slot, type: { name: t.type.name } })),
    abilities: p.abilities.map((a) => ({ slot: a.slot, is_hidden: a.is_hidden, ability: { name: a.ability.name } })),
    stats: p.stats.map((s) => ({ base_stat: s.base_stat, stat: { name: s.stat.name } })),
    sprites: {
      front_default: sprites.front,
      back_default: sprites.back,
      other: { showdown: { front_default: sprites.frontAnimated, back_default: sprites.backAnimated } },
    },
    species: { name: p.species.name, url: p.species.url },
  };
}

export function slimSpecies(s: RawSpecies): RawSpecies {
  const en = s.flavor_text_entries.find((e) => e.language.name === 'en');
  return {
    id: s.id,
    name: s.name,
    generation: { name: s.generation.name },
    genera: s.genera.filter((g) => g.language.name === 'en'),
    flavor_text_entries: en ? [en] : [],
    evolution_chain: { url: s.evolution_chain.url },
    varieties: (s.varieties ?? []).map((v) => ({
      is_default: v.is_default,
      pokemon: { name: v.pokemon.name, url: v.pokemon.url },
    })),
  };
}

const titleCase = (words: string[]) => words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** Regional form suffix → adjective. */
const REGIONAL: Record<string, string> = { alola: 'Alolan', galar: 'Galarian', hisui: 'Hisuian', paldea: 'Paldean' };

/**
 * Readable label for a form, built from its name (no extra upstream call):
 *   venusaur-mega → Mega Venusaur · charizard-mega-x → Mega Charizard X
 *   venusaur-gmax → Gigantamax Venusaur · raichu-alola → Alolan Raichu
 *   tauros-paldea-combat-breed → Paldean Tauros (Combat Breed)
 *   pikachu-rock-star → Pikachu (Rock Star) · venusaur → Venusaur
 */
export function formLabel(speciesName: string, varietyName: string): string {
  const base = titleCase(speciesName.split('-'));
  if (varietyName === speciesName) return base;
  if (!varietyName.startsWith(`${speciesName}-`)) return titleCase(varietyName.split('-'));
  const [kind = '', ...rest] = varietyName.slice(speciesName.length + 1).split('-');
  const tail = rest.length > 0 ? ` ${titleCase(rest)}` : '';
  if (kind === 'mega') return `Mega ${base}${tail}`;
  if (kind === 'gmax') return `Gigantamax ${base}${tail}`;
  if (kind === 'primal') return `Primal ${base}${tail}`;
  // "pikachu-alola-cap" is Pikachu in an Alola *cap*, not an Alolan form.
  const region = rest.at(-1) === 'cap' ? undefined : REGIONAL[kind];
  if (region) return `${region} ${base}${rest.length > 0 ? ` (${titleCase(rest)})` : ''}`;
  return `${base} (${titleCase([kind, ...rest])})`;
}

/** All forms of the species (the current one included), upstream order. */
export function toVarieties(species: Pick<RawSpecies, 'name' | 'varieties'>): PokemonVariety[] {
  return (species.varieties ?? []).map((v) => ({
    id: idFromUrl(v.pokemon.url),
    name: v.pokemon.name,
    label: formLabel(species.name, v.pokemon.name),
  }));
}

/** Alternate forms (megas, regional forms, …) have ids from 10001 up. */
export const FORM_ID_START = 10001;
const isForm = (id: number) => id >= FORM_ID_START;

/**
 * Previous/next entry in the name index (ascending id order), within the same
 * group: National Dex steps through the National Dex, forms through forms.
 * So #1025 has no "next" instead of jumping to the first alternate form.
 */
export function findNeighbors(index: readonly PokemonRef[], id: number): PokemonDetail['neighbors'] {
  const i = index.findIndex((e) => e.id === id);
  if (i === -1) return { prev: null, next: null };
  const pick = (e: PokemonRef | undefined) => (e && isForm(e.id) === isForm(id) ? { id: e.id, name: e.name } : null);
  return { prev: pick(index[i - 1]), next: pick(index[i + 1]) };
}

export function toSummary(p: RawPokemon): PokemonSummary {
  return { id: p.id, name: p.name, types: sortedTypes(p), image: imagePath(p.id, 200) };
}

/**
 * Search ranking: prefix matches first, then other substring matches, with
 * upstream order kept inside each group.
 */
export function rankByName<T extends { name: string }>(items: readonly T[], query: string, limit: number): T[] {
  const prefix: T[] = [];
  const contains: T[] = [];
  for (const item of items) {
    const i = item.name.indexOf(query);
    if (i === 0) prefix.push(item);
    else if (i > 0) contains.push(item);
    if (prefix.length >= limit) break; // enough prefix matches: nothing later can outrank them
  }
  return [...prefix, ...contains].slice(0, limit);
}

export function toDetail(
  p: RawPokemon,
  species: RawSpecies,
  chain: RawEvolutionChain,
  neighbors: PokemonDetail['neighbors'] = { prev: null, next: null },
): PokemonDetail {
  return {
    id: p.id,
    name: p.name,
    types: sortedTypes(p),
    height: decimetresToMetres(p.height),
    weight: hectogramsToKg(p.weight),
    description: englishDescription(species),
    genus: englishGenus(species),
    generation: species.generation.name,
    abilities: toAbilities(p),
    stats: toStats(p),
    evolution: flattenEvolution(chain.chain),
    image: { url: imagePath(p.id, 475), width: 475, height: 475 },
    sprites: toSprites(p.sprites),
    neighbors,
    varieties: toVarieties(species),
  };
}
