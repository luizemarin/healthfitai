import { diaDoBanco, periodoComFolga, periodoDeDias } from '../../shared/db/apoio';
import { diaEmBrasilia } from '../dashboard/dashboard.periodo';

import type {
  EvolucaoRepository,
  LeituraMedida,
  LeituraPergunta,
  LeituraPeso,
  Periodo,
} from './evolucao.repository';
import type { PrismaClient } from '../../generated/prisma/client';
import type { Unidade } from '../medidas/medidas.schemas';

function dentroDoPeriodo(data: string, { de, ate }: Periodo): boolean {
  // Datas AAAA-MM-DD comparam corretamente como texto.
  return (de === undefined || data >= de) && (ate === undefined || data <= ate);
}

/** Leituras da evolução no PostgreSQL: peso, medidas e respostas marcadas para o gráfico. */
export class PrismaEvolucaoRepository implements EvolucaoRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async listarPesos(alunoId: string, { de, ate }: Periodo): Promise<LeituraPeso[]> {
    const linhas = await this.prisma.registroPeso.findMany({
      where: { alunoId, dataRegistro: periodoDeDias(de, ate) },
      orderBy: [{ dataRegistro: 'asc' }, { criadoEm: 'asc' }],
    });
    return linhas.map((linha) => ({
      data: diaDoBanco(linha.dataRegistro),
      momento: linha.criadoEm,
      valor: linha.pesoKg.toNumber(),
    }));
  }

  async listarMedidas(
    profissionalId: string,
    alunoId: string,
    { de, ate }: Periodo,
  ): Promise<LeituraMedida[]> {
    const linhas = await this.prisma.registroMedida.findMany({
      where: { alunoId, tipo: { profissionalId }, dataRegistro: periodoDeDias(de, ate) },
      include: { tipo: { select: { id: true, nome: true, unidade: true, ativo: true } } },
      orderBy: [{ dataRegistro: 'asc' }, { criadoEm: 'asc' }],
    });
    return linhas.map((linha) => ({
      data: diaDoBanco(linha.dataRegistro),
      momento: linha.criadoEm,
      valor: linha.valor.toNumber(),
      tipo: { ...linha.tipo, unidade: linha.tipo.unidade as Unidade },
    }));
  }

  async listarRespostasEvolucao(
    profissionalId: string,
    alunoId: string,
    periodo: Periodo,
  ): Promise<LeituraPergunta[]> {
    const linhas = await this.prisma.resposta.findMany({
      where: {
        valorNumero: { not: null },
        pergunta: { exibirEvolucao: true },
        submissao: {
          alunoId,
          aluno: { profissionalId },
          status: 'final',
          respondidoEm: periodoComFolga(periodo.de, periodo.ate),
        },
      },
      include: {
        pergunta: true,
        submissao: { include: { modelo: { select: { id: true, nome: true, tipo: true } } } },
      },
      orderBy: [{ submissao: { respondidoEm: 'asc' } }, { pergunta: { ordem: 'asc' } }],
    });

    return linhas.flatMap(({ valorNumero, pergunta, submissao }): LeituraPergunta[] => {
      if (valorNumero === null || submissao.respondidoEm === null) {
        return [];
      }
      // O período é em dias de Brasília, não no instante UTC.
      const data = diaEmBrasilia(submissao.respondidoEm);
      if (!dentroDoPeriodo(data, periodo)) {
        return [];
      }
      return [
        {
          data,
          momento: submissao.respondidoEm,
          valor: valorNumero.toNumber(),
          submissaoId: submissao.id,
          modelo: submissao.modelo,
          pergunta: {
            id: pergunta.id,
            tipo: pergunta.tipo,
            enunciado: pergunta.enunciado,
            unidade: pergunta.unidade,
            min: pergunta.min?.toNumber() ?? null,
            max: pergunta.max?.toNumber() ?? null,
          },
        },
      ];
    });
  }
}
