import { getToken, lerPayload } from "./api";

// Tarefas práticas (feitas fora do app, como falar com alguém ou assumir uma
// responsabilidade) só liberam as questões e a avaliação depois de um tempo
// mínimo: a própria duração da tarefa. Assim o feedback vem depois de a pessoa
// fazer a atividade de verdade, e não logo ao abrir a tarefa.
//
// Quais tarefas são práticas: o tipo "Prática real + autoavaliação" do catálogo
// (app/data/criatividade/tarefas.json no back-end). Hoje o back-end ainda manda
// o tipo como "Atividade" (o carregamento não grava a linha "Tipo:"), então os
// códigos das 19 práticas ficam aqui também. Quando o tipo vier certo, a lista
// pode sair.
//
// O início das práticas recomendadas vem da API. As demais usam o navegador.

export const TIPO_PRATICA = "Prática real + autoavaliação";

const CODIGOS_PRATICA = new Set([
  "CRI-H1-T04", "CRI-H1-T07", "CRI-H1-T10",
  "CRI-H2-T02", "CRI-H2-T05",
  "CRI-H3-T03", "CRI-H3-T05", "CRI-H3-T08", "CRI-H3-T10",
  "CRI-H4-T05", "CRI-H4-T10",
  "CRI-H5-T05", "CRI-H5-T09",
  "CRI-H6-T02", "CRI-H6-T04", "CRI-H6-T05", "CRI-H6-T07", "CRI-H6-T09", "CRI-H6-T10",
]);

export function ehPratica(etapa) {
  if (!etapa?.questoes) return false; // só as tarefas do recomendador têm questões
  // toda tarefa feita fora do app ("... + autoavaliação") espera a duração
  return /\+\s*autoavalia/i.test(etapa.tipo ?? "") || CODIGOS_PRATICA.has(etapa.codigo);
}

// minutos de espera: a duração da tarefa (mínimo de 1 min, para nunca liberar na hora)
export function minutosMinimos(etapa) {
  return Math.max(1, Number(etapa?.duracao) || 0);
}

// chave por conta e por recomendação: outra pessoa no mesmo navegador não herda o tempo,
// e uma tarefa recomendada de novo começa do zero
function chave(etapa) {
  const conta = lerPayload(getToken() || "").sub ?? "anon";
  const tarefa = etapa.recomendacaoId ?? etapa.codigo ?? etapa.id;
  return `tarefa_inicio:${conta}:${tarefa}`;
}

export function inicioDe(etapa) {
  if (etapa.recomendacaoId) {
    const inicio = Date.parse(etapa.dataInicio);
    return Number.isFinite(inicio) ? inicio : null;
  }
  try {
    const v = Number(localStorage.getItem(chave(etapa)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function iniciar(etapa, agora = Date.now()) {
  try {
    localStorage.setItem(chave(etapa), String(agora));
  } catch {
    // sem armazenamento (aba privada): o tempo vale só enquanto a tela estiver aberta
  }
  return agora;
}

export function liberaEm(etapa, inicio) {
  return inicio == null ? null : inicio + minutosMinimos(etapa) * 60_000;
}

export function esquecer(etapa) {
  if (etapa.recomendacaoId) return;
  try {
    localStorage.removeItem(chave(etapa));
  } catch {
    // nada a fazer
  }
}
