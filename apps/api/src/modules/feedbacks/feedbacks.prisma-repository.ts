import { dataDoLembrete } from './feedbacks.agenda';
import { StatusFeedbackAlteradoError } from './feedbacks.repository';
import { semUndefined } from '../../shared/db/apoio';

import type {
  AgendamentoFeedback,
  AlteracoesAgendamento,
  ComentarioFeedback,
  EnvioFeedback,
  FeedbacksRepository,
  FiltrosListagemAgendamentos,
  FiltrosListagemEnvios,
  MudancaStatus,
  NovoAgendamento,
  NovoComentario,
  PaginaAgendamentos,
  PaginaEnvios,
  StatusFeedback,
} from './feedbacks.repository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

/** O hash do token do link não sai do repositório. */
const COM_AGENDAMENTO = {
  omit: { tokenHash: true },
  include: {
    agendamento: { select: { alunoId: true, modeloId: true, lembreteDias: true } },
    _count: { select: { comentarios: true } },
  },
} as const satisfies Prisma.FeedbackEnvioDefaultArgs;

type LinhaEnvio = Prisma.FeedbackEnvioGetPayload<typeof COM_AGENDAMENTO>;

function paraEnvio({ agendamento, _count: total, ...linha }: LinhaEnvio): EnvioFeedback {
  return { ...linha, ...agendamento, totalComentarios: total.comentarios };
}

/** Agendamentos, envios e comentários de feedback no PostgreSQL (DB-011 a DB-013). */
export class PrismaFeedbacksRepository implements FeedbacksRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // ─── Agendamentos ─────────────────────────────────────────────────────────

  async createAgendamento(dados: NovoAgendamento): Promise<AgendamentoFeedback> {
    return this.prisma.feedbackAgendamento.create({ data: dados });
  }

  async findAgendamento(alunoId: string, id: string): Promise<AgendamentoFeedback | null> {
    return this.prisma.feedbackAgendamento.findFirst({ where: { id, alunoId } });
  }

  async findAgendamentoAtivo(
    alunoId: string,
    modeloId: string,
  ): Promise<AgendamentoFeedback | null> {
    return this.prisma.feedbackAgendamento.findFirst({ where: { alunoId, modeloId, ativo: true } });
  }

  async updateAgendamento(
    alunoId: string,
    id: string,
    alteracoes: AlteracoesAgendamento,
  ): Promise<AgendamentoFeedback | null> {
    const [linha] = await this.prisma.feedbackAgendamento.updateManyAndReturn({
      where: { id, alunoId },
      data: semUndefined(alteracoes),
    });
    return linha ?? null;
  }

  async listAgendamentos(
    alunoId: string,
    { ativo, sort, skip, take }: FiltrosListagemAgendamentos,
  ): Promise<PaginaAgendamentos> {
    const where = { alunoId, ...semUndefined({ ativo }) };

    const [items, total] = await Promise.all([
      this.prisma.feedbackAgendamento.findMany({
        where,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.feedbackAgendamento.count({ where }),
    ]);
    return { items, total };
  }

  // ─── Feedbacks enviados ───────────────────────────────────────────────────

  async findEnvio(alunoId: string, id: string): Promise<EnvioFeedback | null> {
    const linha = await this.prisma.feedbackEnvio.findFirst({
      where: { id, agendamento: { alunoId } },
      ...COM_AGENDAMENTO,
    });
    return linha && paraEnvio(linha);
  }

  async findEnvioPorId(id: string): Promise<EnvioFeedback | null> {
    const linha = await this.prisma.feedbackEnvio.findUnique({ where: { id }, ...COM_AGENDAMENTO });
    return linha && paraEnvio(linha);
  }

  async listEnvios(
    alunoId: string,
    { status, agendamentoId, sort, skip, take }: FiltrosListagemEnvios,
  ): Promise<PaginaEnvios> {
    const where = { agendamento: { alunoId }, ...semUndefined({ status, agendamentoId }) };

    const [linhas, total] = await Promise.all([
      this.prisma.feedbackEnvio.findMany({
        where,
        ...COM_AGENDAMENTO,
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.feedbackEnvio.count({ where }),
    ]);
    return { items: linhas.map(paraEnvio), total };
  }

  async mudarStatus(
    id: string,
    de: StatusFeedback,
    { para, ...datas }: MudancaStatus,
  ): Promise<EnvioFeedback | null> {
    // Só muda se o status ainda for o que o service leu.
    const { count } = await this.prisma.feedbackEnvio.updateMany({
      where: { id, status: de },
      data: { ...datas, status: para },
    });

    const atual = await this.findEnvioPorId(id);
    if (atual && count === 0) {
      throw new StatusFeedbackAlteradoError(atual.status);
    }
    return atual;
  }

  async listLembretesVencidos(agora: Date): Promise<EnvioFeedback[]> {
    const linhas = await this.prisma.feedbackEnvio.findMany({
      where: { status: 'enviado', agendamento: { ativo: true, lembreteDias: { not: null } } },
      ...COM_AGENDAMENTO,
    });
    return linhas
      .map(paraEnvio)
      .filter(
        ({ enviadoEm, lembreteDias }) =>
          enviadoEm !== null &&
          lembreteDias !== null &&
          dataDoLembrete(enviadoEm, lembreteDias).getTime() <= agora.getTime(),
      );
  }

  // ─── Comentários ──────────────────────────────────────────────────────────

  async createComentario(dados: NovoComentario): Promise<ComentarioFeedback> {
    return this.prisma.feedbackComentario.create({ data: dados });
  }

  async listComentarios(envioId: string): Promise<ComentarioFeedback[]> {
    return this.prisma.feedbackComentario.findMany({
      where: { envioId },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
  }
}
