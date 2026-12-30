import { api, publicApi, unwrap } from '../api/client';
import { doAluno } from '../questionario/submissoes-api';

import type { Identificacao } from '../questionario/submissoes-api';

/**
 * Chamadas à API do aparelho que recebe push (BE-NOT-02), tipadas pelo contrato OpenAPI.
 *   POST   /alunos/:alunoId/dispositivos-push      → registra o token (o mesmo não duplica)
 *   DELETE /alunos/:alunoId/dispositivos-push/:id  → o aparelho deixa de receber
 * Qualquer falha chega como ApiError (ver api/client.ts).
 */
export const notificacoesApi = {
  /** Devolve o id do aparelho, usado para removê-lo ao sair. */
  registrar: async (quem: Identificacao, token: string): Promise<string> =>
    unwrap(
      api.POST('/alunos/{alunoId}/dispositivos-push', { params: doAluno(quem), body: { token } }),
    ).then(({ id }) => id),

  /** Chamada ao sair, quando a sessão já foi apagada do aparelho: por isso recebe o token de acesso. */
  remover: async (
    quem: Identificacao,
    dispositivoId: string,
    accessToken: string,
  ): Promise<void> => {
    await unwrap(
      publicApi.DELETE('/alunos/{alunoId}/dispositivos-push/{dispositivoId}', {
        params: {
          header: doAluno(quem).header,
          path: { alunoId: quem.alunoId, dispositivoId },
        },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    );
  },
};
