import { randomUUID } from 'node:crypto';

import { EmailEmUsoError } from './auth.repository';

import type {
  AtivacaoAluno,
  AuthRepository,
  NovaSessao,
  NovoProfissional,
  Sessao,
  Usuario,
} from './auth.repository';
import type { ConvitesRepository } from '../convites/convites.repository';

function copia(usuario: Usuario | undefined): Usuario | null {
  return usuario ? structuredClone(usuario) : null;
}

/**
 * Implementação em memória, PROVISÓRIA até o repositório com Prisma (tabelas
 * usuarios, profissionais e sessoes). Os dados somem ao reiniciar a API.
 * Imita o banco: gera os UUIDs, barra e-mail repetido e nunca apaga registros.
 *
 * Recebe o repositório de convites porque a ativação do aluno marca o convite
 * como usado na mesma operação (no Prisma, tudo numa transação).
 */
export class InMemoryAuthRepository implements AuthRepository {
  private readonly usuarios = new Map<string, Usuario>();

  private readonly sessoes = new Map<string, Sessao>();

  private readonly convites: ConvitesRepository;

  constructor(convites: ConvitesRepository) {
    this.convites = convites;
  }

  async findUsuarioByEmail(email: string): Promise<Usuario | null> {
    return copia([...this.usuarios.values()].find((usuario) => usuario.email === email));
  }

  async findUsuarioById(id: string): Promise<Usuario | null> {
    return copia(this.usuarios.get(id));
  }

  async findUsuarioByAlunoId(alunoId: string): Promise<Usuario | null> {
    return copia([...this.usuarios.values()].find((usuario) => usuario.alunoId === alunoId));
  }

  async profissionalExiste(profissionalId: string): Promise<boolean> {
    return [...this.usuarios.values()].some((item) => item.profissionalId === profissionalId);
  }

  async createProfissional(dados: NovoProfissional): Promise<Usuario> {
    // registroProfissional ficaria na tabela profissionais; o login não usa.
    return this.criarUsuario({
      papel: 'profissional',
      nome: dados.nome,
      email: dados.email,
      senhaHash: dados.senhaHash,
      profissionalId: randomUUID(),
      alunoId: null,
    });
  }

  async ativarAluno(dados: AtivacaoAluno): Promise<Usuario> {
    // Cria o usuário antes de qualquer await: duas ativações ao mesmo tempo não
    // passam as duas (a segunda esbarra no e-mail já usado).
    const usuario = this.criarUsuario({
      papel: 'aluno',
      nome: dados.nome,
      email: dados.email,
      senhaHash: dados.senhaHash,
      profissionalId: null,
      alunoId: dados.alunoId,
    });
    await this.convites.marcarUsado(dados.conviteId, dados.agora);
    return usuario;
  }

  async createSessao(dados: NovaSessao): Promise<Sessao> {
    const sessao: Sessao = { ...dados, id: randomUUID(), revogadoEm: null, criadoEm: new Date() };
    this.sessoes.set(sessao.id, sessao);
    return structuredClone(sessao);
  }

  async findSessaoByTokenHash(tokenHash: string): Promise<Sessao | null> {
    const sessao = [...this.sessoes.values()].find((item) => item.tokenHash === tokenHash);
    return sessao ? structuredClone(sessao) : null;
  }

  async revogarSessao(id: string, agora: Date): Promise<boolean> {
    const sessao = this.sessoes.get(id);
    if (!sessao || sessao.revogadoEm) {
      return false;
    }
    this.sessoes.set(id, { ...sessao, revogadoEm: agora });
    return true;
  }

  async revogarSessoesDoUsuario(usuarioId: string, agora: Date): Promise<number> {
    const abertas = [...this.sessoes.values()].filter(
      (sessao) => sessao.usuarioId === usuarioId && !sessao.revogadoEm,
    );
    abertas.forEach((sessao) => {
      this.sessoes.set(sessao.id, { ...sessao, revogadoEm: agora });
    });
    return abertas.length;
  }

  /** Síncrono de propósito: checar o e-mail e gravar acontecem sem intervalo. */
  private criarUsuario(dados: Omit<Usuario, 'id' | 'ativo' | 'criadoEm'>): Usuario {
    const emUso = [...this.usuarios.values()].some((usuario) => usuario.email === dados.email);
    if (emUso) {
      throw new EmailEmUsoError();
    }

    const usuario: Usuario = { ...dados, id: randomUUID(), ativo: true, criadoEm: new Date() };
    this.usuarios.set(usuario.id, usuario);
    return structuredClone(usuario);
  }
}
