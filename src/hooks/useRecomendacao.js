import { useCallback, useEffect, useMemo, useState } from "react";
import { montarEtapas, temRecomendacao, TEMPO_PADRAO } from "../services/recomendador";
import { registrarEvento } from "../services/rastreio";

// Troca as tarefas-modelo das sub-trilhas que têm recomendação (hoje as habilidades 11 a 16,
// da competência 3) pelas tarefas que o recomendador escolhe para o nível e o tempo da pessoa.
// As outras sub-trilhas passam sem mudança. Recebe a trilha de useTrilha e devolve uma trilha
// do mesmo formato, mais as ações que a Home chama quando a pessoa conclui, recusa ou refaz.
//
// O estado fica na memória, como o progresso da Home. Só o tempo escolhido é lembrado entre
// visitas (localStorage, só uma conveniência: sem ele o app volta a perguntar).

const CHAVE_TEMPO = "tempo-disponivel";

function lerTempo() {
  try {
    const n = Number(localStorage.getItem(CHAVE_TEMPO));
    return [1, 2, 3].includes(n) ? n : null;
  } catch {
    return null;
  }
}

function gravarTempo(n) {
  try {
    localStorage.setItem(CHAVE_TEMPO, String(n));
  } catch {
    // sem armazenamento: o app só pergunta de novo na próxima visita
  }
}

// Só no desenvolvimento: ?nivel=1..4 na URL de abertura força o nível da pessoa, para testar os
// quatro níveis sem depender do nivelamento (que a competência ainda pode não ter no back-end).
function nivelDeTeste() {
  if (!import.meta.env.DEV) return null;
  const n = Number(new URLSearchParams(window.location.search).get("nivel"));
  return [1, 2, 3, 4].includes(n) ? n : null;
}

export function useRecomendacao(trilha, token) {
  const [tempo, setTempo] = useState(lerTempo);
  const [nivelTeste] = useState(nivelDeTeste);
  const [fechadas, setFechadas] = useState({}); // id da sub-trilha -> códigos das tarefas fechadas, na ordem
  const [vistas, setVistas] = useState({}); // id da sub-trilha -> códigos de rodadas anteriores
  const [ajustes, setAjustes] = useState({}); // id -> { indice -> { excluidos, dTempo, dNivel } }

  const trilhaId = trilha?.id;
  useEffect(() => {
    setFechadas({});
    setVistas({});
    setAjustes({});
  }, [token, trilhaId, trilha?.nivelOrigem]);

  const nivel = nivelTeste ?? trilha?.nivelOrigem ?? 1;

  const recomendada = useMemo(() => {
    if (!trilha) return trilha;
    const subtrilhas = trilha.subtrilhas.map((s) => {
      if (!temRecomendacao(s.id)) return s;
      const etapas = montarEtapas({
        habilidadeId: s.id,
        nivel,
        tempo: tempo ?? TEMPO_PADRAO,
        fechadas: fechadas[s.id] ?? [],
        vistas: vistas[s.id] ?? [],
        ajustes: ajustes[s.id] ?? {},
      });
      if (!etapas.length) return s; // sem candidatas: fica o modelo de tarefas
      const minutos = etapas.reduce((soma, e) => soma + e.duracao, 0);
      return { ...s, etapas, recomendada: true, duracaoTotal: `cerca de ${minutos} minutos` };
    });
    return { ...trilha, subtrilhas };
  }, [trilha, nivel, tempo, fechadas, vistas, ajustes]);

  const escolherTempo = useCallback((faixa) => {
    setTempo(faixa);
    gravarTempo(faixa);
    registrarEvento("tempo_escolhido", { tempo: faixa });
  }, []);

  // a tarefa da vaga `indice` foi concluída ou pulada: passa a ser fixa
  const fechar = useCallback((subId, indice, codigo) => {
    if (!codigo) return;
    setFechadas((f) => ({ ...f, [subId]: [...(f[subId] ?? []).slice(0, indice), codigo] }));
  }, []);

  // recusa da tarefa `codigo`: a vaga ganha outra tarefa. "tempo" pede uma faixa mais curta,
  // "dificil" um nível abaixo; os outros motivos só tiram esta tarefa da vaga.
  const recusar = useCallback((subId, indice, codigo, motivo) => {
    if (!codigo) return;
    setAjustes((a) => {
      const daSub = a[subId] ?? {};
      const v = daSub[indice] ?? { excluidos: [], dTempo: 0, dNivel: 0 };
      return {
        ...a,
        [subId]: {
          ...daSub,
          [indice]: {
            excluidos: [...v.excluidos, codigo],
            dTempo: v.dTempo + (motivo === "tempo" ? -1 : 0),
            dNivel: v.dNivel + (motivo === "dificil" ? -1 : 0),
          },
        },
      };
    });
  }, []);

  // refazer a sub-trilha: as tarefas desta rodada ficam como "vistas" e as novas são outras
  // (a não ser que faltem tarefas). Devolve o estado anterior para o "Desfazer".
  const refazer = useCallback(
    (subId) => {
      const antes = { fechadas: fechadas[subId], vistas: vistas[subId], ajustes: ajustes[subId] };
      const recusadas = Object.values(antes.ajustes ?? {}).flatMap((v) => v.excluidos);
      setVistas((v) => ({ ...v, [subId]: [...(v[subId] ?? []), ...(antes.fechadas ?? []), ...recusadas] }));
      setFechadas((f) => ({ ...f, [subId]: [] }));
      setAjustes((a) => ({ ...a, [subId]: {} }));
      return antes;
    },
    [fechadas, vistas, ajustes]
  );

  const restaurar = useCallback((subId, antes) => {
    if (!antes) return;
    setVistas((v) => ({ ...v, [subId]: antes.vistas ?? [] }));
    setFechadas((f) => ({ ...f, [subId]: antes.fechadas ?? [] }));
    setAjustes((a) => ({ ...a, [subId]: antes.ajustes ?? {} }));
  }, []);

  return { trilha: recomendada, tempo, escolherTempo, fechar, recusar, refazer, restaurar };
}
