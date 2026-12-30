import { PrivacidadeError } from './privacidade.repository';
import { diaDoBanco, diaParaBanco, travarAluno } from '../../shared/db/apoio';

import type {
  Agente,
  Consentimento,
  DadosDoAluno,
  Exclusao,
  NovoConsentimento,
  PrivacidadeRepository,
} from './privacidade.repository';
import type { TipoTermo } from './privacidade.termos';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

/** A exclusão passa por muitas tabelas: o limite padrão do Prisma (5 s) é curto. */
const EXCLUSAO_TEMPO_MAXIMO_MS = 30_000;

/** A data de nascimento é obrigatória no banco: esta deixa claro que não é a verdadeira. */
const NASCIMENTO_ANONIMO = '1900-01-01';

/** Tudo o que pertence ao aluno, com os nomes no lugar dos ids. */
const TUDO_DO_ALUNO = {
  responsaveis: { orderBy: { criadoEm: 'asc' } },
  consentimentos: { orderBy: { aceitoEm: 'asc' } },
  submissoes: {
    orderBy: { criadoEm: 'asc' },
    include: {
      modelo: { select: { nome: true, tipo: true } },
      respostas: {
        orderBy: { pergunta: { ordem: 'asc' } },
        include: { pergunta: { select: { enunciado: true, unidade: true } } },
      },
      feedbackEnvio: { include: { comentarios: { orderBy: { criadoEm: 'asc' } } } },
    },
  },
  registrosPeso: { orderBy: [{ dataRegistro: 'asc' }, { criadoEm: 'asc' }] },
  registrosMedida: {
    orderBy: [{ dataRegistro: 'asc' }, { criadoEm: 'asc' }],
    include: { tipo: { select: { nome: true, unidade: true } } },
  },
  fotos: {
    orderBy: [{ dataRegistro: 'asc' }, { criadoEm: 'asc' }],
    include: { pose: { select: { nome: true } } },
  },
  treinos: {
    orderBy: { criadoEm: 'asc' },
    include: {
      itens: { orderBy: { ordem: 'asc' }, include: { exercicio: { select: { nome: true } } } },
    },
  },
  execucoesTreino: {
    orderBy: { iniciadoEm: 'asc' },
    include: {
      treino: { select: { nome: true } },
      series: {
        orderBy: [{ criadoEm: 'asc' }, { serie: 'asc' }],
        include: { exercicio: { select: { nome: true } } },
      },
    },
  },
  planosNutricionais: {
    orderBy: { criadoEm: 'asc' },
    include: { itens: { orderBy: { ordem: 'asc' } } },
  },
} as const satisfies Prisma.AlunoInclude;

type LinhaAluno = Prisma.AlunoGetPayload<{ include: typeof TUDO_DO_ALUNO }>;
type LinhaResposta = LinhaAluno['submissoes'][number]['respostas'][number];

/** Cada resposta usa uma coluna só, conforme o tipo da pergunta (CHECK do DB-010). */
function valorDaResposta(linha: LinhaResposta): string | number | boolean | string[] {
  if (linha.valorJson !== null) {
    return linha.valorJson as string[];
  }
  return linha.valorTexto ?? linha.valorNumero?.toNumber() ?? linha.valorBooleano ?? '';
}

function paraDadosDoAluno(aluno: LinhaAluno): DadosDoAluno {
  return {
    dados: {
      cadastro: {
        nome: aluno.nome,
        sexo: aluno.sexo,
        dataNascimento: diaDoBanco(aluno.dataNascimento),
        email: aluno.email,
        telefone: aluno.telefone,
        ativo: aluno.ativo,
        criadoEm: aluno.criadoEm.toISOString(),
      },
      responsaveis: aluno.responsaveis.map(({ nome, email, telefone, parentesco }) => ({
        nome,
        email,
        telefone,
        parentesco,
      })),
      consentimentos: aluno.consentimentos.map((item) => ({
        tipo: item.tipo,
        versaoTermo: item.versaoTermo,
        concedidoPor: item.concedidoPor,
        aceitoEm: item.aceitoEm.toISOString(),
        revogadoEm: item.revogadoEm?.toISOString() ?? null,
        ip: item.ip,
      })),
      questionarios: aluno.submissoes.map((submissao) => ({
        tipo: submissao.modelo.tipo,
        nome: submissao.modelo.nome,
        status: submissao.status,
        preenchidoPor: submissao.preenchidoPor,
        respondidoEm: submissao.respondidoEm?.toISOString() ?? null,
        respostas: submissao.respostas.map((resposta) => ({
          pergunta: resposta.pergunta.enunciado,
          resposta: valorDaResposta(resposta),
          unidade: resposta.pergunta.unidade,
        })),
        comentarios: (submissao.feedbackEnvio?.comentarios ?? []).map((comentario) => ({
          texto: comentario.texto,
          criadoEm: comentario.criadoEm.toISOString(),
        })),
      })),
      pesos: aluno.registrosPeso.map((registro) => ({
        dataRegistro: diaDoBanco(registro.dataRegistro),
        pesoKg: registro.pesoKg.toNumber(),
        registradoPor: registro.registradoPor,
      })),
      medidas: aluno.registrosMedida.map((registro) => ({
        dataRegistro: diaDoBanco(registro.dataRegistro),
        medida: registro.tipo.nome,
        valor: registro.valor.toNumber(),
        unidade: registro.tipo.unidade,
        registradoPor: registro.registradoPor,
      })),
      treinos: aluno.treinos.map((treino) => ({
        nome: treino.nome,
        ativo: treino.ativo,
        criadoEm: treino.criadoEm.toISOString(),
        exercicios: treino.itens.map((item) => ({
          exercicio: item.exercicio.nome,
          series: item.series,
          repeticoes: item.repeticoes,
          descansoSegundos: item.descansoSegundos,
          cargaKg: item.cargaKg?.toNumber() ?? null,
        })),
      })),
      treinosRealizados: aluno.execucoesTreino.map((execucao) => ({
        treino: execucao.treino.nome,
        iniciadoEm: execucao.iniciadoEm.toISOString(),
        duracaoSegundos: execucao.duracaoSegundos,
        series: execucao.series.map((serie) => ({
          exercicio: serie.exercicio.nome,
          serie: serie.serie,
          repeticoes: serie.repeticoes,
          cargaKg: serie.cargaKg?.toNumber() ?? null,
          descansoSegundos: serie.descansoSegundos,
        })),
      })),
      planosNutricionais: aluno.planosNutricionais.map((plano) => ({
        nome: plano.nome,
        observacoes: plano.observacoes,
        ativo: plano.ativo,
        criadoEm: plano.criadoEm.toISOString(),
        refeicoes: plano.itens.map((item) => ({
          refeicao: item.refeicao,
          horario: item.horario?.toISOString().slice(11, 16) ?? null,
          descricao: item.descricao,
        })),
      })),
    },
    fotos: aluno.fotos.map((foto) => ({
      dataRegistro: diaDoBanco(foto.dataRegistro),
      pose: foto.pose.nome,
      storageKey: foto.storageKey,
    })),
  };
}

/** Apaga o que é só do aluno. A ordem importa: primeiro quem aponta para as outras tabelas. */
async function apagarRegistros(tx: Prisma.TransactionClient, alunoId: string): Promise<void> {
  const doAluno = { where: { alunoId } };

  // Feedbacks e questionários (as respostas caem junto com a submissão).
  await tx.feedbackComentario.deleteMany({ where: { envio: { agendamento: { alunoId } } } });
  await tx.feedbackEnvio.deleteMany({ where: { agendamento: { alunoId } } });
  await tx.feedbackAgendamento.deleteMany(doAluno);
  await tx.submissao.deleteMany(doAluno);
  // Peso, medidas e fotos.
  await tx.registroPeso.deleteMany(doAluno);
  await tx.registroMedida.deleteMany(doAluno);
  await tx.foto.deleteMany(doAluno);
  // Treinos e nutrição (séries, exercícios do treino e refeições caem junto).
  await tx.execucaoTreino.deleteMany(doAluno);
  await tx.treino.deleteMany(doAluno);
  await tx.planoNutricional.deleteMany(doAluno);
  await tx.convite.deleteMany(doAluno);
}

/** Encerra o login: sem sessões, sem senha e com o e-mail livre para um novo cadastro. */
async function anonimizarLogin(tx: Prisma.TransactionClient, usuarioId: string): Promise<void> {
  const doUsuario = { where: { usuarioId } };

  await tx.sessao.deleteMany(doUsuario);
  await tx.dispositivoPush.deleteMany(doUsuario);
  await tx.integracaoExterna.deleteMany(doUsuario);
  await tx.notificacao.deleteMany(doUsuario);
  await tx.usuario.update({
    where: { id: usuarioId },
    data: {
      nome: 'Usuário excluído',
      email: `excluido-${usuarioId}@excluido.invalid`,
      // Não é um hash válido: nenhuma senha confere (auth.senha.ts).
      senhaHash: 'excluida',
      ativo: false,
    },
  });
}

/** Os aceites do responsável ficam como prova; o contato dele, não. */
async function anonimizarResponsaveis(
  tx: Prisma.TransactionClient,
  ids: readonly string[],
): Promise<void> {
  // Um de cada vez: a transação usa uma conexão só.
  await ids.reduce(async (anterior, id) => {
    await anterior;
    await tx.responsavel.update({
      where: { id },
      data: {
        nome: 'Responsável excluído',
        email: `excluido-${id}@excluido.invalid`,
        telefone: '0000000000',
      },
    });
  }, Promise.resolve());
}

/** Privacidade no PostgreSQL (DB-018, DB-019 e os dados do aluno nas demais tabelas). */
export class PrismaPrivacidadeRepository implements PrivacidadeRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // ─── Consentimentos ───────────────────────────────────────────────────────

  async listConsentimentos(alunoId: string): Promise<Consentimento[]> {
    return this.prisma.consentimento.findMany({
      where: { alunoId },
      orderBy: { aceitoEm: 'desc' },
    });
  }

  async aceitar(dados: NovoConsentimento): Promise<Consentimento> {
    const { alunoId, tipo, versaoTermo } = dados;
    return this.prisma.$transaction(async (tx) => {
      // Dois toques seguidos em "aceitar" não criam dois registros.
      await travarAluno(tx, alunoId);
      const ativos = await tx.consentimento.count({
        where: { alunoId, tipo, versaoTermo, revogadoEm: null },
      });
      if (ativos > 0) {
        throw new PrivacidadeError('consentimento_ja_ativo');
      }
      return tx.consentimento.create({
        data: { ...dados, concedidoPor: 'titular', aceitoEm: new Date() },
      });
    });
  }

  async revogar(alunoId: string, tipo: TipoTermo, agora: Date): Promise<Consentimento | null> {
    const revogados = await this.prisma.consentimento.updateManyAndReturn({
      where: { alunoId, tipo, revogadoEm: null },
      data: { revogadoEm: agora },
    });
    return revogados.sort((a, b) => b.aceitoEm.getTime() - a.aceitoEm.getTime())[0] ?? null;
  }

  // ─── Exportação ───────────────────────────────────────────────────────────

  async dadosForamExcluidos(alunoId: string): Promise<boolean> {
    const exclusoes = await this.prisma.solicitacaoTitular.count({
      where: { alunoId, tipo: 'exclusao', status: 'concluida' },
    });
    return exclusoes > 0;
  }

  async lerDados(alunoId: string): Promise<DadosDoAluno> {
    const aluno = await this.prisma.aluno.findUniqueOrThrow({
      where: { id: alunoId },
      include: TUDO_DO_ALUNO,
    });
    return paraDadosDoAluno(aluno);
  }

  async registrarExportacao(alunoId: string, solicitante: Agente, agora: Date): Promise<void> {
    await this.prisma.solicitacaoTitular.create({
      data: {
        alunoId,
        solicitante,
        tipo: 'exportacao',
        status: 'concluida',
        criadoEm: agora,
        concluidoEm: agora,
      },
    });
  }

  // ─── Exclusão ─────────────────────────────────────────────────────────────

  async listArquivos(alunoId: string): Promise<string[]> {
    const fotos = await this.prisma.foto.findMany({
      where: { alunoId },
      select: { storageKey: true, miniaturaKey: true },
    });
    return fotos.flatMap(({ storageKey, miniaturaKey }) =>
      miniaturaKey ? [storageKey, miniaturaKey] : [storageKey],
    );
  }

  async excluirDados(
    alunoId: string,
    solicitante: Agente,
    arquivosApagados: readonly string[],
    agora: Date,
  ): Promise<Exclusao> {
    return this.prisma.$transaction(
      async (tx) => {
        await travarAluno(tx, alunoId);
        const aluno = await tx.aluno.findUniqueOrThrow({
          where: { id: alunoId },
          include: {
            responsaveis: { select: { id: true, email: true } },
            solicitacoesTitular: { where: { tipo: 'exclusao', status: 'concluida' } },
          },
        });
        if (aluno.solicitacoesTitular.length > 0) {
          throw new PrivacidadeError('dados_ja_excluidos');
        }
        // Sem a linha da foto, o arquivo dela ficaria perdido no storage.
        const fotosNovas = await tx.foto.count({
          where: { alunoId, storageKey: { notIn: [...arquivosApagados] } },
        });
        if (fotosNovas > 0) {
          throw new PrivacidadeError('foto_nova');
        }

        await apagarRegistros(tx, alunoId);
        // E-mails enviados quando ainda não havia conta (convites).
        const emails = [aluno.email ?? [], aluno.responsaveis.map(({ email }) => email)].flat();
        await tx.notificacao.deleteMany({ where: { usuarioId: null, destino: { in: emails } } });
        if (aluno.usuarioId) {
          await anonimizarLogin(tx, aluno.usuarioId);
        }
        await anonimizarResponsaveis(
          tx,
          aluno.responsaveis.map(({ id }) => id),
        );
        await tx.consentimento.updateMany({
          where: { alunoId, revogadoEm: null },
          data: { revogadoEm: agora },
        });
        await tx.aluno.update({
          where: { id: alunoId },
          data: {
            nome: 'Aluno excluído',
            dataNascimento: diaParaBanco(NASCIMENTO_ANONIMO),
            email: null,
            telefone: null,
            ativo: false,
          },
        });

        const { id } = await tx.solicitacaoTitular.create({
          data: {
            alunoId,
            solicitante,
            tipo: 'exclusao',
            status: 'concluida',
            criadoEm: agora,
            concluidoEm: agora,
          },
        });
        return { id, solicitante, concluidoEm: agora };
      },
      { timeout: EXCLUSAO_TEMPO_MAXIMO_MS },
    );
  }
}
