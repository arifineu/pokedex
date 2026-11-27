/**
 * Pokémon type → Tailwind classes, written out in full so Tailwind can see them.
 * Never build these by gluing a type name onto a prefix at runtime: Tailwind
 * only generates classes it finds written out literally in the source.
 */
export const TYPE_STYLES = {
  normal: { badge: 'bg-type-normal', card: 'from-type-normal' },
  fire: { badge: 'bg-type-fire', card: 'from-type-fire' },
  water: { badge: 'bg-type-water', card: 'from-type-water' },
  electric: { badge: 'bg-type-electric', card: 'from-type-electric' },
  grass: { badge: 'bg-type-grass', card: 'from-type-grass' },
  ice: { badge: 'bg-type-ice', card: 'from-type-ice' },
  fighting: { badge: 'bg-type-fighting', card: 'from-type-fighting' },
  poison: { badge: 'bg-type-poison', card: 'from-type-poison' },
  ground: { badge: 'bg-type-ground', card: 'from-type-ground' },
  flying: { badge: 'bg-type-flying', card: 'from-type-flying' },
  psychic: { badge: 'bg-type-psychic', card: 'from-type-psychic' },
  bug: { badge: 'bg-type-bug', card: 'from-type-bug' },
  rock: { badge: 'bg-type-rock', card: 'from-type-rock' },
  ghost: { badge: 'bg-type-ghost', card: 'from-type-ghost' },
  dragon: { badge: 'bg-type-dragon', card: 'from-type-dragon' },
  dark: { badge: 'bg-type-dark', card: 'from-type-dark' },
  steel: { badge: 'bg-type-steel', card: 'from-type-steel' },
  fairy: { badge: 'bg-type-fairy', card: 'from-type-fairy' },
} as const;

export type PokemonType = keyof typeof TYPE_STYLES;

/** Unknown types (e.g. "stellar", "shadow") fall back to the neutral pastel. */
export function typeStyle(type: string | undefined) {
  return type && type in TYPE_STYLES ? TYPE_STYLES[type as PokemonType] : TYPE_STYLES.normal;
}
