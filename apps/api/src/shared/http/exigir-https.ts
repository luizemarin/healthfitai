import { AppError } from '../errors/app-error';

import type { RequestHandler } from 'express';

/**
 * BE-NFR-01 · Criptografia em trânsito: em produção, recusa quem chega por http.
 * O https termina no proxy da hospedagem, que avisa a API pelo header X-Forwarded-Proto
 * (por isso PROXIES_CONFIAVEIS precisa estar certo).
 */
export const exigirHttps: RequestHandler = (request, _response, next) => {
  if (!request.secure) {
    throw new AppError(
      403,
      'HTTPS_OBRIGATORIO',
      'Conexão não segura. Acesse por um endereço que comece com https://.',
    );
  }
  next();
};
