import { OpenApiGeneratorV31, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

import { registerAlunosOpenApi } from './modules/alunos/alunos.openapi';
import { registerAuthOpenApi } from './modules/auth/auth.openapi';
import { registerConvitesOpenApi } from './modules/convites/convites.openapi';
import { registerDashboardOpenApi } from './modules/dashboard/dashboard.openapi';
import { registerEvolucaoOpenApi } from './modules/evolucao/evolucao.openapi';
import { registerExerciciosOpenApi } from './modules/exercicios/exercicios.openapi';
import { registerFeedbacksOpenApi } from './modules/feedbacks/feedbacks.openapi';
import { registerFotosOpenApi } from './modules/fotos/fotos.openapi';
import { registerMedidasOpenApi } from './modules/medidas/medidas.openapi';
import { registerNotificacoesOpenApi } from './modules/notificacoes/notificacoes.openapi';
import { registerNutricaoOpenApi } from './modules/nutricao/nutricao.openapi';
import { registerPrivacidadeOpenApi } from './modules/privacidade/privacidade.openapi';
import { registerQuestionariosOpenApi } from './modules/questionarios/questionarios.openapi';
import { registerRespostasOpenApi } from './modules/respostas/respostas.openapi';
import { registerTreinosOpenApi } from './modules/treinos/treinos.openapi';

export type OpenApiDocument = ReturnType<OpenApiGeneratorV31['generateDocument']>;

type OpenApiRegistration = (registry: OpenAPIRegistry) => void;

/**
 * Registro único do contrato OpenAPI de cada módulo (par do routes.ts).
 *
 * Cada módulo documenta suas rotas em src/modules/<modulo>/<modulo>.openapi.ts,
 * exportando register<Modulo>OpenApi(registry), e entra nesta lista.
 * Os schemas Zod usados na validação são os mesmos do contrato (fonte única).
 * Schemas com .meta({ id }) (ex.: ErrorResponse, PaginationMeta) viram components/$ref
 * automaticamente quando referenciados por uma rota; respostas de erro via errorResponses(...).
 */
const registrations: readonly OpenApiRegistration[] = [
  registerAuthOpenApi,
  registerAlunosOpenApi,
  registerConvitesOpenApi,
  registerQuestionariosOpenApi,
  registerRespostasOpenApi,
  registerFeedbacksOpenApi,
  registerFotosOpenApi,
  registerMedidasOpenApi,
  registerEvolucaoOpenApi,
  registerExerciciosOpenApi,
  registerTreinosOpenApi,
  registerDashboardOpenApi,
  registerNutricaoOpenApi,
  registerNotificacoesOpenApi,
  registerPrivacidadeOpenApi,
];

export function createOpenApiDocument(): OpenApiDocument {
  const registry = new OpenAPIRegistry();

  registrations.forEach((register) => {
    register(registry);
  });

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'HealthFitAI API',
      version: '0.1.0',
      description: 'API do HealthFitAI (app do aluno e painel do profissional).',
    },
  });
}
