import { z } from 'zod';

/** Schemas Zod do módulo: validam a entrada e geram o contrato OpenAPI (fonte única). */

const alunoId = z.uuid({ error: 'O id do aluno deve ser um UUID válido.' });

export const alunoParamsSchema = z.object({ alunoId });

export const dispositivoParamsSchema = z.object({
  alunoId,
  dispositivoId: z.uuid({ error: 'O id do aparelho deve ser um UUID válido.' }),
});

/** Mensagens claras para corpo ausente (ou que não é objeto) e campos não permitidos. */
function erroCorpo(issue: z.core.$ZodRawIssue): string | undefined {
  if (issue.code === 'invalid_type') {
    return 'Envie os dados como objeto JSON no corpo da requisição.';
  }
  if (issue.code === 'unrecognized_keys') {
    return `Campo não permitido: ${issue.keys.join(', ')}.`;
  }
  return undefined;
}

export const registrarDispositivoBodySchema = z
  .strictObject(
    {
      token: z
        .string({ error: 'O token do aparelho é obrigatório.' })
        .trim()
        .max(200, 'O token do aparelho deve ter no máximo 200 caracteres.')
        .regex(
          /^Expo(nent)?PushToken\[[^\s[\]]+\]$/,
          'Token do aparelho inválido. Use o valor de getExpoPushTokenAsync().',
        )
        .meta({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' }),
    },
    { error: erroCorpo },
  )
  .meta({ id: 'RegistrarDispositivoPush' });

export const dispositivoResponseSchema = z
  .object({
    id: z.uuid().meta({ description: 'Guarde no app: é usado para remover o aparelho ao sair.' }),
    criadoEm: z.iso.datetime(),
  })
  .meta({ id: 'DispositivoPush' });

export type DispositivoResponse = z.output<typeof dispositivoResponseSchema>;
