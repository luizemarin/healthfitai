import { semUndefined, travarAluno } from '../../shared/db/apoio';

import type {
  AlteracoesPlano,
  FiltrosListagemPlanos,
  NovaRefeicaoPlano,
  NovoPlanoNutricional,
  NutricaoRepository,
  PaginaPlanos,
  PlanoNutricional,
} from './nutricao.repository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

const COM_REFEICOES = {
  itens: { orderBy: { ordem: 'asc' } },
} as const satisfies Prisma.PlanoNutricionalInclude;

type LinhaPlano = Prisma.PlanoNutricionalGetPayload<{ include: typeof COM_REFEICOES }>;

/** Coluna TIME ↔ "HH:MM": o Prisma usa uma data qualquer em UTC; só a hora importa. */
function horarioDoBanco(horario: Date | null): string | null {
  return horario?.toISOString().slice(11, 16) ?? null;
}

function refeicaoParaBanco({ horario, ...refeicao }: NovaRefeicaoPlano) {
  return { ...refeicao, horario: horario === null ? null : new Date(`1970-01-01T${horario}:00Z`) };
}

function paraPlano({ itens, ...linha }: LinhaPlano): PlanoNutricional {
  return {
    ...linha,
    refeicoes: itens.map((item) => ({
      id: item.id,
      ordem: item.ordem,
      refeicao: item.refeicao,
      horario: horarioDoBanco(item.horario),
      descricao: item.descricao,
    })),
  };
}

/** Planos nutricionais no PostgreSQL (DB-025). */
export class PrismaNutricaoRepository implements NutricaoRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async criarPlano({ refeicoes, ...dados }: NovoPlanoNutricional): Promise<PlanoNutricional> {
    const linha = await this.prisma.$transaction(async (tx) => {
      // Dois envios ao mesmo tempo não deixam dois planos ativos.
      await travarAluno(tx, dados.alunoId);
      await tx.planoNutricional.updateMany({
        where: { alunoId: dados.alunoId, ativo: true },
        data: { ativo: false },
      });
      return tx.planoNutricional.create({
        data: { ...dados, itens: { create: refeicoes.map(refeicaoParaBanco) } },
        include: COM_REFEICOES,
      });
    });
    return paraPlano(linha);
  }

  async buscarPlano(id: string): Promise<PlanoNutricional | null> {
    const linha = await this.prisma.planoNutricional.findUnique({
      where: { id },
      include: COM_REFEICOES,
    });
    return linha && paraPlano(linha);
  }

  async buscarPlanoAtivo(alunoId: string): Promise<PlanoNutricional | null> {
    const linha = await this.prisma.planoNutricional.findFirst({
      where: { alunoId, ativo: true },
      include: COM_REFEICOES,
    });
    return linha && paraPlano(linha);
  }

  async listarPlanos(
    alunoId: string,
    { q, ativo, sort, skip, take }: FiltrosListagemPlanos,
  ): Promise<PaginaPlanos> {
    const where = {
      alunoId,
      ...semUndefined({ ativo }),
      ...(q !== undefined && { id: { in: await this.idsPorNome(alunoId, q) } }),
    };

    const [linhas, total] = await Promise.all([
      this.prisma.planoNutricional.findMany({
        where,
        include: COM_REFEICOES,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.planoNutricional.count({ where }),
    ]);
    return { items: linhas.map(paraPlano), total };
  }

  async atualizarPlano(
    id: string,
    { refeicoes, ...alteracoes }: AlteracoesPlano,
  ): Promise<PlanoNutricional | null> {
    const linha = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.planoNutricional.updateMany({
        where: { id, ativo: true },
        data: { ...semUndefined(alteracoes), atualizadoEm: new Date() },
      });
      if (count === 0) {
        return null;
      }
      if (refeicoes) {
        // O editor manda o plano todo: troca a lista inteira.
        await tx.planoNutricionalItem.deleteMany({ where: { planoId: id } });
        await tx.planoNutricionalItem.createMany({
          data: refeicoes.map((item) => ({ ...refeicaoParaBanco(item), planoId: id })),
        });
      }
      return tx.planoNutricional.findUnique({ where: { id }, include: COM_REFEICOES });
    });
    return linha && paraPlano(linha);
  }

  async desativarPlano(id: string): Promise<boolean> {
    const { count } = await this.prisma.planoNutricional.updateMany({
      where: { id, ativo: true },
      data: { ativo: false },
    });
    return count > 0;
  }

  /** Busca sem diferenciar acento e maiúscula (função sem_acento() do banco). */
  private async idsPorNome(alunoId: string, termo: string): Promise<string[]> {
    const linhas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM planos_nutricionais
      WHERE aluno_id = ${alunoId}::uuid
        AND position(sem_acento(${termo}) IN sem_acento(nome)) > 0`;
    return linhas.map(({ id }) => id);
  }
}
