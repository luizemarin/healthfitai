import { File, Paths } from 'expo-file-system';

/**
 * Guarda o id que a API deu a este aparelho, para removê-lo ao sair (MB-NOT-01).
 * Se o armazenamento falhar, o app segue normalmente: só não avisa a API ao sair.
 */
function arquivo(): File {
  return new File(Paths.document, 'dispositivo-push.json');
}

export const aparelhoLocal = {
  ler: (): string | null => {
    try {
      const file = arquivo();
      if (!file.exists) {
        return null;
      }
      const salvo = JSON.parse(file.textSync()) as { id?: unknown } | null;
      return typeof salvo?.id === 'string' ? salvo.id : null;
    } catch (error) {
      console.warn('[notificações] Não foi possível ler o id do aparelho.', error);
      return null;
    }
  },

  gravar: (id: string): void => {
    try {
      const file = arquivo();
      if (!file.exists) {
        file.create();
      }
      file.writeSync(JSON.stringify({ id }));
    } catch (error) {
      console.warn('[notificações] Não foi possível guardar o id do aparelho.', error);
    }
  },

  apagar: (): void => {
    try {
      const file = arquivo();
      if (file.exists) {
        file.delete();
      }
    } catch (error) {
      console.warn('[notificações] Não foi possível apagar o id do aparelho.', error);
    }
  },
};
