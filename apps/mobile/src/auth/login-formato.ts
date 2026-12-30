import { ContaDeProfissionalError } from './auth';
import { ApiError } from '../api/api-error';
import { mensagemDoErro } from '../questionario/erros';

import type { ApiErrorDetail } from '../api/api-error';

/**
 * Regras e textos do login do aluno (MB-AUT-02).
 *
 * Validação com as mesmas regras e mensagens do back (loginBodySchema em
 * apps/api/src/modules/auth/auth.schemas.ts, igual ao painel web). O back valida de novo e, se
 * recusar, o erro dele volta para o campo certo (errosDaApi). Mudou uma regra no back? Ajuste aqui.
 *
 *   email  obrigatório, formato de e-mail, até 254 caracteres
 *   senha  obrigatória (no login só se exige que venha preenchida)
 */
export interface LoginForm {
  email: string;
  senha: string;
}

export type CampoLogin = keyof LoginForm;
export type ErrosLogin = { [Campo in CampoLogin]?: string | undefined };

export const LIMITES = { email: 254 } as const;

const CAMPOS: readonly CampoLogin[] = ['email', 'senha'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validarEmail(valor: string): string | undefined {
  const email = valor.trim();
  if (!email) return 'O e-mail é obrigatório.';
  if (email.length > LIMITES.email) {
    return `O e-mail deve ter no máximo ${String(LIMITES.email)} caracteres.`;
  }
  if (!EMAIL_REGEX.test(email)) return 'E-mail inválido.';
  return undefined;
}

function validarSenha(valor: string): string | undefined {
  // Sem trim: espaço pode fazer parte da senha.
  return valor ? undefined : 'A senha é obrigatória.';
}

/** Valida tudo de uma vez; objeto vazio = pode enviar. */
export function validarLogin(form: LoginForm): ErrosLogin {
  const erros: ErrosLogin = { email: validarEmail(form.email), senha: validarSenha(form.senha) };
  // Remove os campos sem erro.
  return Object.fromEntries(Object.entries(erros).filter(([, erro]) => erro)) as ErrosLogin;
}

/** Erros de validação da API ("body.email") → campo do formulário. */
export function errosDaApi(details: readonly ApiErrorDetail[]): ErrosLogin {
  const porCampo: ErrosLogin = {};
  details.forEach(({ field, message }) => {
    const campo = field.replace(/^body\./, '') as CampoLogin;
    if (CAMPOS.includes(campo)) {
      porCampo[campo] ??= message;
    }
  });
  return porCampo;
}

export const LOGIN_FALHA_PADRAO = 'Não foi possível entrar agora. Tente de novo em instantes.';

export const CONTA_DE_PROFISSIONAL =
  'Este app é do aluno. Profissionais acessam pelo painel do profissional.';

export const SESSAO_EXPIROU = 'Sua sessão expirou. Entre novamente para continuar.';

/**
 * Frase do aviso do login. Usa a mensagem do back quando ela é para o usuário, ex.:
 * "E-mail ou senha incorretos." (401 CREDENCIAIS_INVALIDAS) e "Seu acesso está desativado. …"
 * (403 USUARIO_INATIVO). Sem conexão e falha do servidor nunca mostram texto técnico.
 */
export function mensagemDoLogin(error: unknown): string {
  if (error instanceof ContaDeProfissionalError) {
    return CONTA_DE_PROFISSIONAL;
  }
  // No login, 401 não é "sessão expirada": o back explica o que houve.
  if (error instanceof ApiError && error.code === 'CREDENCIAIS_INVALIDAS') {
    return error.message;
  }
  return mensagemDoErro(error, LOGIN_FALHA_PADRAO);
}
