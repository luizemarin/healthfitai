import { useEffect } from 'react';

import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  View,
} from 'react-native';

import { lerToken } from '../auth/convite-formato';
import { useConvite } from '../auth/use-convite';
import { Button } from '../components/button';
import { ErrorScreen } from '../components/error-screen';
import { colors } from '../theme/tokens';

import type { ErrorBoundaryProps } from 'expo-router';
import type { ReactElement } from 'react';

function irParaLogin(): void {
  router.replace('/login');
}

/** Se esta tela quebrar ao renderizar, o aluno vê a mensagem amigável daqui. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps): ReactElement {
  useEffect(() => {
    console.error('[convite] Falha ao renderizar a ativação.', error);
  }, [error]);

  return (
    <ErrorScreen
      title="Não conseguimos abrir seu convite"
      onRetry={() => {
        retry().catch(irParaLogin);
      }}
    />
  );
}

function AtivarAcesso({ token }: { token: string | null }): ReactElement {
  const { fase, senha, erroSenha, aviso, ativando, alterarSenha, ativar, recarregar } =
    useConvite(token);

  if (fase.tipo === 'carregando') {
    return (
      <View
        accessibilityLabel="Validando seu convite"
        className="flex-1 items-center justify-center gap-md bg-background p-lg"
      >
        <ActivityIndicator color={colors.primary} size="large" />
        <Text className="font-body text-md text-foreground-muted">Validando seu convite…</Text>
      </View>
    );
  }

  if (fase.tipo === 'erro') {
    return (
      <ErrorScreen
        message={fase.mensagem}
        title="Não conseguimos validar seu convite"
        onRetry={recarregar}
      />
    );
  }

  if (fase.tipo === 'recusado') {
    return (
      <View className="flex-1 justify-center gap-md bg-background p-lg">
        <Text accessibilityRole="header" className="font-heading text-xl text-foreground">
          Não foi possível usar este convite
        </Text>
        <Text className="font-body text-md text-foreground-muted">{fase.mensagem}</Text>
        <View className="mt-sm">
          <Button label="Ir para o login" onPress={irParaLogin} />
        </View>
      </View>
    );
  }

  const { nome, email } = fase.convite;

  return (
    <KeyboardAvoidingView
      // Mesmo padrão do login: no iOS a tela sobe com o teclado; o Android já redimensiona.
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-center gap-xl bg-background p-lg"
    >
      <View className="gap-sm">
        <Text accessibilityRole="header" className="font-heading text-xxl text-foreground">
          Crie sua senha
        </Text>
        <Text className="font-body text-md text-foreground-muted">
          Olá, {nome}! Seu login será o e-mail {email}.
        </Text>
      </View>

      <View className="gap-sm">
        <Text className="font-body-strong text-sm text-foreground">Senha</Text>
        <TextInput
          accessibilityLabel="Senha"
          autoCapitalize="none"
          // Senha nova: `autoComplete` vale no Android e `textContentType` no iOS.
          autoComplete="new-password"
          autoCorrect={false}
          className={`min-h-12 rounded-md border bg-surface px-md font-body text-md text-foreground ${erroSenha ? 'border-danger' : 'border-border'}`}
          editable={!ativando}
          onChangeText={alterarSenha}
          onSubmitEditing={ativar}
          placeholder="Sua senha"
          placeholderTextColor={colors.textMuted}
          returnKeyType="go"
          secureTextEntry
          textContentType="newPassword"
          value={senha}
        />
        {erroSenha ? (
          <Text className="font-body text-sm text-danger">{erroSenha}</Text>
        ) : (
          <Text className="font-body text-sm text-foreground-muted">
            Pelo menos 8 caracteres, com uma letra e um número.
          </Text>
        )}

        {aviso && <Text className="font-body-strong text-sm text-danger">{aviso}</Text>}

        <View className="mt-sm">
          <Button label="Ativar acesso" loading={ativando} onPress={ativar} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** MB-AUT-01 · Ativação do acesso, aberta pelo link de convite (healthfitai://convite?token=…). */
export default function ConviteScreen(): ReactElement {
  const token = lerToken(useLocalSearchParams()['token']);

  // `key`: abrir outro link com a tela já aberta recomeça do zero, com o token novo.
  return <AtivarAcesso key={token} token={token} />;
}
