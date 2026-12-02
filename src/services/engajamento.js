import { request } from "./api";

export const engajamentoHabilitado = import.meta.env.VITE_ENGAJAMENTO_API === "true";

function rotaProgresso(competenciaId, nivelOrigem) {
  return `/api/engajamento/progresso/${competenciaId}/${nivelOrigem}`;
}

export function consultarProgresso(competenciaId, nivelOrigem) {
  return request(rotaProgresso(competenciaId, nivelOrigem), { auth: true });
}

export function salvarAcaoProgresso(competenciaId, nivelOrigem, evento) {
  return request(rotaProgresso(competenciaId, nivelOrigem), {
    method: "POST",
    body: evento,
    auth: true,
  });
}

export function criarEventoEngajamento(nome, dados) {
  return {
    evento_id: crypto.randomUUID(),
    nome_evento: nome,
    ocorrido_em: new Date().toISOString(),
    dados,
  };
}

export function registrarSinalEngajamento(nome, dados = {}, competenciaId, nivelOrigem) {
  if (!engajamentoHabilitado) return;
  const evento = criarEventoEngajamento(nome, dados);
  void request("/api/engajamento/eventos", {
    method: "POST",
    body: { ...evento, competencia_id: competenciaId, nivel_origem: nivelOrigem },
    auth: true,
    keepalive: nome === "trilha_tempo_foco",
  }).catch((erro) => {
    if (import.meta.env.DEV) console.warn("[Engajamento] Falha ao registrar", nome, erro.status);
  });
}
