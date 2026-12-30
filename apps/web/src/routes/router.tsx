import { createBrowserRouter } from 'react-router';

import { DevStatesPage } from './dev-states-page';
import { ErrorPage } from './error-page';
import { HomePage } from './home-page';
import { NotFoundPage } from './not-found-page';
import { PublicLayout } from './public-layout';
import { RequireAuth } from './require-auth';
import { RootLayout } from './root-layout';
import { AlunoFichaPage } from '../features/alunos/aluno-ficha-page';
import { AlunoEditarPage, AlunoNovoPage } from '../features/alunos/aluno-form-page';
import { AlunosListaPage } from '../features/alunos/alunos-lista-page';
import { LoginPage } from '../features/auth/login-page';
import { AvaliacaoNovaPage } from '../features/avaliacoes/avaliacao-nova-page';
import { DashboardAlunoPage } from '../features/dashboard/dashboard-aluno-page';
import { DashboardPage } from '../features/dashboard/dashboard-page';
import { ExercicioEditarPage, ExercicioNovoPage } from '../features/exercicios/exercicio-form-page';
import { ExerciciosListaPage } from '../features/exercicios/exercicios-lista-page';
import { FeedbackAgendarPage } from '../features/feedbacks/feedback-agendar-page';
import { FeedbackDetalhePage } from '../features/feedbacks/feedback-detalhe-page';
import { PosesPage } from '../features/fotos/poses-page';
import { PlanoEditarPage, PlanoNovoPage } from '../features/nutricao/plano-form-page';
import { ModeloEditarPage, ModeloNovoPage } from '../features/questionarios/modelo-form-page';
import { ModelosListaPage } from '../features/questionarios/modelos-lista-page';
import { TreinoEditarPage, TreinoNovoPage } from '../features/treinos/treino-form-page';

import type { RouteObject } from 'react-router';

/** Páginas de apoio ao desenvolvimento: não entram no build de produção. */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [{ path: '_dev/estados', element: <DevStatesPage /> }]
  : [];

/**
 * Mapa de rotas do painel.
 * - Sem login: /login, no PublicLayout.
 * - Com login (FE-AUT-01): tudo dentro do RequireAuth → RootLayout. Cada nova tela entra aqui.
 */
const telasDoPainel: RouteObject[] = [
  { index: true, element: <HomePage /> },
  // Alunos: FE-ALU-01 lista · FE-ALU-02 cadastro/edição · FE-ALU-03/04 ficha com convite e abas
  { path: 'alunos', element: <AlunosListaPage /> },
  { path: 'alunos/novo', element: <AlunoNovoPage /> },
  { path: 'alunos/:id', element: <AlunoFichaPage /> },
  { path: 'alunos/:id/editar', element: <AlunoEditarPage /> },
  // Avaliações: FE-AVA-01 preenchimento (o histórico FE-AVA-02 fica na aba da ficha)
  { path: 'alunos/:id/avaliacoes/nova', element: <AvaliacaoNovaPage /> },
  // Feedbacks: FE-FBK-01 agendar · FE-FBK-03 ler e comentar (o painel FE-FBK-02 fica na aba da ficha)
  { path: 'alunos/:id/feedbacks/agendar', element: <FeedbackAgendarPage /> },
  { path: 'alunos/:id/feedbacks/:feedbackId', element: <FeedbackDetalhePage /> },
  // Treinos: FE-TRE-01 montar/editar (a lista, com duplicar, fica na aba da ficha)
  { path: 'alunos/:id/treinos/novo', element: <TreinoNovoPage /> },
  { path: 'alunos/:id/treinos/:treinoId', element: <TreinoEditarPage /> },
  // Nutrição: FE-NUT-01 criar/editar plano (o plano em uso e o histórico ficam na aba da ficha)
  { path: 'alunos/:id/nutricao/novo', element: <PlanoNovoPage /> },
  { path: 'alunos/:id/nutricao/:planoId', element: <PlanoEditarPage /> },
  // Fotos: FE-FOT-01 poses (a galeria FE-FOT-02 e o comparador FE-FOT-03 ficam na aba da ficha)
  { path: 'fotos/poses', element: <PosesPage /> },
  // Questionários: FE-QST-01 gestão de modelos · FE-QST-02 construtor de perguntas
  { path: 'questionarios', element: <ModelosListaPage /> },
  { path: 'questionarios/novo', element: <ModeloNovoPage /> },
  { path: 'questionarios/:id', element: <ModeloEditarPage /> },
  // Exercícios: FE-EXE-01 biblioteca (listar, cadastrar, editar e excluir)
  { path: 'exercicios', element: <ExerciciosListaPage /> },
  { path: 'exercicios/novo', element: <ExercicioNovoPage /> },
  { path: 'exercicios/:id', element: <ExercicioEditarPage /> },
  // Dashboard: FE-DSH-01 visão consolidada dos alunos e detalhe de frequência e progresso
  { path: 'dashboard', element: <DashboardPage /> },
  { path: 'dashboard/alunos/:id', element: <DashboardAlunoPage /> },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter([
  {
    path: '/',
    // Qualquer tela que quebrar mostra a mensagem amigável em vez de uma página em branco.
    errorElement: <ErrorPage />,
    children: [
      // FE-AUT-01 · Login (já logado, volta para o painel)
      { element: <PublicLayout />, children: [{ path: 'login', element: <LoginPage /> }] },
      // FE-AUT-01 · Proteção de rotas: sem sessão, vai para o login e volta depois de entrar
      {
        element: <RequireAuth />,
        children: [{ element: <RootLayout />, children: telasDoPainel }],
      },
      // Apoio ao desenvolvimento: abre sem login (confere o visual sem a API)
      { element: <RootLayout />, children: devRoutes },
    ],
  },
]);
