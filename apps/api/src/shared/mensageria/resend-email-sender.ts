import { z } from 'zod';

import { EnvioError } from './envio-error';
import { postJson } from './post-json';

import type { EmailSender, MensagemEmail } from './email-sender';
import type { Env } from '../../config/env';

const URL_RESEND = 'https://api.resend.com/emails';

const respostaSchema = z.object({ id: z.string() });

/** E-mail pelo Resend (https://resend.com/docs/api-reference/emails/send-email). */
export class ResendEmailSender implements EmailSender {
  public readonly configurado = true;

  private readonly apiKey: string;

  private readonly remetente: string;

  constructor(apiKey: string, remetente: string) {
    this.apiKey = apiKey;
    this.remetente = remetente;
  }

  async enviar(destino: string, mensagem: MensagemEmail, chaveUnica: string): Promise<string> {
    const resposta = await postJson(
      URL_RESEND,
      {
        from: this.remetente,
        to: [destino],
        subject: mensagem.assunto,
        html: mensagem.html,
        text: mensagem.texto,
      },
      // Idempotency-Key: por 24 h o Resend ignora repetições com a mesma chave.
      { Authorization: `Bearer ${this.apiKey}`, 'Idempotency-Key': chaveUnica },
    );

    const { data } = respostaSchema.safeParse(resposta);
    if (!data) {
      throw new EnvioError('O Resend respondeu num formato inesperado.', { permanente: false });
    }
    return data.id;
  }
}

/** Usada sem API_KEY_SEND_EMAIL: o que já estava na fila espera e tenta de novo. */
const unconfiguredEmailSender: EmailSender = {
  configurado: false,
  enviar: async () => {
    throw new EnvioError('E-mail não configurado (API_KEY_SEND_EMAIL).', { permanente: false });
  },
};

export function createEmailSender(env: Env): EmailSender {
  return env.API_KEY_SEND_EMAIL
    ? new ResendEmailSender(env.API_KEY_SEND_EMAIL, env.EMAIL_REMETENTE)
    : unconfiguredEmailSender;
}
