import { request } from "./api";

function rotaProgresso(competenciaId, nivelOrigem) {
  return `/api/engajamento/progresso/${competenciaId}/${nivelOrigem}`;
}

export function consultarProgresso(competenciaId, nivelOrigem) {
  return request(rotaProgresso(competenciaId, nivelOrigem), { auth: true });
}

export function salvarAcaoProgresso(competenciaId, nivelOrigem, evento) {
  return enviarEvento(evento, competenciaId, nivelOrigem);
}

export function criarEventoEngajamento(nome, dados) {
  return {
    evento_id: crypto.randomUUID(),
    nome_evento: nome,
    ocorrido_em: new Date().toISOString(),
    dados,
  };
}

function enviarEvento(evento, competenciaId, nivelOrigem) {
  return request("/api/engajamento/eventos", {
    method: "POST",
    body: { ...evento, competencia_id: competenciaId, nivel_origem: nivelOrigem },
    auth: true,
    keepalive: evento.nome_evento === "trilha_tempo_foco",
  });
}

export function registrarSinalEngajamento(nome, dados = {}, competenciaId, nivelOrigem) {
  const evento = criarEventoEngajamento(nome, dados);
  void enviarEvento(evento, competenciaId, nivelOrigem).catch((erro) => {
    if (import.meta.env.DEV) console.warn("[Engajamento] Falha ao registrar", nome, erro.status);
  });
}
