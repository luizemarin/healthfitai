import createClient from 'openapi-fetch';

import { config } from '../config';
import { ApiError } from './api-error';
import { sessionStore } from '../session/session-store';

import type { Middleware } from 'openapi-fetch';

import type { Session } from '../session/session-store';
import type { paths } from './generated/schema';

/**
 * Client HTTP tipado pelo contrato OpenAPI da API (apps/api/openapi.json).
 * Rotas, parâmetros, corpos e respostas vêm do tipo `paths`, gerado por `npm run api:types`.
 *
 *   const feedbacks = await unwrap(api.GET('/feedbacks'));
 *
 * `publicApi` não envia token: use para login, refresh e rotas de convite.
 * `api` envia o token da sessão e renova a sessão automaticamente quando recebe 401.
 */
export const publicApi = createClient<paths>({ baseUrl: config.apiUrl });
export const api = createClient<paths>({ baseUrl: config.apiUrl });

/** Troca o refresh token por uma sessão nova. Definida pelo módulo de autenticação. */
export type RefreshSession = (refreshToken: string) => Promise<Session>;

let refreshSession: RefreshSession | null = null;
let refreshInFlight: Promise<Session | null> | null = null;

/**
 * Registra como renovar a sessão (auth/auth.ts, registrado no _layout). Fica fora deste arquivo
 * para o client não importar o auth, que importa o client (ciclo de import).
 */
export function setRefreshSession(handler: RefreshSession): void {
  refreshSession = handler;
}

/**
 * Sem conexão ou servidor fora não é "sessão recusada": o aluno continua logado e a tela mostra o
 * erro de conexão. Só a recusa do back (ex.: SESSAO_EXPIRADA, USUARIO_INATIVO) encerra a sessão.
 */
function falhaPassageira(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500);
}

/**
 * Renova a sessão uma única vez, mesmo com várias requisições recebendo 401 ao mesmo tempo.
 * Se o back recusar, encerra a sessão: o app volta para o login sozinho (guard no _layout).
 */
async function renewSession(): Promise<Session | null> {
  const current = sessionStore.get();
  if (!current || !refreshSession) {
    return null;
  }

  refreshInFlight ??= refreshSession(current.refreshToken)
    .then((session) => {
      sessionStore.set(session);
      return session;
    })
    .catch((error: unknown) => {
      if (!falhaPassageira(error)) {
        sessionStore.clear();
      }
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

function withToken(request: Request, accessToken: string): Request {
  request.headers.set('Authorization', `Bearer ${accessToken}`);
  return request;
}

/** Recria a resposta como `Response` global, o único tipo que o openapi-fetch aceita do middleware. */
async function toGlobalResponse(response: Response): Promise<Response> {
  // Para o TypeScript toda resposta já é `Response`; em runtime pode ser outra classe.
  if ((response as unknown) instanceof Response) {
    return response;
  }
  const body = response.status === 204 || response.status === 304 ? null : await response.text();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

// Cópia de cada requisição, para repetir depois do refresh (o corpo original já foi consumido).
const retryCopies = new WeakMap<Request, Request>();

const authMiddleware: Middleware = {
  onRequest({ request }) {
    const session = sessionStore.get();
    if (!session) {
      return request;
    }
    withToken(request, session.accessToken);
    retryCopies.set(request, request.clone());
    return request;
  },

  // Retornar undefined mantém a resposta original. O openapi-fetch só aceita de volta uma instância
  // do `Response` global, e no React Native a resposta do fetch nem sempre é (dá "onResponse: must
  // return new Response()"). Por isso só retornamos algo quando a resposta muda, e reconstruída.
  async onResponse({ request, response }) {
    const copy = retryCopies.get(request);
    if (response.status !== 401 || !copy) {
      return undefined;
    }

    const session = await renewSession();
    if (!session) {
      return undefined;
    }

    // Repete uma única vez com o token novo.
    const retried = await fetch(withToken(copy, session.accessToken));
    if (retried.status === 401) {
      sessionStore.clear();
    }
    return toGlobalResponse(retried);
  },
};

api.use(authMiddleware);

/**
 * Devolve o `data` da resposta ou lança ApiError, para as telas lidarem com um único formato.
 * Ex.: const feedbacks = await unwrap(api.GET('/feedbacks'));
 */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: Awaited<typeof call>;
  try {
    result = await call;
  } catch (error) {
    if (__DEV__) {
      console.warn(`[api] Sem conexão com ${config.apiUrl}.`, error);
    }
    throw ApiError.network();
  }

  const { data, error, response } = result;
  if (!response.ok) {
    throw ApiError.fromResponse(response.status, error);
  }
  return data as T;
}
