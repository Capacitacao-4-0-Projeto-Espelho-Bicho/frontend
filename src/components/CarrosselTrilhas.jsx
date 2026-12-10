import { contarFeitas } from "../data/trilhas";
import { CarregandoTrilha } from "./CarregandoTrilha";
import { Trilha } from "./Trilha";

// As trilhas escolhidas lado a lado, na ordem de prioridade (a 1ª à esquerda). Uma aparece por
// vez; as setas rolam para a anterior ou a próxima. Só a que está à vista aceita cliques e foco.

function Caminho({ vista, ativo, aoClicarSubtrilha, aoClicarTrofeu }) {
  const { trilha, subAtual, feitas } = vista;
  const subs = trilha.subtrilhas;
  const itens = subs.map((s, i) => {
    const prontas = contarFeitas(subs, subAtual, feitas, i);
    return {
      id: `sub-${trilha.id}-${s.id}`,
      tipo: s.nome,
      meta: `${prontas} de ${s.etapas.length} tarefas`,
      // contador sempre visível: cada nó guarda as tarefas de uma sub-trilha
      selo: i <= subAtual ? `${prontas}/${s.etapas.length}` : null,
    };
  });
  return (
    <Trilha
      variante="trilha"
      etapas={itens}
      etapaAtual={subAtual}
      onEtapa={(item, estado) => ativo && aoClicarSubtrilha(itens.indexOf(item), estado)}
      onTrofeu={() => ativo && aoClicarTrofeu()}
      rotulo="Sub-trilha"
      rotuloTrofeu="Troféu: fechamento da trilha"
      textoBalao={contarFeitas(subs, subAtual, feitas, subAtual) > 0 ? "Continuar" : "Abrir"}
    />
  );
}

// Na ponta, a seta fica apagada mas continua focável, para o teclado não perder o lugar.
function Seta({ lado, destino, aoTrocar }) {
  const rotulo = lado === "anterior" ? "Trilha anterior" : "Próxima trilha";
  return (
    <button
      type="button"
      className={`carrossel-seta ${lado}`}
      aria-label={destino ? `${rotulo}: ${destino.nome}` : rotulo}
      aria-disabled={destino ? undefined : "true"}
      title={destino?.nome}
      onClick={() => destino && aoTrocar(destino.competencia_id)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={lado === "anterior" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );
}

export function CarrosselTrilhas({
  competencias,
  indice,
  vistas,
  pronta,
  aoTrocar,
  aoClicarSubtrilha,
  aoClicarTrofeu,
}) {
  const total = competencias.length;
  return (
    <section className="home-trilha home-carrossel" aria-roledescription="carrossel" aria-label="Suas trilhas">
      {total > 1 && <Seta lado="anterior" destino={competencias[indice - 1]} aoTrocar={aoTrocar} />}
      <div className="carrossel-pista" style={{ transform: `translateX(-${indice * 100}%)` }}>
        {competencias.map((c, i) => {
          const aVista = i === indice;
          const vista = vistas[c.competencia_id];
          return (
            <div
              key={c.competencia_id}
              className="carrossel-slide"
              inert={aVista ? undefined : ""}
              aria-hidden={aVista ? undefined : "true"}
              aria-busy={aVista && !pronta}
            >
              <h2 className="carrossel-titulo" aria-live={aVista ? "polite" : undefined}>
                Trilha {i + 1} de {total}
                <span className="so-leitor">: {c.nome}</span>
              </h2>
              {vista ? (
                <Caminho
                  vista={vista}
                  ativo={aVista && pronta}
                  aoClicarSubtrilha={aoClicarSubtrilha}
                  aoClicarTrofeu={aoClicarTrofeu}
                />
              ) : (
                <CarregandoTrilha texto="Carregando a trilha…" />
              )}
            </div>
          );
        })}
      </div>
      {total > 1 && <Seta lado="proxima" destino={competencias[indice + 1]} aoTrocar={aoTrocar} />}
    </section>
  );
}
