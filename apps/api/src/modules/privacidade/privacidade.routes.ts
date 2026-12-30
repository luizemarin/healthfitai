import { Router } from 'express';

import { listarTermos, PrivacidadeController } from './privacidade.controller';
import { PrivacidadeService } from './privacidade.service';

import type { PrivacidadeRepository } from './privacidade.repository';
import type { PrivacidadeConfig } from './privacidade.service';
import type { ObjectStorage } from '../../shared/storage/object-storage';
import type { AlunosRepository } from '../alunos/alunos.repository';

/**
 * BE-NFR-01 · LGPD: consentimento e dados sensíveis.
 *   Termo de consentimento
 *     GET  /privacidade/termos                             → textos em vigor (pública)
 *     GET  /alunos/:alunoId/consentimentos                 → situação e histórico
 *     POST /alunos/:alunoId/consentimentos                 → aceitar (só o próprio aluno)
 *     POST /alunos/:alunoId/consentimentos/:tipo/revogar   → retirar o aceite (só o próprio aluno)
 *   Direitos do titular
 *     POST /alunos/:alunoId/dados/exportar                 → cópia de todos os dados
 *     POST /alunos/:alunoId/dados/excluir                  → apagar tudo (não tem volta)
 *
 * Fora os termos, exigem token de acesso: o header X-Profissional-Id não prova quem é a pessoa.
 * A criptografia em trânsito fica em config/env.ts e shared/http/exigir-https.ts; em repouso,
 * é feita pelo banco (Neon) e pelo storage (R2).
 */
export function createPrivacidadeRouter(
  repository: PrivacidadeRepository,
  alunos: AlunosRepository,
  storage: ObjectStorage,
  config: PrivacidadeConfig,
): Router {
  const controller = new PrivacidadeController(
    new PrivacidadeService(repository, alunos, storage, config),
  );
  const router = Router();

  router.get('/privacidade/termos', listarTermos);
  router.get('/alunos/:alunoId/consentimentos', controller.listarConsentimentos);
  router.post('/alunos/:alunoId/consentimentos', controller.aceitar);
  router.post('/alunos/:alunoId/consentimentos/:tipo/revogar', controller.revogar);
  router.post('/alunos/:alunoId/dados/exportar', controller.exportar);
  router.post('/alunos/:alunoId/dados/excluir', controller.excluir);

  return router;
}
