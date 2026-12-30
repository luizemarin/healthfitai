import { useCallback, useEffect, useState } from 'react';

import { AccessibilityInfo } from 'react-native';

import { ativarConvite, validarConvite } from './auth';
import {
  conviteRecusado,
  erroDaSenha,
  LINK_INVALIDO,
  mensagemDoConvite,
  validarSenhaNova,
} from './convite-formato';

import type { ConviteAtivacao } from './auth';

export type FaseConvite =
  | { tipo: 'carregando' }
  /** Falha passageira: vale tentar de novo. */
  | { tipo: 'erro'; mensagem: string }
  /** O link não serve (inválido, expirado, já usado…). */
  | { tipo: 'recusado'; mensagem: string }
  | { tipo: 'pronto'; convite: ConviteAtivacao };

interface UseConvite {
  fase: FaseConvite;
  senha: string;
  erroSenha: string | null;
  aviso: string | null;
  ativando: boolean;
  alterarSenha: (valor: string) => void;
  ativar: () => void;
  recarregar: () => void;
}

/** Lê em voz alta no VoiceOver e no TalkBack (`accessibilityLiveRegion` só existe no Android). */
function anunciar(texto: string): void {
  AccessibilityInfo.announceForAccessibility(texto);
}

/**
 * MB-AUT-01 · Ativação pelo link de convite:
 *   1. valida o token no back ao abrir;
 *   2. o aluno cria a senha (conferida com as mesmas regras do back);
 *   3. ativa → a sessão é guardada e o guard do _layout abre a área do aluno.
 */
export function useConvite(token: string | null): UseConvite {
  const [fase, setFase] = useState<FaseConvite>(() =>
    token ? { tipo: 'carregando' } : { tipo: 'recusado', mensagem: LINK_INVALIDO },
  );
  const [tentativa, setTentativa] = useState(0);
  const [senha, setSenha] = useState('');
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ativando, setAtivando] = useState(false);

  useEffect(() => {
    if (!token) {
      return undefined;
    }
    let ativo = true;

    validarConvite(token)
      .then((convite) => {
        if (ativo) {
          setFase({ tipo: 'pronto', convite });
        }
      })
      .catch((error: unknown) => {
        if (!ativo) {
          return;
        }
        console.warn('[convite] Falha ao validar o convite.', error);
        setFase({
          tipo: conviteRecusado(error) ? 'recusado' : 'erro',
          mensagem: mensagemDoConvite(error),
        });
      });

    return () => {
      ativo = false;
    };
  }, [token, tentativa]);

  const recarregar = useCallback((): void => {
    setFase({ tipo: 'carregando' });
    setTentativa((atual) => atual + 1);
  }, []);

  function alterarSenha(valor: string): void {
    setSenha(valor);
    setErroSenha(null);
  }

  function mostrarErroSenha(texto: string): void {
    setErroSenha(texto);
    anunciar(texto);
  }

  function ativar(): void {
    if (!token || ativando) {
      return;
    }
    setAviso(null);
    const erroLocal = validarSenhaNova(senha);
    if (erroLocal) {
      mostrarErroSenha(erroLocal);
      return;
    }

    setAtivando(true);
    // Deu certo: a tela troca sozinha (guard do _layout).
    ativarConvite(token, senha).catch((error: unknown) => {
      setAtivando(false);
      const recusaDaSenha = erroDaSenha(error);
      if (recusaDaSenha) {
        mostrarErroSenha(recusaDaSenha);
        return;
      }

      console.warn('[convite] Falha ao ativar o acesso.', error);
      const mensagem = mensagemDoConvite(error);
      if (conviteRecusado(error)) {
        // Ex.: o convite expirou ou foi cancelado enquanto o aluno criava a senha.
        setFase({ tipo: 'recusado', mensagem });
      } else {
        setAviso(mensagem);
      }
      anunciar(mensagem);
    });
  }

  return { fase, senha, erroSenha, aviso, ativando, alterarSenha, ativar, recarregar };
}
