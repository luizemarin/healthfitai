import { z } from 'zod';

import { PAPEIS } from './auth.repository';

/**
 * Schemas Zod do módulo: validam a entrada no controller e geram o contrato OpenAPI
 * (fonte única). Senhas e tokens nunca aparecem nas respostas, exceto os tokens da
 * própria sessão criada.
 */

// ─── Campos ─────────────────────────────────────────────────────────────────

const nome = z
  .string({ error: 'O nome é obrigatório.' })
  .trim()
  .min(2, 'O nome deve ter pelo menos 2 caracteres.')
  .max(120, 'O nome deve ter no máximo 120 caracteres.')
  .meta({ example: 'Carla Mendes' });

/** Salvo e comparado sempre em minúsculas e sem espaços nas pontas. */
const email = z
  .string({ error: 'O e-mail é obrigatório.' })
  .trim()
  .toLowerCase()
  .max(254, 'O e-mail deve ter no máximo 254 caracteres.')
  .pipe(z.email({ error: 'E-mail inválido.' }))
  .meta({ example: 'carla@email.com' });

/** Regra para senha nova (cadastro e ativação). No login só se exige que venha preenchida. */
const senhaNova = z
  .string({ error: 'A senha é obrigatória.' })
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(128, 'A senha deve ter no máximo 128 caracteres.')
  .regex(/[A-Za-z]/, 'A senha deve ter pelo menos uma letra.')
  .regex(/\d/, 'A senha deve ter pelo menos um número.')
  .meta({ description: 'De 8 a 128 caracteres, com pelo menos uma letra e um número.' });

const registroProfissional = z
  .string({ error: 'O registro profissional deve ser um texto.' })
  .trim()
  .min(1, 'O registro profissional não pode ser vazio. Para não informar, omita o campo.')
  .max(30, 'O registro profissional deve ter no máximo 30 caracteres.')
  .meta({ example: '123456-G/SP' });

const refreshToken = z
  .string({ error: 'O refreshToken é obrigatório.' })
  .trim()
  .min(1, 'O refreshToken é obrigatório.')
  .max(512, 'refreshToken inválido.');

// ─── Entrada ────────────────────────────────────────────────────────────────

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

export const cadastroProfissionalBodySchema = z
  .strictObject(
    { nome, email, senha: senhaNova, registroProfissional: registroProfissional.optional() },
    { error: erroCorpo },
  )
  .meta({ id: 'CadastroProfissional' });

export const loginBodySchema = z
  .strictObject(
    {
      email,
      senha: z.string({ error: 'A senha é obrigatória.' }).min(1, 'A senha é obrigatória.'),
    },
    { error: erroCorpo },
  )
  .meta({ id: 'Login' });

export const refreshTokenBodySchema = z
  .strictObject({ refreshToken }, { error: erroCorpo })
  .meta({ id: 'RefreshToken' });

/** O token é o valor de ?token= do link de convite. */
export const conviteTokenParamsSchema = z.object({
  token: z.string().trim().min(1, 'Envie o token do convite.').max(512, 'Token inválido.'),
});

export const ativarConviteBodySchema = z
  .strictObject(
    {
      token: z
        .string({ error: 'O token do convite é obrigatório.' })
        .trim()
        .min(1, 'O token do convite é obrigatório.')
        .max(512, 'Token inválido.')
        .meta({ description: 'Valor de ?token= do link de convite.' }),
      senha: senhaNova,
    },
    { error: erroCorpo },
  )
  .meta({ id: 'AtivarConvite' });

export type CadastroProfissionalBody = z.output<typeof cadastroProfissionalBodySchema>;
export type LoginBody = z.output<typeof loginBodySchema>;
export type AtivarConviteBody = z.output<typeof ativarConviteBodySchema>;

// ─── Saída ──────────────────────────────────────────────────────────────────

export const usuarioLogadoResponseSchema = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    email: z.string(),
    papel: z.enum(PAPEIS),
    profissionalId: z
      .uuid()
      .nullable()
      .meta({ description: 'Preenchido quando papel = profissional.' }),
    alunoId: z.uuid().nullable().meta({ description: 'Preenchido quando papel = aluno.' }),
  })
  .meta({ id: 'UsuarioLogado' });

export const sessaoResponseSchema = z
  .object({
    tokenType: z.literal('Bearer'),
    accessToken: z.string().meta({
      description: 'Enviar em Authorization: Bearer <accessToken>. Vale poucos minutos.',
    }),
    accessTokenExpiraEm: z.iso.datetime(),
    refreshToken: z.string().meta({
      description:
        'Guarde em armazenamento seguro. Use em /auth/refresh para renovar a sessão; ' +
        'cada uso gera um novo e invalida o anterior.',
    }),
    refreshTokenExpiraEm: z.iso.datetime(),
    usuario: usuarioLogadoResponseSchema,
  })
  .meta({ id: 'Sessao' });

export const conviteAtivacaoResponseSchema = z
  .object({
    nome: z.string().meta({ description: 'Nome do aluno, para a tela de boas-vindas.' }),
    email: z.string().meta({ description: 'E-mail que será o login do aluno.' }),
    expiraEm: z.iso.datetime(),
  })
  .meta({ id: 'ConviteAtivacao' });

export type UsuarioLogadoResponse = z.output<typeof usuarioLogadoResponseSchema>;
export type SessaoResponse = z.output<typeof sessaoResponseSchema>;
export type ConviteAtivacaoResponse = z.output<typeof conviteAtivacaoResponseSchema>;
