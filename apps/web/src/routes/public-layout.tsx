import { Outlet } from 'react-router';

import { ToastProvider } from '../components/feedback/toast';
import { ThemeNotice } from '../components/layout/theme-notice';

import type { ReactElement } from 'react';

/**
 * Moldura das telas sem login (FE-AUT-01): conteúdo centralizado, sem menu.
 * Mantém o aviso de cores (ThemeNotice) e os avisos (toasts), como no RootLayout.
 */
export function PublicLayout(): ReactElement {
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col">
        <ThemeNotice />
        <main className="hf-gutter-x grid flex-1 place-items-center py-lg pb-[calc(theme(spacing.lg)+env(safe-area-inset-bottom))] pt-[calc(theme(spacing.lg)+env(safe-area-inset-top))]">
          <Outlet />
        </main>
      </div>
    </ToastProvider>
  );
}
