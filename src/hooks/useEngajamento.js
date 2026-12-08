import { useCallback, useEffect, useRef, useState } from "react";
import { getToken } from "../services/api";
import {
  consultarProgresso,
  criarEventoEngajamento,
  registrarSinalEngajamento,
  salvarAcaoProgresso,
} from "../services/engajamento";

// As tarefas das sub-trilhas recomendadas e o progresso delas vêm da tabela recomendacao
// (hooks/useRecomendacao.js); aqui só se lê o número de etapas feitas e as sub-trilhas fechadas.
export function useEngajamento(token, trilha, consultarEstado) {
  const competenciaId = trilha?.id;
  const nivelOrigem = trilha?.nivelOrigem;
  const habilitado = Boolean(token && trilha);
  const escopo = habilitado ? JSON.stringify([token, competenciaId, nivelOrigem]) : null;
  const [leitura, setLeitura] = useState(null);
  const [falhaAoSalvar, setFalhaAoSalvar] = useState(null);
  const fila = useRef(Promise.resolve());

  useEffect(() => {
    if (!escopo || !consultarEstado) return;
    let ativa = true;
    consultarProgresso(competenciaId, nivelOrigem).then((progresso) => {
      if (!ativa || getToken() !== token) return;
      setLeitura({ escopo, progresso: progresso?.subtrilhas ?? {} });
    }).catch((erro) => {
      if (ativa && getToken() === token) setLeitura({ escopo, erro });
    });
    return () => { ativa = false; };
  }, [escopo, token, competenciaId, nivelOrigem, consultarEstado]);

  const salvar = useCallback((nome, dados) => {
    if (!escopo || getToken() !== token) return null;
    const evento = criarEventoEngajamento(nome, dados);
    fila.current = fila.current.then(() => {
      if (getToken() === token) return salvarAcaoProgresso(competenciaId, nivelOrigem, evento);
    }).catch(() => {
      if (getToken() === token) setFalhaAoSalvar(escopo);
    });
    return evento.evento_id;
  }, [escopo, token, competenciaId, nivelOrigem]);

  const registrar = useCallback((nome, dados) => {
    if (escopo && getToken() === token) {
      registrarSinalEngajamento(nome, dados, competenciaId, nivelOrigem);
    }
  }, [escopo, token, competenciaId, nivelOrigem]);

  return {
    habilitado,
    progresso: consultarEstado && leitura?.escopo === escopo ? leitura.progresso : undefined,
    carregando: Boolean(escopo && consultarEstado && leitura?.escopo !== escopo),
    erro: escopo && (falhaAoSalvar === escopo
      ? "Parte do seu progresso ficou só nesta sessão. Não foi possível salvar na conta."
      : consultarEstado && leitura?.escopo === escopo && leitura.erro
        ? "Não foi possível carregar o progresso da sua conta."
        : null),
    salvar,
    registrar,
  };
}
