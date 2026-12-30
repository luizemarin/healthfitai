import { randomUUID } from 'node:crypto';

import { EmailEmUsoError, statusDaSessao } from './auth.repository';
import { hashSenha, verificarSenha } from './auth.senha';
import { AppError } from '../../shared/errors/app-error';
import { statusDoConvite } from '../convites/convites.repository';
import { gerarToken, hashToken } from '../convites/convites.token';

import type { AuthRepository, Sessao, Usuario } from './auth.repository';
import type { AtivarConviteBody, CadastroProfissionalBody, LoginBody } from './auth.schemas';
import type { AccessTokens } from './auth.tokens';
import type { Aluno, AlunosRepository } from '../alunos/alunos.repository';
import type { Convite, ConvitesRepository } from '../convites/convites.repository';

const DIA_EM_MS = 24 * 60 * 60 * 1000;

/**
 * Erros de negócio do módulo. Cada um tem código próprio para o front decidir o que
 * fazer (ex.: SESSAO_EXPIRADA → voltar ao login) e mensagem pronta para mostrar.
 */
const Erros = {
  emailJaCadastrado: () =>
    new AppError(
      409,
      'EMAIL_EM_USO',
      'Este e-mail já está cadastrado. Entre com sua senha ou use outro e-mail.',
    ),
  emailJaTemAcesso: () =>
    new AppError(
      409,
      'EMAIL_EM_USO',
      'Seu e-mail já tem acesso ao HealthFitAI. Entre com sua senha ou fale com seu profissional.',
    ),
  credenciaisInvalidas: () =>
    new AppError(401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos.'),
  usuarioInativo: () =>
    new AppError(
      403,
      'USUARIO_INATIVO',
      'Seu acesso está desativado. Fale com seu profissional ou com o suporte.',
    ),
  sessaoInvalida: () =>
    new AppError(401, 'SESSAO_INVALIDA', 'Sessão inválida. Faça login novamente.'),
  sessaoExpirada: () =>
    new AppError(401, 'SESSAO_EXPIRADA', 'Sua sessão expirou. Faça login novamente.'),
  conviteInvalido: () =>
    new AppError(
      404,
      'CONVITE_INVALIDO',
      'Link de convite inválido. Confira se o link está completo ou peça um novo ao seu profissional.',
    ),
  conviteExpirado: () =>
    new AppError(
      409,
      'CONVITE_EXPIRADO',
      'Este link de convite expirou. Peça um novo ao seu profissional.',
    ),
  conviteRevogado: () =>
    new AppError(
      409,
      'CONVITE_REVOGADO',
      'Este link de convite foi cancelado. Peça um novo ao seu profissional.',
    ),
  conviteUsado: () =>
    new AppError(
      409,
      'CONVITE_JA_USADO',
      'Este link de convite já foi usado. Entre com seu e-mail e senha.',
    ),
  acessoJaAtivado: () =>
    new AppError(
      409,
      'ACESSO_JA_ATIVADO',
      'Seu acesso já foi ativado. Entre com seu e-mail e senha.',
    ),
  alunoInativo: () =>
    new AppError(
      409,
      'ALUNO_INATIVO',
      'Seu cadastro está inativo no momento. Fale com seu profissional.',
    ),
  alunoSemEmail: () =>
    new AppError(
      409,
      'ALUNO_SEM_EMAIL',
      'Seu cadastro está sem e-mail, que é o seu login. Peça ao seu profissional para cadastrar ' +
        'seu e-mail e enviar um novo convite.',
    ),
};

export interface AuthConfig {
  /** Validade do refresh token (sessão), em dias. */
  refreshTokenValidadeDias: number;
}

/** Sessão recém-aberta: os tokens puros só existem nesta resposta. */
export interface SessaoAberta {
  usuario: Usuario;
  accessToken: string;
  accessTokenExpiraEm: Date;
  refreshToken: string;
  refreshTokenExpiraEm: Date;
}

/** Convite pronto para ativar: o aluno e o e-mail que vira login. */
export interface ConviteParaAtivacao {
  convite: Convite;
  aluno: Aluno;
  email: string;
}

/**
 * Autenticação.
 *   BE-AUT-01 · cadastrarProfissional, login (vale para profissional e aluno)
 *   BE-AUT-02 · validarConvite, ativarConvite (aluno cria a senha pelo link)
 *   BE-AUT-03 · renovar (refresh com rotação), logout, logoutTodos
 *
 * Sessão = access token (JWT curto, não fica no banco) + refresh token (aleatório,
 * guardado só como hash em sessoes). Cada refresh revoga a sessão usada e abre outra.
 */
export class AuthService {
  private readonly repository: AuthRepository;

  private readonly alunos: AlunosRepository;

  private readonly convites: ConvitesRepository;

  private readonly accessTokens: AccessTokens;

  private readonly config: AuthConfig;

  /** Hash de uma senha que ninguém conhece (ver login). Calculado uma vez, quando preciso. */
  private hashFicticio: Promise<string> | undefined;

  constructor(
    repository: AuthRepository,
    alunos: AlunosRepository,
    convites: ConvitesRepository,
    accessTokens: AccessTokens,
    config: AuthConfig,
  ) {
    this.repository = repository;
    this.alunos = alunos;
    this.convites = convites;
    this.accessTokens = accessTokens;
    this.config = config;
  }

  // ─── BE-AUT-01 ─────────────────────────────────────────────────────────────

  async cadastrarProfissional(dados: CadastroProfissionalBody): Promise<SessaoAberta> {
    let usuario: Usuario;
    try {
      usuario = await this.repository.createProfissional({
        nome: dados.nome,
        email: dados.email,
        senhaHash: await hashSenha(dados.senha),
        registroProfissional: dados.registroProfissional ?? null,
      });
    } catch (error) {
      throw error instanceof EmailEmUsoError ? Erros.emailJaCadastrado() : error;
    }

    return this.abrirSessao(usuario);
  }

  /**
   * Mesma resposta para e-mail inexistente e senha errada: não revela quem tem conta.
   * Usuário inexistente também passa pela verificação de senha, para o tempo de
   * resposta não denunciar se o e-mail existe.
   */
  async login({ email, senha }: LoginBody): Promise<SessaoAberta> {
    const usuario = await this.repository.findUsuarioByEmail(email);
    const senhaConfere = await verificarSenha(
      senha,
      usuario?.senhaHash ?? (await this.obterHashFicticio()),
    );

    if (!usuario || !senhaConfere) {
      throw Erros.credenciaisInvalidas();
    }
    if (!usuario.ativo) {
      throw Erros.usuarioInativo();
    }

    return this.abrirSessao(usuario);
  }

  // ─── BE-AUT-02 ─────────────────────────────────────────────────────────────

  /** Confere o link antes de o app pedir a senha (mesmas regras da ativação). */
  async validarConvite(token: string): Promise<ConviteParaAtivacao> {
    return this.buscarConviteParaAtivacao(token, new Date());
  }

  /** Aluno define a senha pelo link: cria o login, usa o convite e já entra no app. */
  async ativarConvite({ token, senha }: AtivarConviteBody): Promise<SessaoAberta> {
    const agora = new Date();
    const { convite, aluno, email } = await this.buscarConviteParaAtivacao(token, agora);

    let usuario: Usuario;
    try {
      usuario = await this.repository.ativarAluno({
        alunoId: aluno.id,
        conviteId: convite.id,
        nome: aluno.nome,
        email,
        senhaHash: await hashSenha(senha),
        agora,
      });
    } catch (error) {
      throw error instanceof EmailEmUsoError ? Erros.emailJaTemAcesso() : error;
    }

    return this.abrirSessao(usuario);
  }

  // ─── BE-AUT-03 ─────────────────────────────────────────────────────────────

  /**
   * Troca o refresh token por uma sessão nova (rotação: o token usado deixa de valer).
   * Se chegar um refresh token JÁ REVOGADO, alguém pode ter copiado o token: por
   * segurança, todas as sessões do usuário são encerradas e ele entra de novo.
   */
  async renovar(refreshToken: string): Promise<SessaoAberta> {
    const agora = new Date();
    const sessao = await this.repository.findSessaoByTokenHash(hashToken(refreshToken));
    if (!sessao) {
      throw Erros.sessaoInvalida();
    }

    const status = statusDaSessao(sessao, agora);
    if (status === 'revogada') {
      await this.repository.revogarSessoesDoUsuario(sessao.usuarioId, agora);
      throw Erros.sessaoInvalida();
    }
    if (status === 'expirada') {
      throw Erros.sessaoExpirada();
    }

    const usuario = await this.repository.findUsuarioById(sessao.usuarioId);
    if (!usuario) {
      throw Erros.sessaoInvalida();
    }
    if (!usuario.ativo) {
      await this.repository.revogarSessao(sessao.id, agora);
      throw Erros.usuarioInativo();
    }

    // Duas renovações simultâneas com o mesmo token: só a primeira vale.
    const revogou = await this.repository.revogarSessao(sessao.id, agora);
    if (!revogou) {
      throw Erros.sessaoInvalida();
    }

    return this.abrirSessao(usuario);
  }

  /**
   * Encerra a sessão do refresh token. Idempotente: token desconhecido, vencido ou já
   * revogado não é erro (o objetivo, "não estar logado", já foi atingido).
   */
  async logout(refreshToken: string): Promise<void> {
    const sessao = await this.repository.findSessaoByTokenHash(hashToken(refreshToken));
    if (sessao) {
      await this.repository.revogarSessao(sessao.id, new Date());
    }
  }

  /** "Sair de todos os dispositivos": exige uma sessão ativa para provar quem é o usuário. */
  async logoutTodos(refreshToken: string): Promise<void> {
    const agora = new Date();
    const sessao = await this.buscarSessaoAtiva(refreshToken, agora);
    await this.repository.revogarSessoesDoUsuario(sessao.usuarioId, agora);
  }

  // ─── Apoio ─────────────────────────────────────────────────────────────────

  private async abrirSessao(usuario: Usuario): Promise<SessaoAberta> {
    const agora = new Date();
    const refreshToken = gerarToken();
    const sessao = await this.repository.createSessao({
      usuarioId: usuario.id,
      tokenHash: hashToken(refreshToken),
      expiraEm: new Date(agora.getTime() + this.config.refreshTokenValidadeDias * DIA_EM_MS),
    });

    const access = await this.accessTokens.gerar(
      {
        usuarioId: usuario.id,
        sessaoId: sessao.id,
        papel: usuario.papel,
        profissionalId: usuario.profissionalId,
        alunoId: usuario.alunoId,
      },
      agora,
    );

    return {
      usuario,
      accessToken: access.token,
      accessTokenExpiraEm: access.expiraEm,
      refreshToken,
      refreshTokenExpiraEm: sessao.expiraEm,
    };
  }

  private async buscarSessaoAtiva(refreshToken: string, agora: Date): Promise<Sessao> {
    const sessao = await this.repository.findSessaoByTokenHash(hashToken(refreshToken));
    if (!sessao || statusDaSessao(sessao, agora) === 'revogada') {
      throw Erros.sessaoInvalida();
    }
    if (statusDaSessao(sessao, agora) === 'expirada') {
      throw Erros.sessaoExpirada();
    }
    return sessao;
  }

  /** Todas as checagens do link, na ordem em que o aluno precisa saber do problema. */
  private async buscarConviteParaAtivacao(
    token: string,
    agora: Date,
  ): Promise<ConviteParaAtivacao> {
    const convite = await this.convites.findByTokenHash(hashToken(token));
    if (!convite) {
      throw Erros.conviteInvalido();
    }

    const status = statusDoConvite(convite, agora);
    if (status === 'usado') {
      throw Erros.conviteUsado();
    }
    if (status === 'revogado') {
      throw Erros.conviteRevogado();
    }
    if (status === 'expirado') {
      throw Erros.conviteExpirado();
    }

    const aluno = await this.alunos.findByIdSemProfissional(convite.alunoId);
    if (!aluno) {
      // Convite sempre aponta para um aluno (FK); se não achar, é bug → 500 no log.
      throw new Error(`Aluno ${convite.alunoId} do convite ${convite.id} não encontrado.`);
    }
    if (!aluno.ativo) {
      throw Erros.alunoInativo();
    }
    if (await this.repository.findUsuarioByAlunoId(aluno.id)) {
      throw Erros.acessoJaAtivado();
    }
    if (!aluno.email) {
      throw Erros.alunoSemEmail();
    }

    return { convite, aluno, email: aluno.email };
  }

  private async obterHashFicticio(): Promise<string> {
    this.hashFicticio ??= hashSenha(randomUUID());
    return this.hashFicticio;
  }
}
