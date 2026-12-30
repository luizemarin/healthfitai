import { VersaoDesatualizadaError } from './questionarios.repository';
import { contendo, semUndefined } from '../../shared/db/apoio';

import type {
  EdicaoModelo,
  FiltrosListagemModelos,
  ModeloQuestionario,
  NovaPergunta,
  NovoModelo,
  PaginaModelos,
  Pergunta,
  QuestionariosRepository,
  ResumoVersao,
  TipoModelo,
  VersaoModelo,
} from './questionarios.repository';
import type {
  ModeloQuestionario as LinhaModelo,
  Pergunta as LinhaPergunta,
  PrismaClient,
} from '../../generated/prisma/client';

function paraPergunta(linha: LinhaPergunta): Pergunta {
  return {
    id: linha.id,
    ordem: linha.ordem,
    tipo: linha.tipo,
    enunciado: linha.enunciado,
    obrigatoria: linha.obrigatoria,
    exibirEvolucao: linha.exibirEvolucao,
    // O banco garante que é uma lista de textos (CHECK do DB-008).
    opcoes: linha.opcoes as string[] | null,
    unidade: linha.unidade,
    min: linha.min?.toNumber() ?? null,
    max: linha.max?.toNumber() ?? null,
  };
}

function paraBanco({ opcoes, ...pergunta }: NovaPergunta, versao: number) {
  return { ...pergunta, versao, ...(opcoes && { opcoes }) };
}

/** O profissional vê os modelos dele e os padrão do sistema. */
function visivelPara(profissionalId: string) {
  return { OR: [{ profissionalId }, { profissionalId: null }] };
}

/**
 * Modelos de questionário no PostgreSQL (DB-007 e DB-008). Os modelos padrão
 * vêm do seed (npm run db:seed).
 *
 * BE-QST-04 · Cada pergunta guarda a versão a que pertence. Editar as perguntas
 * insere a lista nova com a versão seguinte; as antigas nunca mudam.
 */
export class PrismaQuestionariosRepository implements QuestionariosRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create({ perguntas, ...dados }: NovoModelo): Promise<ModeloQuestionario> {
    const linha = await this.prisma.modeloQuestionario.create({
      data: {
        ...dados,
        perguntas: { create: perguntas.map((pergunta) => paraBanco(pergunta, 1)) },
      },
    });
    return this.montar(linha);
  }

  async findById(profissionalId: string, id: string): Promise<ModeloQuestionario | null> {
    const linha = await this.prisma.modeloQuestionario.findFirst({
      where: { id, ...visivelPara(profissionalId) },
    });
    return linha && this.montar(linha);
  }

  async list(profissionalId: string, filtros: FiltrosListagemModelos): Promise<PaginaModelos> {
    const { q, tipo, ativo, sort, skip, take } = filtros;
    const where = {
      ...visivelPara(profissionalId),
      ...semUndefined({ tipo, ativo }),
      ...(q !== undefined && { nome: contendo(q) }),
    };

    const [linhas, total] = await Promise.all([
      this.prisma.modeloQuestionario.findMany({
        where,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ [sort.field]: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.modeloQuestionario.count({ where }),
    ]);
    return { items: await this.comPerguntas(linhas), total };
  }

  async update(
    profissionalId: string,
    id: string,
    { nome, sexoAlvo, versaoEsperada, novasPerguntas }: EdicaoModelo,
  ): Promise<ModeloQuestionario | null> {
    const versao = novasPerguntas ? versaoEsperada + 1 : versaoEsperada;

    const linha = await this.prisma.$transaction(async (tx) => {
      // Só altera se a versão ainda for a que o profissional abriu.
      const [atualizada] = await tx.modeloQuestionario.updateManyAndReturn({
        where: { id, profissionalId, versao: versaoEsperada },
        data: { nome, sexoAlvo, versao },
      });
      if (atualizada && novasPerguntas) {
        await tx.pergunta.createMany({
          data: novasPerguntas.map((item) => ({ ...paraBanco(item, versao), modeloId: id })),
        });
      }
      return atualizada;
    });
    if (linha) {
      return this.montar(linha);
    }

    const atual = await this.prisma.modeloQuestionario.findFirst({ where: { id, profissionalId } });
    if (atual) {
      throw new VersaoDesatualizadaError(atual.versao);
    }
    return null;
  }

  async definirAtivo(
    profissionalId: string,
    id: string,
    ativo: boolean,
  ): Promise<ModeloQuestionario | null> {
    const [linha] = await this.prisma.modeloQuestionario.updateManyAndReturn({
      where: { id, profissionalId },
      data: { ativo },
    });
    return linha ? this.montar(linha) : null;
  }

  async listAtivosPorTipo(profissionalId: string, tipo: TipoModelo): Promise<ModeloQuestionario[]> {
    const linhas = await this.prisma.modeloQuestionario.findMany({
      where: { ...visivelPara(profissionalId), tipo, ativo: true },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return this.comPerguntas(linhas);
  }

  async listVersoes(modeloId: string): Promise<ResumoVersao[]> {
    const perguntas = await this.prisma.pergunta.findMany({
      where: { modeloId },
      select: { versao: true, criadoEm: true },
      orderBy: { versao: 'desc' },
    });

    // Toda versão tem pelo menos uma pergunta: agrupar as perguntas dá as versões.
    const versoes = new Map<number, ResumoVersao>();
    perguntas.forEach(({ versao, criadoEm }) => {
      const total = versoes.get(versao)?.totalPerguntas ?? 0;
      versoes.set(versao, { numero: versao, criadoEm, totalPerguntas: total + 1 });
    });
    return [...versoes.values()];
  }

  async findVersao(modeloId: string, numero: number): Promise<VersaoModelo | null> {
    const linhas = await this.prisma.pergunta.findMany({
      where: { modeloId, versao: numero },
      orderBy: { ordem: 'asc' },
    });
    const [primeira] = linhas;
    return primeira
      ? { modeloId, numero, perguntas: linhas.map(paraPergunta), criadoEm: primeira.criadoEm }
      : null;
  }

  // ─── Apoio ────────────────────────────────────────────────────────────────

  private async montar(linha: LinhaModelo): Promise<ModeloQuestionario> {
    const versao = await this.findVersao(linha.id, linha.versao);
    return { ...linha, perguntas: versao?.perguntas ?? [] };
  }

  /** Junta cada modelo com as perguntas da versão atual dele, numa consulta só. */
  private async comPerguntas(modelos: LinhaModelo[]): Promise<ModeloQuestionario[]> {
    const linhas = await this.prisma.pergunta.findMany({
      where: { OR: modelos.map(({ id, versao }) => ({ modeloId: id, versao })) },
      orderBy: { ordem: 'asc' },
    });
    return modelos.map((modelo) => ({
      ...modelo,
      perguntas: linhas.filter(({ modeloId }) => modeloId === modelo.id).map(paraPergunta),
    }));
  }
}
