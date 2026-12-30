import { EmailAlunoDuplicadoError } from './alunos.repository';
import {
  contendo,
  diaDoBanco,
  diaParaBanco,
  semUndefined,
  violouUnico,
} from '../../shared/db/apoio';

import type {
  AlteracoesAluno,
  Aluno,
  AlunosRepository,
  FiltrosListagemAlunos,
  NovoAluno,
  PaginaAlunos,
} from './alunos.repository';
import type { Aluno as LinhaAluno, PrismaClient } from '../../generated/prisma/client';

function paraAluno({ usuarioId: _usuarioId, dataNascimento, ...linha }: LinhaAluno): Aluno {
  return { ...linha, dataNascimento: diaDoBanco(dataNascimento) };
}

/** O único dado único que o profissional digita é o e-mail (profissional_id + email). */
async function comEmailUnico<T>(gravar: () => Promise<T>): Promise<T> {
  try {
    return await gravar();
  } catch (error) {
    throw violouUnico(error) ? new EmailAlunoDuplicadoError() : error;
  }
}

/** Alunos no PostgreSQL (tabela alunos, DB-004). */
export class PrismaAlunosRepository implements AlunosRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(dados: NovoAluno): Promise<Aluno> {
    const linha = await comEmailUnico(async () =>
      this.prisma.aluno.create({
        data: { ...dados, dataNascimento: diaParaBanco(dados.dataNascimento) },
      }),
    );
    return paraAluno(linha);
  }

  async findById(profissionalId: string, id: string): Promise<Aluno | null> {
    const linha = await this.prisma.aluno.findFirst({ where: { id, profissionalId } });
    return linha && paraAluno(linha);
  }

  async findByIdSemProfissional(id: string): Promise<Aluno | null> {
    const linha = await this.prisma.aluno.findUnique({ where: { id } });
    return linha && paraAluno(linha);
  }

  async update(
    profissionalId: string,
    id: string,
    { dataNascimento, ...alteracoes }: AlteracoesAluno,
  ): Promise<Aluno | null> {
    const [linha] = await comEmailUnico(async () =>
      this.prisma.aluno.updateManyAndReturn({
        where: { id, profissionalId },
        data: {
          ...semUndefined(alteracoes),
          ...(dataNascimento !== undefined && { dataNascimento: diaParaBanco(dataNascimento) }),
        },
      }),
    );
    return linha ? paraAluno(linha) : null;
  }

  async list(profissionalId: string, filtros: FiltrosListagemAlunos): Promise<PaginaAlunos> {
    const { q, ativo, sexo, sort, skip, take } = filtros;
    const where = {
      profissionalId,
      ...semUndefined({ ativo, sexo }),
      ...(q !== undefined && { OR: [{ nome: contendo(q) }, { email: contendo(q) }] }),
    };

    const [linhas, total] = await Promise.all([
      this.prisma.aluno.findMany({
        where,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.aluno.count({ where }),
    ]);
    return { items: linhas.map(paraAluno), total };
  }

  async definirAtivo(profissionalId: string, id: string, ativo: boolean): Promise<Aluno | null> {
    const [linha] = await this.prisma.aluno.updateManyAndReturn({
      where: { id, profissionalId },
      data: { ativo },
    });
    return linha ? paraAluno(linha) : null;
  }
}
