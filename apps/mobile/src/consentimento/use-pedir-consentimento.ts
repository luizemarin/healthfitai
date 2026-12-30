import { useEffect } from 'react';

import { router } from 'expo-router';

import { consentimentoApi } from './consentimento-api';
import { precisaDecidir } from './consentimento-formato';
import { decisaoLocal } from './decisao-local';
import { identificacaoDoAluno } from '../questionario/submissoes-api';

/**
 * MB-CON-01 · Ao entrar (login ou convite) e ao abrir o app já logado, confere os consentimentos e
 * abre a tela dos termos se faltar decidir algum. Usado uma vez, no _layout.
 *
 * Se a conferência falhar (ex.: sem internet), o app segue normalmente e pergunta na próxima vez.
 */
export function usePedirConsentimento(logado: boolean): void {
  useEffect(() => {
    if (!logado) {
      return undefined;
    }
    const quem = identificacaoDoAluno();
    if (!quem) {
      console.error(
        '[consentimento] EXPO_PUBLIC_ALUNO_ID/EXPO_PUBLIC_PROFISSIONAL_ID não definidas (ver .env.example).',
      );
      return undefined;
    }
    let ativo = true;

    consentimentoApi
      .consentimentos(quem)
      .then((consentimentos) => {
        if (ativo && precisaDecidir(consentimentos, decisaoLocal.ler(quem.alunoId))) {
          router.push('/consentimento');
        }
      })
      .catch((error: unknown) => {
        console.warn('[consentimento] Falha ao conferir os consentimentos.', error);
      });

    return () => {
      ativo = false;
    };
  }, [logado]);
}
