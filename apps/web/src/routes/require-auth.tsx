import { Navigate, Outlet, useLocation } from 'react-router';

import { useSession } from '../session/use-session';

import type { ReactElement } from 'react';

/**
 * FE-AUT-01 · Proteção de rotas: sem sessão, vai para o login lembrando a tela pedida
 * (depois de entrar, volta para ela). Vale também quando a sessão acaba com a tela aberta
 * (Sair ou refresh recusado): useSession avisa e esta rota redireciona.
 */
export function RequireAuth(): ReactElement {
  const session = useSession();
  const { pathname, search } = useLocation();

  if (!session) {
    return <Navigate to="/login" replace state={{ voltarPara: `${pathname}${search}` }} />;
  }
  return <Outlet />;
}
