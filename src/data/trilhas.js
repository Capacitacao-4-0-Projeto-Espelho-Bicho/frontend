import { SUBTRILHA_COMUNICACAO } from "./missaoDemo";

// Monta a trilha da Home a partir dos dados da API, do nível mais alto ao mais baixo:
//
//   trilha      = UMA competência (a que a pessoa escolheu em /competencias)
//   sub-trilhas = as habilidades dessa competência (GET /api/competencias/{id}/habilidades)
//   tarefas     = os passos de cada sub-trilha (no código: "etapas")
//
// Competências e habilidades vêm do back-end, que hoje tem de 3 a 6 habilidades
// por competência. As tarefas ainda não existem lá (não há atividades cadastradas
// nem rotas de trilha), então cada sub-trilha recebe o modelo de 6 tarefas de
// `tarefasPara`, escrito com o nome da habilidade. A habilidade 20 usa as
// tarefas escritas à mão de data/missaoDemo.js.
//
// Cada sub-trilha tem o mesmo formato que a antiga "missão" de demonstração,
// então EtapaCartao, TarefaFluxo e TrofeuCartao recebem uma sub-trilha como `missao`.

export const NIVEIS = 4; // a matriz de cada competência tem 4 níveis
export const ESCALA = 4; // pontos das escalas de autoavaliação

const minuscula = (texto) => texto.charAt(0).toLowerCase() + texto.slice(1);

// Nome curto para nós, cartões e avisos: até a primeira vírgula
// ("Comunicar de forma objetiva, simples e clara, ..." -> "Comunicar de forma objetiva")
export const nomeCurto = (nome) => nome.split(",")[0].trim();

// "Do nível 2 para o 3 (de 4)", ou "Nível 2 para 3" com `curto` (cabeçalho dos
// cartões). Quem já está no último nível trabalha para se manter nele.
export function textoNiveis({ nivelOrigem, nivelAlvo, niveis = NIVEIS }, { curto = false } = {}) {
  if (curto) return nivelOrigem < nivelAlvo ? `Nível ${nivelOrigem} para ${nivelAlvo}` : `Nível ${nivelOrigem}`;
  return nivelOrigem < nivelAlvo
    ? `Do nível ${nivelOrigem} para o ${nivelAlvo} (de ${niveis})`
    : `No nível ${nivelOrigem} (de ${niveis}), o mais alto`;
}

// PROVISÓRIO: modelo de tarefas até o back-end ter as tarefas de cada habilidade.
// Os nomes das habilidades começam por um verbo no infinitivo ("Reconhecer seu
// estado emocional"), então entram direto nas frases.
export function tarefasPara(habilidade) {
  const h = minuscula(habilidade.nome);
  const curta = minuscula(nomeCurto(habilidade.nome));
  return [
    {
      id: "partida",
      tipo: "Ponto de partida",
      titulo: "De onde você parte",
      atividade: `Pense em uma situação recente em que você precisou ${h}. Como foi? O que funcionou e o que ficou difícil? Responda as três perguntas de 1 a ${ESCALA}.`,
      duracao: 5,
      reduzida: { duracao: 3, atividade: `Responda só as três escalas, de 1 a ${ESCALA}.` },
      escalas: [
        { id: "capacidade", pergunta: `Quão bem você consegue ${curta}?`, pontas: ["Com muita dificuldade", "Com facilidade"] },
        { id: "importancia", pergunta: "Quão importante é para você melhorar essa habilidade?", pontas: ["Pouco importante", "Muito importante"] },
        { id: "confianca", pergunta: "Quão confiante você está para praticar essa habilidade esta semana?", pontas: ["Pouco confiante", "Muito confiante"] },
      ],
    },
    {
      id: "entender",
      tipo: "Entender",
      titulo: "O que essa habilidade pede",
      atividade: `Pense em alguém que você admira por ${h}. O que essa pessoa faz, na prática, que mostra essa habilidade? Identifique dois comportamentos que você poderia adotar.`,
      duracao: 5,
      reduzida: { duracao: 3, atividade: "Identifique um único comportamento dessa pessoa que você poderia adotar." },
    },
    {
      id: "guiada",
      tipo: "Prática guiada",
      titulo: "Planeje em três passos",
      atividade: `Escolha uma situação simples que vai acontecer nos próximos dias e planeje, em três passos curtos, como você vai ${h} nela: o que fazer antes, durante e depois.`,
      duracao: 10,
      reduzida: { duracao: 5, atividade: "Planeje só o primeiro passo: o que você vai fazer antes da situação." },
    },
    {
      id: "contexto",
      tipo: "Prática no contexto",
      titulo: "Na situação real",
      atividade:
        "Coloque o plano em prática numa situação real do seu dia. Enquanto isso, repare em como as pessoas reagem e no que você faria diferente.",
      duracao: 10,
      reduzida: { duracao: 5, atividade: "Pratique só um dos três passos do seu plano." },
    },
    {
      id: "desafio",
      tipo: "Desafio",
      titulo: "Um passo além",
      atividade: `Escolha uma situação mais difícil do que a anterior, com mais pessoas, mais pressão ou um assunto delicado. O desafio é ${h} nela, do começo ao fim.`,
      duracao: 15,
      obrigatoria: true,
      reduzida: {
        duracao: 10,
        atividade: "Faça o desafio numa situação um pouco mais difícil que a anterior, mas que você já conhece.",
      },
    },
    {
      id: "reflexao",
      tipo: "Reflexão",
      titulo: "O que fica desta sub-trilha",
      atividade: "Pense no que aconteceu nas práticas e escolha qual ação você vai tomar a partir daqui.",
      acoes: [
        "Repetir o plano de três passos nas próximas situações parecidas",
        "Pedir a opinião de alguém de confiança depois de praticar",
        "Escolher uma situação por semana para praticar esta habilidade",
      ],
      duracao: 5,
      reduzida: { duracao: 2, atividade: "Escolha a ação que você vai tomar." },
    },
  ];
}

// Frases da medalha da sub-trilha: a pessoa escolhe a que a descreve agora.
// PROVISÓRIO: trocar pelos descritores da Rubrica SENAI de cada habilidade.
function descritoresPara(habilidade) {
  const h = minuscula(habilidade.nome);
  return {
    origem: `Ainda tenho dificuldade para ${h}, ou só consigo em situações fáceis.`,
    alvo: `Consigo ${h} na maior parte das situações, inclusive nas mais difíceis.`,
  };
}

// PROVISÓRIO: só para uma competência que venha do back-end sem habilidades,
// para a Home nunca mostrar uma trilha vazia. Hoje todas as 10 têm habilidades.
export function subtrilhasGenericas() {
  return [
    "Reconhecer onde esta competência aparece no seu trabalho",
    "Praticar esta competência em situações simples",
    "Usar esta competência junto com outras pessoas",
    "Aplicar esta competência em situações difíceis",
  ].map((nome, i) => ({ id: `provisoria-${i + 1}`, nome, descricao: null, ordem: i + 1 }));
}

// Sub-trilha sem tarefas do recomendador usa o modelo, que tem 6 passos. As recomendadas têm até 3
// e o modelo segue o mesmo padrão (relatório de testes de 07/12): o primeiro, a tarefa principal e o
// último. Assim nenhuma sub-trilha fica com o dobro das outras.
const MAX_TAREFAS = 3;
function compactar(etapas) {
  if (etapas.length <= MAX_TAREFAS) return etapas;
  const principal = etapas.find((e) => e.obrigatoria) ?? etapas[Math.floor(etapas.length / 2)];
  return [etapas[0], principal, etapas[etapas.length - 1]];
}

function montarSubtrilha(habilidade, { competencia, nivelOrigem, nivelAlvo }) {
  const escrita = habilidade.id === SUBTRILHA_COMUNICACAO.habilidadeId ? SUBTRILHA_COMUNICACAO : null;
  const etapas = compactar(escrita?.etapas ?? tarefasPara(habilidade));
  const minutos = etapas.reduce((soma, e) => soma + e.duracao, 0);
  return {
    id: habilidade.id,
    nome: nomeCurto(habilidade.nome),
    habilidade: habilidade.nome,
    habilidadeCurta: nomeCurto(habilidade.nome),
    descricao: habilidade.descricao,
    competencia: competencia.nome,
    nivelOrigem,
    nivelAlvo,
    niveis: NIVEIS,
    escala: ESCALA,
    duracaoTotal: `cerca de ${minutos} minutos`,
    descritores: escrita?.descritores ?? descritoresPara(habilidade),
    proxima: null, // nome da sub-trilha seguinte, preenchido em montarTrilha
    etapas,
  };
}

// `nivel` é o resultado do nivelamento ({ id, nome }) ou null se a pessoa ainda
// não fez. No banco, o id dos níveis é igual à ordem (1 a 4).
// Tarefas concluídas da sub-trilha `i`: as fechadas (antes de `subAtual`) contam todas; as
// bloqueadas, nenhuma.
export function contarFeitas(subtrilhas, subAtual, feitas, i) {
  const s = subtrilhas[i];
  if (!s || i > subAtual) return 0;
  if (i < subAtual) return s.etapas.length;
  return Math.min(feitas[s.id] || 0, s.etapas.length);
}

export function montarTrilha({ competencia, habilidades, nivel = null }) {
  const nivelOrigem = Math.min(Math.max(Number(nivel?.id) || 1, 1), NIVEIS);
  const nivelAlvo = Math.min(nivelOrigem + 1, NIVEIS);
  const provisoria = habilidades.length === 0;
  const lista = provisoria
    ? subtrilhasGenericas()
    : [...habilidades].sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  const subtrilhas = lista.map((h) => montarSubtrilha(h, { competencia, nivelOrigem, nivelAlvo }));
  subtrilhas.forEach((s, i) => {
    s.proxima = subtrilhas[i + 1]?.nome ?? null;
  });
  return { id: competencia.id, competencia, nivelOrigem, nivelAlvo, niveis: NIVEIS, escala: ESCALA, provisoria, subtrilhas };
}
