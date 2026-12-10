import { useEffect, useRef, useState } from "react";
import { montarTrilha } from "../data/trilhas";
import { listarHabilidades } from "../services/catalogo";
import { consultarProgresso } from "../services/engajamento";
import { aplicarRecomendacoes, indexarPorHabilidade, lerRecomendacoes, progressoSalvo } from "../services/recomendador";
import { nivelDaCompetencia } from "./useTrilha";

// O que o carrossel da Home desenha de cada trilha escolhida: { trilha, subAtual, feitas }, por
// competencia_id. A trilha aberta vem da própria Home (`aberta`, com o que a pessoa fez nesta
// visita) e fica guardada quando ela passa para outra. As que ainda não foram abertas são só lidas
// da API: nada é gravado, e as tarefas continuam sendo escolhidas só quando a trilha é aberta.
async function lerVista(competencia) {
  const { competencia_id: id, nome, descricao } = competencia;
  const habilidades = await listarHabilidades(id);
  const base = montarTrilha({
    competencia: { id, nome, descricao },
    habilidades,
    nivel: nivelDaCompetencia(competencia),
  });
  // sem recomendação ou sem progresso, a trilha aparece com as tarefas-modelo e nada feito
  const [recomendadas, salvo] = await Promise.all([
    lerRecomendacoes(id).catch(() => null),
    consultarProgresso(id, base.nivelOrigem).catch(() => null),
  ]);
  const porId = indexarPorHabilidade(recomendadas?.habilidades);
  const progresso = progressoSalvo(base, porId, salvo?.subtrilhas ?? {});
  return {
    trilha: aplicarRecomendacoes(base, porId),
    subAtual: progresso?.subAtual ?? 0,
    feitas: progresso?.feitas ?? {},
  };
}

export function useVistasTrilhas(competencias, ativaId, aberta) {
  const [vistas, setVistas] = useState({});
  const pedidas = useRef(new Set());

  useEffect(() => {
    if (aberta) setVistas((v) => ({ ...v, [aberta.trilha.id]: aberta }));
    // `aberta` é um objeto novo a cada render; o que muda de verdade são as partes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta?.trilha, aberta?.subAtual, aberta?.feitas]);

  useEffect(() => {
    for (const competencia of competencias ?? []) {
      const id = competencia.competencia_id;
      if (id === ativaId || pedidas.current.has(id)) continue;
      pedidas.current.add(id);
      lerVista(competencia).then(
        // a vista da trilha aberta, se já existir, é mais nova que esta leitura
        (vista) => setVistas((v) => (v[id] ? v : { ...v, [id]: vista })),
        () => pedidas.current.delete(id)
      );
    }
  }, [competencias, ativaId]);

  return vistas;
}
