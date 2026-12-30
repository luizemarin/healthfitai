import type { ApiErrorDetail } from '../../api/api-error';

/**
 * Validação do formulário de login — mesmas regras e mensagens do back
 * (loginBodySchema em apps/api/src/modules/auth/auth.schemas.ts). Roda ao entrar; o back
 * valida de novo e, se recusar, o erro dele volta para o campo certo (errosDaApi).
 * Mudou uma regra no back? Ajuste aqui também.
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

/**
 * Separa os erros de validação da API ("body.email") em erros por campo do formulário
 * e o que não é de nenhum campo (vai para o aviso).
 */
export function errosDaApi(details: readonly ApiErrorDetail[]): {
  porCampo: ErrosLogin;
  outros: string[];
} {
  const porCampo: ErrosLogin = {};
  const outros: string[] = [];

  details.forEach(({ field, message }) => {
    const campo = field.replace(/^body\./, '') as CampoLogin;
    if (CAMPOS.includes(campo)) {
      porCampo[campo] ??= message;
    } else {
      outros.push(message);
    }
  });

  return { porCampo, outros };
}
