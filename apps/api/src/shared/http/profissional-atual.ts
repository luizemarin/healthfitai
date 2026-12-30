import { z } from 'zod';

import { AppError } from '../errors/app-error';

import type { Request, RequestHandler } from 'express';

import type { AlunosRepository } from '../../modules/alunos/alunos.repository';
import type { AuthRepository } from '../../modules/auth/auth.repository';
import type { AccessTokens } from '../../modules/auth/auth.tokens';

/**
 * Identifica o profissional dono da requisição, nesta ordem:
 *   1. Token de acesso (Authorization: Bearer ...): o id vem do login. Se for o
 *      token de um aluno, vale o profissional dele. O header é ignorado.
 *   2. Sem token, header X-Profissional-Id (Swagger, Postman e app sem login).
 * Nos dois casos o profissional precisa existir no banco.
 *
 * PROVISÓRIO até a autorização (BE-AUT-05): o header ainda é aceito e nada impede
 * um aluno de chamar rotas do profissional. Não usar em produção assim.
 */
export const PROFISSIONAL_HEADER = 'x-profissional-id';

const profissionalIdSchema = z.uuid();

/** Header documentado no contrato OpenAPI das rotas que dependem do profissional. */
export const profissionalHeaderSchema = z.object({
  [PROFISSIONAL_HEADER]: profissionalIdSchema.meta({
    description:
      'Id do profissional ("profissionalId" na resposta do cadastro e do login). ' +
      'Com token de acesso, vale o do token.',
  }),
});

export interface DependenciasIdentificacao {
  accessTokens: Pick<AccessTokens, 'verificar'>;
  auth: Pick<AuthRepository, 'profissionalExiste'>;
  alunos: Pick<AlunosRepository, 'findByIdSemProfissional'>;
}

/** Usuário do token: o profissional ou um aluno dele. */
export interface UsuarioLogado {
  profissionalId: string;
  /** null = é o profissional. */
  alunoId: string | null;
}

/** Profissional de cada requisição, definido pelo middleware abaixo. */
const identificados = new WeakMap<Request, string>();

/** Só as requisições com token de acesso: nelas sabemos quem é a pessoa. */
const logados = new WeakMap<Request, UsuarioLogado>();

function tokenDaRequisicao(request: Request): string | null {
  return /^Bearer (.+)$/i.exec(request.get('authorization') ?? '')?.[1]?.trim() ?? null;
}

async function usuarioDoToken(
  token: string,
  { accessTokens, alunos }: DependenciasIdentificacao,
): Promise<UsuarioLogado> {
  const dados = await accessTokens.verificar(token);
  // 401 com token vencido: o painel e o app renovam a sessão e repetem sozinhos.
  if (!dados) {
    throw AppError.unauthorized('Sessão inválida ou vencida. Faça login novamente.');
  }
  const aluno = dados.alunoId ? await alunos.findByIdSemProfissional(dados.alunoId) : null;
  const profissionalId = dados.profissionalId ?? aluno?.profissionalId;
  if (!profissionalId) {
    throw AppError.unauthorized('Usuário não encontrado. Faça login novamente.');
  }
  return { profissionalId, alunoId: dados.alunoId };
}

function profissionalDoHeader(valor: string): string {
  const result = profissionalIdSchema.safeParse(valor);
  if (!result.success) {
    throw AppError.unauthorized(
      'Profissional não identificado. O header X-Profissional-Id deve ser um UUID válido.',
    );
  }
  return result.data;
}

/** Middleware: roda antes das rotas dos módulos (routes.ts). */
export function identificarProfissional(dependencias: DependenciasIdentificacao): RequestHandler {
  return async (request, _response, next) => {
    const token = tokenDaRequisicao(request);
    const header = request.get(PROFISSIONAL_HEADER)?.trim();

    // Sem nenhum dos dois, quem responde é a rota (getProfissionalId) ou o 404.
    if (token ?? header) {
      const usuario = token ? await usuarioDoToken(token, dependencias) : null;
      const profissionalId = usuario?.profissionalId ?? profissionalDoHeader(header ?? '');

      if (!(await dependencias.auth.profissionalExiste(profissionalId))) {
        throw AppError.unauthorized(
          'Profissional não encontrado. Confira o id ou faça login novamente.',
        );
      }
      identificados.set(request, profissionalId);
      if (usuario) {
        logados.set(request, usuario);
      }
    }
    next();
  };
}

export function getProfissionalId(request: Request): string {
  const profissionalId = identificados.get(request);

  if (!profissionalId) {
    throw AppError.unauthorized(
      'Profissional não identificado. Faça login ou envie o header X-Profissional-Id com o id do profissional.',
    );
  }
  return profissionalId;
}

/**
 * Quem está logado. Use nas rotas em que importa saber QUEM é a pessoa (ex.: aceitar um
 * termo): o header X-Profissional-Id não serve, porque qualquer um pode enviá-lo.
 */
export function getUsuarioLogado(request: Request): UsuarioLogado {
  const usuario = logados.get(request);

  if (!usuario) {
    throw AppError.unauthorized('Faça login para continuar.');
  }
  return usuario;
}
