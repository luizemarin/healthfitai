interface OpcoesEnvioError {
  permanente: boolean;
  /** Só push: o app foi desinstalado, não enviar mais para este token. */
  dispositivoRemovido?: boolean;
}

/**
 * Falha ao entregar uma mensagem ao provedor (Resend ou Expo). Não vira resposta
 * HTTP: o envio acontece no worker, que decide se tenta de novo.
 *   permanente = false → rede, limite de envios ou provedor fora do ar: tentar de novo
 *   permanente = true  → chave, remetente ou destino inválido: repetir não resolve
 */
export class EnvioError extends Error {
  public readonly permanente: boolean;

  public readonly dispositivoRemovido: boolean;

  constructor(message: string, { permanente, dispositivoRemovido = false }: OpcoesEnvioError) {
    super(message);
    this.name = 'EnvioError';
    this.permanente = permanente;
    this.dispositivoRemovido = dispositivoRemovido;
  }
}
