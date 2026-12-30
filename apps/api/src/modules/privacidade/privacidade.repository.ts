import type { ExportacaoResponse } from './privacidade.schemas';
import type { TipoTermo } from './privacidade.termos';

/**
 * Contrato de acesso a dados de privacidade: consentimentos (DB-018), pedidos do titular
 * (DB-019) e a leitura/exclusão de tudo o que pertence a um aluno. A implementação no
 * PostgreSQL fica em privacidade.prisma-repository.ts.
 *
 * O service confere antes que quem pede tem acesso ao aluno; aqui tudo é por alunoId.
 */

/** Quem age: o próprio aluno ou o responsável legal (aluno menor de idade). */
export type Agente = 'titular' | 'responsavel';

export interface Consentimento {
  id: string;
  /** saude e fotos (privacidade.termos.ts); o banco aceita outros tipos. */
  tipo: string;
  concedidoPor: Agente;
  versaoTermo: string;
  aceitoEm: Date;
  /** null = continua valendo. */
  revogadoEm: Date | null;
}

export interface NovoConsentimento {
  alunoId: string;
  tipo: TipoTermo;
  versaoTermo: string;
  ip: string;
}

export interface Exclusao {
  id: string;
  solicitante: Agente;
  concluidoEm: Date;
}

/** Foto na exportação: o service troca a chave por um link temporário. */
export interface FotoExportada {
  dataRegistro: string;
  pose: string;
  storageKey: string;
}

export interface DadosDoAluno {
  dados: Omit<ExportacaoResponse, 'geradoEm' | 'fotos'>;
  fotos: FotoExportada[];
}

/**
 * consentimento_ja_ativo → o aluno já aceitou esta versão do termo
 * dados_ja_excluidos     → os dados do aluno já foram excluídos
 * foto_nova              → chegou uma foto enquanto a exclusão acontecia
 */
export type MotivoPrivacidade = 'consentimento_ja_ativo' | 'dados_ja_excluidos' | 'foto_nova';

/** Lançado quando a gravação não pode acontecer. O service traduz em 409 para o cliente. */
export class PrivacidadeError extends Error {
  public readonly motivo: MotivoPrivacidade;

  constructor(motivo: MotivoPrivacidade) {
    super(`Operação de privacidade recusada: ${motivo}`);
    this.name = 'PrivacidadeError';
    this.motivo = motivo;
  }
}

export interface PrivacidadeRepository {
  /** Todos os aceites do aluno, do mais novo para o mais antigo. */
  listConsentimentos: (alunoId: string) => Promise<Consentimento[]>;
  /** Grava o aceite dado pelo próprio aluno. @throws PrivacidadeError (consentimento_ja_ativo) */
  aceitar: (dados: NovoConsentimento) => Promise<Consentimento>;
  /** Revoga os aceites ativos do tipo. Retorna o mais novo, ou null se não havia nenhum. */
  revogar: (alunoId: string, tipo: TipoTermo, agora: Date) => Promise<Consentimento | null>;

  dadosForamExcluidos: (alunoId: string) => Promise<boolean>;
  /** Lê tudo o que o sistema guarda sobre o aluno. */
  lerDados: (alunoId: string) => Promise<DadosDoAluno>;
  /** Registra que a exportação foi pedida e atendida. */
  registrarExportacao: (alunoId: string, solicitante: Agente, agora: Date) => Promise<void>;

  /** Chaves de todos os arquivos (fotos e miniaturas) do aluno no storage. */
  listArquivos: (alunoId: string) => Promise<string[]>;
  /**
   * Apaga ou anonimiza os dados do aluno em todas as tabelas e registra o pedido, numa
   * transação (ou tudo, ou nada). `arquivosApagados` = chaves já removidas do storage.
   * @throws PrivacidadeError (dados_ja_excluidos ou foto_nova)
   */
  excluirDados: (
    alunoId: string,
    solicitante: Agente,
    arquivosApagados: readonly string[],
    agora: Date,
  ) => Promise<Exclusao>;
}
