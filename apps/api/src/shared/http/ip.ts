import { isIP } from 'node:net';

import type { Request } from 'express';

/**
 * IP de quem fez a requisição, no formato da coluna INET. Atrás de um proxy, só é o do
 * usuário se PROXIES_CONFIAVEIS estiver certo (app.ts).
 */
export function getIp(request: Request): string {
  // IPv6 local pode vir com a placa de rede no fim ("fe80::1%en0"), que o banco não aceita.
  const ip = request.ip?.split('%')[0] ?? '';
  if (isIP(ip) === 0) {
    throw new Error('Não foi possível identificar o IP da requisição.');
  }
  return ip;
}
