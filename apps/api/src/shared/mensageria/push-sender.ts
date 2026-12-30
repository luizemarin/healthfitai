/**
 * Contrato do envio de push (BE-NOT-02). A entrega tem duas etapas:
 *   1. enviar  → a Expo aceita a mensagem e devolve um id
 *   2. recibos → minutos depois, ela conta se a Apple/Google recebeu
 */

export interface MensagemPush {
  titulo: string;
  corpo: string;
  /** Dados que o app recebe no toque (ex.: qual tela abrir). Nunca dado de saúde. */
  dados?: Record<string, string>;
}

export interface ReciboPush {
  /** null = entregue à Apple/Google. */
  erro: string | null;
  /** O app foi desinstalado: não enviar mais para o token. */
  dispositivoRemovido: boolean;
}

export interface PushSender {
  /** Envia e devolve o id para consultar o recibo. @throws EnvioError */
  enviar: (token: string, mensagem: MensagemPush) => Promise<string>;
  /** Recibos já disponíveis, por id. Os que ainda não saíram ficam de fora. @throws EnvioError */
  recibos: (ids: readonly string[]) => Promise<Map<string, ReciboPush>>;
}
