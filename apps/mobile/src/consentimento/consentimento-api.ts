import { api, publicApi, unwrap } from '../api/client';

import type { components } from '../api/generated/schema';
import type { Identificacao } from '../questionario/submissoes-api';

/**
 * Chamadas à API de consentimento usadas pelo aluno, tipadas pelo contrato OpenAPI (BE-NFR-01).
 *   GET  /privacidade/termos                → textos em vigor (não precisa de login)
 *   GET  /alunos/:alunoId/consentimentos    → situação de cada termo e histórico
 *   POST /alunos/:alunoId/consentimentos    → aceita um termo, na versão que foi lida
 * As duas últimas exigem o token do login (X-Profissional-Id não vale nelas).
 * Qualquer falha chega como ApiError.
 */
type Schemas = components['schemas'];
export type Termo = Schemas['TermoConsentimento'];
export type TipoTermo = Termo['tipo'];
export type Consentimentos = Schemas['ConsentimentosAluno'];

export const consentimentoApi = {
  termos: async (): Promise<Termo[]> =>
    unwrap(publicApi.GET('/privacidade/termos')).then((lista) => lista.data),

  consentimentos: async ({ alunoId }: Identificacao): Promise<Consentimentos> =>
    unwrap(api.GET('/alunos/{alunoId}/consentimentos', { params: { path: { alunoId } } })),

  aceitar: async ({ alunoId }: Identificacao, { tipo, versao }: Termo): Promise<void> => {
    await unwrap(
      api.POST('/alunos/{alunoId}/consentimentos', {
        params: { path: { alunoId } },
        body: { tipo, versaoTermo: versao, aceito: true },
      }),
    );
  },
};
