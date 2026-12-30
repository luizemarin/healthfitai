import { publicApi, unwrap } from '../api/client';
import { aparelhoLocal } from '../notificacoes/aparelho-local';
import { removerAparelho } from '../notificacoes/remover-aparelho';
import { sessionStore } from '../session/session-store';

import type { components } from '../api/generated/schema';
import type { Session } from '../session/session-store';

/**
 * Ativação pelo convite (MB-AUT-01), login, logout e renovação da sessão do aluno (MB-AUT-02), nas
 * rotas da API:
 *   GET  /auth/convites/:token  (BE-AUT-02) → confere o link de convite
 *   POST /auth/convites/ativar  (BE-AUT-02) → cria a senha e abre a sessão
 *   POST /auth/login    (BE-AUT-01) → abre a sessão
 *   POST /auth/refresh  (BE-AUT-03) → troca o refresh token por um par novo
 *   POST /auth/logout   (BE-AUT-03) → revoga o refresh token
 *
 * Usam `publicApi` (sem token): quem chama ainda não tem sessão ou está renovando a dela.
 * Qualquer falha chega como ApiError (ver api/client.ts).
 */
type SessaoAberta = components['schemas']['Sessao'];
export type ConviteAtivacao = components['schemas']['ConviteAtivacao'];

/** O app guarda só os tokens; o resto da resposta (usuário, validades) não é persistido. */
function apenasTokens({ accessToken, refreshToken }: SessaoAberta): Session {
  return { accessToken, refreshToken };
}

/** Encerra a sessão no back. Sempre 204, mesmo se ela já tiver acabado. */
async function revogar(refreshToken: string): Promise<void> {
  await unwrap(publicApi.POST('/auth/logout', { body: { refreshToken } }));
}

/** O app é do aluno: quem entrar com conta de profissional recebe este erro (ver login.tsx). */
export class ContaDeProfissionalError extends Error {
  constructor() {
    super('Conta de profissional no app do aluno.');
    this.name = 'ContaDeProfissionalError';
  }
}

/**
 * Entra com e-mail e senha e guarda a sessão no armazenamento seguro.
 * Erro → ApiError (401 CREDENCIAIS_INVALIDAS, 403 USUARIO_INATIVO, 400 com details por campo,
 * 0 sem conexão) ou ContaDeProfissionalError.
 */
export async function signIn(email: string, senha: string): Promise<void> {
  const sessao = await unwrap(publicApi.POST('/auth/login', { body: { email, senha } }));

  // Mesmo cuidado do painel web, ao contrário: o profissional usa o painel, não o app.
  // A sessão recém-aberta é encerrada no back e nada fica guardado no aparelho.
  if (sessao.usuario.papel !== 'aluno') {
    revogar(sessao.refreshToken).catch(() => {});
    throw new ContaDeProfissionalError();
  }

  sessionStore.set(apenasTokens(sessao));
}

/** Confere o link de convite antes de pedir a senha. Recusado → ApiError 404/409 (ver o back). */
export async function validarConvite(token: string): Promise<ConviteAtivacao> {
  return unwrap(publicApi.GET('/auth/convites/{token}', { params: { path: { token } } }));
}

/** Cria a senha pelo link de convite e já entra: guarda a sessão no armazenamento seguro. */
export async function ativarConvite(token: string, senha: string): Promise<void> {
  const sessao = await unwrap(publicApi.POST('/auth/convites/ativar', { body: { token, senha } }));
  sessionStore.set(apenasTokens(sessao));
}

/** Troca o refresh token por uma sessão nova. Registrada no client pelo _layout. */
export async function refreshSession(refreshToken: string): Promise<Session> {
  return apenasTokens(await unwrap(publicApi.POST('/auth/refresh', { body: { refreshToken } })));
}

/**
 * Sai do app. Apaga os tokens do aparelho na hora (funciona sem internet) e avisa a API para
 * revogar o refresh token; se o aviso falhar, a sessão vence sozinha no servidor.
 * Se o aparelho recebe push (MB-NOT-01), antes disso ele é removido na API.
 */
export async function signOut(): Promise<void> {
  const session = sessionStore.get();
  sessionStore.clear('logout');

  if (!session) {
    return;
  }
  let atual = session;
  if (aparelhoLocal.ler()) {
    // O token de acesso pode ter vencido e, sem sessão, o client não renova sozinho.
    atual = await refreshSession(session.refreshToken).catch(() => session);
    await removerAparelho(atual.accessToken).catch((error: unknown) => {
      console.warn('[notificações] Falha ao remover o aparelho.', error);
    });
  }
  await revogar(atual.refreshToken).catch(() => {});
}
