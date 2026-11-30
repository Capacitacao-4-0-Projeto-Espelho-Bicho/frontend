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
