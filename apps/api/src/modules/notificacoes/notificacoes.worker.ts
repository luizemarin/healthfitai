import { EnvioNotificacoes } from './notificacoes.envio';
import { PrismaNotificacoesRepository } from './notificacoes.prisma-repository';
import { CATALOGO } from './notificacoes.templates';
import { expoPushSender } from '../../shared/mensageria/expo-push-sender';
import { createEmailSender } from '../../shared/mensageria/resend-email-sender';

import type { Env } from '../../config/env';
import type { PrismaClient } from '../../generated/prisma/client';

const SEGUNDO_EM_MS = 1000;

function registrarErro(error: unknown): void {
  const detalhe = error instanceof Error ? error.message : String(error);
  process.stderr.write(`[notificacao] rodada com erro: ${detalhe}\n`);
}

/**
 * Confere a fila de tempos em tempos, dentro do próprio processo da API. A próxima
 * rodada só é marcada quando a atual termina, então elas nunca se sobrepõem. Um
 * erro (ex.: banco fora do ar) vai para o log e a rodada seguinte tenta de novo.
 */
export function iniciarWorkerNotificacoes(env: Env, prisma: PrismaClient): void {
  const envio = new EnvioNotificacoes(
    new PrismaNotificacoesRepository(prisma),
    createEmailSender(env),
    expoPushSender,
    CATALOGO,
  );

  /** Devolve em quantos segundos deve ser a próxima rodada. */
  async function rodada(): Promise<number> {
    try {
      const temMais = await envio.processarFila();
      await envio.conferirRecibos();
      // Fila cheia: continua logo, com 1 s de folga para o limite do provedor.
      return temMais ? 1 : env.NOTIFICACOES_INTERVALO_SEGUNDOS;
    } catch (error) {
      registrarErro(error);
      return env.NOTIFICACOES_INTERVALO_SEGUNDOS;
    }
  }

  function agendar(segundos: number): void {
    setTimeout(() => {
      rodada().then(agendar).catch(registrarErro);
    }, segundos * SEGUNDO_EM_MS);
  }

  agendar(0);
}
