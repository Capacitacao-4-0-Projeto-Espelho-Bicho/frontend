import { LogoCerebro } from "./LogoCerebro";

// Tela de espera da Home: o cérebro animado e os nós da trilha
// acendendo em sequência, no lugar de um texto solto no canto.
export function CarregandoTrilha({ texto = "Carregando seu progresso…" }) {
  return (
    <div className="carregando-trilha" role="status" aria-live="polite">
      <LogoCerebro className="carregando-trilha-logo" vivo atrasoInicial={200} aria-hidden="true" />
      <ol className="carregando-trilha-nos" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <li key={i} style={{ "--i": i }} />
        ))}
      </ol>
      <p>{texto}</p>
    </div>
  );
}
