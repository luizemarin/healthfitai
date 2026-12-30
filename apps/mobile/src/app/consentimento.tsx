import { useEffect } from 'react';

import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/button';
import { ErrorScreen } from '../components/error-screen';
import { useConsentimento } from '../consentimento/use-consentimento';
import { colors } from '../theme/tokens';

import type { ErrorBoundaryProps } from 'expo-router';
import type { ReactElement } from 'react';

import type { TermoPendente } from '../consentimento/consentimento-formato';

/** Se esta tela quebrar ao renderizar, o aluno vê a mensagem amigável daqui. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps): ReactElement {
  useEffect(() => {
    console.error('[consentimento] Falha ao renderizar os termos.', error);
  }, [error]);

  return (
    <ErrorScreen
      title="Não conseguimos abrir os termos"
      onRetry={() => {
        retry().catch(() => {
          router.replace('/');
        });
      }}
    />
  );
}

interface CartaoTermoProps {
  pendente: TermoPendente;
  marcado: boolean;
  desabilitado: boolean;
  onAlternar: () => void;
}

/** Um termo: o texto completo e, no fim, o próprio checkbox (começa desmarcado). */
function CartaoTermo({
  pendente: { termo, atualizado },
  marcado,
  desabilitado,
  onAlternar,
}: CartaoTermoProps): ReactElement {
  return (
    <View className="gap-md rounded-md border border-border bg-surface p-md">
      <View className="gap-xs">
        <Text accessibilityRole="header" className="font-heading text-lg text-foreground">
          {termo.titulo}
        </Text>
        {atualizado && (
          <Text className="font-body-strong text-sm text-primary">
            Este termo mudou desde o seu último aceite. Leia de novo antes de decidir.
          </Text>
        )}
        <Text className="font-body text-md leading-relaxed text-foreground-muted">
          {termo.resumo}
        </Text>
      </View>

      {termo.secoes.map((secao) => (
        <View key={secao.titulo} className="gap-xs">
          <Text className="font-body-strong text-md text-foreground">{secao.titulo}</Text>
          <Text className="font-body text-md leading-relaxed text-foreground-muted">
            {secao.texto}
          </Text>
        </View>
      ))}

      {/* Caixa desenhada aqui (não o checkbox nativo, que muda entre iOS e Android). */}
      <Pressable
        accessibilityLabel={termo.declaracao}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: marcado, disabled: desabilitado }}
        className={`min-h-12 flex-row items-center gap-md rounded-md border p-md active:opacity-70 ${marcado ? 'border-primary' : 'border-border'}`}
        disabled={desabilitado}
        onPress={onAlternar}
      >
        <View
          className={`h-7 w-7 items-center justify-center rounded-sm border-2 ${marcado ? 'border-primary bg-primary' : 'border-foreground-muted'}`}
        >
          {marcado && <Text className="font-body-strong text-md text-primary-foreground">✓</Text>}
        </View>
        <Text className="flex-1 font-body text-md text-foreground">{termo.declaracao}</Text>
      </Pressable>
    </View>
  );
}

function MensagemAviso({ texto }: { texto: string }): ReactElement {
  return <Text className="font-body-strong text-md text-danger">{texto}</Text>;
}

interface MensagemProps {
  titulo: string;
  texto: string;
  onContinuar: () => void;
}

function Mensagem({ titulo, texto, onContinuar }: MensagemProps): ReactElement {
  return (
    <View className="flex-1 justify-center gap-md p-lg">
      <Text accessibilityRole="header" className="font-heading text-xl text-foreground">
        {titulo}
      </Text>
      <Text className="font-body text-md leading-relaxed text-foreground-muted">{texto}</Text>
      <View className="mt-sm">
        <Button label="Continuar" onPress={onContinuar} />
      </View>
    </View>
  );
}

/**
 * MB-CON-01 · Termos de consentimento (/consentimento): saúde e fotos, separados. Abre sozinha
 * depois de entrar quando falta decidir algum (use-pedir-consentimento.ts).
 */
export default function ConsentimentoScreen(): ReactElement {
  const { fase, marcados, aviso, salvando, alternar, concluir, sair, recarregar } =
    useConsentimento();
  const { bottom } = useSafeAreaInsets();

  if (fase.tipo === 'carregando') {
    return (
      <View
        accessibilityLabel="Carregando os termos"
        className="flex-1 items-center justify-center gap-md p-lg"
      >
        <ActivityIndicator color={colors.primary} size="large" />
        <Text className="font-body text-md text-foreground-muted">Carregando os termos…</Text>
      </View>
    );
  }

  if (fase.tipo === 'erro') {
    return (
      <ErrorScreen
        message={fase.mensagem}
        title="Não conseguimos carregar os termos"
        // Sem cadastro no aparelho, tentar de novo não muda nada: o botão não aparece.
        {...(fase.podeTentarDeNovo && { onRetry: recarregar })}
      />
    );
  }

  if (fase.tipo === 'responsavel') {
    return (
      <Mensagem texto={fase.mensagem} titulo="Seu responsável precisa decidir" onContinuar={sair} />
    );
  }

  if (fase.tipo === 'nada-pendente') {
    return (
      <Mensagem
        texto="Você já aceitou os termos em vigor."
        titulo="Tudo certo por aqui"
        onContinuar={sair}
      />
    );
  }

  const algumMarcado = fase.pendentes.some(({ termo }) => marcados[termo.tipo]);

  return (
    <ScrollView
      contentContainerClassName="gap-lg p-lg"
      // iOS ajusta o conteúdo sozinho por baixo das barras; o Android não. Desligado = igual.
      contentInsetAdjustmentBehavior="never"
    >
      <View className="gap-sm">
        <Text accessibilityRole="header" className="font-heading text-xl text-foreground">
          Você decide sobre seus dados
        </Text>
        <Text className="font-body text-md leading-relaxed text-foreground-muted">
          Leia e marque só o que você aceita. Cada termo é independente do outro.
        </Text>
        {aviso?.noTopo && <MensagemAviso texto={aviso.mensagem} />}
      </View>

      {fase.pendentes.map((pendente) => (
        <CartaoTermo
          key={pendente.termo.tipo}
          desabilitado={salvando}
          marcado={marcados[pendente.termo.tipo] ?? false}
          pendente={pendente}
          onAlternar={() => {
            alternar(pendente.termo.tipo);
          }}
        />
      ))}

      {aviso && !aviso.noTopo && <MensagemAviso texto={aviso.mensagem} />}
      <Button
        label={algumMarcado ? 'Aceitar e continuar' : 'Continuar sem aceitar'}
        loading={salvando}
        variant={algumMarcado ? 'primary' : 'secondary'}
        onPress={concluir}
      />

      {/* Área da barra de gestos/navegação: iOS e Android (edge-to-edge) informam pelo inset. */}
      <View style={{ height: bottom }} />
    </ScrollView>
  );
}
