import {
  ativarConviteBodySchema,
  cadastroProfissionalBodySchema,
  conviteAtivacaoResponseSchema,
  conviteTokenParamsSchema,
  loginBodySchema,
  refreshTokenBodySchema,
  sessaoResponseSchema,
} from './auth.schemas';
import { errorResponses } from '../../shared/errors/error.schema';

import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

const TAGS = ['Autenticação'];

function json<T>(schema: T): { 'application/json': { schema: T } } {
  return { 'application/json': { schema } };
}

const sessaoCriada = { description: 'Sessão aberta.', content: json(sessaoResponseSchema) };

const comRefreshToken = {
  body: { required: true, content: json(refreshTokenBodySchema) },
};

/** Contrato das rotas de autenticação (BE-AUT-01, BE-AUT-02 e BE-AUT-03). */
export function registerAuthOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'post',
    path: '/auth/cadastro',
    tags: TAGS,
    summary: 'Cadastrar profissional',
    description:
      'Cria a conta do profissional e já abre a sessão. ' +
      '409 se o e-mail já estiver cadastrado (EMAIL_EM_USO).',
    request: { body: { required: true, content: json(cadastroProfissionalBodySchema) } },
    responses: { 201: sessaoCriada, ...errorResponses(400, 409) },
  });

  registry.registerPath({
    method: 'post',
    path: '/auth/login',
    tags: TAGS,
    summary: 'Entrar',
    description:
      'Login com e-mail e senha, para profissional e aluno (o papel vem em usuario.papel). ' +
      '401 CREDENCIAIS_INVALIDAS se e-mail ou senha estiverem errados; ' +
      '403 USUARIO_INATIVO se o acesso estiver desativado.',
    request: { body: { required: true, content: json(loginBodySchema) } },
    responses: { 201: sessaoCriada, ...errorResponses(400, 401, 403) },
  });

  registry.registerPath({
    method: 'get',
    path: '/auth/convites/{token}',
    tags: TAGS,
    summary: 'Conferir link de convite',
    description:
      'Confere o link antes de o app pedir a senha. ' +
      '404 CONVITE_INVALIDO; 409 CONVITE_EXPIRADO, CONVITE_REVOGADO, CONVITE_JA_USADO, ' +
      'ACESSO_JA_ATIVADO, ALUNO_INATIVO ou ALUNO_SEM_EMAIL.',
    request: { params: conviteTokenParamsSchema },
    responses: {
      200: { description: 'Convite válido.', content: json(conviteAtivacaoResponseSchema) },
      ...errorResponses(400, 404, 409),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/auth/convites/ativar',
    tags: TAGS,
    summary: 'Ativar acesso do aluno',
    description:
      'O aluno define a senha pelo link de convite e já entra. O convite passa a "usado" e o ' +
      'e-mail do cadastro vira o login. Mesmos erros de "Conferir link de convite", e ainda ' +
      '409 EMAIL_EM_USO se o e-mail já tiver acesso.',
    request: { body: { required: true, content: json(ativarConviteBodySchema) } },
    responses: { 201: sessaoCriada, ...errorResponses(400, 404, 409) },
  });

  registry.registerPath({
    method: 'post',
    path: '/auth/refresh',
    tags: TAGS,
    summary: 'Renovar sessão',
    description:
      'Troca o refresh token por um par novo; o refresh token enviado deixa de valer. ' +
      '401 SESSAO_INVALIDA ou SESSAO_EXPIRADA: volte para o login. Reutilizar um refresh ' +
      'token já trocado encerra todas as sessões do usuário (proteção contra token copiado). ' +
      '403 USUARIO_INATIVO se o acesso tiver sido desativado.',
    request: comRefreshToken,
    responses: { 201: sessaoCriada, ...errorResponses(400, 401, 403) },
  });

  registry.registerPath({
    method: 'post',
    path: '/auth/logout',
    tags: TAGS,
    summary: 'Sair',
    description:
      'Encerra a sessão do refresh token. Sempre 204 (mesmo se a sessão já tiver acabado). ' +
      'O access token atual continua válido até vencer (poucos minutos): apague-o no cliente.',
    request: comRefreshToken,
    responses: { 204: { description: 'Sessão encerrada.' }, ...errorResponses(400) },
  });

  registry.registerPath({
    method: 'post',
    path: '/auth/logout-todos',
    tags: TAGS,
    summary: 'Sair de todos os dispositivos',
    description:
      'Encerra todas as sessões do usuário dono do refresh token. ' +
      '401 SESSAO_INVALIDA ou SESSAO_EXPIRADA se o refresh token não estiver ativo.',
    request: comRefreshToken,
    responses: { 204: { description: 'Sessões encerradas.' }, ...errorResponses(400, 401) },
  });
}
