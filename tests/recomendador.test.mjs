// Testes do cliente do recomendador (src/services/recomendador.js): conversões da resposta da API
// para as etapas da Home e a fila de conclusões que falharam.
// Rodar com:  node --test tests/recomendador.test.mjs
// Carrega o módulo pelo Vite (ssrLoadModule) para os imports funcionarem como no app.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { createServer } from "vite";

let servidor;
let r;
let api;

// localStorage mínimo (o Node não tem)
const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: (k) => memoria.delete(k),
};

before(async () => {
  servidor = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  r = await servidor.ssrLoadModule("/src/services/recomendador.js");
  api = await servidor.ssrLoadModule("/src/services/api.js");
});
after(() => servidor?.close());

// Uma tarefa como app/services/recomendador.py (serializar) devolve
function tarefaApi(id, codigo, status = "gerada", extra = {}) {
  return {
    id,
    ordem: id,
    status,
    regra: "rf_tarefas_v1",
    nota: 0.9,
    nivel: 1,
    tempo: 2,
    ajustada: null,
    tarefa: {
      atividade_id: 100 + id,
      codigo,
      nivel: 1,
      tempo: 2,
      duracao_min: 25,
      tipo: "Cenário situacional",
      titulo: `Tarefa ${codigo}`,
      objetivo: "Objetivo.",
      instrucao: "Instrução.",
      questoes: [1, 2, 3].map((ordem) => ({
        ordem,
        enunciado: `Questão ${ordem}`,
        alternativas: ["A", "B", "C", "D"].map((letra, i) => ({ ordem: i + 1, letra, texto: `Opção ${letra}` })),
      })),
    },
    ...extra,
  };
}

const sub = (habilidadeId, tarefas) => ({ habilidade_id: habilidadeId, nivel: 1, tempo: 2, rodada: 1, tarefas });

function trilhaModelo(ids) {
  return {
    id: 3,
    nivelOrigem: 1,
    subtrilhas: ids.map((id) => ({
      id,
      nome: `Sub ${id}`,
      etapas: [{ id: `modelo-${id}`, tipo: "Partida", duracao: 5, reduzida: { duracao: 2 } }],
      duracaoTotal: "cerca de 5 minutos",
    })),
  };
}

describe("conversões", () => {
  test("paraEtapa leva o id da recomendação e nunca os pontos", () => {
    const e = r.paraEtapa(tarefaApi(7, "CRI-H1-T01", "gerada", { ajustada: "Escolhemos outra tarefa para você." }));
    assert.equal(e.id, "CRI-H1-T01");
    assert.equal(e.recomendacaoId, 7);
    assert.equal(e.duracao, 25);
    assert.equal(e.reduzida, null);
    assert.equal(e.questoes.length, 3);
    assert.equal(e.atividade, "Objetivo. Instrução.");
    assert.equal(e.ajustada, "Escolhemos outra tarefa para você.");
    assert.deepEqual(e.recomendacao, { id: 7, regra: "rf_tarefas_v1", nota: 0.9, nivel: 1, tempo: 2 });
    assert.equal(r.paraEtapa(tarefaApi(8, "X")).ajustada, undefined);
    assert.doesNotMatch(JSON.stringify(e), /pontos|pontuacao/);
  });

  test("aplicarRecomendacoes troca só as sub-trilhas com tarefas", () => {
    const trilha = trilhaModelo([11, 12, 13]);
    const porId = r.indexarPorHabilidade([
      sub(11, [tarefaApi(1, "A"), tarefaApi(2, "B"), tarefaApi(3, "C")]),
      sub(12, []),
    ]);
    const nova = r.aplicarRecomendacoes(trilha, porId);
    assert.equal(nova.subtrilhas[0].recomendada, true);
    assert.deepEqual(nova.subtrilhas[0].etapas.map((e) => e.codigo), ["A", "B", "C"]);
    assert.equal(nova.subtrilhas[0].duracaoTotal, "cerca de 75 minutos");
    assert.equal(nova.subtrilhas[1], trilha.subtrilhas[1]); // sem tarefas: fica o modelo
    assert.equal(nova.subtrilhas[2], trilha.subtrilhas[2]);
    assert.equal(r.aplicarRecomendacoes(null, porId), null);
  });

  test("progressoSalvo conta as tarefas fechadas do início e acha a sub-trilha aberta", () => {
    const trilha = trilhaModelo([11, 12, 13]);
    const porId = r.indexarPorHabilidade([
      sub(11, [tarefaApi(1, "A", "concluida"), tarefaApi(2, "B", "pulada"), tarefaApi(3, "C", "concluida")]),
      sub(12, [tarefaApi(4, "D", "concluida"), tarefaApi(5, "E"), tarefaApi(6, "F", "concluida")]),
      sub(13, [tarefaApi(7, "G"), tarefaApi(8, "H"), tarefaApi(9, "I")]),
    ]);
    // a 3ª tarefa da 12 está concluída, mas a 2ª ainda não: conta só até a primeira aberta
    assert.deepEqual(r.progressoSalvo(trilha, porId), { feitas: { 11: 3, 12: 1, 13: 0 }, subAtual: 1 });
  });

  test("progressoSalvo: tudo feito fecha a trilha; sem recomendação não há progresso", () => {
    const trilha = trilhaModelo([11]);
    const feito = r.indexarPorHabilidade([sub(11, [tarefaApi(1, "A", "concluida")])]);
    assert.deepEqual(r.progressoSalvo(trilha, feito), { feitas: { 11: 1 }, subAtual: 1 });
    assert.equal(r.progressoSalvo(trilha, {}), null);
  });

  test("progressoSalvo: sub-trilha com mais da metade pulada continua aberta", () => {
    const trilha = trilhaModelo([11, 12]);
    const porId = r.indexarPorHabilidade([
      sub(11, [tarefaApi(1, "A", "pulada"), tarefaApi(2, "B", "pulada"), tarefaApi(3, "C", "concluida")]),
      sub(12, [tarefaApi(4, "D", "concluida")]),
    ]);
    assert.equal(r.progressoSalvo(trilha, porId).subAtual, 0);
    const meio = r.indexarPorHabilidade([
      sub(11, [tarefaApi(1, "A", "pulada"), tarefaApi(2, "B", "concluida"), tarefaApi(3, "C", "concluida")]),
      sub(12, [tarefaApi(4, "D", "concluida")]),
    ]);
    assert.equal(r.progressoSalvo(trilha, meio).subAtual, 2);
  });

  test("paraResultado manda as ordens da questão e da alternativa", () => {
    const etapa = r.paraEtapa(tarefaApi(1, "A"));
    const res = r.paraResultado(etapa, { respostas: { 1: "B", 2: "D", 3: "A" }, utilidade: 4, duracaoSeg: 61.6 });
    assert.deepEqual(res, {
      respostas: [
        { questao: 1, alternativa: 2 },
        { questao: 2, alternativa: 4 },
        { questao: 3, alternativa: 1 },
      ],
      utilidade: 4,
      duracao_seg: 62,
    });
    assert.equal(r.paraResultado(etapa, { respostas: {}, utilidade: 5 }).duracao_seg, 0);
  });

  test("as faixas de tempo usam os rótulos do cadastro", () => {
    assert.deepEqual(r.TEMPOS.map((t) => t.id), [1, 2, 3]);
    assert.deepEqual(r.TEMPOS.map((t) => t.curto), ["até 15 min", "15 a 45 min", "mais de 45 min"]);
    assert.equal(r.TEMPO_PADRAO, 2);
  });
});

describe("fila de conclusões", () => {
  // token com sub=42 (o payload é o que conta; a assinatura não é conferida no navegador)
  const payload = Buffer.from(JSON.stringify({ sub: "42" })).toString("base64url");
  const TOKEN = `x.${payload}.y`;
  const CHAVE = "conclusoes-pendentes:42";
  let chamadas;
  let respostas;

  beforeEach(() => {
    memoria.clear();
    api.setToken(TOKEN);
    chamadas = [];
    respostas = [];
    globalThis.window = { dispatchEvent: () => {} };
    globalThis.Event = class {};
    globalThis.fetch = async (url, opcoes) => {
      chamadas.push({ url, metodo: opcoes.method, corpo: JSON.parse(opcoes.body ?? "null") });
      const proxima = respostas.shift() ?? { status: 200, corpo: { habilidade_id: 11, tarefas: [] } };
      if (proxima.rede) throw new TypeError("rede");
      return { ok: proxima.status < 400, status: proxima.status, json: async () => proxima.corpo };
    };
  });

  const resultado = { respostas: [{ questao: 1, alternativa: 1 }], utilidade: 4, duracao_seg: 10 };

  test("conclusão aceita não fica guardada", async () => {
    const s = await r.concluirRecomendacao(5, resultado, {});
    assert.equal(s.habilidade_id, 11);
    assert.equal(chamadas[0].url, "/api/usuarios/me/recomendacoes/5");
    assert.equal(chamadas[0].metodo, "PATCH");
    assert.deepEqual(chamadas[0].corpo, { status: "concluida", ...resultado });
    assert.equal(memoria.has(CHAVE), false);
  });

  test("falha de rede guarda a conclusão e a próxima busca reenvia", async () => {
    respostas.push({ rede: true });
    await assert.rejects(r.concluirRecomendacao(5, resultado, {}), (e) => e.guardada === true);
    assert.deepEqual(Object.keys(JSON.parse(memoria.get(CHAVE))), ["5"]);
    await r.enviarPendentes({});
    assert.equal(chamadas.at(-1).url, "/api/usuarios/me/recomendacoes/5");
    assert.equal(memoria.has(CHAVE), false);
  });

  test("recusa definitiva da API não fica guardada", async () => {
    respostas.push({ status: 409, corpo: { error: "Esta tarefa já foi decidida." } });
    await assert.rejects(r.concluirRecomendacao(5, resultado, {}), (e) => e.guardada === false && e.status === 409);
    assert.equal(memoria.has(CHAVE), false);
  });

  test("reenvio que falha de novo continua na fila; 404 sai dela", async () => {
    memoria.set(CHAVE, JSON.stringify({ 5: { status: "concluida", ...resultado }, 6: { status: "concluida", ...resultado } }));
    respostas.push({ status: 500, corpo: null });
    await r.enviarPendentes({}); // erro do servidor: para na primeira e tenta de novo na próxima busca
    assert.deepEqual(Object.keys(JSON.parse(memoria.get(CHAVE))), ["5", "6"]);
    respostas.push({ status: 404, corpo: { error: "Recomendação não encontrada." } });
    await r.enviarPendentes({});
    assert.equal(memoria.has(CHAVE), false);
  });

  test("a fila é por conta", async () => {
    respostas.push({ rede: true });
    await assert.rejects(r.concluirRecomendacao(5, resultado, {}));
    const outro = Buffer.from(JSON.stringify({ sub: "7" })).toString("base64url");
    api.setToken(`x.${outro}.y`);
    await r.enviarPendentes({});
    assert.equal(chamadas.length, 1); // nada da conta 42 foi enviado com o token da 7
    assert.ok(memoria.has(CHAVE));
  });
});

describe("carregar ao abrir a Home (GET antes do POST)", () => {
  const ROTA = "/api/usuarios/me/competencias/3/recomendacoes";
  let chamadas;
  let respostas;

  beforeEach(() => {
    memoria.clear();
    api.setToken("x.e30.y");
    chamadas = [];
    respostas = [];
    globalThis.window = { dispatchEvent: () => {} };
    globalThis.Event = class {};
    globalThis.fetch = async (url, opcoes) => {
      chamadas.push({ url, metodo: opcoes.method, corpo: opcoes.body === undefined ? undefined : JSON.parse(opcoes.body) });
      const proxima = respostas.shift();
      return { ok: proxima.status < 400, status: proxima.status, json: async () => proxima.corpo };
    };
  });

  const lido = (desatualizada) => ({ competencia_id: 3, tempo: 2, desatualizada, habilidades: [sub(11, [tarefaApi(1, "CRI-H2-T01")])] });

  test("tarefas já gravadas: só o GET, sem corpo e sem gravar", async () => {
    respostas.push({ status: 200, corpo: lido(false) });
    const resposta = await r.carregarRecomendacoes(3, {});
    assert.deepEqual(resposta, lido(false));
    assert.deepEqual(chamadas, [{ url: ROTA, metodo: "GET", corpo: undefined }]);
  });

  test("primeiro acesso ou tarefas vencidas: GET e depois POST, que grava", async () => {
    const gravado = { competencia_id: 3, tempo: 2, habilidades: [sub(11, [tarefaApi(2, "CRI-H2-T02")])] };
    respostas.push({ status: 200, corpo: lido(true) }, { status: 200, corpo: gravado });
    assert.deepEqual(await r.carregarRecomendacoes(3, {}), gravado);
    assert.deepEqual(chamadas.map((c) => [c.metodo, c.url, c.corpo]), [["GET", ROTA, undefined], ["POST", ROTA, {}]]);
  });

  test("back-end sem o GET (405) segue pelo POST", async () => {
    respostas.push({ status: 405, corpo: null }, { status: 200, corpo: { habilidades: [] } });
    assert.deepEqual(await r.carregarRecomendacoes(3, {}), { habilidades: [] });
    assert.deepEqual(chamadas.map((c) => c.metodo), ["GET", "POST"]);
  });

  test("outro erro do GET não chama o POST", async () => {
    respostas.push({ status: 404, corpo: { error: "Competência não selecionada pelo usuário." } });
    await assert.rejects(r.carregarRecomendacoes(3, {}), (e) => e.status === 404);
    assert.equal(chamadas.length, 1);
  });

  test("nível de teste vai na query do GET e no corpo do POST", async () => {
    respostas.push({ status: 200, corpo: lido(true) }, { status: 200, corpo: lido(false) });
    await r.carregarRecomendacoes(3, { nivel: 4 });
    assert.deepEqual(chamadas.map((c) => [c.url, c.corpo]), [[`${ROTA}?nivel=4`, undefined], [ROTA, { nivel: 4 }]]);
  });

  test("resposta à sugestão de volta: POST em /nivel/retorno com aceitar", async () => {
    respostas.push({ status: 200, corpo: lido(false) });
    await r.responderRetorno(3, true, { nivel: 2 });
    assert.deepEqual(chamadas, [
      { url: "/api/usuarios/me/competencias/3/nivel/retorno", metodo: "POST", corpo: { nivel: 2, aceitar: true } },
    ]);
  });

  test("resposta à sugestão de mudança: POST em /nivel/mudanca com aceitar e o nível visto", async () => {
    respostas.push({ status: 200, corpo: lido(false) }, { status: 409, corpo: { error: "A sugestão de nível mudou." } });
    await r.responderMudanca(3, false, 2, {});
    await assert.rejects(r.responderMudanca(3, true, 2, {}), (e) => e.status === 409);
    assert.deepEqual(chamadas, [
      { url: "/api/usuarios/me/competencias/3/nivel/mudanca", metodo: "POST", corpo: { aceitar: false, para: 2 } },
      { url: "/api/usuarios/me/competencias/3/nivel/mudanca", metodo: "POST", corpo: { aceitar: true, para: 2 } },
    ]);
  });
});

describe("nível em uso (modelo de nível do back-end)", () => {
  const competencia = {
    competencia_id: 3,
    nivel_atual: { id: 3, nome: "Intermediário", origem: "modelo" },
    sugestao_retorno: null,
  };

  test("lê o nível da resposta da competência e da sub-trilha", () => {
    const daCompetencia = { competencia_id: 3, nivel_atual: { id: 2 }, sugestao_retorno: null, habilidades: [] };
    assert.deepEqual(r.nivelDaResposta(daCompetencia), { nivel_atual: { id: 2 }, sugestao_retorno: null });
    assert.deepEqual(r.nivelDaResposta({ habilidade_id: 13, nivel: 2, tarefas: [] }), { nivel_atual: { id: 2 } });
    assert.equal(r.nivelDaResposta({ competencia_id: 3, habilidades: [] }), null); // back-end anterior
    assert.equal(r.nivelDaResposta(null), null);
  });

  test("só muda quando o nível ou a sugestão de volta mudam", () => {
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 } }, competencia), false);
    assert.equal(r.nivelMudou({ nivel_atual: { id: 2 } }, competencia), true);
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_retorno: null }, competencia), false);
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_retorno: { nivel: { id: 2 } } }, competencia), true);
    // a resposta de uma sub-trilha não diz nada da sugestão
    const comSugestao = { ...competencia, sugestao_retorno: { nivel: { id: 2 } } };
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 } }, comSugestao), false);
  });

  test("back-end sem o modelo de nível não muda nada", () => {
    assert.equal(r.nivelMudou({ nivel_atual: { id: 2 } }, { competencia_id: 3 }), false);
    assert.equal(r.nivelMudou(null, competencia), false);
  });

  const sugestao = { nivel: { id: 2, nome: "Básico" }, direcao: "descer", motivo: "Você recusou ou pulou três tarefas." };

  test("lê a sugestão de mudança da competência e da sub-trilha, quando vem", () => {
    const comSugestao = { nivel_atual: { id: 3 }, sugestao_retorno: null, sugestao_mudanca: sugestao };
    assert.deepEqual(r.nivelDaResposta({ competencia_id: 3, ...comSugestao, habilidades: [] }), comSugestao);
    assert.deepEqual(r.nivelDaResposta({ habilidade_id: 13, nivel: 3, tarefas: [], ...comSugestao }), comSugestao);
    const semSugestao = { nivel_atual: { id: 3 }, sugestao_retorno: null, sugestao_mudanca: null };
    assert.deepEqual(r.nivelDaResposta({ competencia_id: 3, ...semSugestao }), semSugestao);
  });

  test("muda quando a sugestão de mudança aparece, troca ou some", () => {
    const comSugestao = { ...competencia, sugestao_mudanca: sugestao };
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_mudanca: sugestao }, competencia), true);
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_mudanca: { ...sugestao } }, comSugestao), false);
    const outra = { ...sugestao, nivel: { id: 1, nome: "Iniciante" } };
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_mudanca: outra }, comSugestao), true);
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_mudanca: null }, comSugestao), true);
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 }, sugestao_mudanca: null }, competencia), false);
    // a resposta do back-end anterior não diz nada da sugestão de mudança
    assert.equal(r.nivelMudou({ nivel_atual: { id: 3 } }, comSugestao), false);
  });
});
