import { Router } from 'express';
import type { PokemonService } from '../services/pokemon.js';
import { batchQuery, idOrNameParam, listQuery, parse, searchQuery } from './validate.js';

// Cache-Control for success responses. Errors get `no-store` in the error handler.
export const CACHE = {
  list: 'public, max-age=60, s-maxage=3600',
  detail: 'public, max-age=300, s-maxage=86400',
  batch: 'public, max-age=300, s-maxage=86400',
  search: 'public, max-age=60, s-maxage=3600',
} as const;

export function createApiRouter({ pokemon }: { pokemon: PokemonService }) {
  const router = Router();

  router.get('/pokemon', async (req, res) => {
    const query = parse(listQuery, req.query);
    const body = await pokemon.list(query);
    res.set('Cache-Control', CACHE.list).json(body);
  });

  // Must be registered before /pokemon/:idOrName, or "batch" is treated as a name.
  router.get('/pokemon/batch', async (req, res) => {
    const { ids } = parse(batchQuery, req.query);
    const body = await pokemon.batch(ids);
    res.set('Cache-Control', CACHE.batch).json(body);
  });

  router.get('/pokemon/:idOrName', async (req, res) => {
    const idOrName = parse(idOrNameParam, req.params.idOrName);
    const body = await pokemon.detail(idOrName);
    res.set('Cache-Control', CACHE.detail).json(body);
  });

  router.get('/search', async (req, res) => {
    const { q, limit } = parse(searchQuery, req.query);
    const body = await pokemon.search(q, limit);
    res.set('Cache-Control', CACHE.search).json(body);
  });

  return router;
}
