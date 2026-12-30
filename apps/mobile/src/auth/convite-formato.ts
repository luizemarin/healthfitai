import { ApiError } from '../api/api-error';
import { mensagemDoErro } from '../questionario/erros';

import type { ApiErrorDetail } from '../api/api-error';

/**
 * Regras e textos da ativação pelo link de convite (MB-AUT-01).
 *
 * As mensagens do back já são escritas para o aluno e vão como vêm, ex.: "Este link de convite
 * expirou. Peça um novo ao seu profissional." (409 CONVITE_EXPIRADO).
 */
export const LINK_INVALIDO =
  'Link de convite inválido. Confira se o link está completo ou peça um novo ao seu profissional.';

const FALHA_PADRAO = 'Pode ter sido uma falha momentânea. Tente de novo em instantes.';

/** Token do link (?token=…), ou null se o link veio sem ele (ex.: copiado pela metade). */
export function lerToken(parametro: unknown): string | null {
  return typeof parametro === 'string' && parametro.trim() ? parametro.trim() : null;
}

/**
 * Mesmas regras e mensagens da senha nova no back (senhaNova em
 * apps/api/src/modules/auth/auth.schemas.ts). Mudou uma regra lá? Ajuste aqui.
 */
export function validarSenhaNova(senha: string): string | null {
  // Sem trim: espaço pode fazer parte da senha.
  if (!senha) return 'A senha é obrigatória.';
  if (senha.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
  if (senha.length > 128) return 'A senha deve ter no máximo 128 caracteres.';
  if (!/[A-Za-z]/.test(senha)) return 'A senha deve ter pelo menos uma letra.';
  if (!/\d/.test(senha)) return 'A senha deve ter pelo menos um número.';
  return null;
}

/** Erro do back sobre a senha ("body.senha"), se houver. */
export function erroDaSenha(error: unknown): string | null {
  const details: readonly ApiErrorDetail[] = error instanceof ApiError ? error.details : [];
  return details.find(({ field }) => field === 'body.senha')?.message ?? null;
}

/**
 * O back recusou o convite (inválido, expirado, cancelado, já usado…): tentar de novo não resolve.
 * Sem conexão e servidor fora não são recusa.
 */
export function conviteRecusado(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

export function mensagemDoConvite(error: unknown): string {
  // Token fora do formato: o back só diz "Dados de entrada inválidos.".
  return mensagemDoErro(error, FALHA_PADRAO, { VALIDATION_ERROR: LINK_INVALIDO });
}
