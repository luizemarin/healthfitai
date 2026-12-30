import { useEffect, useState } from 'react';

import { reloadAppAsync } from 'expo';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError } from '../api/api-error';
import { signIn } from '../auth/auth';
import {
  errosDaApi,
  LIMITES,
  mensagemDoLogin,
  SESSAO_EXPIROU,
  validarLogin,
} from '../auth/login-formato';
import { Button } from '../components/button';
import { ErrorScreen } from '../components/error-screen';
import { sessionStore } from '../session/session-store';
import { colors } from '../theme/tokens';

import type { ErrorBoundaryProps } from 'expo-router';
import type { ReactElement } from 'react';

import type { CampoLogin, ErrosLogin, LoginForm } from '../auth/login-formato';

/** Se esta tela quebrar ao renderizar, o aluno vê a mensagem amigável daqui. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps): ReactElement {
  useEffect(() => {
    console.error('[login] Falha ao renderizar a tela de entrada.', error);
  }, [error]);

  return (
    <ErrorScreen
      title="Não conseguimos abrir a tela de entrada"
      onRetry={() => {
        // Sem sessão, o login é a única tela: se não voltar, reinicia o app.
        retry().catch(() => {
          reloadAppAsync().catch(() => {});
        });
      }}
    />
  );
}

/**
 * Lê o aviso em voz alta no VoiceOver e no TalkBack. `accessibilityLiveRegion` só existe no
 * Android; assim o anúncio é igual nos dois.
 */
function anunciar(texto: string): void {
  AccessibilityInfo.announceForAccessibility(texto);
}

const FORM_VAZIO: LoginForm = { email: '', senha: '' };

const inputClass = 'min-h-12 rounded-md border bg-surface px-md font-body text-md text-foreground';

function CampoErro({ texto }: { texto: string | undefined }): ReactElement | null {
  if (!texto) {
    return null;
  }
  return <Text className="font-body text-sm text-danger">{texto}</Text>;
}

/**
 * MB-AUT-02 · Login do aluno. Fluxo ao entrar:
 *   1. confere com as mesmas regras do back → erro embaixo de cada campo;
 *   2. envia → recusado pelo back (e-mail/senha errados, acesso desativado…): a mensagem dele vai
 *      para o aviso; validação do back volta para o campo certo;
 *   3. deu certo → tokens no armazenamento seguro e o guard do _layout abre a área do aluno.
 */
export default function LoginScreen(): ReactElement {
  const [form, setForm] = useState<LoginForm>(FORM_VAZIO);
  const [erros, setErros] = useState<ErrosLogin>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Lido uma vez: o aviso é sobre como o aluno chegou aqui (refresh recusado pelo back).
  const [sessaoExpirou] = useState(() => sessionStore.endReason() === 'expired');

  function alterar(campo: CampoLogin, valor: string): void {
    setForm((atual) => ({ ...atual, [campo]: valor }));
    // Ao corrigir um campo, o erro dele some; os outros continuam visíveis.
    if (erros[campo]) {
      setErros((atual) => ({ ...atual, [campo]: undefined }));
    }
  }

  function mostrarAviso(texto: string): void {
    setAviso(texto);
    anunciar(texto);
  }

  async function handleSubmit(): Promise<void> {
    const errosLocais = validarLogin(form);
    setAviso(null);
    if (Object.keys(errosLocais).length > 0) {
      setErros(errosLocais);
      anunciar(Object.values(errosLocais).join(' '));
      return;
    }

    setErros({});
    setLoading(true);
    try {
      // O back também passa para minúsculas e tira espaços; aqui é só para mandar limpo.
      await signIn(form.email.trim().toLowerCase(), form.senha);
      // Deu certo: a tela troca sozinha (guard do _layout).
    } catch (error) {
      setLoading(false);
      if (error instanceof ApiError && error.details.length > 0) {
        const porCampo = errosDaApi(error.details);
        setErros(porCampo);
        if (Object.keys(porCampo).length === 0) {
          mostrarAviso(error.message);
        } else {
          anunciar(Object.values(porCampo).join(' '));
        }
        return;
      }
      mostrarAviso(mensagemDoLogin(error));
    }
  }

  const submit = (): void => {
    handleSubmit().catch(() => {});
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-center gap-xl bg-background p-lg"
    >
      <View className="gap-sm">
        <Text className="font-heading text-xxl text-foreground">Entrar</Text>
        <Text className="font-body text-md text-foreground-muted">Acesse seu acompanhamento.</Text>
      </View>

      {sessaoExpirou && (
        <Text className="rounded-sm border border-border p-sm font-body text-sm text-foreground">
          {SESSAO_EXPIROU}
        </Text>
      )}

      <View className="gap-sm">
        <Text className="font-body-strong text-sm text-foreground">E-mail</Text>
        <TextInput
          accessibilityLabel="E-mail"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          className={`${inputClass} ${erros.email ? 'border-danger' : 'border-border'}`}
          editable={!loading}
          keyboardType="email-address"
          maxLength={LIMITES.email}
          onChangeText={(valor) => {
            alterar('email', valor);
          }}
          placeholder="voce@email.com"
          placeholderTextColor={colors.textMuted}
          returnKeyType="next"
          textContentType="username"
          value={form.email}
        />
        <CampoErro texto={erros.email} />

        <Text className="mt-sm font-body-strong text-sm text-foreground">Senha</Text>
        <TextInput
          accessibilityLabel="Senha"
          autoCapitalize="none"
          autoComplete="current-password"
          autoCorrect={false}
          className={`${inputClass} ${erros.senha ? 'border-danger' : 'border-border'}`}
          editable={!loading}
          onChangeText={(valor) => {
            alterar('senha', valor);
          }}
          onSubmitEditing={submit}
          placeholder="Sua senha"
          placeholderTextColor={colors.textMuted}
          returnKeyType="go"
          secureTextEntry
          textContentType="password"
          value={form.senha}
        />
        <CampoErro texto={erros.senha} />

        {aviso && <Text className="font-body-strong text-sm text-danger">{aviso}</Text>}

        <View className="mt-sm">
          <Button label="Entrar" loading={loading} onPress={submit} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
