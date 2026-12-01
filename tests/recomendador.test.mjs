// Testes do recomendador de tarefas (src/services/recomendador.js).
// Rodar com:  node --test tests/recomendador.test.mjs
// Carrega o módulo pelo Vite (ssrLoadModule) para os imports de JSON funcionarem como no app.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createServer } from "vite";

const HABILIDADES = [11, 12, 13, 14, 15, 16];
let servidor;
let r;
let tarefas;

before(async () => {
  servidor = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  r = await servidor.ssrLoadModule("/src/services/recomendador.js");
  tarefas = (await servidor.ssrLoadModule("/src/data/criatividade/tarefas.json")).default.tarefas;
});
after(() => servidor?.close());

describe("catálogo", () => {
  test("as habilidades 11 a 16 têm recomendação; as outras não", () => {
    for (const h of HABILIDADES) assert.equal(r.temRecomendacao(h), true);
    for (const h of [1, 10, 17, 20, "provisoria-1", undefined]) assert.equal(r.temRecomendacao(h), false);
  });

  test("60 tarefas, 10 por habilidade, 3 ou 4 questões de 4 alternativas, sem pontuação no bundle", () => {
    const lista = Object.values(tarefas);
    assert.equal(lista.length, 60);
    for (const h of HABILIDADES) assert.equal(lista.filter((t) => t.habilidadeId === h).length, 10);
    for (const t of lista) {
      assert.ok(t.questoes.length === 3 || t.questoes.length === 4, t.codigo);
      for (const q of t.questoes) {
        assert.equal(q.alternativas.length, 4);
        for (const a of q.alternativas) assert.equal("pontuacao" in a || "pontos" in a, false);
      }
    }
  });
});

describe("ranking do modelo", () => {
  test("cada situação lista as 10 tarefas da habilidade, da maior para a menor nota", () => {
    for (const h of HABILIDADES) {
      for (let nivel = 1; nivel <= 4; nivel += 1) {
        for (let tempo = 1; tempo <= 3; tempo += 1) {
          const lista = r.ranquear({ habilidadeId: h, nivel, tempo });
          assert.equal(lista.length, 10, `${h}|${nivel}|${tempo}`);
          assert.equal(new Set(lista.map(([c]) => c)).size, 10);
          for (const [codigo] of lista) assert.equal(tarefas[codigo].habilidadeId, h);
          for (let i = 1; i < lista.length; i += 1) assert.ok(lista[i - 1][1] >= lista[i][1]);
        }
      }
    }
  });

  test("a 1ª escolha é do nível da pessoa em pelo menos 90% das 72 situações e sempre cabe no tempo", () => {
    let nivelCerto = 0;
    for (const h of HABILIDADES) {
      for (let nivel = 1; nivel <= 4; nivel += 1) {
        for (let tempo = 1; tempo <= 3; tempo += 1) {
          const t = r.recomendar({ habilidadeId: h, nivel, tempo });
          if (t.nivel === nivel) nivelCerto += 1;
          assert.ok(t.tempo <= tempo, `${h}|${nivel}|${tempo} -> ${t.codigo} não cabe no tempo`);
        }
      }
    }
    assert.ok(nivelCerto / 72 >= 0.9, `só ${nivelCerto}/72 no nível da pessoa`);
  });

  test("habilidade desconhecida não devolve nada; nível e tempo fora da faixa são limitados", () => {
    assert.deepEqual(r.ranquear({ habilidadeId: 20, nivel: 1, tempo: 1 }), []);
    assert.equal(r.recomendar({ habilidadeId: 20, nivel: 1, tempo: 1 }), null);
    assert.deepEqual(r.montarEtapas({ habilidadeId: 20, nivel: 1, tempo: 1 }), []);
    assert.deepEqual(
      r.ranquear({ habilidadeId: 11, nivel: 9, tempo: 0 }),
      r.ranquear({ habilidadeId: 11, nivel: 4, tempo: 1 })
    );
  });
});

describe("montarEtapas", () => {
  const base = { habilidadeId: 11, nivel: 2, tempo: 2 };

  test("devolve 3 tarefas diferentes da habilidade, com o formato de etapa da Home", () => {
    const etapas = r.montarEtapas(base);
    assert.equal(etapas.length, r.QUANTIDADE);
    assert.equal(new Set(etapas.map((e) => e.codigo)).size, 3);
    for (const e of etapas) {
      assert.equal(e.id, e.codigo);
      assert.equal(e.reduzida, null);
      assert.ok(e.duracao > 0 && e.titulo && e.tipo && e.atividade && e.questoes.length >= 3);
    }
    assert.equal(etapas[0].recomendacao.regra, "rf_tarefas_v1");
    assert.equal(etapas[0].codigo, r.recomendar(base).codigo);
  });

  test("tarefas fechadas ficam onde estão, mesmo se o tempo mudar", () => {
    const [a] = r.montarEtapas(base);
    const depois = r.montarEtapas({ ...base, tempo: 1, fechadas: [a.codigo] });
    assert.equal(depois[0].codigo, a.codigo);
    assert.equal(depois.length, 3);
    assert.equal(new Set(depois.map((e) => e.codigo)).size, 3);
  });

  test("recusa por tempo traz uma tarefa que cabe numa faixa menor; a recusada não volta em outra vaga", () => {
    const [a] = r.montarEtapas({ habilidadeId: 16, nivel: 3, tempo: 3 });
    const ajustes = { 0: { excluidos: [a.codigo], dTempo: -1, dNivel: 0 } };
    const trocadas = r.montarEtapas({ habilidadeId: 16, nivel: 3, tempo: 3, ajustes });
    assert.notEqual(trocadas[0].codigo, a.codigo);
    assert.ok(!trocadas.some((e) => e.codigo === a.codigo));
    assert.ok(trocadas[0].tempoTarefa <= 2);
    assert.match(trocadas[0].ajustada, /outra tarefa/);
  });

  test("recusa por dificuldade desce um nível", () => {
    const ajustes = { 0: { excluidos: ["x"], dTempo: 0, dNivel: -1 } };
    const [e] = r.montarEtapas({ habilidadeId: 12, nivel: 3, tempo: 3, ajustes });
    assert.equal(e.recomendacao.nivel, 2);
  });

  test("refazer: tarefas de rodadas anteriores só voltam se faltar tarefa", () => {
    const primeira = r.montarEtapas(base).map((e) => e.codigo);
    const segunda = r.montarEtapas({ ...base, vistas: primeira }).map((e) => e.codigo);
    assert.equal(segunda.filter((c) => primeira.includes(c)).length, 0);
    const todas = r.ranquear(base).map(([c]) => c);
    const esgotadas = r.montarEtapas({ ...base, vistas: todas });
    assert.equal(esgotadas.length, 3);
  });
});
