import { getToken, lerPayload, request } from "./api.js";

// Tarefas recomendadas das sub-trilhas (hoje só a competência 3, Criatividade).
//
// Quem escolhe e grava é o back-end (app/services/recomendador.py, tabela `recomendacao`): cada
// tarefa dada a uma pessoa, o status (gerada, concluida, pulada, recusada), as rodadas de "refazer"
// e o tempo usado ficam no banco. Assim a mesma conta vê as mesmas tarefas em qualquer aparelho.
// Aqui só se chama a API e se converte a resposta para o formato de etapa da Home.
//
// As respostas da competência (GET, POST, /nivel/retorno e /nivel/mudanca) trazem também o nível em
// uso. Ele só muda pelo nivelamento ou quando a pessoa aceita uma sugestão; o modelo de nível do
// back-end é recalculado a cada interação e, quando dá outro nível, sugere mudar (sugestao_mudanca):
//   { competencia_id, tempo, nivel_atual: { id, nome, origem, chance_pelo_menos },
//     sugestao_retorno: { nivel: { id, nome } } | null,
//     sugestao_mudanca: { nivel: { id, nome }, direcao: "descer" | "subir", motivo } | null,
//     habilidades: [sub-trilha] }
// Resposta de uma sub-trilha (habilidade); `nivel` é o nível em uso depois da ação, e no back-end
// com a escolha de nível ela também traz nivel_atual, sugestao_retorno e sugestao_mudanca:
//   { habilidade_id, nivel, tempo, rodada,
//     tarefas: [{ id, ordem, status, regra, nota, nivel, tempo, ajustada,
//                 tarefa: { atividade_id, codigo, nivel, tempo, duracao_min, tipo, titulo,
//                           objetivo, instrucao, questoes: [{ ordem, enunciado, alternativas }] } }] }

// Faixas de tempo: os ids são as faixas do modelo (1 a 3). O back-end lê e grava a faixa no
// perfil da pessoa (perfil_usuario.tempo), por isso os rótulos são os do cadastro.
export const TEMPOS = [
  { id: 1, rotulo: "Até 15 minutos", curto: "até 15 min" },
  { id: 2, rotulo: "15 a 45 minutos", curto: "15 a 45 min" },
  { id: 3, rotulo: "Mais de 45 minutos", curto: "mais de 45 min" },
];
export const TEMPO_PADRAO = 2;

// `corpo` leva só o que a pessoa escolheu agora: `tempo` (ao trocar a faixa) e, no
// desenvolvimento, `nivel`. Sem `tempo`, o back-end usa o do perfil.
const chamar = (method, caminho, corpo = {}) =>
  request(`/api/usuarios/me/${caminho}`, { method, body: corpo, auth: true });

// POST: escolhe e grava as tarefas que faltam (ou que venceram) e devolve todas. Também é por
// aqui que a pessoa troca a faixa de tempo (`corpo.tempo`).
export function buscarRecomendacoes(competenciaId, corpo) {
  return chamar("POST", `competencias/${competenciaId}/recomendacoes`, corpo);
}

// Só leitura das tarefas gravadas: o GET não escolhe nem grava nada.
export function lerRecomendacoes(competenciaId, corpo = {}) {
  const query = corpo.nivel ? `?nivel=${encodeURIComponent(corpo.nivel)}` : "";
  return request(`/api/usuarios/me/competencias/${competenciaId}/recomendacoes${query}`, { auth: true });
}

// Ao abrir a Home: primeiro só lê (GET, não grava nada). O POST só é chamado quando o back-end
// diz que as tarefas gravadas estão `desatualizada`s: primeiro acesso (nada gravado ainda), vaga
// vazia que já tem tarefa, ou nível/tempo diferentes dos usados na escolha (depois do
// nivelamento, por exemplo). `corpo.nivel` (só no desenvolvimento) vai na query string.
export async function carregarRecomendacoes(competenciaId, corpo = {}) {
  try {
    const lido = await lerRecomendacoes(competenciaId, corpo);
    if (lido?.desatualizada === false) return lido;
  } catch (erro) {
    // back-end anterior, sem o GET (405): segue pelo POST como antes
    if (erro.status !== 405) throw erro;
  }
  return buscarRecomendacoes(competenciaId, corpo);
}

// decisao: { status: "concluida", respostas, utilidade, duracao_seg } | { status: "pulada" }
//        | { status: "recusada", motivo }
export function decidirRecomendacao(id, decisao, corpo) {
  return chamar("PATCH", `recomendacoes/${id}`, { ...corpo, ...decisao });
}

// Resposta à sugestão de recomeçar um nível abaixo depois de uma ausência. Devolve o mesmo que o POST.
export function responderRetorno(competenciaId, aceitar, corpo) {
  return chamar("POST", `competencias/${competenciaId}/nivel/retorno`, { ...corpo, aceitar });
}

// Resposta à sugestão do modelo de nível de mudar de nível: aceitar passa ao nível sugerido; recusar
// continua no mesmo. `para` é o nível que a pessoa viu (se a sugestão mudou, o back-end devolve 409).
// Devolve o mesmo que o POST.
export function responderMudanca(competenciaId, aceitar, para, corpo) {
  return chamar("POST", `competencias/${competenciaId}/nivel/mudanca`, { ...corpo, aceitar, para });
}

export function refazerRecomendacoes(habilidadeId, corpo) {
  return chamar("POST", `habilidades/${habilidadeId}/recomendacoes/refazer`, corpo);
}

export function desfazerRefazer(habilidadeId, corpo) {
  return chamar("POST", `habilidades/${habilidadeId}/recomendacoes/desfazer`, corpo);
}

// ---------- Conclusões ainda não enviadas ----------
// O token dura 15 min e não se renova, e uma tarefa pode levar 60: a conclusão pode falhar por
// sessão vencida ou falta de rede. Para as respostas não se perderem, ela fica guardada neste
// navegador, por conta (sub do token), até a API confirmar. É só uma fila de envio: o que vale é
// o que está no banco.

const PREFIXO_PENDENTES = "conclusoes-pendentes:";

function chavePendentes() {
  const token = getToken();
  const sub = token ? lerPayload(token).sub : null;
  return sub ? PREFIXO_PENDENTES + sub : null;
}

function lerPendentes(chave) {
  try {
    const valor = JSON.parse(localStorage.getItem(chave));
    return valor && typeof valor === "object" ? valor : {};
  } catch {
    return {};
  }
}

function gravarPendentes(chave, pendentes) {
  try {
    if (Object.keys(pendentes).length) localStorage.setItem(chave, JSON.stringify(pendentes));
    else localStorage.removeItem(chave);
  } catch {
    // sem armazenamento: o envio direto continua funcionando
  }
}

function tirarPendente(chave, id) {
  const pendentes = lerPendentes(chave);
  delete pendentes[id];
  gravarPendentes(chave, pendentes);
}

// A API recusou de vez (dados inválidos, tarefa de outra rodada ou já decidida): reenviar não
// adianta. Sessão vencida (401/422), rede (0) e 5xx valem nova tentativa.
export const falhaDefinitiva = (erro) => [400, 403, 404, 409].includes(erro?.status);

// Conclui e devolve a sub-trilha atualizada. Se falhar por algo passageiro, o erro sai com
// `guardada: true` e a conclusão é reenviada na próxima vez que as tarefas forem buscadas.
export async function concluirRecomendacao(id, resultado, corpo) {
  const chave = chavePendentes(); // antes do envio: um 401 apaga o token
  const decisao = { status: "concluida", ...resultado };
  if (chave) gravarPendentes(chave, { ...lerPendentes(chave), [id]: decisao });
  try {
    const sub = await decidirRecomendacao(id, decisao, corpo);
    if (chave) tirarPendente(chave, id);
    return sub;
  } catch (erro) {
    if (chave && falhaDefinitiva(erro)) tirarPendente(chave, id);
    erro.guardada = Boolean(chave && lerPendentes(chave)[id]);
    throw erro;
  }
}

// Reenvia as conclusões guardadas desta conta. Chamar antes de buscar as tarefas. Nunca falha:
// o que não puder ser enviado agora fica para a próxima vez.
export async function enviarPendentes(corpo) {
  const chave = chavePendentes();
  if (!chave) return;
  for (const [id, decisao] of Object.entries(lerPendentes(chave))) {
    try {
      await decidirRecomendacao(id, decisao, corpo);
      tirarPendente(chave, id);
    } catch (erro) {
      if (!falhaDefinitiva(erro)) return;
      tirarPendente(chave, id);
    }
  }
}

// ---------- Conversões (sem rede) ----------

// Respostas da tela (ordem da questão -> letra) no formato da API (ordens da questão e da alternativa).
export function paraResultado(etapa, { respostas = {}, utilidade, duracaoSeg = 0 }) {
  return {
    respostas: etapa.questoes.map((q) => ({
      questao: q.ordem,
      alternativa: q.alternativas.find((a) => a.letra === respostas[q.ordem])?.ordem,
    })),
    utilidade,
    duracao_seg: Math.max(0, Math.round(duracaoSeg)),
  };
}

// Uma tarefa da API no formato de etapa da Home (ver docs/trilhas.md).
export function paraEtapa(rec) {
  const t = rec.tarefa;
  return {
    id: t.codigo,
    codigo: t.codigo,
    recomendacaoId: rec.id,
    status: rec.status,
    dataInicio: rec.data_inicio ?? null,
    tipo: t.tipo,
    titulo: t.titulo,
    atividade: `${t.objetivo} ${t.instrucao}`,
    duracao: t.duracao_min,
    reduzida: null, // em vez de uma versão menor, a recusa pede outra tarefa
    questoes: t.questoes,
    nivelTarefa: t.nivel,
    tempoTarefa: t.tempo,
    ajustada: rec.ajustada ?? undefined,
    // de onde veio a escolha (o rastreio guarda; é o rótulo do aprendizado futuro)
    recomendacao: { id: rec.id, regra: rec.regra, nota: rec.nota, nivel: rec.nivel, tempo: rec.tempo },
  };
}

// O nível que veio numa resposta: a da competência traz o nível em uso e as sugestões (a de volta e,
// no back-end com a escolha de nível, a de mudança); a de uma sub-trilha traz o mesmo nesse back-end,
// e só o número do nível no anterior. Sugestão ausente (undefined) = a resposta não diz nada dela.
export function nivelDaResposta(r) {
  if (r?.nivel_atual) {
    return {
      nivel_atual: r.nivel_atual,
      sugestao_retorno: r.sugestao_retorno ?? null,
      ...(r.sugestao_mudanca !== undefined && { sugestao_mudanca: r.sugestao_mudanca }),
    };
  }
  if (Number.isInteger(r?.nivel) && r?.habilidade_id) return { nivel_atual: { id: r.nivel } };
  return null;
}

// O nível da resposta é outro que o da trilha na tela (ou uma sugestão mudou)?
export function nivelMudou(info, competencia) {
  // back-end sem o modelo de nível: a lista não tem nivel_atual e vale o nivelamento
  if (!info || !competencia?.nivel_atual) return false;
  const nivel = info.nivel_atual?.id ?? null;
  const naTela = competencia.nivel_atual?.id ?? null;
  const retorno = info.sugestao_retorno === undefined ? undefined : info.sugestao_retorno?.nivel?.id ?? null;
  const mudanca = info.sugestao_mudanca === undefined ? undefined : JSON.stringify(info.sugestao_mudanca);
  return (nivel !== null && nivel !== naTela)
    || (retorno !== undefined && retorno !== (competencia.sugestao_retorno?.nivel?.id ?? null))
    || (mudanca !== undefined && mudanca !== JSON.stringify(competencia.sugestao_mudanca ?? null));
}

// { habilidade_id: sub-trilha da API }
export function indexarPorHabilidade(habilidades = []) {
  return Object.fromEntries(habilidades.map((h) => [h.habilidade_id, h]));
}

// Troca as tarefas-modelo pelas recomendadas. Sub-trilha sem tarefas na API fica como está.
export function aplicarRecomendacoes(trilha, porId) {
  if (!trilha) return trilha;
  return {
    ...trilha,
    subtrilhas: trilha.subtrilhas.map((s) => {
      const etapas = porId[s.id]?.tarefas?.map(paraEtapa) ?? [];
      if (!etapas.length) return s;
      const minutos = etapas.reduce((soma, e) => soma + e.duracao, 0);
      return { ...s, etapas, recomendada: true, duracaoTotal: `cerca de ${minutos} minutos` };
    }),
  };
}

// Quantas tarefas, a partir da primeira, já foram concluídas ou puladas.
export function contarFechadas(sub) {
  const aberta = sub.tarefas.findIndex((r) => r.status !== "concluida" && r.status !== "pulada");
  return aberta < 0 ? sub.tarefas.length : aberta;
}

// Progresso salvo, para a Home continuar de onde a pessoa parou: tarefas feitas por sub-trilha e
// a primeira sub-trilha ainda aberta. A confirmação da medalha não é gravada, então uma sub-trilha
// com todas as tarefas feitas conta como fechada. Nas sub-trilhas modelo, vale o progresso de engajamento.
export function progressoSalvo(trilha, porId, progressoModelo = {}) {
  const feitas = {};
  const fechadas = new Set();
  // Uma sub-trilha com mais da metade das tarefas pulada não conta como fechada: a medalha pede
  // para refazer (components/EtapaCartao.jsx). Sem isso, pular tudo fechava a trilha.
  const puladaDemais = (tarefas) => {
    const concluidas = tarefas.filter((r) => r.status === "concluida").length;
    return tarefas.some((r) => r.status === "pulada") && concluidas < Math.ceil(tarefas.length / 2);
  };
  for (const sub of trilha.subtrilhas) {
    const tarefas = porId[sub.id]?.tarefas;
    if (tarefas?.length) {
      feitas[sub.id] = contarFechadas(porId[sub.id]);
      if (feitas[sub.id] === tarefas.length && !puladaDemais(tarefas)) fechadas.add(sub.id);
      continue;
    }
    const estado = progressoModelo[sub.id];
    if (Number.isSafeInteger(estado?.etapas_processadas) && estado.etapas_processadas >= 0) {
      feitas[sub.id] = Math.min(estado.etapas_processadas, sub.etapas.length);
      if (estado.fechada) fechadas.add(sub.id);
    }
  }
  if (!Object.keys(feitas).length) return null;
  const aberta = trilha.subtrilhas.findIndex((sub) => !fechadas.has(sub.id));
  return { feitas, subAtual: aberta < 0 ? trilha.subtrilhas.length : aberta };
}
