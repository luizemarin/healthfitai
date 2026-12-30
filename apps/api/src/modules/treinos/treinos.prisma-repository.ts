import { criadoEmSequencia } from '../../shared/db/apoio';

import type {
  AlteracoesTreino,
  ExecucaoTreino,
  FiltrosListagemTreinos,
  NovaExecucaoTreino,
  NovoTreino,
  PaginaTreinos,
  Treino,
  TreinosRepository,
} from './treinos.repository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

const COM_ITENS = {
  itens: { orderBy: { ordem: 'asc' } },
} as const satisfies Prisma.TreinoInclude;

/** As séries voltam na ordem em que o aluno fez. */
const COM_SERIES = {
  series: { orderBy: [{ criadoEm: 'asc' }, { serie: 'asc' }] },
} satisfies Prisma.ExecucaoTreinoInclude;

type LinhaTreino = Prisma.TreinoGetPayload<{ include: typeof COM_ITENS }>;
type LinhaExecucao = Prisma.ExecucaoTreinoGetPayload<{ include: typeof COM_SERIES }>;

function paraTreino(linha: LinhaTreino): Treino {
  return {
    ...linha,
    itens: linha.itens.map((item) => ({
      id: item.id,
      exercicioId: item.exercicioId,
      ordem: item.ordem,
      series: item.series,
      repeticoes: item.repeticoes,
      descansoSegundos: item.descansoSegundos,
      cargaKg: item.cargaKg?.toNumber() ?? null,
    })),
  };
}

function paraExecucao(linha: LinhaExecucao): ExecucaoTreino {
  return {
    ...linha,
    series: linha.series.map((serie) => ({
      id: serie.id,
      exercicioId: serie.exercicioId,
      serie: serie.serie,
      repeticoes: serie.repeticoes,
      cargaKg: serie.cargaKg?.toNumber() ?? null,
      descansoSegundos: serie.descansoSegundos,
    })),
  };
}

/** Treinos e execuções no PostgreSQL (DB-023 e DB-024). */
export class PrismaTreinosRepository implements TreinosRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // ─── Treinos ──────────────────────────────────────────────────────────────

  async criarTreino({ itens, ...dados }: NovoTreino): Promise<Treino> {
    // Gravação aninhada: treino e itens na mesma transação.
    const linha = await this.prisma.treino.create({
      data: { ...dados, itens: { create: itens } },
      include: COM_ITENS,
    });
    return paraTreino(linha);
  }

  async buscarTreino(id: string): Promise<Treino | null> {
    const linha = await this.prisma.treino.findUnique({ where: { id }, include: COM_ITENS });
    return linha && paraTreino(linha);
  }

  async listarTreinos(
    alunoId: string,
    { q, sort, skip, take }: FiltrosListagemTreinos,
  ): Promise<PaginaTreinos> {
    const where = {
      alunoId,
      ativo: true,
      ...(q !== undefined && { id: { in: await this.idsPorNome(alunoId, q) } }),
    };

    const [linhas, total] = await Promise.all([
      this.prisma.treino.findMany({
        where,
        include: COM_ITENS,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.treino.count({ where }),
    ]);
    return { items: linhas.map(paraTreino), total };
  }

  async atualizarTreino(id: string, { nome, itens }: AlteracoesTreino): Promise<Treino | null> {
    const linha = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.treino.updateMany({
        where: { id, ativo: true },
        data: { ...(nome !== undefined && { nome }), atualizadoEm: new Date() },
      });
      if (count === 0) {
        return null;
      }
      if (itens) {
        // O editor manda o treino todo: troca a lista inteira.
        await tx.treinoExercicio.deleteMany({ where: { treinoId: id } });
        await tx.treinoExercicio.createMany({
          data: itens.map((item) => ({ ...item, treinoId: id })),
        });
      }
      return tx.treino.findUnique({ where: { id }, include: COM_ITENS });
    });
    return linha && paraTreino(linha);
  }

  async desativarTreino(id: string): Promise<boolean> {
    const { count } = await this.prisma.treino.updateMany({
      where: { id, ativo: true },
      data: { ativo: false },
    });
    return count > 0;
  }

  // ─── Execuções ────────────────────────────────────────────────────────────

  async criarExecucao({ series, ...dados }: NovaExecucaoTreino): Promise<ExecucaoTreino> {
    const agora = new Date();
    const linha = await this.prisma.execucaoTreino.create({
      data: {
        ...dados,
        series: {
          create: series.map((serie, indice) => ({
            ...serie,
            criadoEm: criadoEmSequencia(indice, agora),
          })),
        },
      },
      include: COM_SERIES,
    });
    return paraExecucao(linha);
  }

  async buscarExecucao(id: string): Promise<ExecucaoTreino | null> {
    const linha = await this.prisma.execucaoTreino.findUnique({
      where: { id },
      include: COM_SERIES,
    });
    return linha && paraExecucao(linha);
  }

  async buscarExecucaoPorInicio(
    treinoId: string,
    iniciadoEm: Date,
  ): Promise<ExecucaoTreino | null> {
    const linha = await this.prisma.execucaoTreino.findFirst({
      where: { treinoId, iniciadoEm },
      include: COM_SERIES,
    });
    return linha && paraExecucao(linha);
  }

  async listarExecucoesDoAluno(alunoId: string): Promise<ExecucaoTreino[]> {
    const linhas = await this.prisma.execucaoTreino.findMany({
      where: { alunoId },
      include: COM_SERIES,
      orderBy: { iniciadoEm: 'asc' },
    });
    return linhas.map(paraExecucao);
  }

  /** Busca sem diferenciar acento e maiúscula (função sem_acento() do banco). */
  private async idsPorNome(alunoId: string, termo: string): Promise<string[]> {
    const linhas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM treinos
      WHERE aluno_id = ${alunoId}::uuid AND ativo
        AND position(sem_acento(${termo}) IN sem_acento(nome)) > 0`;
    return linhas.map(({ id }) => id);
  }
}
