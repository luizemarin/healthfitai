import type {
  DispositivoPush,
  Notificacao,
  NotificacoesRepository,
  NovaNotificacao,
} from './notificacoes.repository';
import type { PrismaClient } from '../../generated/prisma/client';

const TAMANHO_MAXIMO_ERRO = 500;

/** Fila de notificações (DB-020) e celulares de push no PostgreSQL. */
export class PrismaNotificacoesRepository implements NotificacoesRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // ─── Fila ─────────────────────────────────────────────────────────────────

  async enfileirar(notificacoes: NovaNotificacao[]): Promise<void> {
    await this.prisma.notificacao.createMany({ data: notificacoes });
  }

  async reservarLote(agora: Date, presasDesde: Date, limite: number): Promise<Notificacao[]> {
    // SKIP LOCKED: pula as que outra API está reservando neste instante.
    const reservadas = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE notificacoes
      SET status = 'enviando', tentativas = tentativas + 1, atualizado_em = ${agora}
      WHERE id IN (
        SELECT id FROM notificacoes
        WHERE (status = 'pendente' AND agendada_para <= ${agora})
           OR (status = 'enviando' AND atualizado_em < ${presasDesde})
        ORDER BY agendada_para
        LIMIT ${limite}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id`;
    if (reservadas.length === 0) {
      return [];
    }
    return this.prisma.notificacao.findMany({
      where: { id: { in: reservadas.map(({ id }) => id) } },
    });
  }

  async marcarEnviada(id: string, provedorId: string, agora: Date): Promise<void> {
    await this.prisma.notificacao.update({
      where: { id },
      data: { status: 'enviada', enviadaEm: agora, provedorId, payload: {} },
    });
  }

  async reagendar(id: string, erro: string, proximaTentativa: Date): Promise<void> {
    await this.prisma.notificacao.update({
      where: { id },
      data: {
        status: 'pendente',
        agendadaPara: proximaTentativa,
        ultimoErro: erro.slice(0, TAMANHO_MAXIMO_ERRO),
      },
    });
  }

  async marcarFalha(id: string, erro: string): Promise<void> {
    await this.prisma.notificacao.update({
      where: { id },
      data: { status: 'falhou', ultimoErro: erro.slice(0, TAMANHO_MAXIMO_ERRO), payload: {} },
    });
  }

  // ─── Recibos de push ──────────────────────────────────────────────────────

  async listSemRecibo(de: Date, ate: Date, limite: number): Promise<Notificacao[]> {
    return this.prisma.notificacao.findMany({
      where: { canal: 'push', status: 'enviada', reciboEm: null, enviadaEm: { gte: de, lte: ate } },
      orderBy: { enviadaEm: 'asc' },
      take: limite,
    });
  }

  async registrarRecibo(id: string, erro: string | null, agora: Date): Promise<void> {
    await this.prisma.notificacao.update({
      where: { id },
      data: {
        reciboEm: agora,
        ...(erro !== null && {
          status: 'falhou',
          ultimoErro: erro.slice(0, TAMANHO_MAXIMO_ERRO),
        }),
      },
    });
  }

  // ─── Celulares ────────────────────────────────────────────────────────────

  async salvarDispositivo(usuarioId: string, token: string): Promise<DispositivoPush> {
    return this.prisma.dispositivoPush.upsert({
      where: { token },
      create: { usuarioId, token },
      update: { usuarioId },
    });
  }

  async listDispositivos(usuarioId: string): Promise<DispositivoPush[]> {
    return this.prisma.dispositivoPush.findMany({ where: { usuarioId } });
  }

  async removerDispositivo(usuarioId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.dispositivoPush.deleteMany({ where: { id, usuarioId } });
    return count > 0;
  }

  async removerDispositivoPorToken(token: string): Promise<void> {
    await this.prisma.dispositivoPush.deleteMany({ where: { token } });
  }
}
