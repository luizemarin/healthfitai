import {
  aceitarTermoBodySchema,
  alunoParamsSchema,
  consentimentoParamsSchema,
  consentimentoResponseSchema,
  consentimentosResponseSchema,
  excluirDadosBodySchema,
  exclusaoResponseSchema,
  exportacaoResponseSchema,
  listaTermosResponseSchema,
} from './privacidade.schemas';
import { errorResponses } from '../../shared/errors/error.schema';

import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

const TAGS = ['Privacidade (LGPD)'];

function json<T>(schema: T): { 'application/json': { schema: T } } {
  return { 'application/json': { schema } };
}

const SO_COM_LOGIN =
  'Exige o token de acesso do login (no Swagger, botão Authorize); X-Profissional-Id não vale aqui.';

/** Contrato das rotas de privacidade (BE-NFR-01). */
export function registerPrivacidadeOpenApi(registry: OpenAPIRegistry): void {
  const { name: tokenDeAcesso } = registry.registerComponent('securitySchemes', 'tokenDeAcesso', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'O "accessToken" recebido em POST /auth/login.',
  });
  const security = [{ [tokenDeAcesso]: [] }];

  registry.registerPath({
    method: 'get',
    path: '/privacidade/termos',
    tags: TAGS,
    summary: 'Ler os termos de consentimento',
    description:
      'Textos em vigor, prontos para a tela: um para dados de saúde e outro para fotos. ' +
      'Mostre cada um com o próprio checkbox, desmarcado. Não precisa de login.',
    responses: {
      200: { description: 'Termos em vigor.', content: json(listaTermosResponseSchema) },
      ...errorResponses(),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/alunos/{alunoId}/consentimentos',
    tags: TAGS,
    summary: 'Ver consentimentos do aluno',
    description: `Situação de cada termo e histórico de aceites. O aluno vê os seus; o profissional, os dos alunos dele. ${SO_COM_LOGIN}`,
    security,
    request: { params: alunoParamsSchema },
    responses: {
      200: { description: 'Consentimentos.', content: json(consentimentosResponseSchema) },
      ...errorResponses(400, 401, 404),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/alunos/{alunoId}/consentimentos',
    tags: TAGS,
    summary: 'Aceitar termo',
    description: `Registra versão do termo, data, hora e IP. Um termo por chamada. 403 SOMENTE_ALUNO (o profissional não aceita pelo aluno); 403 RESPONSAVEL_NECESSARIO (menor de 18 anos); 409 TERMO_DESATUALIZADO (busque os termos de novo); 409 CONSENTIMENTO_JA_ATIVO; 409 ALUNO_INATIVO; 409 DADOS_JA_EXCLUIDOS. ${SO_COM_LOGIN}`,
    security,
    request: {
      params: alunoParamsSchema,
      body: { required: true, content: json(aceitarTermoBodySchema) },
    },
    responses: {
      201: { description: 'Aceite registrado.', content: json(consentimentoResponseSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/alunos/{alunoId}/consentimentos/{tipo}/revogar',
    tags: TAGS,
    summary: 'Retirar aceite',
    description: `O aceite fica no histórico, com a data em que foi retirado. 403 SOMENTE_ALUNO; 403 RESPONSAVEL_NECESSARIO; 409 CONSENTIMENTO_NAO_ATIVO; 409 DADOS_JA_EXCLUIDOS. ${SO_COM_LOGIN}`,
    security,
    request: { params: consentimentoParamsSchema },
    responses: {
      201: { description: 'Aceite retirado.', content: json(consentimentoResponseSchema) },
      ...errorResponses(400, 401, 403, 404, 409),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/alunos/{alunoId}/dados/exportar',
    tags: TAGS,
    summary: 'Exportar dados do aluno',
    description: `Cópia dos dados do aluno, em JSON. O pedido fica registrado. Os links das fotos valem poucos minutos: baixe logo. O profissional usa esta rota para atender um pedido do aluno ou do responsável. 409 DADOS_JA_EXCLUIDOS; 503 STORAGE_NAO_CONFIGURADO / STORAGE_INDISPONIVEL (só se houver fotos). ${SO_COM_LOGIN}`,
    security,
    request: { params: alunoParamsSchema },
    responses: {
      201: { description: 'Dados do aluno.', content: json(exportacaoResponseSchema) },
      ...errorResponses(400, 401, 404, 409, 503),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/alunos/{alunoId}/dados/excluir',
    tags: TAGS,
    summary: 'Excluir dados do aluno (não tem volta)',
    description: `Apaga questionários, medidas, fotos, treinos e planos, encerra o login e anonimiza o cadastro. Ficam só os aceites e o registro dos pedidos, como prova. O aluno maior de idade exclui os próprios dados; o profissional usa esta rota para atender um pedido do aluno ou do responsável. 403 RESPONSAVEL_NECESSARIO (o aluno menor não exclui sozinho); 409 DADOS_JA_EXCLUIDOS; 409 EXCLUSAO_INTERROMPIDA (tente de novo); 503 STORAGE_NAO_CONFIGURADO / STORAGE_INDISPONIVEL (só se houver fotos). ${SO_COM_LOGIN}`,
    security,
    request: {
      params: alunoParamsSchema,
      body: { required: true, content: json(excluirDadosBodySchema) },
    },
    responses: {
      201: { description: 'Dados excluídos.', content: json(exclusaoResponseSchema) },
      ...errorResponses(400, 401, 403, 404, 409, 503),
    },
  });
}
