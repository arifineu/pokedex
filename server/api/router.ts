import { Router } from 'express';
import type { PokemonService } from '../services/pokemon.js';
import { idOrNameParam, parse } from './validate.js';

// Cache-Control for success responses. Errors get `no-store` in the error handler.
export const CACHE = {
  detail: 'public, max-age=300, s-maxage=86400',
} as const;

export function createApiRouter({ pokemon }: { pokemon: PokemonService }) {
  const router = Router();

  router.get('/pokemon/:idOrName', async (req, res) => {
    const idOrName = parse(idOrNameParam, req.params.idOrName);
    const body = await pokemon.detail(idOrName);
    res.set('Cache-Control', CACHE.detail).json(body);
  });

  return router;
}
