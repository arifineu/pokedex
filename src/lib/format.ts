// Deterministic formatting (fixed locale), so server and client render identical text.

const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export const formatNumber = (n: number) => oneDecimal.format(n);

/** 25 → "#025" */
export const formatDexNumber = (id: number) => `#${String(id).padStart(3, '0')}`;

/** "mr-mime" → "Mr Mime" */
export function displayName(name: string): string {
  return name
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const STAT_LABELS: Record<string, string> = {
  hp: 'HP',
  attack: 'Attack',
  defense: 'Defense',
  'special-attack': 'Sp. Atk',
  'special-defense': 'Sp. Def',
  speed: 'Speed',
};

export const statLabel = (name: string) => STAT_LABELS[name] ?? displayName(name);

/** "generation-iv" → "Generation IV" */
export function generationLabel(name: string): string {
  const match = /^generation-([ivx]+)$/.exec(name);
  return match?.[1] ? `Generation ${match[1].toUpperCase()}` : displayName(name);
}
