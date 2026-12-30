import {
  aceitarTermoBodySchema,
  alunoParamsSchema,
  consentimentoParamsSchema,
  excluirDadosBodySchema,
} from './privacidade.schemas';
import { TERMOS } from './privacidade.termos';
import { getIp } from '../../shared/http/ip';
import { getUsuarioLogado } from '../../shared/http/profissional-atual';
import { validateRequest } from '../../shared/http/validate-request';

import type { RequestHandler } from 'express';

import type { Consentimento } from './privacidade.repository';
import type {
  ConsentimentoResponse,
  ConsentimentosResponse,
  ExclusaoResponse,
} from './privacidade.schemas';
import type { PrivacidadeService } from './privacidade.service';

function toConsentimentoResponse(consentimento: Consentimento): ConsentimentoResponse {
  return {
    id: consentimento.id,
    tipo: consentimento.tipo,
    versaoTermo: consentimento.versaoTermo,
    concedidoPor: consentimento.concedidoPor,
    aceitoEm: consentimento.aceitoEm.toISOString(),
    revogadoEm: consentimento.revogadoEm?.toISOString() ?? null,
  };
}

/** Só o texto dos termos: igual para todos, não depende do service. */
export const listarTermos: RequestHandler = (_request, response) => {
  response.json({ data: Object.values(TERMOS) });
};

/** HTTP de privacidade (BE-NFR-01). Erros seguem para o errorHandler. */
export class PrivacidadeController {
  private readonly service: PrivacidadeService;

  constructor(service: PrivacidadeService) {
    this.service = service;
  }

  listarConsentimentos: RequestHandler = async (request, response) => {
    const usuario = getUsuarioLogado(request);
    const { params } = validateRequest(request, { params: alunoParamsSchema });

    const { situacao, historico } = await this.service.listarConsentimentos(
      usuario,
      params.alunoId,
    );

    const corpo: ConsentimentosResponse = {
      situacao,
      historico: historico.map(toConsentimentoResponse),
    };
    response.json(corpo);
  };

  aceitar: RequestHandler = async (request, response) => {
    const usuario = getUsuarioLogado(request);
    const { params, body } = validateRequest(request, {
      params: alunoParamsSchema,
      body: aceitarTermoBodySchema,
    });

    const consentimento = await this.service.aceitar(usuario, params.alunoId, body, getIp(request));

    response.status(201).json(toConsentimentoResponse(consentimento));
  };

  revogar: RequestHandler = async (request, response) => {
    const usuario = getUsuarioLogado(request);
    const { params } = validateRequest(request, { params: consentimentoParamsSchema });

    const consentimento = await this.service.revogar(usuario, params.alunoId, params.tipo);

    response.status(201).json(toConsentimentoResponse(consentimento));
  };

  /** no-store: a cópia tem dados de saúde e não pode ficar em cache. */
  exportar: RequestHandler = async (request, response) => {
    const usuario = getUsuarioLogado(request);
    const { params } = validateRequest(request, { params: alunoParamsSchema });

    const dados = await this.service.exportar(usuario, params.alunoId);

    response.status(201).set('Cache-Control', 'no-store').json(dados);
  };

  excluir: RequestHandler = async (request, response) => {
    const usuario = getUsuarioLogado(request);
    const { params } = validateRequest(request, {
      params: alunoParamsSchema,
      body: excluirDadosBodySchema,
    });

    const exclusao = await this.service.excluir(usuario, params.alunoId);

    const corpo: ExclusaoResponse = {
      id: exclusao.id,
      solicitante: exclusao.solicitante,
      concluidoEm: exclusao.concluidoEm.toISOString(),
    };
    response.status(201).json(corpo);
  };
}
