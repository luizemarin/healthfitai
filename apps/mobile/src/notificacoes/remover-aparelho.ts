import { aparelhoLocal } from './aparelho-local';
import { notificacoesApi } from './notificacoes-api';
import { identificacaoDoAluno } from '../questionario/submissoes-api';

/** Ao sair (auth/auth.ts): este aparelho deixa de receber os avisos do aluno. */
export async function removerAparelho(accessToken: string): Promise<void> {
  const quem = identificacaoDoAluno();
  const id = aparelhoLocal.ler();
  if (!quem || !id) {
    return;
  }
  aparelhoLocal.apagar();
  await notificacoesApi.remover(quem, id, accessToken);
}
