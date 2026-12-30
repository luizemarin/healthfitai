import { z } from 'zod';

import { EnvioError } from './envio-error';
import { postJson } from './post-json';

import type { PushSender } from './push-sender';

const URL_EXPO = 'https://exp.host/--/api/v2/push';
const NAO_REGISTRADO = 'DeviceNotRegistered';

const resultadoSchema = z.object({
  status: z.enum(['ok', 'error']),
  id: z.string().optional(),
  message: z.string().optional(),
  details: z.object({ error: z.string().optional() }).optional(),
});

const envioSchema = z.object({ data: resultadoSchema });
const recibosSchema = z.object({ data: z.record(z.string(), resultadoSchema) });

type Resultado = z.output<typeof resultadoSchema>;

function descreverErro({ message, details }: Resultado): string {
  return [details?.error, message].filter(Boolean).join(': ') || 'Erro não informado pela Expo.';
}

function respostaInesperada(): EnvioError {
  return new EnvioError('A Expo respondeu num formato inesperado.', { permanente: false });
}

/** Push pela Expo (https://docs.expo.dev/push-notifications/sending-notifications). */
export const expoPushSender: PushSender = {
  async enviar(token, { titulo, corpo, dados }) {
    const resposta = await postJson(`${URL_EXPO}/send`, {
      to: token,
      title: titulo,
      body: corpo,
      sound: 'default',
      ...(dados && { data: dados }),
    });

    const { data } = envioSchema.safeParse(resposta);
    if (!data) {
      throw respostaInesperada();
    }
    const resultado = data.data;
    if (resultado.status === 'error') {
      throw new EnvioError(descreverErro(resultado), {
        permanente: true,
        dispositivoRemovido: resultado.details?.error === NAO_REGISTRADO,
      });
    }
    if (!resultado.id) {
      throw respostaInesperada();
    }
    return resultado.id;
  },

  async recibos(ids) {
    const resposta = await postJson(`${URL_EXPO}/getReceipts`, { ids });

    const { data } = recibosSchema.safeParse(resposta);
    if (!data) {
      throw respostaInesperada();
    }
    return new Map(
      Object.entries(data.data).map(([id, recibo]) => [
        id,
        {
          erro: recibo.status === 'ok' ? null : descreverErro(recibo),
          dispositivoRemovido: recibo.details?.error === NAO_REGISTRADO,
        },
      ]),
    );
  },
};
