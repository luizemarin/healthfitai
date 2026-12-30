import {
  ativarConviteBodySchema,
  cadastroProfissionalBodySchema,
  conviteTokenParamsSchema,
  loginBodySchema,
  refreshTokenBodySchema,
} from './auth.schemas';
import { validateRequest } from '../../shared/http/validate-request';

import type { RequestHandler, Response } from 'express';

import type { ConviteAtivacaoResponse, SessaoResponse } from './auth.schemas';
import type { AuthService, SessaoAberta } from './auth.service';

function toSessaoResponse(sessao: SessaoAberta): SessaoResponse {
  const { usuario } = sessao;
  return {
    tokenType: 'Bearer',
    accessToken: sessao.accessToken,
    accessTokenExpiraEm: sessao.accessTokenExpiraEm.toISOString(),
    refreshToken: sessao.refreshToken,
    refreshTokenExpiraEm: sessao.refreshTokenExpiraEm.toISOString(),
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      papel: usuario.papel,
      profissionalId: usuario.profissionalId,
      alunoId: usuario.alunoId,
    },
  };
}

/** 201 com os tokens. no-store: tokens são segredos e não podem ficar em cache. */
function responderSessao(response: Response, sessao: SessaoAberta): void {
  response.status(201).set('Cache-Control', 'no-store').json(toSessaoResponse(sessao));
}

/** HTTP de autenticação (BE-AUT-01/02/03). Erros seguem para o errorHandler. */
export class AuthController {
  private readonly service: AuthService;

  constructor(service: AuthService) {
    this.service = service;
  }

  cadastrar: RequestHandler = async (request, response) => {
    const { body } = validateRequest(request, { body: cadastroProfissionalBodySchema });

    responderSessao(response, await this.service.cadastrarProfissional(body));
  };

  login: RequestHandler = async (request, response) => {
    const { body } = validateRequest(request, { body: loginBodySchema });

    responderSessao(response, await this.service.login(body));
  };

  validarConvite: RequestHandler = async (request, response) => {
    const { params } = validateRequest(request, { params: conviteTokenParamsSchema });

    const { aluno, convite, email } = await this.service.validarConvite(params.token);

    const body: ConviteAtivacaoResponse = {
      nome: aluno.nome,
      email,
      expiraEm: convite.expiraEm.toISOString(),
    };
    response.set('Cache-Control', 'no-store').json(body);
  };

  ativarConvite: RequestHandler = async (request, response) => {
    const { body } = validateRequest(request, { body: ativarConviteBodySchema });

    responderSessao(response, await this.service.ativarConvite(body));
  };

  renovar: RequestHandler = async (request, response) => {
    const { body } = validateRequest(request, { body: refreshTokenBodySchema });

    responderSessao(response, await this.service.renovar(body.refreshToken));
  };

  logout: RequestHandler = async (request, response) => {
    const { body } = validateRequest(request, { body: refreshTokenBodySchema });

    await this.service.logout(body.refreshToken);

    response.status(204).end();
  };

  logoutTodos: RequestHandler = async (request, response) => {
    const { body } = validateRequest(request, { body: refreshTokenBodySchema });

    await this.service.logoutTodos(body.refreshToken);

    response.status(204).end();
  };
}
