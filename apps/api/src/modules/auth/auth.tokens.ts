import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

import { PAPEIS } from './auth.repository';

import type { Papel } from './auth.repository';

/**
 * Access token: JWT curto, assinado com HS256. Não fica no banco (por isso é curto:
 * não dá para revogar antes de vencer). O refresh token é outro: aleatório, longo,
 * guardado só como hash na tabela sessoes (ver convites.token.ts: mesma geração).
 *
 * Claims:
 *   sub            → id do usuário
 *   sid            → id da sessão que gerou o token
 *   papel          → profissional | aluno
 *   profissionalId → id em profissionais (só no papel profissional)
 *   alunoId        → id em alunos (só no papel aluno)
 */
const EMISSOR = 'healthfitai-api';
const AUDIENCIA = 'healthfitai';
const ALGORITMO = 'HS256';
const MINUTO_EM_MS = 60 * 1000;

export interface DadosAccessToken {
  usuarioId: string;
  sessaoId: string;
  papel: Papel;
  profissionalId: string | null;
  alunoId: string | null;
}

export interface AccessTokenGerado {
  token: string;
  expiraEm: Date;
}

const claimsSchema = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  papel: z.enum(PAPEIS),
  profissionalId: z.uuid().optional(),
  alunoId: z.uuid().optional(),
});

export class AccessTokens {
  private readonly chave: Uint8Array;

  private readonly validadeMinutos: number;

  constructor(segredo: string, validadeMinutos: number) {
    this.chave = new TextEncoder().encode(segredo);
    this.validadeMinutos = validadeMinutos;
  }

  async gerar(dados: DadosAccessToken, agora: Date): Promise<AccessTokenGerado> {
    const expiraEm = new Date(agora.getTime() + this.validadeMinutos * MINUTO_EM_MS);

    const token = await new SignJWT({
      sid: dados.sessaoId,
      papel: dados.papel,
      ...(dados.profissionalId && { profissionalId: dados.profissionalId }),
      ...(dados.alunoId && { alunoId: dados.alunoId }),
    })
      .setProtectedHeader({ alg: ALGORITMO, typ: 'JWT' })
      .setSubject(dados.usuarioId)
      .setIssuer(EMISSOR)
      .setAudience(AUDIENCIA)
      .setIssuedAt(Math.floor(agora.getTime() / 1000))
      .setExpirationTime(Math.floor(expiraEm.getTime() / 1000))
      .sign(this.chave);

    return { token, expiraEm };
  }

  /**
   * Confere assinatura, emissor, audiência e validade.
   * Retorna null se o token for inválido ou estiver vencido (nunca lança).
   * Será usado pelo middleware de autorização (BE-AUT-05).
   */
  async verificar(token: string): Promise<DadosAccessToken | null> {
    try {
      const { payload } = await jwtVerify(token, this.chave, {
        issuer: EMISSOR,
        audience: AUDIENCIA,
        algorithms: [ALGORITMO],
      });
      const claims = claimsSchema.parse(payload);
      return {
        usuarioId: claims.sub,
        sessaoId: claims.sid,
        papel: claims.papel,
        profissionalId: claims.profissionalId ?? null,
        alunoId: claims.alunoId ?? null,
      };
    } catch {
      return null;
    }
  }
}
