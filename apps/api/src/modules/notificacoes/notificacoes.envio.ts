import { EnvioError } from '../../shared/mensageria/envio-error';

import type { Notificacao, NotificacoesRepository } from './notificacoes.repository';
import type { Catalogo, Template } from './notificacoes.templates';
import type { EmailSender } from '../../shared/mensageria/email-sender';
import type { PushSender, ReciboPush } from '../../shared/mensageria/push-sender';

const MINUTO_EM_MS = 60 * 1000;
const HORA_EM_MS = 60 * MINUTO_EM_MS;

/** Espera depois de cada falha: 5 tentativas em cerca de 1h20. */
const ESPERAS_EM_MINUTOS = [1, 5, 15, 60];
const MAXIMO_DE_TENTATIVAS = ESPERAS_EM_MINUTOS.length + 1;

/** Enviadas juntas. Pequeno para não passar do limite por segundo do Resend. */
const TAMANHO_LOTE = 5;

/** Em "enviando" há mais tempo que isso = a API caiu no meio do envio. */
const PRESA_APOS_MS = 10 * MINUTO_EM_MS;

/** A Expo libera o recibo em cerca de 15 min e o apaga em 24 h. */
const RECIBO_APOS_MS = 15 * MINUTO_EM_MS;
const RECIBO_ATE_MS = 24 * HORA_EM_MS;
const LIMITE_RECIBOS = 300;

function mensagemDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Log sem destino nem conteúdo: e-mail, token e link não podem ir para o log (LG-SEG-01). */
function registrarLog({ id, canal, template }: Notificacao, texto: string): void {
  process.stderr.write(`[notificacao] ${canal} ${template} ${id}: ${texto}\n`);
}

function montar<Mensagem>(template: Template<Mensagem> | undefined, payload: unknown): Mensagem {
  try {
    if (template) {
      return template.montar(payload);
    }
  } catch {
    // Cai no erro abaixo: o template mudou depois que a mensagem entrou na fila.
  }
  throw new EnvioError('Template inexistente ou com dados inválidos.', { permanente: true });
}

/**
 * O lado que envia: tira da fila, entrega ao provedor e grava o resultado.
 *   BE-NOT-01 · fila, retentativa e log de envio
 *   BE-NOT-02 · push e recibos da Expo
 * Quem chama de tempos em tempos é o notificacoes.worker.ts.
 */
export class EnvioNotificacoes {
  private readonly repository: NotificacoesRepository;

  private readonly emailSender: EmailSender;

  private readonly pushSender: PushSender;

  private readonly catalogo: Catalogo;

  constructor(
    repository: NotificacoesRepository,
    emailSender: EmailSender,
    pushSender: PushSender,
    catalogo: Catalogo,
  ) {
    this.repository = repository;
    this.emailSender = emailSender;
    this.pushSender = pushSender;
    this.catalogo = catalogo;
  }

  /** Envia um lote. Retorna true se ainda pode haver mais na fila. */
  async processarFila(agora: Date = new Date()): Promise<boolean> {
    const lote = await this.repository.reservarLote(
      agora,
      new Date(agora.getTime() - PRESA_APOS_MS),
      TAMANHO_LOTE,
    );

    // Cada uma é independente: um erro não impede as demais.
    const resultados = await Promise.allSettled(
      lote.map(async (notificacao) => this.processar(notificacao, agora)),
    );
    resultados.forEach((resultado, indice) => {
      const notificacao = lote[indice];
      if (resultado.status === 'rejected' && notificacao) {
        registrarLog(notificacao, `resultado não gravado: ${mensagemDe(resultado.reason)}`);
      }
    });
    return lote.length === TAMANHO_LOTE;
  }

  /** Pergunta à Expo se os push enviados chegaram à Apple/Google. */
  async conferirRecibos(agora: Date = new Date()): Promise<void> {
    const enviadas = await this.repository.listSemRecibo(
      new Date(agora.getTime() - RECIBO_ATE_MS),
      new Date(agora.getTime() - RECIBO_APOS_MS),
      LIMITE_RECIBOS,
    );
    if (enviadas.length === 0) {
      return;
    }

    const recibos = await this.pushSender.recibos(
      enviadas.flatMap(({ provedorId }) => (provedorId === null ? [] : [provedorId])),
    );
    await Promise.all(
      enviadas.map(async (notificacao) => {
        const recibo = recibos.get(notificacao.provedorId ?? '');
        if (recibo) {
          await this.gravarRecibo(notificacao, recibo, agora);
        }
      }),
    );
  }

  // ─── Apoio ────────────────────────────────────────────────────────────────

  private async processar(notificacao: Notificacao, agora: Date): Promise<void> {
    let provedorId: string;
    try {
      provedorId = await this.entregar(notificacao);
    } catch (error) {
      await this.tratarFalha(notificacao, error, agora);
      return;
    }
    await this.repository.marcarEnviada(notificacao.id, provedorId, new Date());
  }

  /** Monta a mensagem e entrega ao provedor do canal. */
  private async entregar(notificacao: Notificacao): Promise<string> {
    const { id, canal, destino, template, payload, tentativas } = notificacao;

    // Só acontece se a API caiu durante a última tentativa.
    if (tentativas > MAXIMO_DE_TENTATIVAS) {
      throw new EnvioError('O envio foi interrompido na última tentativa.', { permanente: true });
    }

    if (canal === 'email') {
      const mensagem = montar(this.catalogo.email[template], payload);
      return this.emailSender.enviar(destino, mensagem, id);
    }

    await this.conferirDispositivo(notificacao);
    return this.pushSender.enviar(destino, montar(this.catalogo.push[template], payload));
  }

  /** O aluno pode ter saído do app (ou trocado de conta) depois que o push entrou na fila. */
  private async conferirDispositivo({ usuarioId, destino }: Notificacao): Promise<void> {
    const dispositivos = usuarioId ? await this.repository.listDispositivos(usuarioId) : [];
    if (!dispositivos.some(({ token }) => token === destino)) {
      throw new EnvioError('O aparelho não recebe mais notificações deste usuário.', {
        permanente: true,
      });
    }
  }

  /** Erro temporário volta para a fila; permanente, ou na última tentativa, encerra. */
  private async tratarFalha(notificacao: Notificacao, error: unknown, agora: Date): Promise<void> {
    const mensagem = mensagemDe(error);
    const espera = ESPERAS_EM_MINUTOS[notificacao.tentativas - 1];
    const permanente = error instanceof EnvioError && error.permanente;

    if (error instanceof EnvioError && error.dispositivoRemovido) {
      await this.repository.removerDispositivoPorToken(notificacao.destino);
    }
    if (permanente || espera === undefined) {
      await this.repository.marcarFalha(notificacao.id, mensagem);
      registrarLog(notificacao, 'falhou, sem nova tentativa (motivo em ultimo_erro)');
      return;
    }
    await this.repository.reagendar(
      notificacao.id,
      mensagem,
      new Date(agora.getTime() + espera * MINUTO_EM_MS),
    );
    registrarLog(notificacao, `tentativa ${notificacao.tentativas} falhou; nova em ${espera} min`);
  }

  private async gravarRecibo(
    notificacao: Notificacao,
    { erro, dispositivoRemovido }: ReciboPush,
    agora: Date,
  ): Promise<void> {
    if (dispositivoRemovido) {
      await this.repository.removerDispositivoPorToken(notificacao.destino);
    }
    await this.repository.registrarRecibo(notificacao.id, erro, agora);
    if (erro !== null) {
      registrarLog(notificacao, 'não entregue pela Apple/Google (motivo em ultimo_erro)');
    }
  }
}
