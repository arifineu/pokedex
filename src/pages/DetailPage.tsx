import { Link } from 'react-router';
import { officialArtworkUrl } from '../../shared/images';
import type { PokemonDetail } from '../api/types';
import { useRouteData } from '../data/route-data';
import { displayName, formatDexNumber, formatNumber } from '../lib/format';
import { pageTitle, type HeadTags } from '../lib/head';
import type { HeadArgs, LoaderArgs } from '../routes';

export function loadDetail({ params, api, signal }: LoaderArgs): Promise<PokemonDetail> {
  return api.detail(params.name ?? '', { signal });
}

export function detailHead(p: PokemonDetail, { publicUrl }: HeadArgs): HeadTags {
  const name = displayName(p.name);
  const title = pageTitle(name);
  const description = p.description ?? `${name}${p.genus ? `, the ${p.genus}` : ''}. Types: ${p.types.join(', ')}.`;
  return {
    title,
    meta: [
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'website' },
      // Canonical lowercase name, whatever casing was requested.
      { property: 'og:url', content: `${publicUrl}/pokemon/${p.name}` },
      // Absolute PNG on GitHub: several link-preview crawlers can't read WebP.
      { property: 'og:image', content: officialArtworkUrl(p.id) },
      { property: 'og:image:width', content: '475' },
      { property: 'og:image:height', content: '475' },
      { property: 'og:image:alt', content: `Official artwork of ${name}` },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  };
}

/** Minimal SSR page for the SSR core. The full design arrives in batch 9. */
export function DetailPage() {
  const p = useRouteData<PokemonDetail>();
  const name = displayName(p.name);
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p>{formatDexNumber(p.id)}</p>
      <h1 className="text-3xl font-bold">{name}</h1>
      {/* LCP element: not lazy, high priority. */}
      <img
        key={p.id}
        src={p.image.url}
        alt={`Official artwork of ${name}`}
        width={p.image.width}
        height={p.image.height}
        fetchPriority="high"
        decoding="async"
      />
      <p>
        {p.types.join(', ')} · {formatNumber(p.height)} m · {formatNumber(p.weight)} kg
      </p>
      {p.description && <p className="mt-2">{p.description}</p>}
      <ol className="mt-4 flex gap-4 underline">
        {p.evolution.map((e) => (
          <li key={e.id}>
            <Link to={`/pokemon/${e.name}`}>{displayName(e.name)}</Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
