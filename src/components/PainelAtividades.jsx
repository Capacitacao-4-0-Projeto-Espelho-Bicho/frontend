import { ilustracaoDe } from "./Trilha";
import { DiscoNo } from "./IconesHome";

// Aba "Atividades" (design do João, SCRUM-88): quanto da sub-trilha atual já
// foi feito, um botão para retomar de onde parou e as sub-trilhas da trilha
// (SCRUM-110: trilha = competência -> sub-trilhas = habilidades -> tarefas).
// As sub-trilhas abrem em ordem: cada uma depois do fechamento da anterior.

function Anel({ valor }) {
  const r = 52;
  const volta = 2 * Math.PI * r;
  return (
    <svg className="atividades-anel" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r={r} className="anel-fundo" />
      <circle
        cx="60"
        cy="60"
        r={r}
        className="anel-feito"
        strokeDasharray={volta}
        strokeDashoffset={volta * (1 - valor)}
        transform="rotate(-90 60 60)"
      />
    </svg>
  );
}

export function PainelAtividades({ trilha, subAtual, feitasDe, aoRetomar, aoAbrirSubtrilha, aoVerTrilha }) {
  const subtrilhas = trilha.subtrilhas;
  const fechadas = Math.min(subAtual, subtrilhas.length);
  const trilhaConcluida = fechadas >= subtrilhas.length;
  const indiceAtual = Math.min(subAtual, subtrilhas.length - 1);
  const atual = subtrilhas[indiceAtual];
  const total = atual.etapas.length;
  const feitas = feitasDe(indiceAtual);
  const pct = Math.round((feitas / total) * 100);
  // O anel mostra a trilha inteira (sub-trilhas fechadas + a parte da atual), não só a
  // sub-trilha aberta: antes ele zerava ao fechar a trilha (relatório de testes de 07/12).
  const fracaoTrilha = trilhaConcluida ? 1 : (fechadas + feitas / total) / subtrilhas.length;
  const pctTrilha = Math.round(fracaoTrilha * 100);
  const semTarefas = feitas >= total;
  const proxima = atual.etapas[Math.min(feitas, total - 1)];

  let frase;
  if (trilhaConcluida) frase = `Você fechou as ${subtrilhas.length} sub-trilhas. Falta o fechamento da trilha no troféu.`;
  else if (feitas === 0) frase = `Você ainda não começou a sub-trilha ${atual.nome}.`;
  else if (semTarefas) frase = `Você concluiu todas as tarefas de ${atual.nome}. Falta a medalha.`;
  else frase = `Você já concluiu ${pct}% da sub-trilha ${atual.nome}. Próxima tarefa: ${proxima.tipo}.`;

  return (
    <section className="atividades" aria-labelledby="atividades-titulo">
      <div className="atividades-resumo">
        <div className="atividades-anel-caixa">
          <Anel valor={fracaoTrilha} />
          <span className="atividades-pct">
            {pctTrilha}%<small>da trilha</small>
          </span>
        </div>
        <div className="atividades-resumo-texto">
          <h1 id="atividades-titulo">Suas atividades</h1>
          <p>{frase}</p>
          <div className="tarefa-acoes">
            <button type="button" className="botao-primario" onClick={aoRetomar}>
              {trilhaConcluida ? "Abrir o troféu" : semTarefas ? "Abrir a medalha" : feitas === 0 ? "Começar tarefa" : "Retomar tarefa"}
            </button>
            <button type="button" className="cartao-link" onClick={aoVerTrilha}>
              Ver a trilha
            </button>
          </div>
        </div>
      </div>

      <h2 className="atividades-subtitulo">Trilha {trilha.competencia.nome}</h2>
      <p className="atividades-explica">
        Cada sub-trilha trabalha uma habilidade da competência, com tarefas curtas em ordem.{" "}
        {fechadas} de {subtrilhas.length} sub-trilhas fechadas.
      </p>
      <ul className="atividades-lista">
        {subtrilhas.map((sub, i) => {
          const n = sub.etapas.length;
          const k = feitasDe(i);
          const ilustracao = ilustracaoDe({ id: `sub-${sub.id}` }, i);
          if (i > subAtual) {
            return (
              <li key={sub.id}>
                <div className="atividade-cartao bloqueada" aria-disabled="true">
                  <span className="atividade-competencia">Sub-trilha {i + 1} · bloqueada</span>
                  <span className="atividade-ilustra" aria-hidden="true">
                    <DiscoNo id={`ativ-sub-${sub.id}`} Ilustracao={ilustracao} />
                  </span>
                  <span className="atividade-nome">{sub.nome}</span>
                  <span className="atividade-meta">Abre depois do fechamento da sub-trilha {i}</span>
                </div>
              </li>
            );
          }
          const fechada = i < subAtual;
          return (
            <li key={sub.id}>
              <button type="button" className="atividade-cartao" onClick={() => aoAbrirSubtrilha(i)}>
                <span className="atividade-competencia">
                  Sub-trilha {i + 1} · {fechada ? "fechada" : "em andamento"}
                </span>
                <span className="atividade-ilustra" aria-hidden="true">
                  <DiscoNo id={`ativ-sub-${sub.id}`} Ilustracao={ilustracao} atual={!fechada} />
                </span>
                <span className="atividade-nome">{sub.nome}</span>
                <span className="atividade-barra" aria-hidden="true">
                  <span style={{ transform: `scaleX(${Math.max(k / n, 0.02)})` }} />
                </span>
                <span className="atividade-meta">
                  {k} de {n} tarefas · {Math.round((k / n) * 100)}%
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
