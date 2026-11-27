import sharp from 'sharp';
import { officialArtworkUrl, type ImageWidth } from '../../shared/images.js';
import { ApiError } from '../api/errors.js';
import { createCache, HOUR } from './cache.js';
import type { Upstream } from './upstream.js';

const MB = 1024 * 1024;

export type ImageService = ReturnType<typeof createImageService>;

/**
 * Official artwork (PNG on GitHub) → square WebP at 96/200/475 px.
 *  - Output: LRU bounded by bytes (~50 MB), no TTL: artwork never changes.
 *  - Source PNG: downloaded once per id and shared by all three widths.
 * Both caches store promises, so concurrent requests share in-flight work.
 */
export function createImageService(upstream: Upstream, artworkUrl: (id: number) => string = officialArtworkUrl) {
  const output = createCache<Buffer>({ max: 10_000, maxSize: 50 * MB, sizeOf: (b) => b.byteLength });
  const source = createCache<Buffer>({ max: 500, ttl: HOUR, maxSize: 30 * MB, sizeOf: (b) => b.byteLength });

  async function loadSource(id: number): Promise<Buffer> {
    try {
      return await upstream.fetchBuffer(artworkUrl(id)); // same 5 s timeout + error mapping
    } catch (err) {
      if (err instanceof ApiError && err.code === 'POKEMON_NOT_FOUND') {
        throw new ApiError(404, 'POKEMON_NOT_FOUND', `No artwork for Pokémon #${id}`);
      }
      throw err;
    }
  }

  return {
    get(id: number, width: ImageWidth): Promise<Buffer> {
      return output.getOrLoad(`${id}:${width}`, async () => {
        const png = await source.getOrLoad(String(id), () => loadSource(id));
        try {
          return await sharp(png)
            .resize(width, width, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .webp({ quality: 80, alphaQuality: 90 })
            .toBuffer();
        } catch {
          // Upstream sent something that isn't a decodable image.
          throw new ApiError(502, 'UPSTREAM_ERROR', `Artwork for Pokémon #${id} could not be processed`);
        }
      });
    },
  };
}
