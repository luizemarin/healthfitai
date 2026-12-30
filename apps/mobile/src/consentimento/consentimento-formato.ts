import type { Consentimentos, Termo, TipoTermo } from './consentimento-api';

/**
 * Regras e textos do consentimento para o aluno (MB-CON-01).
 * Os termos e as recusas do back já são escritos para o aluno e vão como vêm.
 */
export const FALHA_PADRAO = 'Pode ter sido uma falha momentânea. Tente de novo em instantes.';

/** Códigos do back que mudam o que a tela faz. */
export const CODIGOS = {
  /** Menor de 18 anos: quem decide é o responsável legal. */
  responsavel: 'RESPONSAVEL_NECESSARIO',
  /** O texto mudou enquanto o aluno lia: precisa ler o novo. */
  desatualizado: 'TERMO_DESATUALIZADO',
  /** Já aceito (ex.: em outro aparelho): vale como aceite. */
  jaAceito: 'CONSENTIMENTO_JA_ATIVO',
} as const;

/** Versão de cada termo sobre a qual o aluno já decidiu neste aparelho (aceitou ou não). */
export type Decisoes = Partial<Record<TipoTermo, string>>;

export interface TermoPendente {
  termo: Termo;
  /** O aluno tinha aceitado uma versão anterior. */
  atualizado: boolean;
}

/** Há termo sem aceite em que o aluno ainda não decidiu? Versão nova conta como não decidida. */
export function precisaDecidir({ situacao }: Consentimentos, decisoes: Decisoes): boolean {
  return situacao.some(({ tipo, versaoAtual, ativo }) => !ativo && decisoes[tipo] !== versaoAtual);
}

/** Termos sem aceite em vigor, na ordem da API. */
export function termosPendentes(
  termos: Termo[],
  { situacao, historico }: Consentimentos,
): TermoPendente[] {
  return termos
    .filter(({ tipo }) => !situacao.some((item) => item.tipo === tipo && item.ativo))
    .map((termo) => ({
      termo,
      atualizado: historico.some(
        ({ tipo, versaoTermo, revogadoEm }) =>
          tipo === termo.tipo && versaoTermo !== termo.versao && revogadoEm === null,
      ),
    }));
}
