import { z } from 'zod';

import { montarEmail, primeiroNome } from './notificacoes.layout';

import type { MensagemEmail } from '../../shared/mensageria/email-sender';
import type { MensagemPush } from '../../shared/mensageria/push-sender';

/**
 * Catálogo das mensagens. O nome do template é o que fica gravado na fila; o texto
 * é montado só na hora do envio. Para criar uma mensagem, acrescente uma entrada no
 * canal dela, com o schema dos dados e o texto.
 *
 * LG-SEG-02: mensagem nunca leva dado de saúde nem foto, só nomes e o link.
 */

export interface Template<Mensagem> {
  /** Confere o payload e monta a mensagem. @throws ZodError se faltar algum dado. */
  montar: (payload: unknown) => Mensagem;
}

export interface Catalogo {
  email: Readonly<Record<string, Template<MensagemEmail>>>;
  push: Readonly<Record<string, Template<MensagemPush>>>;
}

export function criarTemplate<Payload extends Record<string, string>, Mensagem>(
  schema: z.ZodType<Payload>,
  montar: (payload: Payload) => Mensagem,
): Template<Mensagem> {
  return { montar: (payload) => montar(schema.parse(payload)) };
}

// ─── Dados ──────────────────────────────────────────────────────────────────

const nome = z.string().trim().min(1);
/** Só http(s): os leitores de e-mail costumam bloquear links como healthfitai://. */
const link = z.url({ protocol: /^https?$/ });
/** Data e hora ISO (toISOString()); na mensagem sai no horário de Brasília. */
const validoAte = z.iso.datetime();

/** "2027-01-05T17:30:00.000Z" → "05/01/2027 às 14:30". */
function formatarValidade(iso: string): string {
  const data = new Date(iso);
  const timeZone = 'America/Sao_Paulo';
  const dia = data.toLocaleDateString('pt-BR', { timeZone });
  const hora = data.toLocaleTimeString('pt-BR', { timeZone, timeStyle: 'short' });
  return `${dia} às ${hora}`;
}

// ─── Mensagens ──────────────────────────────────────────────────────────────

export const CATALOGO = {
  email: {
    /** BE-ALU-04 · `nome` = aluno. */
    convite_aluno: criarTemplate(z.object({ nome, profissional: nome, link, validoAte }), (dados) =>
      montarEmail({
        assunto: 'Seu acesso ao HealthFitAI está pronto',
        nome: dados.nome,
        paragrafos: [
          `${dados.profissional} convidou você para o HealthFitAI, o app onde vocês vão acompanhar sua evolução.`,
          'Toque no botão para criar sua senha e entrar.',
        ],
        botao: 'Criar minha senha',
        link: dados.link,
        rodape:
          `O link vale até ${formatarValidade(dados.validoAte)} e só pode ser usado uma vez. ` +
          'Se você não esperava este convite, ignore este e-mail.',
      }),
    ),

    /** BE-AUT-04 · `nome` = usuário (profissional ou aluno). */
    recuperar_senha: criarTemplate(z.object({ nome, link, validoAte }), (dados) =>
      montarEmail({
        assunto: 'Redefinir sua senha',
        nome: dados.nome,
        paragrafos: [
          'Recebemos um pedido para trocar a senha da sua conta no HealthFitAI.',
          'Toque no botão para criar uma senha nova.',
        ],
        botao: 'Criar nova senha',
        link: dados.link,
        rodape:
          `O link vale até ${formatarValidade(dados.validoAte)} e só pode ser usado uma vez. ` +
          'Se não foi você, ignore este e-mail: sua senha continua a mesma.',
      }),
    ),

    /** BE-FBK-02 · `nome` = aluno. */
    feedback_liberado: criarTemplate(z.object({ nome, profissional: nome, link }), (dados) =>
      montarEmail({
        assunto: 'Novo feedback para responder',
        nome: dados.nome,
        paragrafos: [
          `${dados.profissional} liberou um novo feedback para você responder.`,
          'Suas respostas ajudam a ajustar o seu acompanhamento.',
        ],
        botao: 'Responder agora',
        link: dados.link,
        rodape: `Você recebeu este e-mail porque é acompanhado por ${dados.profissional} no HealthFitAI.`,
      }),
    ),

    /** BE-FBK-03 · `nome` = aluno. */
    feedback_lembrete: criarTemplate(z.object({ nome, profissional: nome, link }), (dados) =>
      montarEmail({
        assunto: 'Lembrete: seu feedback está esperando resposta',
        nome: dados.nome,
        paragrafos: [
          `O feedback que ${dados.profissional} enviou ainda não foi respondido.`,
          'Se puder, responda hoje.',
        ],
        botao: 'Responder agora',
        link: dados.link,
        rodape: 'Se você já respondeu, desconsidere este e-mail.',
      }),
    ),

    /** LG-MEN-03 · `nome` = responsável; `aluno` = o menor. */
    convite_responsavel: criarTemplate(
      z.object({ nome, profissional: nome, aluno: nome, link, validoAte }),
      (dados) => {
        const aluno = primeiroNome(dados.aluno);
        return montarEmail({
          assunto: 'Precisamos da sua autorização',
          nome: dados.nome,
          paragrafos: [
            `${dados.profissional} quer iniciar o acompanhamento de ${aluno} pelo HealthFitAI. ` +
              `Como ${aluno} é menor de idade, precisamos da autorização de um responsável.`,
            'Toque no botão para ler os termos e decidir. O acesso só é liberado depois disso.',
          ],
          botao: 'Ler e decidir',
          link: dados.link,
          rodape:
            `O link vale até ${formatarValidade(dados.validoAte)}. ` +
            `Se você não é responsável por ${aluno}, ignore este e-mail.`,
        });
      },
    ),
  },

  /** `feedbackId` vai junto para o app abrir o feedback certo no toque (MB-NOT-01). */
  push: {
    /** BE-FBK-02 */
    feedback_liberado: criarTemplate(
      z.object({ profissional: nome, feedbackId: z.uuid() }),
      ({ profissional, feedbackId }) => ({
        titulo: 'Novo feedback disponível',
        corpo: `${profissional} liberou um feedback para você responder.`,
        dados: { feedbackId },
      }),
    ),

    /** BE-FBK-03 */
    feedback_lembrete: criarTemplate(
      z.object({ profissional: nome, feedbackId: z.uuid() }),
      ({ profissional, feedbackId }) => ({
        titulo: 'Seu feedback está esperando',
        corpo: `Ainda dá tempo de responder o feedback de ${profissional}.`,
        dados: { feedbackId },
      }),
    ),
  },
} satisfies Catalogo;
