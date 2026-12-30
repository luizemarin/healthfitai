import { Router } from 'express';

import { NotificacoesController } from './notificacoes.controller';

import type { NotificacoesService } from './notificacoes.service';

/**
 * BE-NOT-02 · Celulares do aluno que recebem push.
 *   POST   /alunos/:alunoId/dispositivos-push                 → registrar (ao abrir o app)
 *   DELETE /alunos/:alunoId/dispositivos-push/:dispositivoId  → remover (ao sair)
 *
 * Enviar não tem rota: os módulos enfileiram pelo NotificacoesService.
 */
export function createNotificacoesRouter(service: NotificacoesService): Router {
  const controller = new NotificacoesController(service);
  const router = Router();

  router.post('/alunos/:alunoId/dispositivos-push', controller.registrarDispositivo);
  router.delete('/alunos/:alunoId/dispositivos-push/:dispositivoId', controller.removerDispositivo);

  return router;
}
