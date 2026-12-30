/**
 * Contrato de acesso a dados da autenticação: usuários (DB-002), profissionais
 * (DB-003) e sessões (DB-006).
 * A implementação no PostgreSQL fica em auth.prisma-repository.ts.
 *
 * Regras que o repositório respeita (iguais às das migrations):
 *   - e-mail único em usuarios, sempre em minúsculas;
 *   - guarda só o hash da senha e o hash do refresh token, nunca o valor puro;
 *   - nada é apagado: logout/rotação só preenchem revogadoEm.
 */

export const PAPEIS = ['profissional', 'aluno'] as const;

export type Papel = (typeof PAPEIS)[number];

export interface Usuario {
  /** UUID. No banco é gerado pelo Postgres (gen_random_uuid()). */
  id: string;
  papel: Papel;
  nome: string;
  email: string;
  senhaHash: string;
  ativo: boolean;
  criadoEm: Date;
  /** Id em profissionais quando papel = profissional; senão null. */
  profissionalId: string | null;
  /** Id em alunos quando papel = aluno; senão null. */
  alunoId: string | null;
}

export interface NovoProfissional {
  nome: string;
  email: string;
  senhaHash: string;
  registroProfissional: string | null;
}

/** Ativação da conta do aluno pelo convite (BE-AUT-02). */
export interface AtivacaoAluno {
  alunoId: string;
  conviteId: string;
  nome: string;
  email: string;
  senhaHash: string;
  agora: Date;
}

export interface Sessao {
  /** UUID. No banco é gerado pelo Postgres (gen_random_uuid()). */
  id: string;
  usuarioId: string;
  /** SHA-256 do refresh token, em hex (64 caracteres). */
  tokenHash: string;
  expiraEm: Date;
  revogadoEm: Date | null;
  criadoEm: Date;
}

export type NovaSessao = Pick<Sessao, 'usuarioId' | 'tokenHash' | 'expiraEm'>;

export type StatusSessao = 'ativa' | 'revogada' | 'expirada';

/** Estado da sessão, calculado pelas datas (igual ao comentário da migration DB-006). */
export function statusDaSessao(sessao: Sessao, agora: Date = new Date()): StatusSessao {
  if (sessao.revogadoEm) {
    return 'revogada';
  }
  return sessao.expiraEm > agora ? 'ativa' : 'expirada';
}

/** Lançado quando o e-mail já pertence a outro usuário. */
export class EmailEmUsoError extends Error {
  constructor() {
    super('Já existe um usuário com este e-mail.');
    this.name = 'EmailEmUsoError';
  }
}

export interface AuthRepository {
  findUsuarioByEmail: (email: string) => Promise<Usuario | null>;
  findUsuarioById: (id: string) => Promise<Usuario | null>;
  /** Usuário (login) já ligado ao aluno, ou null se o aluno ainda não ativou a conta. */
  findUsuarioByAlunoId: (alunoId: string) => Promise<Usuario | null>;
  /** Se existe um profissional com este id (profissional-atual.ts confere a cada requisição). */
  profissionalExiste: (profissionalId: string) => Promise<boolean>;
  /**
   * Cria usuario (papel profissional) + profissional juntos.
   * No Prisma: uma transação. @throws EmailEmUsoError
   */
  createProfissional: (dados: NovoProfissional) => Promise<Usuario>;
  /**
   * Cria usuario (papel aluno), liga em alunos.usuario_id e marca o convite como usado.
   * No Prisma: uma transação (ou as três gravações acontecem, ou nenhuma). @throws EmailEmUsoError
   */
  ativarAluno: (dados: AtivacaoAluno) => Promise<Usuario>;

  createSessao: (dados: NovaSessao) => Promise<Sessao>;
  findSessaoByTokenHash: (tokenHash: string) => Promise<Sessao | null>;
  /** Revoga a sessão se ainda não estiver revogada. Retorna true se revogou agora. */
  revogarSessao: (id: string, agora: Date) => Promise<boolean>;
  /** Revoga todas as sessões não revogadas do usuário. Retorna quantas revogou. */
  revogarSessoesDoUsuario: (usuarioId: string, agora: Date) => Promise<number>;
}
