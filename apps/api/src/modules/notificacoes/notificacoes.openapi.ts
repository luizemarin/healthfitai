import {
  alunoParamsSchema,
  dispositivoParamsSchema,
  dispositivoResponseSchema,
  registrarDispositivoBodySchema,
} from './notificacoes.schemas';
import { errorResponses } from '../../shared/errors/error.schema';
import { profissionalHeaderSchema } from '../../shared/http/profissional-atual';

import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

const TAGS = ['Notificações'];

function json<T>(schema: T): { 'application/json': { schema: T } } {
  return { 'application/json': { schema } };
}

/** Contrato das rotas de notificação (BE-NOT-02). */
export function registerNotificacoesOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'post',
    path: '/alunos/{alunoId}/dispositivos-push',
    tags: TAGS,
    summary: 'Registrar aparelho para push',
    description:
      'Guarda o token da Expo do celular do aluno. Pode ser chamada sempre que o app abrir: o ' +
      'mesmo token não duplica e passa a ser do último aluno que entrou no aparelho. ' +
      '409 ALUNO_INATIVO ou ALUNO_SEM_ACESSO (o aluno ainda não ativou a conta pelo convite).',
    request: {
      headers: profissionalHeaderSchema,
      params: alunoParamsSchema,
      body: { required: true, content: json(registrarDispositivoBodySchema) },
    },
    responses: {
      201: { description: 'Aparelho registrado.', content: json(dispositivoResponseSchema) },
      ...errorResponses(400, 401, 404, 409),
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/alunos/{alunoId}/dispositivos-push/{dispositivoId}',
    tags: TAGS,
    summary: 'Remover aparelho do push',
    description: 'O aparelho deixa de receber notificações. Chame ao sair do app.',
    request: { headers: profissionalHeaderSchema, params: dispositivoParamsSchema },
    responses: {
      204: { description: 'Aparelho removido.' },
      ...errorResponses(400, 401, 404),
    },
  });
}
