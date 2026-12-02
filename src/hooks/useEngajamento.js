import { useCallback, useEffect, useRef, useState } from "react";
import { getToken } from "../services/api";
import {
  consultarProgresso,
  engajamentoHabilitado,
  criarEventoEngajamento,
  registrarSinalEngajamento,
  salvarAcaoProgresso,
} from "../services/engajamento";

export function useEngajamento(token, trilha, restaurar, setFeitas, setSubAtual) {
  const competenciaId = trilha?.id;
  const nivelOrigem = trilha?.nivelOrigem;
  const habilitado = Boolean(engajamentoHabilitado && token && trilha);
  const escopo = habilitado ? JSON.stringify([token, competenciaId, nivelOrigem]) : null;
  const [leitura, setLeitura] = useState(null);
  const [falhaAoSalvar, setFalhaAoSalvar] = useState(null);
  const fila = useRef(Promise.resolve());

  useEffect(() => {
    if (!escopo) return;
    let ativa = true;
    consultarProgresso(competenciaId, nivelOrigem).then((progresso) => {
      if (!ativa || getToken() !== token) return;
      const feitas = {};
      let subAtual = 0;
      for (const sub of trilha.subtrilhas) {
        const estado = progresso?.subtrilhas?.[String(sub.id)];
        if (!estado) break;
        const quantidade = estado.etapas_processadas;
        if (!Number.isSafeInteger(quantidade) || quantidade < 0) break;
        feitas[sub.id] = quantidade;
        restaurar(sub.id, { fechadas: estado.codigos_fechados ?? [] });
        if (!estado.fechada) break;
        subAtual++;
      }
      setFeitas(feitas);
      setSubAtual(subAtual);
      setLeitura({ escopo });
    }).catch((erro) => {
      if (ativa && getToken() === token) setLeitura({ escopo, erro });
    });
    return () => { ativa = false; };
  }, [escopo, token, trilha, competenciaId, nivelOrigem, restaurar, setFeitas, setSubAtual]);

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
    carregando: Boolean(escopo && leitura?.escopo !== escopo),
    erro: escopo && (falhaAoSalvar === escopo
      ? "Parte do seu progresso ficou só nesta sessão. Não foi possível salvar na conta."
      : leitura?.escopo === escopo && leitura.erro
        ? "Não foi possível carregar o progresso da sua conta."
        : null),
    salvar,
    registrar,
  };
}
