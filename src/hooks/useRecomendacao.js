import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getToken } from "../services/api";
import {
  aplicarRecomendacoes,
  carregarRecomendacoes,
  concluirRecomendacao,
  decidirRecomendacao,
  desfazerRefazer,
  enviarPendentes,
  indexarPorHabilidade,
  nivelDaResposta,
  paraResultado,
  refazerRecomendacoes,
  responderMudanca as responderMudancaApi,
  responderRetorno as responderRetornoApi,
} from "../services/recomendador";
import { registrarEvento } from "../services/rastreio";

// Troca as tarefas-modelo das sub-trilhas que têm recomendação (hoje as da competência 3) pelas
// que o back-end escolheu e gravou para a pessoa. As outras sub-trilhas passam sem mudança.
//
// Nada fica só no navegador: as tarefas, o que foi concluído, pulado ou recusado, as rodadas de
// "refazer" estão no banco. Cada ação devolve a sub-trilha atualizada pela
// API, que substitui a que está na tela. Se a API não responder (ou ainda não tiver a rota), a
// trilha fica com as tarefas-modelo. A única coisa guardada no navegador é a fila de conclusões
// que falharam por sessão vencida ou rede (services/recomendador.js), reenviada na próxima busca.

// Só no desenvolvimento: ?nivel=1..4 na URL de abertura força o nível da pessoa. O back-end só
// aceita com FLASK_DEBUG=true. Vai em todas as chamadas: sem ele a API voltaria ao nível real e
// trocaria as tarefas abertas.
function nivelDeTeste() {
  if (!import.meta.env.DEV) return null;
  const n = Number(new URLSearchParams(window.location.search).get("nivel"));
  return [1, 2, 3, 4].includes(n) ? n : null;
}

const VAZIO = {};

export function useRecomendacao(trilha, token) {
  const [nivelTeste] = useState(nivelDeTeste);
  const extra = useMemo(() => (nivelTeste ? { nivel: nivelTeste } : {}), [nivelTeste]);
  // `trilha` e `token` dizem a que carga o resto pertence
  const [dados, setDados] = useState({ trilha: null, token: null, porId: VAZIO, inicial: null, erro: null });
  const carga = useRef(0); // a carga da trilha atual; uma troca de trilha ou de conta descarta a anterior
  const versao = useRef(0); // avança a cada ação: resposta atrasada não sobrescreve a mais nova
  // Nível em uso e sugestões que vieram na última resposta (o back-end recalcula o modelo a cada
  // ação). A Home os leva para a lista de competências quando não há tarefa nem cartão aberto: a
  // trilha é refeita se o nível mudou, e a janela da sugestão de mudança abre se houver uma.
  const [nivel, setNivel] = useState({ trilha: null, info: null });
  const trilhaAtual = useRef(trilha);
  trilhaAtual.current = trilha;

  useEffect(() => {
    if (!trilha || !token) return undefined;
    const minha = ++carga.current;
    let ativa = true;
    const vale = () => ativa && minha === carga.current;
    (async () => {
      await enviarPendentes(extra); // antes da busca, para a tarefa feita já contar
      // lê as tarefas gravadas (GET) e só grava (POST) no primeiro acesso ou se venceram
      return carregarRecomendacoes(trilha.id, extra);
    })()
      .then((r) => {
        if (!vale()) return;
        const porId = indexarPorHabilidade(r?.habilidades);
        setDados({ trilha, token, porId, inicial: porId, erro: null });
        setNivel({ trilha, info: nivelDaResposta(r) });
      })
      .catch((erro) => {
        if (!vale()) return;
        registrarEvento("recomendacao_indisponivel", { status: erro.status ?? 0 });
        setDados({ trilha, token, porId: VAZIO, inicial: {}, erro });
      });
    return () => {
      ativa = false;
      if (minha === carga.current) carga.current += 1;
    };
  }, [trilha, token, extra]);

  const pronta = Boolean(trilha) && dados.trilha === trilha && dados.token === token;
  const recomendada = useMemo(
    () => (pronta ? aplicarRecomendacoes(trilha, dados.porId) : trilha),
    [trilha, pronta, dados.porId]
  );

  // resposta de uma ação: é mais nova que qualquer busca em andamento
  const atualizar = useCallback((sub) => {
    versao.current += 1;
    if (sub?.habilidade_id) {
      setDados((d) => ({ ...d, porId: { ...d.porId, [sub.habilidade_id]: sub } }));
      setNivel({ trilha: trilhaAtual.current, info: nivelDaResposta(sub) });
    }
    return sub;
  }, []);

  const iniciar = useCallback(async (etapa) => {
    const minhaCarga = carga.current;
    const versaoInicial = versao.current;
    const sub = await decidirRecomendacao(etapa.recomendacaoId, { status: "em_andamento" }, extra);
    const inicio = Date.parse(sub?.tarefas?.find((r) => r.id === etapa.recomendacaoId)?.data_inicio);
    if (!Number.isFinite(inicio)) throw new Error("O servidor não retornou o horário de início.");
    if (getToken() === token && carga.current === minhaCarga && versao.current === versaoInicial) atualizar(sub);
    return inicio;
  }, [atualizar, extra, token]);

  // conclusão: respostas, utilidade e duração vão juntas, para não haver conclusão sem resultado
  const concluir = useCallback(
    async (etapa, resultado) => {
      if (!etapa?.recomendacaoId) return null;
      return atualizar(await concluirRecomendacao(etapa.recomendacaoId, paraResultado(etapa, resultado), extra));
    },
    [atualizar, extra]
  );

  const pular = useCallback(
    async (etapa) => {
      if (!etapa?.recomendacaoId) return null;
      return atualizar(await decidirRecomendacao(etapa.recomendacaoId, { status: "pulada" }, extra));
    },
    [atualizar, extra]
  );

  // a vaga ganha outra tarefa: "tempo" pede uma faixa mais curta, "dificil" um nível abaixo
  const recusar = useCallback(
    async (etapa, motivo, texto) => {
      if (!etapa?.recomendacaoId) return null;
      const completo = (motivo === "outro" && texto ? `outro: ${texto}` : motivo).slice(0, 500);
      return atualizar(await decidirRecomendacao(etapa.recomendacaoId, { status: "recusada", motivo: completo }, extra));
    },
    [atualizar, extra]
  );

  // Resposta a uma sugestão de nível: a da competência, com as tarefas ainda não começadas já trocadas
  // se o nível mudou.
  const responderSugestao = useCallback(
    async (chamada) => {
      if (!trilha) return null;
      const minha = ++versao.current;
      const r = await chamada(trilha.id);
      if (minha === versao.current) {
        setDados((d) => ({ ...d, porId: indexarPorHabilidade(r?.habilidades) }));
      }
      setNivel({ trilha, info: nivelDaResposta(r) });
      return r;
    },
    [trilha]
  );

  // Volta depois de uma ausência: aceitar a sugestão desce um nível; recusar mantém o nível.
  const responderRetorno = useCallback(
    (aceitar) => responderSugestao((id) => responderRetornoApi(id, aceitar, extra)),
    [responderSugestao, extra]
  );

  // Sugestão do modelo de nível: aceitar passa ao nível `para`; recusar continua no mesmo.
  const responderMudanca = useCallback(
    (aceitar, para) => responderSugestao((id) => responderMudancaApi(id, aceitar, para, extra)),
    [responderSugestao, extra]
  );

  // nova rodada com outras tarefas (se houver); "desfazer" volta à rodada anterior enquanto a
  // nova não tiver nenhuma tarefa decidida
  const refazer = useCallback(
    async (sub) => (sub?.recomendada ? atualizar(await refazerRecomendacoes(sub.id, extra)) : null),
    [atualizar, extra]
  );

  const desfazer = useCallback(
    async (sub) => (sub?.recomendada ? atualizar(await desfazerRefazer(sub.id, extra)) : null),
    [atualizar, extra]
  );

  return {
    trilha: recomendada,
    carregando: Boolean(trilha && token) && !pronta,
    erro: pronta ? dados.erro : null,
    inicial: pronta ? dados.inicial : null,
    nivelServidor: nivel.trilha === trilha ? nivel.info : null,
    responderRetorno,
    responderMudanca,
    iniciar,
    concluir,
    pular,
    recusar,
    refazer,
    desfazer,
  };
}
