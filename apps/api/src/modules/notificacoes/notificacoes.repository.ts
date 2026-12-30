/**
 * Contrato de acesso a dados das notificações: fila (DB-020) e celulares que
 * recebem push. A implementação no PostgreSQL fica em
 * notificacoes.prisma-repository.ts.
 */

export type CanalNotificacao = 'email' | 'push';

/**
 * pendente → esperando a vez (agendadaPara) · enviando → reservada pelo worker
 * enviada  → o provedor aceitou              · falhou   → desistiu (ver ultimoErro)
 */
export type StatusNotificacao = 'pendente' | 'enviando' | 'enviada' | 'falhou';

export interface Notificacao {
  id: string;
  /** null = destinatário ainda sem conta (ex.: convite do aluno). */
  usuarioId: string | null;
  canal: CanalNotificacao;
  /** E-mail ou token de push. */
  destino: string;
  template: string;
  /** Dados do template. Esvaziado no fim do envio: pode conter link com token. */
  payload: unknown;
  status: StatusNotificacao;
  tentativas: number;
  provedorId: string | null;
}

export interface NovaNotificacao {
  usuarioId: string | null;
  canal: CanalNotificacao;
  destino: string;
  template: string;
  payload: Record<string, string>;
  /** Não sai antes desta data. */
  agendadaPara: Date;
}

export interface DispositivoPush {
  id: string;
  usuarioId: string;
  token: string;
  criadoEm: Date;
}

export interface NotificacoesRepository {
  // ─── Fila ─────────────────────────────────────────────────────────────────
  enfileirar: (notificacoes: NovaNotificacao[]) => Promise<void>;
  /**
   * Reserva as próximas da fila (→ enviando, +1 tentativa). Duas APIs ao mesmo
   * tempo nunca pegam a mesma. Inclui as que ficaram em "enviando" desde antes de
   * `presasDesde` (a API caiu no meio do envio).
   */
  reservarLote: (agora: Date, presasDesde: Date, limite: number) => Promise<Notificacao[]>;
  marcarEnviada: (id: string, provedorId: string, agora: Date) => Promise<void>;
  /** Volta para a fila, para sair a partir de `proximaTentativa`. */
  reagendar: (id: string, erro: string, proximaTentativa: Date) => Promise<void>;
  marcarFalha: (id: string, erro: string) => Promise<void>;

  // ─── Recibos de push ──────────────────────────────────────────────────────
  /** Push enviados no período e ainda sem recibo. */
  listSemRecibo: (de: Date, ate: Date, limite: number) => Promise<Notificacao[]>;
  /** `erro` preenchido = a entrega falhou (→ falhou). */
  registrarRecibo: (id: string, erro: string | null, agora: Date) => Promise<void>;

  // ─── Celulares ────────────────────────────────────────────────────────────
  /** Se o token já existir, passa a ser deste usuário. */
  salvarDispositivo: (usuarioId: string, token: string) => Promise<DispositivoPush>;
  listDispositivos: (usuarioId: string) => Promise<DispositivoPush[]>;
  /** Retorna false se não existir ou for de outro usuário. */
  removerDispositivo: (usuarioId: string, id: string) => Promise<boolean>;
  removerDispositivoPorToken: (token: string) => Promise<void>;
}
