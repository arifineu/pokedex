export const SITE_NAME = 'Pokédex';
export const DEFAULT_DESCRIPTION = 'Browse, search, and build a team of Pokémon. Data from PokéAPI.';

export type MetaTag = { name: string; content: string } | { property: string; content: string };

export interface HeadTags {
  title: string;
  meta: MetaTag[];
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Render title + meta tags for <!--app-head-->. Every value is escaped. */
export function headToHtml(head: HeadTags): string {
  const tags = [`<title>${escapeHtml(head.title)}</title>`];
  for (const tag of head.meta) {
    const [attr, key] = 'name' in tag ? ['name', tag.name] : ['property', tag.property];
    tags.push(`<meta ${attr}="${escapeHtml(key)}" content="${escapeHtml(tag.content)}" />`);
  }
  return tags.join('\n    ');
}

export const pageTitle = (title?: string) => (title ? `${title} · ${SITE_NAME}` : SITE_NAME);

/** Generic head for the CSR shell (identical for every user). */
export function shellHead(): HeadTags {
  return { title: SITE_NAME, meta: [{ name: 'description', content: DEFAULT_DESCRIPTION }] };
}

export function notFoundHead(): HeadTags {
  return {
    title: pageTitle('Not found'),
    meta: [
      { name: 'description', content: 'This Pokémon could not be found.' },
      { name: 'robots', content: 'noindex' },
    ],
  };
}

export function errorHead(): HeadTags {
  return { title: pageTitle('Error'), meta: [{ name: 'robots', content: 'noindex' }] };
}
