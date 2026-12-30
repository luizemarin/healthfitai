import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';

/** O mesmo do `defaultChannel` no app.json. Só o Android tem canais; no iOS a chamada não faz nada. */
const CANAL = 'default';

/** Id do projeto no Expo (EAS), gravado no app.json por `npx eas-cli init`. */
function projetoExpo(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? null;
}

/**
 * Pede a permissão (o sistema só mostra a pergunta na primeira vez) e devolve o token do aparelho.
 * null = sem push neste aparelho: o aluno não permitiu, Expo Go ou projeto do Expo não configurado.
 */
export async function obterTokenPush(): Promise<string | null> {
  const projectId = projetoExpo();
  // Conferido antes da permissão: não adianta perguntar ao aluno se o push não vai funcionar.
  if (isRunningInExpoGo() || !projectId) {
    console.warn(
      '[notificações] Push desligado: exige um build do app (não funciona no Expo Go) e o projeto do Expo configurado (ver README).',
    );
    return null;
  }

  // O canal vem antes da permissão (exigência do Android 13+). Importância alta = o aviso aparece
  // no topo da tela, como no iOS.
  await setNotificationChannelAsync(CANAL, {
    name: 'Notificações',
    importance: AndroidImportance.HIGH,
  });

  const { granted } = await requestPermissionsAsync();
  if (!granted) {
    return null;
  }
  return (await getExpoPushTokenAsync({ projectId })).data;
}
