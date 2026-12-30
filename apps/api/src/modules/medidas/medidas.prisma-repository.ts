import {
  criadoEmSequencia,
  diaDoBanco,
  diaParaBanco,
  periodoDeDias,
  semUndefined,
  travarProfissional,
} from '../../shared/db/apoio';

import type {
  AlteracoesTipoMedida,
  FiltrosHistorico,
  FiltrosHistoricoMedidas,
  MedidasRepository,
  NovoRegistroMedida,
  NovoRegistroPeso,
  NovoTipoMedida,
  Pagina,
  RegistroMedida,
  RegistroPeso,
  TipoMedida,
} from './medidas.repository';
import type { Unidade } from './medidas.schemas';
import type {
  PrismaClient,
  RegistroMedida as LinhaMedida,
  RegistroPeso as LinhaPeso,
  TipoMedida as LinhaTipo,
} from '../../generated/prisma/client';

/** As consultas filtram pelo profissional: o dono nunca vem nulo (nulo = tipo padrão). */
function paraTipo(linha: LinhaTipo, profissionalId: string): TipoMedida {
  // No banco a unidade é texto; quem limita os valores é a API (UNIDADES).
  return { ...linha, profissionalId, unidade: linha.unidade as Unidade };
}

function paraPeso(linha: LinhaPeso): RegistroPeso {
  return {
    ...linha,
    pesoKg: linha.pesoKg.toNumber(),
    dataRegistro: diaDoBanco(linha.dataRegistro),
  };
}

function paraMedida(linha: LinhaMedida): RegistroMedida {
  return {
    ...linha,
    valor: linha.valor.toNumber(),
    dataRegistro: diaDoBanco(linha.dataRegistro),
  };
}

/** Peso, tipos de medida e medidas no PostgreSQL (DB-016 e DB-017). */
export class PrismaMedidasRepository implements MedidasRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // ─── Tipos de medida ──────────────────────────────────────────────────────

  async garantirTiposIniciais(profissionalId: string): Promise<void> {
    if ((await this.prisma.tipoMedida.count({ where: { profissionalId } })) > 0) {
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      // Duas requisições ao mesmo tempo no primeiro uso não copiam duas vezes.
      await travarProfissional(tx, profissionalId);
      if ((await tx.tipoMedida.count({ where: { profissionalId } })) > 0) {
        return;
      }
      const padroes = await tx.tipoMedida.findMany({
        where: { profissionalId: null, ativo: true },
        orderBy: { id: 'asc' },
      });
      const agora = new Date();
      await tx.tipoMedida.createMany({
        data: padroes.map(({ nome, unidade }, indice) => ({
          profissionalId,
          nome,
          unidade,
          criadoEm: criadoEmSequencia(indice, agora),
        })),
      });
    });
  }

  async listarTipos(profissionalId: string): Promise<TipoMedida[]> {
    const linhas = await this.prisma.tipoMedida.findMany({
      where: { profissionalId },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map((linha) => paraTipo(linha, profissionalId));
  }

  async criarTipo(dados: NovoTipoMedida): Promise<TipoMedida> {
    return paraTipo(await this.prisma.tipoMedida.create({ data: dados }), dados.profissionalId);
  }

  async atualizarTipo(
    profissionalId: string,
    id: string,
    alteracoes: AlteracoesTipoMedida,
  ): Promise<TipoMedida | null> {
    const [linha] = await this.prisma.tipoMedida.updateManyAndReturn({
      where: { id, profissionalId },
      data: alteracoes,
    });
    return linha ? paraTipo(linha, profissionalId) : null;
  }

  async tipoTemRegistros(tipoId: string): Promise<boolean> {
    return (await this.prisma.registroMedida.findFirst({ where: { tipoId } })) !== null;
  }

  // ─── Registros ────────────────────────────────────────────────────────────

  async criarRegistroPeso(dados: NovoRegistroPeso): Promise<RegistroPeso> {
    const linha = await this.prisma.registroPeso.create({
      data: { ...dados, dataRegistro: diaParaBanco(dados.dataRegistro) },
    });
    return paraPeso(linha);
  }

  async listarRegistrosPeso(
    alunoId: string,
    { de, ate, direcao, skip, take }: FiltrosHistorico,
  ): Promise<Pagina<RegistroPeso>> {
    const where = { alunoId, dataRegistro: periodoDeDias(de, ate) };

    const [linhas, total] = await Promise.all([
      this.prisma.registroPeso.findMany({
        where,
        orderBy: [{ dataRegistro: direcao }, { criadoEm: direcao }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.registroPeso.count({ where }),
    ]);
    return { items: linhas.map(paraPeso), total };
  }

  async criarRegistrosMedida(dados: readonly NovoRegistroMedida[]): Promise<RegistroMedida[]> {
    // Um INSERT só: grava todas ou nenhuma, e devolve na ordem recebida.
    const linhas = await this.prisma.registroMedida.createManyAndReturn({
      data: dados.map((item) => ({ ...item, dataRegistro: diaParaBanco(item.dataRegistro) })),
    });
    return linhas.map(paraMedida);
  }

  async listarRegistrosMedida(
    alunoId: string,
    { tipoId, de, ate, direcao, skip, take }: FiltrosHistoricoMedidas,
  ): Promise<Pagina<RegistroMedida>> {
    const where = {
      alunoId,
      ...semUndefined({ tipoId }),
      dataRegistro: periodoDeDias(de, ate),
    };

    const [linhas, total] = await Promise.all([
      this.prisma.registroMedida.findMany({
        where,
        orderBy: [{ dataRegistro: direcao }, { criadoEm: direcao }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.registroMedida.count({ where }),
    ]);
    return { items: linhas.map(paraMedida), total };
  }
}
