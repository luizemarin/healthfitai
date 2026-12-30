import {
  alunoParamsSchema,
  dispositivoParamsSchema,
  registrarDispositivoBodySchema,
} from './notificacoes.schemas';
import { getProfissionalId } from '../../shared/http/profissional-atual';
import { validateRequest } from '../../shared/http/validate-request';

import type { RequestHandler } from 'express';

import type { DispositivoResponse } from './notificacoes.schemas';
import type { NotificacoesService } from './notificacoes.service';

/** HTTP dos celulares que recebem push (BE-NOT-02). Erros seguem para o errorHandler. */
export class NotificacoesController {
  private readonly service: NotificacoesService;

  constructor(service: NotificacoesService) {
    this.service = service;
  }

  registrarDispositivo: RequestHandler = async (request, response) => {
    const profissionalId = getProfissionalId(request);
    const { params, body } = validateRequest(request, {
      params: alunoParamsSchema,
      body: registrarDispositivoBodySchema,
    });

    const dispositivo = await this.service.registrarDispositivo(
      profissionalId,
      params.alunoId,
      body.token,
    );

    const corpo: DispositivoResponse = {
      id: dispositivo.id,
      criadoEm: dispositivo.criadoEm.toISOString(),
    };
    response.status(201).json(corpo);
  };

  removerDispositivo: RequestHandler = async (request, response) => {
    const profissionalId = getProfissionalId(request);
    const { params } = validateRequest(request, { params: dispositivoParamsSchema });

    await this.service.removerDispositivo(profissionalId, params.alunoId, params.dispositivoId);

    response.status(204).end();
  };
}
