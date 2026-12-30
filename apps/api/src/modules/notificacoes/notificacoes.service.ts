import { AppError } from '../../shared/errors/app-error';
import { EmailErros } from '../../shared/mensageria/email-sender';

import type { DispositivoPush, NotificacoesRepository } from './notificacoes.repository';
import type { Catalogo } from './notificacoes.templates';
import type { EmailSender } from '../../shared/mensageria/email-sender';
import type { AlunosRepository } from '../alunos/alunos.repository';
import type { AuthRepository } from '../auth/auth.repository';

/** Erros de negócio do módulo (código próprio para o front decidir o que mostrar). */
const Erros = {
  alunoNaoEncontrado: () => AppError.notFound('Aluno não encontrado.'),
  alunoInativo: () =>
    new AppError(
      409,
      'ALUNO_INATIVO',
      'O aluno está inativo. Reative o aluno para ativar as notificações.',
    ),
  alunoSemAcesso: () =>
    new AppError(
      409,
      'ALUNO_SEM_ACESSO',
      'O aluno ainda não ativou o acesso ao app. Ative pelo link de convite para receber notificações.',
    ),
  dispositivoNaoEncontrado: () =>
    AppError.notFound('Este aparelho não está registrado para receber notificações.'),
};

export interface NovoEmail {
  template: string;
  destino: string;
  /** null = destinatário ainda sem conta (ex.: convite do aluno). */
  usuarioId: string | null;
  payload: Record<string, string>;
  /** Padrão: agora. */
  agendadaPara?: Date;
}

export interface NovoPush {
  template: string;
  usuarioId: string;
  payload: Record<string, string>;
  /** Padrão: agora. */
  agendadaPara?: Date;
}

/**
 * Notificações por e-mail e push.
 *   BE-NOT-01 · enfileirarEmail
 *   BE-NOT-02 · enfileirarPush e registro dos celulares do aluno
 *
 * Os outros módulos só ENFILEIRAM (rápido, não depende do provedor). Quem envia e
 * tenta de novo é o worker (notificacoes.envio.ts).
 */
export class NotificacoesService {
  private readonly repository: NotificacoesRepository;

  private readonly alunos: AlunosRepository;

  private readonly auth: AuthRepository;

  private readonly emailSender: EmailSender;

  private readonly catalogo: Catalogo;

  constructor(
    repository: NotificacoesRepository,
    alunos: AlunosRepository,
    auth: AuthRepository,
    emailSender: EmailSender,
    catalogo: Catalogo,
  ) {
    this.repository = repository;
    this.alunos = alunos;
    this.auth = auth;
    this.emailSender = emailSender;
    this.catalogo = catalogo;
  }

  // ─── BE-NOT-01 · E-mail (uso interno dos outros módulos) ──────────────────

  async enfileirarEmail(email: NovoEmail): Promise<void> {
    if (!this.emailSender.configurado) {
      throw EmailErros.naoConfigurado();
    }
    this.conferirTemplate('email', email.template, email.payload);

    await this.repository.enfileirar([{ agendadaPara: new Date(), ...email, canal: 'email' }]);
  }

  // ─── BE-NOT-02 · Push (uso interno dos outros módulos) ────────────────────

  /**
   * Um push para cada celular do usuário. Retorna quantos: 0 = nenhum celular
   * registrado, o que não é erro (o aluno pode não ter permitido notificações).
   */
  async enfileirarPush({ usuarioId, ...push }: NovoPush): Promise<number> {
    this.conferirTemplate('push', push.template, push.payload);

    const dispositivos = await this.repository.listDispositivos(usuarioId);
    if (dispositivos.length > 0) {
      await this.repository.enfileirar(
        dispositivos.map(({ token }) => ({
          agendadaPara: new Date(),
          ...push,
          usuarioId,
          canal: 'push' as const,
          destino: token,
        })),
      );
    }
    return dispositivos.length;
  }

  // ─── BE-NOT-02 · Celulares do aluno ───────────────────────────────────────

  /** Pode ser chamado toda vez que o app abre: o mesmo token não duplica. */
  async registrarDispositivo(
    profissionalId: string,
    alunoId: string,
    token: string,
  ): Promise<DispositivoPush> {
    const aluno = await this.alunos.findById(profissionalId, alunoId);
    if (!aluno) {
      throw Erros.alunoNaoEncontrado();
    }
    if (!aluno.ativo) {
      throw Erros.alunoInativo();
    }
    const usuario = await this.auth.findUsuarioByAlunoId(alunoId);
    if (!usuario) {
      throw Erros.alunoSemAcesso();
    }
    return this.repository.salvarDispositivo(usuario.id, token);
  }

  /** Ao sair do app. Aluno inativo também pode: só deixa de receber. */
  async removerDispositivo(profissionalId: string, alunoId: string, id: string): Promise<void> {
    if (!(await this.alunos.findById(profissionalId, alunoId))) {
      throw Erros.alunoNaoEncontrado();
    }
    const usuario = await this.auth.findUsuarioByAlunoId(alunoId);
    if (!usuario || !(await this.repository.removerDispositivo(usuario.id, id))) {
      throw Erros.dispositivoNaoEncontrado();
    }
  }

  // ─── Apoio ────────────────────────────────────────────────────────────────

  /** Template ou payload errado é bug de quem chamou: falha aqui (500 no log), não no worker. */
  private conferirTemplate(canal: keyof Catalogo, nome: string, payload: unknown): void {
    const template = this.catalogo[canal][nome];
    if (!template) {
      throw new Error(`Template de ${canal} "${nome}" não existe.`);
    }
    try {
      template.montar(payload);
    } catch (error) {
      throw new Error(`Payload inválido para o template de ${canal} "${nome}".`, { cause: error });
    }
  }
}
