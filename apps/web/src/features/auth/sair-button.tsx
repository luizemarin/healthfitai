import { useState } from 'react';

import { authApi } from './auth-api';
import { sessionStore } from '../../session/session-store';

import type { ReactElement } from 'react';

/**
 * FE-AUT-01 · Sair do painel (cabeçalho do AppShell).
 * Encerra a sessão no back e apaga os tokens daqui. Se o back não responder (sem conexão),
 * sai mesmo assim: os tokens são apagados no navegador e a sessão vence sozinha no servidor.
 * Sem sessão, o RequireAuth leva para o login.
 */
export function SairButton(): ReactElement {
  const [saindo, setSaindo] = useState(false);

  const sair = async (): Promise<void> => {
    setSaindo(true);
    const sessao = sessionStore.get();
    if (sessao) {
      try {
        await authApi.sair(sessao.refreshToken);
      } catch (error) {
        console.warn('[sessão] Não foi possível encerrar a sessão no servidor.', error);
      }
    }
    sessionStore.clear('logout');
  };

  return (
    <button
      type="button"
      className="hf-button hf-button--secondary ml-auto"
      disabled={saindo}
      onClick={() => {
        void sair();
      }}
    >
      {saindo ? 'Saindo…' : 'Sair'}
    </button>
  );
}
