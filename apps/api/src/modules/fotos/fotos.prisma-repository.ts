import {
  diaDoBanco,
  diaParaBanco,
  periodoDeDias,
  semUndefined,
  travarProfissional,
} from '../../shared/db/apoio';

import type {
  AlteracoesPose,
  FiltrosDatasComFotos,
  Foto,
  FotosRepository,
  NovaFoto,
  NovaPose,
  PaginaDatas,
  PoseFoto,
} from './fotos.repository';
import type {
  Foto as LinhaFoto,
  PoseFoto as LinhaPose,
  PrismaClient,
} from '../../generated/prisma/client';

/** As consultas filtram pelo profissional: o dono nunca vem nulo (nulo = pose padrão). */
function paraPose(linha: LinhaPose, profissionalId: string): PoseFoto {
  return { ...linha, profissionalId };
}

function paraFoto(linha: LinhaFoto): Foto {
  return { ...linha, dataRegistro: diaDoBanco(linha.dataRegistro) };
}

/** Poses e fotos no PostgreSQL (DB-014 e DB-015). O arquivo fica no storage (R2). */
export class PrismaFotosRepository implements FotosRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // ─── Poses ────────────────────────────────────────────────────────────────

  async garantirPosesIniciais(profissionalId: string): Promise<void> {
    if ((await this.prisma.poseFoto.count({ where: { profissionalId } })) > 0) {
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      // Duas requisições ao mesmo tempo no primeiro uso não copiam duas vezes.
      await travarProfissional(tx, profissionalId);
      if ((await tx.poseFoto.count({ where: { profissionalId } })) > 0) {
        return;
      }
      const padroes = await tx.poseFoto.findMany({ where: { profissionalId: null, ativa: true } });
      await tx.poseFoto.createMany({
        data: padroes.map(({ nome, ordem }) => ({ profissionalId, nome, ordem })),
      });
    });
  }

  async listarPoses(profissionalId: string): Promise<PoseFoto[]> {
    const linhas = await this.prisma.poseFoto.findMany({
      where: { profissionalId },
      orderBy: [{ ordem: 'asc' }, { criadoEm: 'asc' }],
    });
    return linhas.map((linha) => paraPose(linha, profissionalId));
  }

  async buscarPose(profissionalId: string, id: string): Promise<PoseFoto | null> {
    const linha = await this.prisma.poseFoto.findFirst({ where: { id, profissionalId } });
    return linha && paraPose(linha, profissionalId);
  }

  async criarPose(dados: NovaPose): Promise<PoseFoto> {
    return paraPose(await this.prisma.poseFoto.create({ data: dados }), dados.profissionalId);
  }

  async atualizarPose(
    profissionalId: string,
    id: string,
    alteracoes: AlteracoesPose,
  ): Promise<PoseFoto | null> {
    const [linha] = await this.prisma.poseFoto.updateManyAndReturn({
      where: { id, profissionalId },
      data: alteracoes,
    });
    return linha ? paraPose(linha, profissionalId) : null;
  }

  async reordenarPoses(profissionalId: string, idsEmOrdem: readonly string[]): Promise<PoseFoto[]> {
    await this.prisma.$transaction(async (tx) => {
      // Um de cada vez: a transação usa uma conexão só.
      await idsEmOrdem.reduce(async (anterior, id, indice) => {
        await anterior;
        await tx.poseFoto.updateMany({
          where: { id, profissionalId },
          data: { ordem: indice + 1 },
        });
      }, Promise.resolve());
    });
    return this.listarPoses(profissionalId);
  }

  // ─── Fotos ────────────────────────────────────────────────────────────────

  async criarFoto(dados: NovaFoto): Promise<Foto> {
    const linha = await this.prisma.foto.create({
      data: { ...dados, dataRegistro: diaParaBanco(dados.dataRegistro) },
    });
    return paraFoto(linha);
  }

  async listarDatasComFotos(alunoId: string, filtros: FiltrosDatasComFotos): Promise<PaginaDatas> {
    const { poseId, de, ate, direcao, skip, take } = filtros;
    const linhas = await this.prisma.foto.groupBy({
      by: ['dataRegistro'],
      where: { alunoId, ...semUndefined({ poseId }), dataRegistro: periodoDeDias(de, ate) },
      orderBy: { dataRegistro: direcao },
    });
    return {
      datas: linhas.slice(skip, skip + take).map((linha) => diaDoBanco(linha.dataRegistro)),
      total: linhas.length,
    };
  }

  async listarFotosPorDatas(
    alunoId: string,
    datas: readonly string[],
    poseId?: string,
  ): Promise<Foto[]> {
    const linhas = await this.prisma.foto.findMany({
      where: {
        alunoId,
        ...semUndefined({ poseId }),
        dataRegistro: { in: datas.map(diaParaBanco) },
      },
      orderBy: { criadoEm: 'asc' },
    });
    return linhas.map(paraFoto);
  }
}
