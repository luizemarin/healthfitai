import { EmailEmUsoError } from './auth.repository';
import { violouUnico } from '../../shared/db/apoio';

import type {
  AtivacaoAluno,
  AuthRepository,
  NovaSessao,
  NovoProfissional,
  Sessao,
  Usuario,
} from './auth.repository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

/** O login precisa saber qual profissional ou aluno é o usuário. */
const COM_VINCULOS = {
  profissional: { select: { id: true } },
  aluno: { select: { id: true } },
} as const;

type LinhaUsuario = Prisma.UsuarioGetPayload<{ include: typeof COM_VINCULOS }>;

function paraUsuario({ profissional, aluno, ...linha }: LinhaUsuario): Usuario {
  return { ...linha, profissionalId: profissional?.id ?? null, alunoId: aluno?.id ?? null };
}

async function comEmailUnico<T>(gravar: () => Promise<T>): Promise<T> {
  try {
    return await gravar();
  } catch (error) {
    throw violouUnico(error) ? new EmailEmUsoError() : error;
  }
}

/** Usuários, profissionais e sessões no PostgreSQL (DB-002, DB-003 e DB-006). */
export class PrismaAuthRepository implements AuthRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findUsuarioByEmail(email: string): Promise<Usuario | null> {
    const linha = await this.prisma.usuario.findUnique({
      where: { email },
      include: COM_VINCULOS,
    });
    return linha && paraUsuario(linha);
  }

  async findUsuarioById(id: string): Promise<Usuario | null> {
    const linha = await this.prisma.usuario.findUnique({ where: { id }, include: COM_VINCULOS });
    return linha && paraUsuario(linha);
  }

  async findUsuarioByAlunoId(alunoId: string): Promise<Usuario | null> {
    const linha = await this.prisma.usuario.findFirst({
      where: { aluno: { id: alunoId } },
      include: COM_VINCULOS,
    });
    return linha && paraUsuario(linha);
  }

  async profissionalExiste(profissionalId: string): Promise<boolean> {
    return (await this.prisma.profissional.count({ where: { id: profissionalId } })) > 0;
  }

  async createProfissional(dados: NovoProfissional): Promise<Usuario> {
    const { registroProfissional, ...usuario } = dados;
    // Gravação aninhada: o Prisma já faz as duas na mesma transação.
    const linha = await comEmailUnico(async () =>
      this.prisma.usuario.create({
        data: {
          ...usuario,
          papel: 'profissional',
          profissional: { create: { registroProfissional } },
        },
        include: COM_VINCULOS,
      }),
    );
    return paraUsuario(linha);
  }

  async ativarAluno(dados: AtivacaoAluno): Promise<Usuario> {
    const { alunoId, conviteId, agora, ...usuario } = dados;

    // Cria o login, liga ao aluno e usa o convite: ou tudo, ou nada.
    const linha = await comEmailUnico(async () =>
      this.prisma.$transaction(async (tx) => {
        const criado = await tx.usuario.create({
          data: { ...usuario, papel: 'aluno' },
          include: COM_VINCULOS,
        });
        const { count } = await tx.aluno.updateMany({
          where: { id: alunoId, usuarioId: null },
          data: { usuarioId: criado.id },
        });
        if (count === 0) {
          // Outra ativação do mesmo aluno terminou antes: desfaz tudo.
          throw new EmailEmUsoError();
        }
        await tx.convite.update({ where: { id: conviteId }, data: { usadoEm: agora } });
        return { ...criado, aluno: { id: alunoId } };
      }),
    );
    return paraUsuario(linha);
  }

  async createSessao(dados: NovaSessao): Promise<Sessao> {
    return this.prisma.sessao.create({ data: dados });
  }

  async findSessaoByTokenHash(tokenHash: string): Promise<Sessao | null> {
    return this.prisma.sessao.findUnique({ where: { tokenHash } });
  }

  async revogarSessao(id: string, agora: Date): Promise<boolean> {
    const { count } = await this.prisma.sessao.updateMany({
      where: { id, revogadoEm: null },
      data: { revogadoEm: agora },
    });
    return count > 0;
  }

  async revogarSessoesDoUsuario(usuarioId: string, agora: Date): Promise<number> {
    const { count } = await this.prisma.sessao.updateMany({
      where: { usuarioId, revogadoEm: null },
      data: { revogadoEm: agora },
    });
    return count;
  }
}
