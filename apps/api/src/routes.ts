import { Router } from 'express';

import { PrismaAlunosRepository } from './modules/alunos/alunos.prisma-repository';
import { createAlunosRouter } from './modules/alunos/alunos.routes';
import { PrismaAuthRepository } from './modules/auth/auth.prisma-repository';
import { createAuthRouter } from './modules/auth/auth.routes';
import { AccessTokens } from './modules/auth/auth.tokens';
import { PrismaConvitesRepository } from './modules/convites/convites.prisma-repository';
import { createConvitesRouter } from './modules/convites/convites.routes';
import { PrismaDashboardRepository } from './modules/dashboard/dashboard.prisma-repository';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes';
import { PrismaEvolucaoRepository } from './modules/evolucao/evolucao.prisma-repository';
import { createEvolucaoRouter } from './modules/evolucao/evolucao.routes';
import { PrismaExerciciosRepository } from './modules/exercicios/exercicios.prisma-repository';
import { createExerciciosRouter } from './modules/exercicios/exercicios.routes';
import { PrismaFeedbacksRepository } from './modules/feedbacks/feedbacks.prisma-repository';
import { createFeedbacksRouter } from './modules/feedbacks/feedbacks.routes';
import { FeedbacksService } from './modules/feedbacks/feedbacks.service';
import { PrismaFotosRepository } from './modules/fotos/fotos.prisma-repository';
import { createFotosRouter } from './modules/fotos/fotos.routes';
import { PrismaMedidasRepository } from './modules/medidas/medidas.prisma-repository';
import { createMedidasRouter } from './modules/medidas/medidas.routes';
import { PrismaNotificacoesRepository } from './modules/notificacoes/notificacoes.prisma-repository';
import { createNotificacoesRouter } from './modules/notificacoes/notificacoes.routes';
import { NotificacoesService } from './modules/notificacoes/notificacoes.service';
import { CATALOGO } from './modules/notificacoes/notificacoes.templates';
import { PrismaNutricaoRepository } from './modules/nutricao/nutricao.prisma-repository';
import { createNutricaoRouter } from './modules/nutricao/nutricao.routes';
import { PrismaPrivacidadeRepository } from './modules/privacidade/privacidade.prisma-repository';
import { createPrivacidadeRouter } from './modules/privacidade/privacidade.routes';
import { PrismaQuestionariosRepository } from './modules/questionarios/questionarios.prisma-repository';
import { createQuestionariosRouter } from './modules/questionarios/questionarios.routes';
import { PrismaRespostasRepository } from './modules/respostas/respostas.prisma-repository';
import { createRespostasRouter } from './modules/respostas/respostas.routes';
import { PrismaTreinosRepository } from './modules/treinos/treinos.prisma-repository';
import { createTreinosRouter } from './modules/treinos/treinos.routes';
import { identificarProfissional } from './shared/http/profissional-atual';
import { createEmailSender } from './shared/mensageria/resend-email-sender';
import { createObjectStorage } from './shared/storage/s3-object-storage';

import type { Env } from './config/env';
import type { PrismaClient } from './generated/prisma/client';

/**
 * Registro único das rotas de cada módulo.
 *
 * Camadas (uma pasta por domínio em src/modules/<modulo>/):
 *   <modulo>.routes.ts      → rotas e composição das dependências do módulo
 *   <modulo>.controller.ts  → HTTP: lê a request, chama o serviço, monta a response
 *   <modulo>.service.ts     → regra de negócio, sem conhecer HTTP/Express
 *   <modulo>.repository.ts  → contrato de acesso a dados
 *   <modulo>.prisma-repository.ts → o contrato no PostgreSQL, com Prisma
 *   <modulo>.openapi.ts     → contrato das rotas (registrado em src/openapi.ts)
 * Dependência só para baixo: routes → controller → service → repository.
 * Código transversal (erros, middlewares etc.) fica em src/shared/.
 *
 * Padrões (src/shared/):
 *   Status     → GET/PUT/PATCH 200; POST 201 (204 se não devolve corpo). Um único status de
 *                sucesso por rota. Erros: 400 entrada inválida, 401 autenticação, 403 sem
 *                permissão, 404 não encontrado, 409 conflito com o estado atual.
 *   Erros      → service lança AppError/NotFoundError/...; o errorHandler responde sempre
 *                { error: { code, message, details? } }. Nunca montar resposta de erro na mão.
 *   Validação  → controller chama validateRequest(request, { params, query, body }) com schemas Zod;
 *                os mesmos schemas entram no <modulo>.openapi.ts (+ errorResponses(...)).
 *   Listagens  → query com listQuerySchema(...) (page, pageSize, sort, q, filtros);
 *                resposta com paginate(...) → { data, meta }.
 */
export function createRouter(env: Env, prisma: PrismaClient): Router {
  // Repositórios criados uma vez e compartilhados entre os módulos (ex.: desativar
  // aluno revoga convites). Todos gravam no PostgreSQL.
  const alunos = new PrismaAlunosRepository(prisma);
  const convites = new PrismaConvitesRepository(prisma);
  // Usuários e sessões; ativar o aluno marca o convite como usado (BE-AUT-02).
  const auth = new PrismaAuthRepository(prisma);
  const questionarios = new PrismaQuestionariosRepository(prisma);
  const respostas = new PrismaRespostasRepository(prisma);
  const feedbacks = new PrismaFeedbacksRepository(prisma);
  const fotos = new PrismaFotosRepository(prisma);
  const medidas = new PrismaMedidasRepository(prisma);
  const exercicios = new PrismaExerciciosRepository(prisma);
  const treinos = new PrismaTreinosRepository(prisma);
  const nutricao = new PrismaNutricaoRepository(prisma);
  // Evolução só lê: junta peso/medidas, respostas e questionários.
  const evolucao = new PrismaEvolucaoRepository(prisma);
  // Painel só lê: calcula frequência e carga a partir das execuções de treino.
  const dashboard = new PrismaDashboardRepository(prisma);
  // Consentimentos, exportação e exclusão dos dados do aluno (BE-NFR-01).
  const privacidade = new PrismaPrivacidadeRepository(prisma);
  // Arquivos (fotos): R2/S3 se as variáveis STORAGE_* existirem; senão as rotas de arquivo dão 503.
  const storage = createObjectStorage(env);

  // Fila de e-mail e push (BE-NOT-01/02): os módulos só enfileiram; quem envia é o worker (server.ts).
  const notificacoes = new NotificacoesService(
    new PrismaNotificacoesRepository(prisma),
    alunos,
    auth,
    createEmailSender(env),
    CATALOGO,
  );

  const router = Router();

  router.use(
    createAuthRouter(auth, alunos, convites, {
      jwtSecret: env.JWT_SECRET,
      accessTokenValidadeMinutos: env.ACCESS_TOKEN_VALIDADE_MINUTOS,
      refreshTokenValidadeDias: env.REFRESH_TOKEN_VALIDADE_DIAS,
    }),
  );
  // Daqui para baixo, as rotas são de um profissional (as de autenticação, acima, são públicas).
  const accessTokens = new AccessTokens(env.JWT_SECRET, env.ACCESS_TOKEN_VALIDADE_MINUTOS);
  router.use(identificarProfissional({ accessTokens, auth, alunos }));
  router.use(createAlunosRouter(alunos, convites));
  router.use(
    createConvitesRouter(alunos, convites, {
      urlBase: env.CONVITE_URL_BASE,
      validadeHoras: env.CONVITE_VALIDADE_HORAS,
    }),
  );
  router.use(createQuestionariosRouter(questionarios, alunos));
  // Enviar as respostas de um feedback muda o status dele (BE-FBK-04).
  const feedbacksService = new FeedbacksService(feedbacks, questionarios, alunos);
  router.use(createRespostasRouter(respostas, questionarios, alunos, feedbacksService));
  router.use(createFeedbacksRouter(feedbacks, questionarios, alunos));
  router.use(
    createFotosRouter(fotos, alunos, storage, {
      tamanhoMaximoBytes: env.FOTO_TAMANHO_MAXIMO_MB * 1024 * 1024,
      urlValidadeSegundos: env.FOTO_URL_VALIDADE_SEGUNDOS,
    }),
  );
  router.use(createMedidasRouter(medidas, alunos));
  router.use(createEvolucaoRouter(evolucao, alunos));
  router.use(createExerciciosRouter(exercicios));
  router.use(createTreinosRouter(treinos, alunos, exercicios));
  router.use(createDashboardRouter(dashboard, alunos, exercicios));
  router.use(createNutricaoRouter(nutricao, alunos));
  router.use(createNotificacoesRouter(notificacoes));
  router.use(
    createPrivacidadeRouter(privacidade, alunos, storage, {
      urlValidadeSegundos: env.FOTO_URL_VALIDADE_SEGUNDOS,
    }),
  );

  return router;
}
