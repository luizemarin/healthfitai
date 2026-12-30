import { publicApi, unwrap } from '../../api/client';

import type { components } from '../../api/generated/schema';
import type { Session } from '../../session/session-store';

/**
 * Chamadas à API de autenticação (BE-AUT-01 e BE-AUT-03) usadas no painel (FE-AUT-01).
 * Usam `publicApi` (sem token): quem chama ainda não tem sessão ou está renovando a dela.
 * Qualquer falha chega como ApiError (ver api/client.ts).
 */
type Schemas = components['schemas'];
export type SessaoAberta = Schemas['Sessao'];
export type Login = Schemas['Login'];

/** O painel guarda só os tokens; o resto da resposta (usuário, validades) não é persistido. */
function apenasTokens({ accessToken, refreshToken }: SessaoAberta): Session {
  return { accessToken, refreshToken };
}

export const authApi = {
  /** Entra com e-mail e senha. 401 CREDENCIAIS_INVALIDAS · 403 USUARIO_INATIVO (mensagem do back). */
  entrar: async (body: Login): Promise<SessaoAberta> =>
    unwrap(publicApi.POST('/auth/login', { body })),

  /** Troca o refresh token por uma sessão nova. Registrada no client em main.tsx. */
  renovar: async (refreshToken: string): Promise<Session> =>
    apenasTokens(await unwrap(publicApi.POST('/auth/refresh', { body: { refreshToken } }))),

  /** Encerra a sessão no back. Sempre 204, mesmo se ela já tiver acabado. */
  sair: async (refreshToken: string): Promise<void> =>
    unwrap(publicApi.POST('/auth/logout', { body: { refreshToken } })).then(() => undefined),

  apenasTokens,
};
