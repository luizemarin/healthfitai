import { z } from 'zod';

import { TIPOS_TERMO } from './privacidade.termos';

/**
 * Schemas Zod do módulo: validam a entrada no controller e geram o contrato OpenAPI
 * (fonte única). Campos em português, iguais às colunas das tabelas (DB-018 e DB-019).
 */

/** Palavra que o usuário digita para confirmar a exclusão. */
const CONFIRMACAO_EXCLUSAO = 'EXCLUIR';

// ─── Campos ─────────────────────────────────────────────────────────────────

const alunoId = z.uuid({ error: 'O id do aluno deve ser um UUID válido.' });

const tipoTermo = z.enum(TIPOS_TERMO, {
  error: 'O tipo do consentimento deve ser "saude" ou "fotos".',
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

// ─── Entrada ────────────────────────────────────────────────────────────────

export const alunoParamsSchema = z.object({ alunoId });

export const consentimentoParamsSchema = z.object({ alunoId, tipo: tipoTermo });

export const aceitarTermoBodySchema = z
  .strictObject(
    {
      tipo: tipoTermo,
      versaoTermo: z
        .string({ error: 'Informe a versão do termo que foi lida.' })
        .trim()
        .min(1, 'Informe a versão do termo que foi lida.')
        .max(20, 'Versão do termo inválida.')
        .meta({ description: '"versao" recebida em GET /privacidade/termos.', example: '1.0' }),
      aceito: z
        .literal(true, { error: 'Para continuar, marque que você leu e aceita o termo.' })
        .meta({ description: 'Valor do checkbox, que deve começar desmarcado.' }),
    },
    { error: erroCorpo },
  )
  .meta({ id: 'AceitarTermo' });

export const excluirDadosBodySchema = z
  .strictObject(
    {
      confirmacao: z.literal(CONFIRMACAO_EXCLUSAO, {
        error: `Para confirmar a exclusão, digite ${CONFIRMACAO_EXCLUSAO}.`,
      }),
    },
    { error: erroCorpo },
  )
  .meta({ id: 'ExcluirDados' });

export type AceitarTermoBody = z.output<typeof aceitarTermoBodySchema>;

// ─── Saída: termos e consentimentos ─────────────────────────────────────────

const AGENTES = ['titular', 'responsavel'] as const;

export const listaTermosResponseSchema = z.object({
  data: z.array(
    z
      .object({
        tipo: z.enum(TIPOS_TERMO),
        versao: z.string(),
        titulo: z.string(),
        resumo: z.string(),
        secoes: z.array(z.object({ titulo: z.string(), texto: z.string() })),
        declaracao: z
          .string()
          .meta({ description: 'Texto do checkbox, que deve começar desmarcado.' }),
      })
      .meta({ id: 'TermoConsentimento' }),
  ),
});

export const consentimentoResponseSchema = z
  .object({
    id: z.uuid(),
    tipo: z.string().meta({ example: 'saude' }),
    versaoTermo: z.string(),
    concedidoPor: z.enum(AGENTES),
    aceitoEm: z.iso.datetime(),
    revogadoEm: z.iso.datetime().nullable(),
  })
  .meta({ id: 'Consentimento' });

export const consentimentosResponseSchema = z
  .object({
    situacao: z.array(
      z.object({
        tipo: z.enum(TIPOS_TERMO),
        versaoAtual: z.string(),
        ativo: z.boolean().meta({
          description: 'false = nunca aceitou, retirou o aceite ou o termo mudou: mostre o termo.',
        }),
      }),
    ),
    historico: z
      .array(consentimentoResponseSchema)
      .meta({ description: 'Todos os aceites, do mais novo para o mais antigo.' }),
  })
  .meta({ id: 'ConsentimentosAluno' });

// ─── Saída: exportação e exclusão ───────────────────────────────────────────

const PAPEIS = ['profissional', 'aluno'] as const;

/** Tudo o que o sistema guarda sobre o aluno. Nomes no lugar de ids, para ser fácil de ler. */
export const exportacaoResponseSchema = z
  .object({
    geradoEm: z.iso.datetime(),
    cadastro: z.object({
      nome: z.string(),
      sexo: z.string(),
      dataNascimento: z.iso.date(),
      email: z.string().nullable(),
      telefone: z.string().nullable(),
      ativo: z.boolean(),
      criadoEm: z.iso.datetime(),
    }),
    responsaveis: z.array(
      z.object({
        nome: z.string(),
        email: z.string(),
        telefone: z.string(),
        parentesco: z.string(),
      }),
    ),
    consentimentos: z.array(
      z.object({
        tipo: z.string(),
        versaoTermo: z.string(),
        concedidoPor: z.enum(AGENTES),
        aceitoEm: z.iso.datetime(),
        revogadoEm: z.iso.datetime().nullable(),
        ip: z.string(),
      }),
    ),
    questionarios: z
      .array(
        z.object({
          tipo: z.string().meta({ example: 'anamnese' }),
          nome: z.string(),
          status: z.string().meta({ example: 'final' }),
          preenchidoPor: z.enum(PAPEIS),
          respondidoEm: z.iso.datetime().nullable(),
          respostas: z.array(
            z.object({
              pergunta: z.string(),
              resposta: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
              unidade: z.string().nullable(),
            }),
          ),
          comentarios: z
            .array(z.object({ texto: z.string(), criadoEm: z.iso.datetime() }))
            .meta({ description: 'Comentários do profissional (só em feedbacks).' }),
        }),
      )
      .meta({ description: 'Anamneses, avaliações e feedbacks, inclusive rascunhos.' }),
    pesos: z.array(
      z.object({
        dataRegistro: z.iso.date(),
        pesoKg: z.number(),
        registradoPor: z.enum(PAPEIS),
      }),
    ),
    medidas: z.array(
      z.object({
        dataRegistro: z.iso.date(),
        medida: z.string(),
        valor: z.number(),
        unidade: z.string(),
        registradoPor: z.enum(PAPEIS),
      }),
    ),
    fotos: z.array(
      z.object({
        dataRegistro: z.iso.date(),
        pose: z.string(),
        url: z.url().meta({ description: 'Link temporário: baixe a foto antes de "expiraEm".' }),
        expiraEm: z.iso.datetime(),
      }),
    ),
    treinos: z.array(
      z.object({
        nome: z.string(),
        ativo: z.boolean(),
        criadoEm: z.iso.datetime(),
        exercicios: z.array(
          z.object({
            exercicio: z.string(),
            series: z.number().int(),
            repeticoes: z.string(),
            descansoSegundos: z.number().int(),
            cargaKg: z.number().nullable(),
          }),
        ),
      }),
    ),
    treinosRealizados: z.array(
      z.object({
        treino: z.string(),
        iniciadoEm: z.iso.datetime(),
        duracaoSegundos: z.number().int(),
        series: z.array(
          z.object({
            exercicio: z.string(),
            serie: z.number().int(),
            repeticoes: z.number().int(),
            cargaKg: z.number().nullable(),
            descansoSegundos: z.number().int().nullable(),
          }),
        ),
      }),
    ),
    planosNutricionais: z.array(
      z.object({
        nome: z.string(),
        observacoes: z.string().nullable(),
        ativo: z.boolean(),
        criadoEm: z.iso.datetime(),
        refeicoes: z.array(
          z.object({
            refeicao: z.string(),
            horario: z.string().nullable().meta({ example: '07:30' }),
            descricao: z.string(),
          }),
        ),
      }),
    ),
  })
  .meta({ id: 'ExportacaoDados' });

export const exclusaoResponseSchema = z
  .object({
    id: z.uuid().meta({ description: 'Protocolo do pedido.' }),
    solicitante: z.enum(AGENTES),
    concluidoEm: z.iso.datetime(),
  })
  .meta({ id: 'ExclusaoDados' });

export type ConsentimentoResponse = z.output<typeof consentimentoResponseSchema>;
export type ConsentimentosResponse = z.output<typeof consentimentosResponseSchema>;
export type ExportacaoResponse = z.output<typeof exportacaoResponseSchema>;
export type ExclusaoResponse = z.output<typeof exclusaoResponseSchema>;
