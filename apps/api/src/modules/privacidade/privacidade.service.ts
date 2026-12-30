import { PrivacidadeError } from './privacidade.repository';
import { TERMOS } from './privacidade.termos';
import { AppError } from '../../shared/errors/app-error';
import { calcularIdade } from '../alunos/alunos.idade';

import type {
  Agente,
  Consentimento,
  Exclusao,
  MotivoPrivacidade,
  PrivacidadeRepository,
} from './privacidade.repository';
import type { AceitarTermoBody, ExportacaoResponse } from './privacidade.schemas';
import type { TipoTermo } from './privacidade.termos';
import type { ObjectStorage } from '../../shared/storage/object-storage';
import type { Aluno, AlunosRepository } from '../alunos/alunos.repository';

const MAIORIDADE = 18;

/** Quem está logado (vem do token de acesso, nunca do que o cliente informa). */
export interface Solicitante {
  profissionalId: string;
  /** null = é o profissional. */
  alunoId: string | null;
}

export interface PrivacidadeConfig {
  /** Validade dos links das fotos na exportação (FOTO_URL_VALIDADE_SEGUNDOS). */
  urlValidadeSegundos: number;
}

export interface SituacaoConsentimento {
  tipo: TipoTermo;
  versaoAtual: string;
  ativo: boolean;
}

export interface ConsentimentosDoAluno {
  situacao: SituacaoConsentimento[];
  historico: Consentimento[];
}

/** Erros de negócio do módulo (código próprio para o front decidir o que mostrar). */
const Erros = {
  alunoNaoEncontrado: () => AppError.notFound('Aluno não encontrado.'),
  alunoInativo: () =>
    new AppError(
      409,
      'ALUNO_INATIVO',
      'Seu cadastro está inativo no momento. Fale com seu profissional.',
    ),
  somenteAluno: () =>
    new AppError(
      403,
      'SOMENTE_ALUNO',
      'Só o próprio aluno pode aceitar ou retirar um consentimento. Peça para ele fazer isso no app.',
    ),
  responsavelNecessario: () =>
    new AppError(
      403,
      'RESPONSAVEL_NECESSARIO',
      'Como você tem menos de 18 anos, quem decide isso é o seu responsável legal. ' +
        'Peça para ele falar com seu profissional.',
    ),
  termoDesatualizado: () =>
    new AppError(
      409,
      'TERMO_DESATUALIZADO',
      'O termo foi atualizado. Leia a versão atual antes de aceitar.',
    ),
  consentimentoJaAtivo: () =>
    new AppError(409, 'CONSENTIMENTO_JA_ATIVO', 'Você já aceitou este termo.'),
  consentimentoNaoAtivo: () =>
    new AppError(
      409,
      'CONSENTIMENTO_NAO_ATIVO',
      'Não há aceite para retirar: este termo não foi aceito ou o aceite já foi retirado.',
    ),
  dadosJaExcluidos: () =>
    new AppError(409, 'DADOS_JA_EXCLUIDOS', 'Os dados deste aluno já foram excluídos.'),
  exclusaoInterrompida: () =>
    new AppError(
      409,
      'EXCLUSAO_INTERROMPIDA',
      'Uma foto foi enviada durante a exclusão, que não foi concluída. Tente excluir novamente.',
    ),
};

const ERRO_POR_MOTIVO: Record<MotivoPrivacidade, () => AppError> = {
  consentimento_ja_ativo: Erros.consentimentoJaAtivo,
  dados_ja_excluidos: Erros.dadosJaExcluidos,
  foto_nova: Erros.exclusaoInterrompida,
};

/** Converte erros conhecidos do repositório em AppError; qualquer outro segue adiante (500). */
function traduzirErro(error: unknown): unknown {
  return error instanceof PrivacidadeError ? ERRO_POR_MOTIVO[error.motivo]() : error;
}

function menorDeIdade(aluno: Aluno): boolean {
  return calcularIdade(aluno.dataNascimento) < MAIORIDADE;
}

/** Em nome de quem é o pedido: o profissional só atende o que o aluno ou o responsável pediu. */
function agenteDoPedido(solicitante: Solicitante, aluno: Aluno): Agente {
  return solicitante.alunoId === null && menorDeIdade(aluno) ? 'responsavel' : 'titular';
}

/**
 * BE-NFR-01 · Privacidade (LGPD).
 *   listarConsentimentos, aceitar, revogar → termo de consentimento
 *   exportar                               → cópia dos dados, a pedido
 *   excluir                                → exclusão dos dados, a pedido
 * Não conhece HTTP/Express.
 */
export class PrivacidadeService {
  private readonly repository: PrivacidadeRepository;

  private readonly alunos: AlunosRepository;

  private readonly storage: ObjectStorage;

  private readonly config: PrivacidadeConfig;

  constructor(
    repository: PrivacidadeRepository,
    alunos: AlunosRepository,
    storage: ObjectStorage,
    config: PrivacidadeConfig,
  ) {
    this.repository = repository;
    this.alunos = alunos;
    this.storage = storage;
    this.config = config;
  }

  // ─── Termo de consentimento ───────────────────────────────────────────────

  async listarConsentimentos(
    solicitante: Solicitante,
    alunoId: string,
  ): Promise<ConsentimentosDoAluno> {
    await this.buscarAluno(solicitante, alunoId);
    const historico = await this.repository.listConsentimentos(alunoId);

    const situacao = Object.values(TERMOS).map(({ tipo, versao }) => ({
      tipo,
      versaoAtual: versao,
      ativo: historico.some(
        (item) => item.tipo === tipo && item.versaoTermo === versao && !item.revogadoEm,
      ),
    }));
    return { situacao, historico };
  }

  /** O aluno envia a versão que leu: se o termo mudou nesse meio-tempo, precisa ler de novo. */
  async aceitar(
    solicitante: Solicitante,
    alunoId: string,
    { tipo, versaoTermo }: AceitarTermoBody,
    ip: string,
  ): Promise<Consentimento> {
    const aluno = await this.alunoQueDecide(solicitante, alunoId);
    if (!aluno.ativo) {
      throw Erros.alunoInativo();
    }
    if (versaoTermo !== TERMOS[tipo].versao) {
      throw Erros.termoDesatualizado();
    }

    try {
      return await this.repository.aceitar({ alunoId, tipo, versaoTermo, ip });
    } catch (error) {
      throw traduzirErro(error);
    }
  }

  /** Aluno inativo também pode: retirar o aceite é um direito a qualquer momento. */
  async revogar(
    solicitante: Solicitante,
    alunoId: string,
    tipo: TipoTermo,
  ): Promise<Consentimento> {
    await this.alunoQueDecide(solicitante, alunoId);

    const consentimento = await this.repository.revogar(alunoId, tipo, new Date());
    if (!consentimento) {
      throw Erros.consentimentoNaoAtivo();
    }
    return consentimento;
  }

  // ─── Exportação e exclusão a pedido ───────────────────────────────────────

  async exportar(solicitante: Solicitante, alunoId: string): Promise<ExportacaoResponse> {
    const aluno = await this.buscarAluno(solicitante, alunoId);
    await this.garantirNaoExcluido(alunoId);

    const { dados, fotos } = await this.repository.lerDados(alunoId);
    const agora = new Date();
    const segundos = this.config.urlValidadeSegundos;
    const expiraEm = new Date(agora.getTime() + segundos * 1000).toISOString();
    const fotosComLink = await Promise.all(
      fotos.map(async ({ dataRegistro, pose, storageKey }) => ({
        dataRegistro,
        pose,
        url: await this.storage.urlDeLeitura(storageKey, segundos),
        expiraEm,
      })),
    );

    await this.repository.registrarExportacao(alunoId, agenteDoPedido(solicitante, aluno), agora);
    return { geradoEm: agora.toISOString(), ...dados, fotos: fotosComLink };
  }

  /**
   * Não tem volta. Apaga os arquivos ANTES do banco: se o storage falhar, nada mudou no
   * banco e basta tentar de novo (as chaves dos arquivos ainda estão lá).
   */
  async excluir(solicitante: Solicitante, alunoId: string): Promise<Exclusao> {
    const aluno = await this.buscarAluno(solicitante, alunoId);
    await this.garantirNaoExcluido(alunoId);
    if (solicitante.alunoId !== null && menorDeIdade(aluno)) {
      throw Erros.responsavelNecessario();
    }

    const arquivos = await this.repository.listArquivos(alunoId);
    if (arquivos.length > 0) {
      await this.storage.apagar(arquivos);
    }

    try {
      return await this.repository.excluirDados(
        alunoId,
        agenteDoPedido(solicitante, aluno),
        arquivos,
        new Date(),
      );
    } catch (error) {
      throw traduzirErro(error);
    }
  }

  // ─── Apoio ────────────────────────────────────────────────────────────────

  /** O profissional acessa os alunos dele; o aluno, só a si mesmo. */
  private async buscarAluno(solicitante: Solicitante, alunoId: string): Promise<Aluno> {
    const outroAluno = solicitante.alunoId !== null && solicitante.alunoId !== alunoId;
    const aluno = outroAluno
      ? null
      : await this.alunos.findById(solicitante.profissionalId, alunoId);
    if (!aluno) {
      throw Erros.alunoNaoEncontrado();
    }
    return aluno;
  }

  /** O consentimento só vale se vier do próprio aluno, maior de idade. */
  private async alunoQueDecide(solicitante: Solicitante, alunoId: string): Promise<Aluno> {
    const aluno = await this.buscarAluno(solicitante, alunoId);
    if (solicitante.alunoId === null) {
      throw Erros.somenteAluno();
    }
    await this.garantirNaoExcluido(alunoId);
    if (menorDeIdade(aluno)) {
      throw Erros.responsavelNecessario();
    }
    return aluno;
  }

  private async garantirNaoExcluido(alunoId: string): Promise<void> {
    if (await this.repository.dadosForamExcluidos(alunoId)) {
      throw Erros.dadosJaExcluidos();
    }
  }
}
