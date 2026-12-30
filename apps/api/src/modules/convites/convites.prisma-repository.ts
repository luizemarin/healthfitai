import type { Convite, ConvitesRepository, NovoConvite } from './convites.repository';
import type { PrismaClient } from '../../generated/prisma/client';

/** Ainda pode ser usado: nem usado, nem revogado, nem vencido (igual a statusDoConvite). */
function valido(alunoId: string, agora: Date) {
  return { alunoId, usadoEm: null, revogadoEm: null, expiraEm: { gt: agora } };
}

/** Convites no PostgreSQL (tabela convites, DB-005). */
export class PrismaConvitesRepository implements ConvitesRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(dados: NovoConvite): Promise<Convite> {
    return this.prisma.convite.create({ data: dados });
  }

  async listByAluno(alunoId: string): Promise<Convite[]> {
    return this.prisma.convite.findMany({ where: { alunoId }, orderBy: { criadoEm: 'desc' } });
  }

  async findValidoByAluno(alunoId: string, agora: Date): Promise<Convite | null> {
    return this.prisma.convite.findFirst({ where: valido(alunoId, agora) });
  }

  async revogarValidos(alunoId: string, agora: Date): Promise<number> {
    const { count } = await this.prisma.convite.updateMany({
      where: valido(alunoId, agora),
      data: { revogadoEm: agora },
    });
    return count;
  }

  async findByTokenHash(tokenHash: string): Promise<Convite | null> {
    return this.prisma.convite.findUnique({ where: { tokenHash } });
  }

  async marcarUsado(id: string, agora: Date): Promise<void> {
    await this.prisma.convite.updateMany({ where: { id }, data: { usadoEm: agora } });
  }
}
