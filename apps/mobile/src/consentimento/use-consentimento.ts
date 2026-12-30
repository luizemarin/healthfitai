import { useCallback, useEffect, useRef, useState } from 'react';

import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import { consentimentoApi } from './consentimento-api';
import { CODIGOS, FALHA_PADRAO, termosPendentes } from './consentimento-formato';
import { decisaoLocal } from './decisao-local';
import { ApiError } from '../api/api-error';
import { mensagemDoErro } from '../questionario/erros';
import { identificacaoDoAluno } from '../questionario/submissoes-api';
import { SEM_CADASTRO } from '../questionario/use-questionario';

import type { Termo, TipoTermo } from './consentimento-api';
import type { Decisoes, TermoPendente } from './consentimento-formato';

export type FaseConsentimento =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; mensagem: string; podeTentarDeNovo: boolean }
  /** Todos os termos já estão aceitos. */
  | { tipo: 'nada-pendente' }
  /** Menor de 18 anos: não aceita pelo app. */
  | { tipo: 'responsavel'; mensagem: string }
  | { tipo: 'pronta'; pendentes: TermoPendente[] };

export type Marcados = Partial<Record<TipoTermo, boolean>>;

/** `noTopo`: os termos foram recarregados, e a tela volta ao começo. */
export interface Aviso {
  mensagem: string;
  noTopo: boolean;
}

interface UseConsentimento {
  fase: FaseConsentimento;
  marcados: Marcados;
  aviso: Aviso | null;
  salvando: boolean;
  alternar: (tipo: TipoTermo) => void;
  concluir: () => void;
  sair: () => void;
  recarregar: () => void;
}

function codigoDoErro(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

function versoes(termos: Termo[]): Decisoes {
  return Object.fromEntries(termos.map(({ tipo, versao }) => [tipo, versao]));
}

function sair(): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

/**
 * MB-CON-01 · Tela dos termos: mostra os que estão sem aceite, todos desmarcados. O aluno marca os
 * que aceita e continua; não marcar é recusar, e cada termo é independente do outro.
 *
 * Os aceites vão um por vez. Se um falhar, os que já foram saem da tela e só o resto fica.
 */
export function useConsentimento(): UseConsentimento {
  const [quem] = useState(identificacaoDoAluno);
  const [fase, setFase] = useState<FaseConsentimento>(() =>
    quem ? { tipo: 'carregando' } : SEM_CADASTRO,
  );
  const [tentativa, setTentativa] = useState(0);
  const [marcados, setMarcados] = useState<Marcados>({});
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [salvando, setSalvando] = useState(false);
  // Se o aluno voltar durante o envio, a tela já saiu: não pode navegar de novo.
  const aberta = useRef(false);

  useEffect(() => {
    aberta.current = true;
    return () => {
      aberta.current = false;
    };
  }, []);

  useEffect(() => {
    if (!quem) {
      console.error(
        '[consentimento] EXPO_PUBLIC_ALUNO_ID/EXPO_PUBLIC_PROFISSIONAL_ID não definidas (ver .env.example).',
      );
      return undefined;
    }
    let ativo = true;

    Promise.all([consentimentoApi.termos(), consentimentoApi.consentimentos(quem)])
      .then(([termos, consentimentos]) => {
        if (ativo) {
          const pendentes = termosPendentes(termos, consentimentos);
          setFase(pendentes.length > 0 ? { tipo: 'pronta', pendentes } : { tipo: 'nada-pendente' });
        }
      })
      .catch((error: unknown) => {
        if (!ativo) {
          return;
        }
        console.error('[consentimento] Falha ao carregar os termos.', error);
        setFase({
          tipo: 'erro',
          mensagem: mensagemDoErro(error, FALHA_PADRAO),
          podeTentarDeNovo: true,
        });
      });

    return () => {
      ativo = false;
    };
  }, [quem, tentativa]);

  const recarregar = useCallback((): void => {
    setMarcados({});
    setFase({ tipo: 'carregando' });
    setTentativa((atual) => atual + 1);
  }, []);

  const alternar = useCallback((tipo: TipoTermo): void => {
    setMarcados((atual) => ({ ...atual, [tipo]: !atual[tipo] }));
    setAviso(null);
  }, []);

  async function enviar(alunoId: string, pendentes: TermoPendente[]): Promise<void> {
    const termos = pendentes.map(({ termo }) => termo);
    const aceitos: TipoTermo[] = [];

    try {
      for (const termo of termos.filter(({ tipo }) => marcados[tipo])) {
        // Um por vez: se um falhar, dá para saber exatamente quais já foram aceitos.
        await aceitar(termo);
        aceitos.push(termo.tipo);
      }
      decisaoLocal.gravar(alunoId, versoes(termos));
      if (aberta.current) {
        sair();
      }
    } catch (error) {
      tratarFalha(error, alunoId, pendentes, aceitos);
    }
  }

  async function aceitar(termo: Termo): Promise<void> {
    if (!quem) {
      return;
    }
    try {
      await consentimentoApi.aceitar(quem, termo);
    } catch (error) {
      if (codigoDoErro(error) !== CODIGOS.jaAceito) {
        throw error;
      }
    }
  }

  function tratarFalha(
    error: unknown,
    alunoId: string,
    pendentes: TermoPendente[],
    aceitos: TipoTermo[],
  ): void {
    const codigo = codigoDoErro(error);
    const mensagem = mensagemDoErro(error, FALHA_PADRAO);

    if (codigo === CODIGOS.responsavel) {
      // Não depende do aluno: guarda para não perguntar de novo a cada abertura do app.
      decisaoLocal.gravar(alunoId, versoes(pendentes.map(({ termo }) => termo)));
      setFase({ tipo: 'responsavel', mensagem });
      AccessibilityInfo.announceForAccessibility(mensagem);
      return;
    }

    console.error('[consentimento] Falha ao registrar o aceite.', error);
    const desatualizado = codigo === CODIGOS.desatualizado;
    setAviso({ mensagem, noTopo: desatualizado });
    AccessibilityInfo.announceForAccessibility(mensagem);
    if (desatualizado) {
      recarregar();
      return;
    }
    setFase({
      tipo: 'pronta',
      pendentes: pendentes.filter(({ termo }) => !aceitos.includes(termo.tipo)),
    });
  }

  function concluir(): void {
    if (!quem || fase.tipo !== 'pronta' || salvando) {
      return;
    }
    setAviso(null);
    setSalvando(true);
    enviar(quem.alunoId, fase.pendentes)
      .catch(() => {}) // enviar já trata as falhas
      .finally(() => {
        setSalvando(false);
      });
  }

  return { fase, marcados, aviso, salvando, alternar, concluir, sair, recarregar };
}
