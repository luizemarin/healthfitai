import { useEffect } from 'react';

import { clearLastNotificationResponse, useLastNotificationResponse } from 'expo-notifications';
import { router, usePathname } from 'expo-router';

import { aparelhoLocal } from './aparelho-local';
import { notificacoesApi } from './notificacoes-api';
import { obterTokenPush } from './token-push';
import { identificacaoDoAluno } from '../questionario/submissoes-api';

async function registrarAparelho(): Promise<void> {
  const quem = identificacaoDoAluno();
  if (!quem) {
    console.error(
      '[notificações] EXPO_PUBLIC_ALUNO_ID/EXPO_PUBLIC_PROFISSIONAL_ID não definidas (ver .env.example).',
    );
    return;
  }
  const token = await obterTokenPush();
  if (token) {
    aparelhoLocal.gravar(await notificacoesApi.registrar(quem, token));
  }
}

/**
 * MB-NOT-01 · Push notifications. Usado uma vez, no _layout.
 *   1. Ao entrar e ao abrir o app já logado, registra o token do aparelho na API. Se falhar (ex.:
 *      sem internet), o app segue normalmente e tenta de novo na próxima abertura.
 *   2. Ao tocar na notificação, abre o feedback dela. Vale com o app aberto, em segundo plano ou
 *      fechado; sem sessão, o toque espera o aluno entrar.
 */
export function useNotificacoes(logado: boolean): void {
  const toque = useLastNotificationResponse();
  const telaAtual = usePathname();

  useEffect(() => {
    if (logado) {
      registrarAparelho().catch((error: unknown) => {
        console.warn('[notificações] Falha ao registrar o aparelho.', error);
      });
    }
  }, [logado]);

  useEffect(() => {
    if (!logado || !toque) {
      return;
    }
    // Limpa antes de navegar: o mesmo toque não abre a tela duas vezes.
    clearLastNotificationResponse();

    // Id inválido ou feedback que não existe: a própria tela mostra a mensagem amigável.
    const feedbackId = toque.notification.request.content.data?.['feedbackId'];
    if (typeof feedbackId === 'string' && telaAtual !== `/feedbacks/${feedbackId}`) {
      router.push({ pathname: '/feedbacks/[id]', params: { id: feedbackId } });
    }
  }, [logado, toque, telaAtual]);
}
