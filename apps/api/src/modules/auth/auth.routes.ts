import { Router } from 'express';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccessTokens } from './auth.tokens';

import type { AuthRepository } from './auth.repository';
import type { AlunosRepository } from '../alunos/alunos.repository';
import type { ConvitesRepository } from '../convites/convites.repository';

export interface AuthRoutesConfig {
  jwtSecret: string;
  accessTokenValidadeMinutos: number;
  refreshTokenValidadeDias: number;
}

/**
 * Autenticação (rotas públicas: quem chama ainda não tem token).
 *   BE-AUT-01 · Cadastro e login
 *     POST /auth/cadastro              → cria a conta do profissional e já entra
 *     POST /auth/login                 → entra (profissional ou aluno)
 *   BE-AUT-02 · Ativação do aluno pelo link de convite
 *     GET  /auth/convites/:token       → confere o link antes de pedir a senha
 *     POST /auth/convites/ativar       → define a senha e já entra
 *   BE-AUT-03 · Sessão
 *     POST /auth/refresh               → renova a sessão (rotação do refresh token)
 *     POST /auth/logout                → encerra esta sessão
 *     POST /auth/logout-todos          → encerra todas as sessões do usuário
 */
export function createAuthRouter(
  repository: AuthRepository,
  alunos: AlunosRepository,
  convites: ConvitesRepository,
  config: AuthRoutesConfig,
): Router {
  const accessTokens = new AccessTokens(config.jwtSecret, config.accessTokenValidadeMinutos);
  const service = new AuthService(repository, alunos, convites, accessTokens, {
    refreshTokenValidadeDias: config.refreshTokenValidadeDias,
  });
  const controller = new AuthController(service);
  const router = Router();

  router.post('/auth/cadastro', controller.cadastrar);
  router.post('/auth/login', controller.login);
  router.get('/auth/convites/:token', controller.validarConvite);
  router.post('/auth/convites/ativar', controller.ativarConvite);
  router.post('/auth/refresh', controller.renovar);
  router.post('/auth/logout', controller.logout);
  router.post('/auth/logout-todos', controller.logoutTodos);

  return router;
}
