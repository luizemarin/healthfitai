import { AppError } from '../errors/app-error';

/**
 * Contrato do envio de e-mail (BE-NOT-01). Os módulos só conhecem esta interface;
 * a implementação é escolhida em createEmailSender (resend-email-sender.ts).
 */

export interface MensagemEmail {
  assunto: string;
  html: string;
  /** Versão só texto: leitores que não mostram HTML; ajuda a não cair no spam. */
  texto: string;
}

export interface EmailSender {
  /** false = falta a chave do provedor no .env. */
  configurado: boolean;
  /**
   * Envia e devolve o id da mensagem no provedor. Repetir com a mesma
   * `chaveUnica` não entrega duas vezes. @throws EnvioError
   */
  enviar: (destino: string, mensagem: MensagemEmail, chaveUnica: string) => Promise<string>;
}

/** Erro de infraestrutura do e-mail (503: o problema não é a requisição do cliente). */
export const EmailErros = {
  naoConfigurado: (): AppError =>
    new AppError(
      503,
      'EMAIL_NAO_CONFIGURADO',
      'O envio de e-mails não está configurado nesta API. Avise o suporte.',
    ),
};
