import { request } from "./api";

// Contrato da API ("Meu nivelamento", documentado em /dev; spec em /apispec_1.json).
// Valem para qualquer papel (usuario, gestor, admin) e sempre para a pessoa do token.
//
// GET /api/usuarios/me/competencias
//     -> 200 [{ competencia_id, nome, descricao,
//               nivelamento: { status: "pendente" | "em_andamento" | "concluida",
//                              avaliacao_id, nivel: { id, nome } | null } }]
//        [] quando a pessoa ainda não escolheu nenhuma competência.
//
// PUT /api/usuarios/me/competencias   corpo: { competencia_ids: [5, 10, 2] }
//     -> 200 a seleção atual, no mesmo formato do GET
//        400 { error } IDs inválidos/repetidos/inexistentes (a seleção anterior fica)
//        409 { error } conflito (nada é alterado)
//     Substitui a seleção inteira. Competências retiradas ficam inativas, sem
//     perder avaliações já feitas.
//
// Prioridade: o back-end ainda não guarda a ordem (a tabela usuario_competencia
// não tem coluna de prioridade e o GET devolve a lista ordenada por ID). Por
// isso, por enquanto, a tela de escolha envia só a prioridade 1 (ENVIADAS em
// pages/Competencias.jsx). Detalhes de todas as rotas: docs/backend-api.md.

export function listarEscolhidas(opcoes = {}) {
  return request("/api/usuarios/me/competencias", { auth: true, ...opcoes });
}

export function salvarEscolhidas(competenciaIds, opcoes = {}) {
  return request("/api/usuarios/me/competencias", {
    method: "PUT",
    body: { competencia_ids: competenciaIds },
    auth: true,
    ...opcoes,
  });
}

// ---------- Questionário de nivelamento (diagnóstico inicial) ----------
// Mede o nível de partida da pessoa numa competência escolhida: uma questão
// por habilidade, de múltipla escolha. As pontuações nunca chegam ao front.
//
// POST /api/usuarios/me/competencias/{competencia_id}/nivelamento   (sem corpo)
//     -> 201 abre uma avaliação; 200 retoma a que está aberta:
//        { avaliacao_id, competencia_id, status: "em_andamento",
//          questoes: [{ id, habilidade_id, enunciado, instrucoes, ordem,
//                       tempo_estimado_min, alternativa_escolhida_id?,
//                       alternativas: [{ id, texto, ordem }] }] }
//        404 competência não escolhida (ou escolha inativa)
//        409 já concluído, reavaliação aberta ou alguma habilidade sem questão
//            cadastrada (o banco inicial não tem questões: gestor/admin cadastram
//            em POST /api/tarefas)
//
// PUT /api/usuarios/me/nivelamentos/{avaliacao_id}/questoes/{tarefa_id}/resposta
//     corpo: { alternativa_id }  -> 200 { avaliacao_id, tarefa_id, alternativa_id }
//     A resposta pode ser trocada até a conclusão. 409 se a avaliação já fechou.
//
// POST /api/usuarios/me/nivelamentos/{avaliacao_id}/concluir   (sem corpo)
//     -> 200 { avaliacao_id, competencia_id, status: "concluida", pontuacao_total,
//              pontuacao_maxima, percentual_pontuacao, nivel: { id, nome } }
//        409 se falta responder alguma questão. Repetir devolve o resultado salvo.

export function iniciarNivelamento(competenciaId, opcoes = {}) {
  return request(`/api/usuarios/me/competencias/${competenciaId}/nivelamento`, {
    method: "POST",
    auth: true,
    ...opcoes,
  });
}

export function responderQuestao(avaliacaoId, tarefaId, alternativaId, opcoes = {}) {
  return request(`/api/usuarios/me/nivelamentos/${avaliacaoId}/questoes/${tarefaId}/resposta`, {
    method: "PUT",
    body: { alternativa_id: alternativaId },
    auth: true,
    ...opcoes,
  });
}

export function concluirNivelamento(avaliacaoId, opcoes = {}) {
  return request(`/api/usuarios/me/nivelamentos/${avaliacaoId}/concluir`, {
    method: "POST",
    auth: true,
    ...opcoes,
  });
}

// Competências cujo nivelamento a API recusou por não estar pronto (409 sem
// questões). Guardado nesta aba (sessionStorage) para a Home não convidar de
// novo a pessoa para um nivelamento que ainda não existe. As questões são as
// mesmas para todo mundo, então a marca não depende de quem está logado.
const INDISPONIVEIS = "nivelamento-indisponivel";

function lerIndisponiveis() {
  try {
    return JSON.parse(sessionStorage.getItem(INDISPONIVEIS)) ?? [];
  } catch {
    return [];
  }
}

export function marcarIndisponivel(competenciaId) {
  const lista = lerIndisponiveis();
  if (lista.includes(competenciaId)) return;
  try {
    sessionStorage.setItem(INDISPONIVEIS, JSON.stringify([...lista, competenciaId]));
  } catch {
    // sem armazenamento (modo privado antigo): a Home só volta a convidar
  }
}

export function nivelamentoIndisponivel(competenciaId) {
  return lerIndisponiveis().includes(competenciaId);
}
