import { request } from "./api";

// Perguntas de nivelamento (no back-end, "tarefa": habilidade + nível + alternativas pontuadas).
//
// POST /api/tarefas  (somente gestor e admin)
//      corpo: { habilidade_id*, nivel_id*, enunciado*, instrucoes, ordem* (1 a 5),
//               tempo_estimado_min (padrão 15),
//               alternativas*: [{ ordem* (1 a 5, únicas), texto*, pontuacao* (0 a 99999.99), justificativa }] }
//               (2 a 5 alternativas)
//      -> 201 a pergunta completa, com ids | 400 { error } | 403 | 409 { error }
//
// O nivelamento de uma competência só abre quando CADA habilidade dela tem uma pergunta com
// 2 ou mais alternativas; vale a de menor ordem. A nota (% da pontuação máxima) define o nível.
// Não existe GET: a lista do painel mostra só o que foi cadastrado nesta visita.
export function cadastrarQuestao(dados, opcoes = {}) {
  return request("/api/tarefas", { method: "POST", body: dados, auth: true, ...opcoes });
}
