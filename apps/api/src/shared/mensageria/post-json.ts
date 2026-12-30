import { EnvioError } from './envio-error';

const TEMPO_LIMITE_MS = 10_000;

/** Respostas em que vale tentar de novo; além delas, qualquer 5xx. */
const STATUS_TEMPORARIOS = new Set([408, 409, 425, 429]);

function motivo(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  // O fetch esconde o motivo real (ex.: ECONNREFUSED) em `cause`.
  return error.cause instanceof Error ? error.cause.message : error.message;
}

/** POST com JSON para o provedor. Devolve o corpo da resposta. @throws EnvioError */
export async function postJson(
  url: string,
  corpo: unknown,
  headers: Record<string, string> = {},
): Promise<unknown> {
  let status: number;
  let texto: string;
  try {
    const resposta = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'healthfitai-api',
        ...headers,
      },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    status = resposta.status;
    texto = await resposta.text();
  } catch (error) {
    throw new EnvioError(`Sem resposta do provedor: ${motivo(error)}`, { permanente: false });
  }

  if (status < 200 || status > 299) {
    const temporario = status >= 500 || STATUS_TEMPORARIOS.has(status);
    throw new EnvioError(`HTTP ${status}: ${texto}`, { permanente: !temporario });
  }

  try {
    return JSON.parse(texto) as unknown;
  } catch {
    throw new EnvioError('O provedor respondeu num formato inesperado.', { permanente: false });
  }
}
