import { useRef, useState } from 'react';

import { Navigate, useLocation } from 'react-router';

import { authApi } from './auth-api';
import { errosDaApi, LIMITES, validarLogin } from './login-validacao';
import { ApiError } from '../../api/api-error';
import { useToast } from '../../components/feedback/toast';
import { Field } from '../../components/form/field';
import { sessionStore } from '../../session/session-store';
import { useSession } from '../../session/use-session';
import { avisarErro } from '../questionarios/avisar-erro';

import type { FormEvent, ReactElement } from 'react';

import type { CampoLogin, ErrosLogin, LoginForm } from './login-validacao';

const FORM_VAZIO: LoginForm = { email: '', senha: '' };
const TITULO_ERRO = 'Não foi possível entrar';

/** Para onde voltar depois de entrar: a tela que a pessoa tentou abrir (RequireAuth), ou o início. */
function destinoDepoisDoLogin(state: unknown): string {
  const voltarPara = (state as { voltarPara?: unknown } | null)?.voltarPara;
  // Só caminhos internos do painel (evita redirecionar para outro site).
  const valido =
    typeof voltarPara === 'string' && voltarPara.startsWith('/') && !voltarPara.startsWith('//');
  return valido && !voltarPara.startsWith('/login') ? voltarPara : '/';
}

/**
 * FE-AUT-01 · Login do profissional (/login). Fluxo ao entrar:
 *   1. valida com as mesmas regras do back → erros aparecem embaixo de cada campo;
 *   2. envia → e-mail/senha errados ou acesso desativado: a mensagem do back vai para o aviso;
 *   3. deu certo → guarda a sessão e o painel abre na tela que a pessoa tentou acessar.
 */
export function LoginPage(): ReactElement {
  const session = useSession();
  const location = useLocation();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<LoginForm>(FORM_VAZIO);
  const [erros, setErros] = useState<ErrosLogin>({});
  const [entrando, setEntrando] = useState(false);
  // Lido uma vez: o aviso é sobre como a pessoa chegou aqui.
  const [sessaoExpirou] = useState(() => sessionStore.endReason() === 'expired');

  // Já entrou (ou acabou de entrar): segue para o painel.
  if (session) {
    return <Navigate to={destinoDepoisDoLogin(location.state)} replace />;
  }

  const alterar = (campo: CampoLogin, valor: string): void => {
    setForm((atual) => ({ ...atual, [campo]: valor }));
    // Ao corrigir um campo, o erro dele some; os outros continuam visíveis.
    if (erros[campo]) setErros((atual) => ({ ...atual, [campo]: undefined }));
  };

  /** Mostra os erros e leva o foco ao primeiro campo com problema. */
  const mostrarErros = (novos: ErrosLogin): void => {
    setErros(novos);
    const primeiro = Object.keys(novos)[0];
    if (primeiro) {
      // Depois do render, para o aria-invalid já estar aplicado.
      setTimeout(() => formRef.current?.querySelector<HTMLElement>(`#${primeiro}`)?.focus());
    }
  };

  const onSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();

    const errosLocais = validarLogin(form);
    if (Object.keys(errosLocais).length > 0) {
      mostrarErros(errosLocais);
      toast.error(
        'Verifique os campos destacados',
        'Corrija os campos em vermelho e tente de novo.',
      );
      return;
    }

    setEntrando(true);
    try {
      const sessao = await authApi.entrar({ email: form.email.trim(), senha: form.senha });

      // O painel é do profissional; o aluno usa o app. Encerra a sessão recém-aberta no back.
      if (sessao.usuario.papel !== 'profissional') {
        void authApi.sair(sessao.refreshToken).catch(() => undefined);
        toast.error(TITULO_ERRO, 'Este painel é do profissional. Alunos acessam pelo app.');
        setEntrando(false);
        return;
      }

      // A tela troca sozinha: com sessão, o <Navigate> acima leva ao painel.
      sessionStore.set(authApi.apenasTokens(sessao));
    } catch (error) {
      setEntrando(false);
      if (error instanceof ApiError && error.details.length > 0) {
        // Validação recusada pelo back: cada erro vai para o seu campo; o resto, para o aviso.
        const { porCampo, outros } = errosDaApi(error.details);
        mostrarErros(porCampo);
        toast.error('Verifique os campos destacados', error.message, outros);
      } else if (error instanceof ApiError && error.code === 'CREDENCIAIS_INVALIDAS') {
        // 401 aqui não é "sessão expirada": o back explica "E-mail ou senha incorretos."
        toast.error(TITULO_ERRO, error.message);
      } else {
        // Mensagem do back quando é para o usuário (ex.: acesso desativado);
        // senão, texto amigável (sem conexão, servidor fora…).
        avisarErro(toast, error, TITULO_ERRO);
      }
    }
  };

  return (
    <div className="grid w-full max-w-[420px] gap-lg rounded-md border border-border bg-surface p-lg">
      <div className="grid gap-xs text-center">
        <span className="font-heading text-xl font-bold">HealthFitAI</span>
        <h1 className="m-0 text-lg">Entrar no painel do profissional</h1>
      </div>

      {sessaoExpirou && (
        <p role="status" className="m-0 rounded-sm border border-border p-sm text-center">
          Sua sessão expirou. Entre novamente para continuar.
        </p>
      )}

      <form
        ref={formRef}
        // noValidate: a validação é nossa (mesmas regras e mensagens do back), não a do navegador.
        noValidate
        className="grid gap-md"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <Field id="email" label="E-mail" required error={erros.email}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              inputMode="email"
              autoComplete="username"
              className="hf-input"
              placeholder="voce@email.com"
              maxLength={LIMITES.email}
              value={form.email}
              onChange={(event) => alterar('email', event.target.value)}
            />
          )}
        </Field>

        <Field id="senha" label="Senha" required error={erros.senha}>
          {(a11y) => (
            <input
              {...a11y}
              type="password"
              autoComplete="current-password"
              className="hf-input"
              value={form.senha}
              onChange={(event) => alterar('senha', event.target.value)}
            />
          )}
        </Field>

        <button type="submit" className="hf-button mt-sm w-full" disabled={entrando}>
          {entrando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
