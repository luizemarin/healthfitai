/**
 * Sessão do profissional: guarda os tokens e avisa quem estiver ouvindo quando ela muda.
 *
 * É TypeScript puro (sem React) para ser usada tanto pelo client de API quanto pelas telas
 * (via useSession). Persistida no sessionStorage: sobrevive ao F5 e some ao fechar a aba.
 */
export interface Session {
  accessToken: string;
  refreshToken: string;
}

type Listener = () => void;

/** Por que a sessão acabou: a pessoa saiu ou não deu para renovar (a tela de login avisa). */
export type SessionEndReason = 'logout' | 'expired';

const STORAGE_KEY = 'healthfitai.session';

function isSession(value: unknown): value is Session {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Session).accessToken === 'string' &&
    typeof (value as Session).refreshToken === 'string'
  );
}

/** Lê a sessão salva; qualquer problema (storage bloqueado, JSON inválido) vira "sem sessão". */
function load(): Session | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function persist(session: Session | null): void {
  try {
    if (session) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage indisponível (aba anônima, bloqueio): a sessão segue só em memória.
  }
}

let current: Session | null = load();
let endReason: SessionEndReason | null = null;
const listeners = new Set<Listener>();

function update(session: Session | null): void {
  current = session;
  persist(session);
  listeners.forEach((listener) => {
    listener();
  });
}

export const sessionStore = {
  get: (): Session | null => current,

  /** Inicia ou renova a sessão (login, refresh). */
  set: (session: Session): void => {
    endReason = null;
    update(session);
  },

  /** Encerra a sessão. Padrão 'expired' (refresh falhou); o botão Sair passa 'logout'. */
  clear: (reason: SessionEndReason = 'expired'): void => {
    endReason = reason;
    update(null);
  },

  /** Motivo do último encerramento nesta aba (null = não houve ou já entrou de novo). */
  endReason: (): SessionEndReason | null => endReason,

  /** Retorna a função para cancelar a inscrição (formato do useSyncExternalStore). */
  subscribe: (listener: Listener): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
