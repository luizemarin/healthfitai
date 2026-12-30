import { File, Paths } from 'expo-file-system';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

/**
 * Sessão do aluno (MB-AUT-02): guarda os tokens e avisa quem estiver ouvindo quando ela muda.
 *
 * Persistida no armazenamento seguro do aparelho (Keychain no iOS, Keystore no Android) via
 * expo-secure-store: nunca em AsyncStorage, que é texto aberto. Em memória fica uma cópia para
 * leitura síncrona (client de API e telas).
 */
export interface Session {
  accessToken: string;
  refreshToken: string;
}

type Listener = () => void;

/** Por que a sessão acabou: o aluno saiu ou não deu para renovar (a tela de login avisa). */
export type SessionEndReason = 'logout' | 'expired';

const STORAGE_KEY = 'healthfitai.session';

/**
 * iOS e Android iguais: ao desinstalar o app, o Android apaga o Keystore junto, mas o iOS mantém o
 * Keychain, e o aluno reinstalaria o app já logado. Este arquivo fica na pasta de documentos, que
 * os dois sistemas apagam na desinstalação: se ele não existe, é instalação nova e a sessão antiga
 * (se houver) é descartada.
 */
const MARCA_INSTALACAO = 'instalacao.json';

export function isSession(value: unknown): value is Session {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Session).accessToken === 'string' &&
    typeof (value as Session).refreshToken === 'string'
  );
}

let current: Session | null = null;
let endReason: SessionEndReason | null = null;
const listeners = new Set<Listener>();

// Gravações em fila: um "Sair" logo depois do login nunca é sobrescrito pela gravação anterior.
let gravacoes: Promise<void> = Promise.resolve();

function notify(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

function persist(session: Session | null): void {
  gravacoes = gravacoes
    .then(async () =>
      session ? setItemAsync(STORAGE_KEY, JSON.stringify(session)) : deleteItemAsync(STORAGE_KEY),
    )
    .catch((error: unknown) => {
      // Armazenamento indisponível: a sessão segue só em memória até fechar o app.
      console.warn('[sessão] Não foi possível gravar no armazenamento seguro.', error);
    });
}

function update(session: Session | null): void {
  current = session;
  persist(session);
  notify();
}

/** true na primeira abertura depois de instalar (ou reinstalar) o app; já deixa a marca gravada. */
function instalacaoNova(): boolean {
  const marca = new File(Paths.document, MARCA_INSTALACAO);
  if (marca.exists) {
    return false;
  }
  marca.create();
  marca.writeSync(JSON.stringify({ instaladoEm: new Date().toISOString() }));
  return true;
}

export const sessionStore = {
  get: (): Session | null => current,

  /**
   * Carrega a sessão salva ao abrir o app.
   * Qualquer problema (dado corrompido, armazenamento bloqueado) vira "sem sessão": o aluno
   * só precisa entrar de novo.
   */
  hydrate: async (): Promise<void> => {
    try {
      if (instalacaoNova()) {
        await deleteItemAsync(STORAGE_KEY);
        current = null;
      } else {
        const raw = await getItemAsync(STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        current = isSession(parsed) ? parsed : null;
      }
    } catch (error) {
      console.warn('[sessão] Não foi possível ler a sessão salva.', error);
      current = null;
    }
    notify();
  },

  /** Inicia ou renova a sessão (login, refresh). */
  set: (session: Session): void => {
    endReason = null;
    update(session);
  },

  /** Encerra a sessão. Padrão 'expired' (refresh recusado); o botão Sair passa 'logout'. */
  clear: (reason: SessionEndReason = 'expired'): void => {
    endReason = reason;
    update(null);
  },

  /** Motivo do último encerramento enquanto o app está aberto (null = não houve ou já entrou). */
  endReason: (): SessionEndReason | null => endReason,

  /** Retorna a função para cancelar a inscrição (formato do useSyncExternalStore). */
  subscribe: (listener: Listener): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
