import { File, Paths } from 'expo-file-system';

import type { Decisoes } from './consentimento-formato';

/**
 * Lembra no aparelho sobre qual versão de cada termo o aluno já decidiu. A API só guarda aceites:
 * sem isto, quem não aceitou seria perguntado de novo toda vez que abrisse o app.
 *
 * Só evita repetir a pergunta: o que vale como consentimento é o registro da API. Se o
 * armazenamento falhar, o app apenas pergunta outra vez.
 */
function arquivo(alunoId: string): File {
  return new File(Paths.document, `consentimento-${alunoId}.json`);
}

function versao(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export const decisaoLocal = {
  ler: (alunoId: string): Decisoes => {
    try {
      const file = arquivo(alunoId);
      if (!file.exists) {
        return {};
      }
      const salvo = JSON.parse(file.textSync()) as Record<string, unknown> | null;
      const saude = versao(salvo?.['saude']);
      const fotos = versao(salvo?.['fotos']);
      return { ...(saude && { saude }), ...(fotos && { fotos }) };
    } catch (error) {
      console.warn('[consentimento] Não foi possível ler as decisões do aparelho.', error);
      return {};
    }
  },

  /** Soma às decisões já guardadas (os outros termos continuam como estavam). */
  gravar: (alunoId: string, decisoes: Decisoes): void => {
    try {
      const todas = { ...decisaoLocal.ler(alunoId), ...decisoes };
      const file = arquivo(alunoId);
      if (!file.exists) {
        file.create();
      }
      file.writeSync(JSON.stringify(todas));
    } catch (error) {
      console.warn('[consentimento] Não foi possível guardar as decisões no aparelho.', error);
    }
  },
};
