import { clsx } from 'clsx';
import { officialArtworkUrl } from '../../shared/images';
import type { PokemonDetail } from '../api/types';
import { Artwork } from '../components/Artwork';
import { BackToHome } from '../components/BackToHome';
import { EvolutionChain } from '../components/EvolutionChain';
import { PokemonPager } from '../components/PokemonPager';
import { SpriteToggle } from '../components/SpriteToggle';
import { TeamButton } from '../components/TeamButton';
import { TypeBadges } from '../components/TypeBadges';
import { VarietyList } from '../components/VarietyList';
import { useRouteData } from '../data/route-data';
import { displayName, formatDexNumber, formatNumber, generationLabel, statLabel } from '../lib/format';
import { typeStyle } from '../lib/types';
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

const MAX_STAT = 255;

export function DetailPage() {
  const p = useRouteData<PokemonDetail>();
  const name = displayName(p.name);
  const total = p.stats.reduce((sum, s) => sum + s.value, 0);

  return (
    <article>
      <div className="mb-6 flex items-center justify-between gap-3">
        <BackToHome />
        <PokemonPager neighbors={p.neighbors} />
      </div>

      <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-4">
          {/* Hero: official artwork, the LCP element (high priority, never lazy). */}
          <div
            className={clsx(
              'relative rounded-(--radius-card) bg-linear-to-b to-surface p-6 shadow-soft',
              typeStyle(p.types[0]).card,
            )}
          >
            {/* key: a new Pokémon = a new image, with its own loading state. */}
            <Artwork
              key={p.id}
              src={p.image.url}
              alt={`Official artwork of ${name}`}
              width={p.image.width}
              height={p.image.height}
              fetchPriority="high"
              decoding="async"
              className="mx-auto aspect-square w-full max-w-[475px] object-contain drop-shadow-md"
              watermarkClassName="inset-[12%]"
            />
          </div>
          <SpriteToggle name={name} sprites={p.sprites} />
        </div>

        <div className="flex flex-col gap-6">
          <header className="flex flex-col gap-2">
            <p className="font-display text-lg font-medium text-ink-muted tabular-nums">{formatDexNumber(p.id)}</p>
            <h1 className="text-4xl sm:text-5xl">{name}</h1>
            {p.genus && <p className="text-ink-muted">{p.genus}</p>}
            <TypeBadges types={p.types} />
          </header>

          {p.description && <p className="max-w-prose text-lg leading-relaxed">{p.description}</p>}

          <TeamButton id={p.id} name={name} />

          <dl className="grid grid-cols-3 gap-3">
            {[
              ['Height', `${formatNumber(p.height)} m`],
              ['Weight', `${formatNumber(p.weight)} kg`],
              ['Generation', generationLabel(p.generation)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-surface px-4 py-3 shadow-soft">
                <dt className="text-sm text-ink-muted">{label}</dt>
                <dd className="font-display text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="abilities-heading">
            <h2 id="abilities-heading" className="mb-3 text-xl">
              Abilities
            </h2>
            <ul className="flex flex-wrap gap-2">
              {p.abilities.map((a) => (
                <li key={a.name} className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-1.5 shadow-soft">
                  {displayName(a.name)}
                  {a.hidden && <span className="badge bg-mist">Hidden</span>}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="stats-heading">
            <h2 id="stats-heading" className="mb-3 text-xl">
              Base stats
            </h2>
            <table className="w-full border-separate border-spacing-y-2">
              <tbody>
                {p.stats.map((s) => (
                  <tr key={s.name}>
                    <th scope="row" className="w-20 pr-3 text-left text-sm font-medium text-ink-muted">
                      {statLabel(s.name)}
                    </th>
                    <td className="w-10 pr-3 text-right font-display font-semibold tabular-nums">{s.value}</td>
                    <td>
                      <div className="h-2.5 overflow-hidden rounded-full bg-mist">
                        {/* Static bar: width via scaleX (transform only, no layout). */}
                        <div
                          className={clsx('h-full origin-left rounded-full', typeStyle(p.types[0]).badge)}
                          style={{ transform: `scaleX(${Math.min(s.value, MAX_STAT) / MAX_STAT})` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="pr-3 text-left text-sm font-medium text-ink-muted">
                    Total
                  </th>
                  <td className="pr-3 text-right font-display font-semibold tabular-nums">{total}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </section>
        </div>
      </div>

      <section aria-labelledby="style-heading" className="mt-12">
        <h2 id="style-heading" className="mb-4 text-xl">
          Style
        </h2>
        <VarietyList varieties={p.varieties} currentId={p.id} />
      </section>

      <section aria-labelledby="evolution-heading" className="mt-12">
        <h2 id="evolution-heading" className="mb-4 text-xl">
          Evolution chain
        </h2>
        <EvolutionChain chain={p.evolution} currentId={p.id} />
      </section>
    </article>
  );
}
