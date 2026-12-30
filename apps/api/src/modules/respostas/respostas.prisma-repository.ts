import { SubmissaoFinalizadaError } from './respostas.repository';
import { semUndefined, travarAluno } from '../../shared/db/apoio';

import type {
  AlteracaoResposta,
  FiltrosListagemSubmissoes,
  NovaSubmissao,
  PaginaSubmissoes,
  RespostasRepository,
  Submissao,
  ValorResposta,
} from './respostas.repository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { TipoPergunta } from '../questionarios/questionarios.repository';

/** Submissão com o tipo do modelo e as respostas na ordem do formulário. */
const COMPLETA = {
  modelo: { select: { tipo: true } },
  respostas: {
    include: { pergunta: { select: { tipo: true } } },
    orderBy: { pergunta: { ordem: 'asc' } },
  },
} as const satisfies Prisma.SubmissaoInclude;

type LinhaSubmissao = Prisma.SubmissaoGetPayload<{ include: typeof COMPLETA }>;
type LinhaResposta = LinhaSubmissao['respostas'][number];

/** Cada resposta usa uma coluna só, conforme o tipo da pergunta (CHECK do DB-010). */
function valorParaBanco(valor: ValorResposta, tipo: TipoPergunta | undefined) {
  if (typeof valor === 'boolean') {
    return { valorBooleano: valor };
  }
  if (typeof valor === 'number') {
    return { valorNumero: valor };
  }
  if (Array.isArray(valor)) {
    return { valorJson: valor };
  }
  // Escolha única também fica em valor_json, como lista de um item só.
  return tipo === 'escolha_unica' ? { valorJson: [valor] } : { valorTexto: valor };
}

function valorDoBanco(linha: LinhaResposta): ValorResposta {
  if (linha.valorJson !== null) {
    const opcoes = linha.valorJson as string[];
    return linha.pergunta.tipo === 'escolha_unica' ? opcoes.join() : opcoes;
  }
  const valor = linha.valorTexto ?? linha.valorNumero?.toNumber() ?? linha.valorBooleano;
  if (valor === null) {
    // O CHECK do banco não deixa isso acontecer.
    throw new Error(`Resposta ${linha.id} está sem valor.`);
  }
  return valor;
}

function paraSubmissao({ modelo, respostas, ...linha }: LinhaSubmissao): Submissao {
  return {
    ...linha,
    tipo: modelo.tipo,
    respostas: respostas.map((item) => ({
      perguntaId: item.perguntaId,
      valor: valorDoBanco(item),
    })),
  };
}

/** Submissões e respostas no PostgreSQL (DB-009 e DB-010). */
export class PrismaRespostasRepository implements RespostasRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /** O tipo não é gravado: ele já está no modelo. */
  async create({ tipo: _tipo, ...dados }: NovaSubmissao): Promise<Submissao> {
    const linha = await this.prisma.$transaction(async (tx) => {
      // Dois toques seguidos em "abrir" não criam dois rascunhos do mesmo modelo.
      await travarAluno(tx, dados.alunoId);
      const { alunoId, modeloId } = dados;
      const rascunho = await tx.submissao.findFirst({
        where: { alunoId, modeloId, status: 'rascunho' },
        include: COMPLETA,
      });
      return rascunho ?? tx.submissao.create({ data: dados, include: COMPLETA });
    });
    return paraSubmissao(linha);
  }

  async findById(alunoId: string, id: string): Promise<Submissao | null> {
    const linha = await this.prisma.submissao.findFirst({
      where: { id, alunoId },
      include: COMPLETA,
    });
    return linha && paraSubmissao(linha);
  }

  async findRascunho(alunoId: string, modeloId: string): Promise<Submissao | null> {
    const linha = await this.prisma.submissao.findFirst({
      where: { alunoId, modeloId, status: 'rascunho' },
      include: COMPLETA,
    });
    return linha && paraSubmissao(linha);
  }

  async salvarRespostas(id: string, alteracoes: AlteracaoResposta[]): Promise<Submissao | null> {
    return this.alterarRascunho(id, { atualizadoEm: new Date() }, async (tx) => {
      const perguntaIds = alteracoes.map(({ perguntaId }) => perguntaId);
      const perguntas = await tx.pergunta.findMany({
        where: { id: { in: perguntaIds } },
        select: { id: true, tipo: true },
      });
      const tipos = new Map(perguntas.map((pergunta) => [pergunta.id, pergunta.tipo]));
      // Pergunta repetida no mesmo envio: vale a última.
      const valores = new Map(alteracoes.map(({ perguntaId, valor }) => [perguntaId, valor]));

      // Troca as respostas enviadas (valor null = só apagar). O resto do rascunho não muda.
      await tx.resposta.deleteMany({
        where: { submissaoId: id, perguntaId: { in: perguntaIds } },
      });
      await tx.resposta.createMany({
        data: [...valores].flatMap(([perguntaId, valor]) =>
          valor === null
            ? []
            : [{ submissaoId: id, perguntaId, ...valorParaBanco(valor, tipos.get(perguntaId)) }],
        ),
      });
    });
  }

  async finalizar(id: string, respondidoEm: Date): Promise<Submissao | null> {
    return this.alterarRascunho(id, { status: 'final', respondidoEm });
  }

  async list(alunoId: string, filtros: FiltrosListagemSubmissoes): Promise<PaginaSubmissoes> {
    const { tipo, modeloId, de, ate, sort, skip, take } = filtros;
    const where = {
      alunoId,
      status: 'final' as const,
      ...semUndefined({ modeloId }),
      ...(tipo !== undefined && { modelo: { tipo } }),
      respondidoEm: semUndefined({ gte: de, lte: ate }),
    };

    const [linhas, total] = await Promise.all([
      this.prisma.submissao.findMany({
        where,
        include: COMPLETA,
        // Desempate pelo id: a ordem fica estável entre páginas.
        orderBy: [{ respondidoEm: sort.direction }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.submissao.count({ where }),
    ]);
    return { items: linhas.map(paraSubmissao), total };
  }

  /**
   * Altera a submissão só se ela ainda for rascunho (e trava a linha até o fim da
   * transação: autosave e envio ao mesmo tempo não se misturam).
   */
  private async alterarRascunho(
    id: string,
    data: Prisma.SubmissaoUpdateManyMutationInput,
    gravar?: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<Submissao | null> {
    const linha = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.submissao.updateMany({ where: { id, status: 'rascunho' }, data });
      if (count > 0) {
        await gravar?.(tx);
      }
      const atual = await tx.submissao.findUnique({ where: { id }, include: COMPLETA });
      if (atual && count === 0) {
        throw new SubmissaoFinalizadaError();
      }
      return atual;
    });
    return linha && paraSubmissao(linha);
  }
}
