import tarefasJson from "../data/criatividade/tarefas.json";
import rankingJson from "../data/criatividade/ranking.json";

// Recomendador de tarefas da sub-trilha (hoje só a competência 3, Criatividade).
//
// O random forest (ml/tarefas_rf) foi aplicado FORA do app: `ml/tarefas_rf/exportar.py` pontua
// as 60 tarefas para cada perfil (nível 1-4 x tempo 1-3) e grava o ranking em
// data/criatividade/ranking.json. Aqui só se consulta esse ranking, então o resultado é o
// mesmo do modelo, sem Python no navegador. Para trocar por uma rota do back-end (fase 2),
// substitua o corpo de `recomendar`/`montarEtapas` mantendo a assinatura.
//
// As notas vêm de um modelo treinado com resultados SIMULADOS (ver docs/recomendacao-tarefas.md):
// elas dizem quanto uma tarefa se encaixa em nível e tempo, não o que funciona com pessoas reais.

export const REGRA = tarefasJson.meta.regra; // "rf_tarefas_v1"
export const QUANTIDADE = 3; // tarefas por sub-trilha: o catálogo tem só 2 ou 3 por nível e habilidade

// Faixas de tempo do modelo e das tarefas (não são as do cadastro). `minutos` é o que o app
// mostra como duração da tarefa; o modelo usa só a faixa.
export const TEMPOS = [
  { id: 1, rotulo: "5 a 15 minutos", curto: "5 a 15 min", minutos: 10 },
  { id: 2, rotulo: "15 a 30 minutos", curto: "15 a 30 min", minutos: 25 },
  { id: 3, rotulo: "30 a 60 minutos", curto: "30 a 60 min", minutos: 45 },
];
export const TEMPO_PADRAO = 2;

const limitar = (n, min, max) => Math.min(Math.max(n, min), max);
const minutosDe = (faixa) => TEMPOS[faixa - 1].minutos;

// A sub-trilha (habilidade) tem tarefas recomendáveis?
const HABILIDADES = new Set(Object.values(tarefasJson.tarefas).map((t) => t.habilidadeId));
export function temRecomendacao(habilidadeId) {
  return HABILIDADES.has(Number(habilidadeId));
}

function paraEtapa(tarefa, extra = {}) {
  return {
    id: tarefa.codigo,
    codigo: tarefa.codigo,
    tipo: tarefa.tipo,
    titulo: tarefa.titulo,
    atividade: `${tarefa.objetivo} ${tarefa.instrucao}`,
    duracao: minutosDe(tarefa.tempo),
    reduzida: null, // em vez de uma versão menor, a recusa pede outra tarefa ao recomendador
    questoes: tarefa.questoes,
    nivelTarefa: tarefa.nivel,
    tempoTarefa: tarefa.tempo,
    ...extra,
  };
}

// Candidatas da situação, da mais à menos indicada, sem as tarefas em `excluir`.
// Devolve [] se a habilidade ou a situação não existir.
export function ranquear({ habilidadeId, nivel, tempo, excluir = [] }) {
  const n = limitar(Math.round(nivel), 1, 4);
  const t = limitar(Math.round(tempo), 1, 3);
  const lista = rankingJson.ranking[`${habilidadeId}|${n}|${t}`] ?? [];
  const fora = new Set(excluir);
  return lista.filter(([codigo]) => !fora.has(codigo));
}

// Uma tarefa: a melhor candidata. `null` se não há nenhuma.
export function recomendar(situacao) {
  const [melhor] = ranquear(situacao);
  return melhor ? tarefasJson.tarefas[melhor[0]] : null;
}

// As `quantidade` tarefas de uma sub-trilha, no formato de etapa da Home.
//   fechadas: códigos das tarefas já concluídas (ou puladas) nesta rodada, na ordem; ficam como estão
//   vistas:   códigos de rodadas anteriores (a pessoa refez a sub-trilha): só se repetem se faltar tarefa
//   ajustes:  { [indice]: { excluidos: [código], dTempo, dNivel } } vindos de recusas daquela tarefa
// As demais vagas são preenchidas em ordem: a melhor candidata que ainda não apareceu.
export function montarEtapas({ habilidadeId, nivel, tempo, fechadas = [], vistas = [], ajustes = {}, quantidade = QUANTIDADE }) {
  const etapas = fechadas.slice(0, quantidade).map((codigo) => paraEtapa(tarefasJson.tarefas[codigo]));
  const usadas = new Set(fechadas);
  // tarefa recusada em qualquer vaga não volta em outra
  const recusadas = Object.values(ajustes).flatMap((a) => a.excluidos ?? []);
  for (let i = etapas.length; i < quantidade; i += 1) {
    const aj = ajustes[i] ?? {};
    const nivelDaVaga = nivel + (aj.dNivel ?? 0);
    const tempoDaVaga = tempo + (aj.dTempo ?? 0);
    const base = [...usadas, ...recusadas];
    // prefere tarefas que a pessoa ainda não viu; sem elas, repete as de rodadas anteriores
    const lista = ranquear({ habilidadeId, nivel: nivelDaVaga, tempo: tempoDaVaga, excluir: [...base, ...vistas] });
    const completa = lista.length ? lista : ranquear({ habilidadeId, nivel: nivelDaVaga, tempo: tempoDaVaga, excluir: base });
    if (!completa.length) break;
    const [codigo, nota] = completa[0];
    const tarefa = tarefasJson.tarefas[codigo];
    usadas.add(codigo);

    const trocada = (aj.excluidos?.length ?? 0) > 0;
    const partes = [];
    if (trocada) partes.push("Escolhemos outra tarefa para você.");
    if (aj.dTempo < 0 && tarefa.tempo < tempo) partes.push("Esta é mais curta.");
    if (aj.dNivel < 0 && tarefa.nivel < nivel) partes.push("Esta é um pouco mais fácil.");

    etapas.push(
      paraEtapa(tarefa, {
        ajustada: partes.length ? partes.join(" ") : undefined,
        // o que o rastreio guarda: de onde veio a escolha (rótulos do aprendizado futuro)
        recomendacao: {
          regra: REGRA,
          nota,
          nivel: limitar(Math.round(nivelDaVaga), 1, 4),
          tempo: limitar(Math.round(tempoDaVaga), 1, 3),
          melhores: completa.slice(0, 3),
        },
      })
    );
  }
  return etapas;
}
