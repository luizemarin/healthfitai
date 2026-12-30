import { semUndefined } from '../../shared/db/apoio';

import type {
  AlteracoesExercicio,
  Exercicio,
  ExerciciosRepository,
  FiltrosListagemExercicios,
  NovoExercicio,
  PaginaExercicios,
} from './exercicios.repository';
import type { PrismaClient } from '../../generated/prisma/client';

/**
 * Biblioteca de exercícios no PostgreSQL (DB-022). Buscas por texto usam a função
 * sem_acento() do banco: "triceps" encontra "Tríceps".
 */
export class PrismaExerciciosRepository implements ExerciciosRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(dados: NovoExercicio): Promise<Exercicio> {
    return this.prisma.exercicio.create({ data: dados });
  }

  async findById(profissionalId: string, id: string): Promise<Exercicio | null> {
    return this.prisma.exercicio.findFirst({ where: { id, profissionalId, ativo: true } });
  }

  async findByIds(profissionalId: string, ids: readonly string[]): Promise<Exercicio[]> {
    return this.prisma.exercicio.findMany({ where: { id: { in: [...ids] }, profissionalId } });
  }

  async list(
    profissionalId: string,
    { q, grupoMuscular, sort, skip, take }: FiltrosListagemExercicios,
  ): Promise<PaginaExercicios> {
    const where = {
      profissionalId,
      ativo: true,
      ...((q !== undefined || grupoMuscular !== undefined) && {
        id: { in: await this.idsPorTexto(profissionalId, q ?? null, grupoMuscular ?? null) },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.exercicio.findMany({
        where,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.exercicio.count({ where }),
    ]);
    return { items, total };
  }

  async findAtivoPorNome(profissionalId: string, nome: string): Promise<Exercicio | null> {
    const [encontrado] = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM exercicios
      WHERE profissional_id = ${profissionalId}::uuid AND ativo
        AND sem_acento(nome) = sem_acento(${nome})
      LIMIT 1`;
    return encontrado ? this.findById(profissionalId, encontrado.id) : null;
  }

  async update(
    profissionalId: string,
    id: string,
    alteracoes: AlteracoesExercicio,
  ): Promise<Exercicio | null> {
    const [linha] = await this.prisma.exercicio.updateManyAndReturn({
      where: { id, profissionalId, ativo: true },
      data: semUndefined(alteracoes),
    });
    return linha ?? null;
  }

  async desativar(profissionalId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.exercicio.updateMany({
      where: { id, profissionalId, ativo: true },
      data: { ativo: false },
    });
    return count > 0;
  }

  /** Exercícios ativos com o termo no nome ou no grupo e/ou do grupo pedido (null = sem filtro). */
  private async idsPorTexto(
    profissionalId: string,
    termo: string | null,
    grupo: string | null,
  ): Promise<string[]> {
    const linhas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM exercicios
      WHERE profissional_id = ${profissionalId}::uuid AND ativo
        AND (${grupo}::text IS NULL OR sem_acento(grupo_muscular) = sem_acento(${grupo}::text))
        AND (${termo}::text IS NULL
          OR position(sem_acento(${termo}::text) IN sem_acento(nome)) > 0
          OR position(sem_acento(${termo}::text) IN sem_acento(grupo_muscular)) > 0)`;
    return linhas.map(({ id }) => id);
  }
}
