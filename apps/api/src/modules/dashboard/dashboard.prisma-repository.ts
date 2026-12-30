import { diaEmBrasilia } from './dashboard.periodo';
import { periodoComFolga } from '../../shared/db/apoio';

import type { DashboardRepository, LeituraExecucao, Periodo } from './dashboard.repository';
import type { PrismaClient } from '../../generated/prisma/client';

/** Leituras do painel no PostgreSQL (execucoes_treino + series_execucao). */
export class PrismaDashboardRepository implements DashboardRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async listarExecucoes(
    alunoIds: readonly string[],
    { de, ate }: Periodo,
  ): Promise<LeituraExecucao[]> {
    const linhas = await this.prisma.execucaoTreino.findMany({
      where: { alunoId: { in: [...alunoIds] }, iniciadoEm: periodoComFolga(de, ate) },
      include: { series: { select: { exercicioId: true, cargaKg: true } } },
      orderBy: { iniciadoEm: 'asc' },
    });

    return (
      linhas
        .map(({ alunoId, iniciadoEm, series }) => ({
          alunoId,
          data: diaEmBrasilia(iniciadoEm),
          iniciadoEm,
          series: series.map(({ exercicioId, cargaKg }) => ({
            exercicioId,
            cargaKg: cargaKg?.toNumber() ?? null,
          })),
        }))
        // O período é em dias de Brasília, não no instante UTC.
        .filter(({ data }) => data >= de && data <= ate)
    );
  }

  async buscarUltimosTreinos(alunoIds: readonly string[]): Promise<Map<string, Date>> {
    const linhas = await this.prisma.execucaoTreino.groupBy({
      by: ['alunoId'],
      where: { alunoId: { in: [...alunoIds] } },
      _max: { iniciadoEm: true },
    });
    return new Map(
      linhas.flatMap(({ alunoId, _max: ultimo }) =>
        ultimo.iniciadoEm ? [[alunoId, ultimo.iniciadoEm] as const] : [],
      ),
    );
  }
}
