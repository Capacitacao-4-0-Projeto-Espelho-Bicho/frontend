import { TEMPOS, TEMPO_PADRAO } from "../services/recomendador";
import "../styles/recomendacao.css";

// "Quanto tempo você tem agora?": a entrada de tempo do recomendador. A faixa vem do perfil
// (o tempo escolhido no cadastro) e a escolha aqui é gravada no perfil pelo back-end, então vale
// em qualquer aparelho. Ela ajusta as tarefas que ainda não foram feitas.
export function TempoAgora({ tempo, aoEscolher }) {
  return (
    <fieldset className="tempo-agora">
      <legend>Quanto tempo você tem agora?</legend>
      <div className="tempo-agora-opcoes">
        {TEMPOS.map((t) => (
          <label key={t.id} className="tempo-agora-opcao">
            <input type="radio" name="tempo-agora" checked={tempo === t.id} onChange={() => aoEscolher(t.id)} />
            <span>{t.curto}</span>
          </label>
        ))}
      </div>
      <p className="tempo-agora-nota">
        {tempo
          ? "Fica salvo no seu perfil. As próximas tarefas se ajustam a esse tempo."
          : `Escolha para ajustar as tarefas. Por enquanto: ${TEMPOS[TEMPO_PADRAO - 1].curto}.`}
      </p>
    </fieldset>
  );
}
