import { gravarOrdem } from "../services/trilhaAtiva";
import { registrarSinalEngajamento } from "../services/engajamento";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTransicao } from "../hooks/useTransicao";
import { listarCompetencias } from "../services/catalogo";
import "../styles/competencias.css";

// Escolha das competências (soft skills) logo depois do primeiro login.
// A pessoa marca 3 das competências do catálogo (GET /api/competencias, hoje
// são 10) na ordem de prioridade: a primeira marcada é a prioridade 1, e a
// lista "Sua ordem de prioridade" permite trocar a ordem sem desmarcar.
// A escolha é salva em PUT /api/usuarios/me/competencias com as 3. O back-end não
// guarda a ordem, então ela fica no navegador (services/trilhaAtiva.js). A trilha
// aberta é a prioridade 1; ao fechá-la, o troféu leva à próxima. Depois de salvar,
// a pessoa segue para o nivelamento da prioridade 1 (pages/Nivelamento.jsx).

const ESCOLHAS = 3;

function textoContagem(quantas) {
  if (quantas === 0) return `Nenhuma escolhida ainda. Escolha ${ESCOLHAS}.`;
  if (quantas < ESCOLHAS) return `${quantas} de ${ESCOLHAS} escolhidas.`;
  return `${ESCOLHAS} de ${ESCOLHAS} escolhidas. Para trocar, desmarque uma.`;
}

function Seta({ direcao }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d={direcao === "subir" ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Cartão clicável com caixa de seleção. Marcado, mostra o número da prioridade.
// A descrição fica fora do nome acessível (aria-hidden) e é lida como
// descrição pelo aria-describedby, para o leitor de tela não repetir o texto.
function CartaoCompetencia({ competencia, posicao, bloqueada, aoAlternar }) {
  const marcada = posicao > 0;
  const idDescricao = `competencia-desc-${competencia.id}`;
  return (
    <label className={`competencia-opcao${marcada ? " marcada" : ""}`}>
      <input
        type="checkbox"
        checked={marcada}
        disabled={bloqueada}
        onChange={aoAlternar}
        aria-describedby={competencia.descricao ? idDescricao : undefined}
      />
      <span className="competencia-marcador" aria-hidden="true">
        {marcada ? posicao : ""}
      </span>
      <span className="competencia-textos">
        <span className="competencia-nome">
          {competencia.nome}
          {marcada && <span className="so-leitor">, prioridade {posicao}</span>}
        </span>
        {competencia.descricao && (
          <span className="competencia-descricao" id={idDescricao} aria-hidden="true">
            {competencia.descricao}
          </span>
        )}
      </span>
    </label>
  );
}

// As 3 posições da ordem, preenchidas na sequência em que a pessoa marca.
// As setas trocam uma competência com a vizinha.
function ListaPrioridades({ ordem, porId, aoMover }) {
  return (
    <ol className="prioridades-lista">
      {Array.from({ length: ESCOLHAS }, (_, i) => {
        const competencia = porId.get(ordem[i]);
        if (!competencia) {
          return (
            <li key={`vazio-${i}`} className="prioridade-item vazio">
              <span className="prioridade-numero" aria-hidden="true">
                {i + 1}
              </span>
              <span className="prioridade-nome">Escolha a sua {i + 1}ª prioridade</span>
            </li>
          );
        }
        const { id, nome } = competencia;
        return (
          <li key={id} className="prioridade-item">
            <span className="prioridade-numero" aria-hidden="true">
              {i + 1}
            </span>
            <span className="prioridade-nome">{nome}</span>
            <span className="prioridade-acoes">
              <button
                type="button"
                id={`subir-${id}`}
                className="prioridade-mover"
                onClick={() => aoMover(i, -1)}
                disabled={i === 0}
                aria-label={`Subir ${nome} para a prioridade ${i}`}
              >
                <Seta direcao="subir" />
              </button>
              <button
                type="button"
                id={`descer-${id}`}
                className="prioridade-mover"
                onClick={() => aoMover(i, 1)}
                disabled={i === ordem.length - 1}
                aria-label={`Descer ${nome} para a prioridade ${i + 2}`}
              >
                <Seta direcao="descer" />
              </button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Competencias() {
  const { sair, competenciasEscolhidas, salvarCompetenciasEscolhidas, escolherTrilha } = useAuth();
  const navigate = useNavigate();
  const transicao = useTransicao();

  const [competencias, setCompetencias] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState("");
  const [tentativa, setTentativa] = useState(0);
  // IDs na ordem de prioridade (posição 0 = prioridade 1). Se a sessão já
  // carregou escolhas salvas (ex.: vindo da Home), a tela começa com elas
  // marcadas, na ordem do back-end (por ID, enquanto ele não guardar a prioridade).
  const [ordem, setOrdem] = useState(() =>
    (competenciasEscolhidas ?? []).slice(0, ESCOLHAS).map((c) => c.competencia_id)
  );
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [demorando, setDemorando] = useState(false);
  // botão que recebe o foco depois de reordenar: a linha muda de lugar no DOM
  const foco = useRef(null);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErroCarga("");
    listarCompetencias({ aoDemorar: () => ativo && setDemorando(true) })
      .then((lista) => ativo && setCompetencias(lista))
      .catch((e) => ativo && setErroCarga(e.message))
      .finally(() => {
        if (!ativo) return;
        setCarregando(false);
        setDemorando(false);
      });
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  useEffect(() => {
    if (!foco.current) return;
    const { id, acao } = foco.current;
    foco.current = null;
    const botao = document.getElementById(`${acao}-${id}`);
    // no topo "Subir" fica desabilitado (no fim, "Descer"): o foco vai para o outro
    const outro = document.getElementById(`${acao === "subir" ? "descer" : "subir"}-${id}`);
    (botao && !botao.disabled ? botao : outro)?.focus();
  }, [ordem]);

  const porId = useMemo(() => new Map(competencias.map((c) => [c.id, c])), [competencias]);
  const completo = ordem.length === ESCOLHAS;

  function alternar(id) {
    setErro("");
    setOrdem((atual) => {
      if (atual.includes(id)) return atual.filter((x) => x !== id);
      return atual.length < ESCOLHAS ? [...atual, id] : atual;
    });
  }

  function mover(indice, passo) {
    foco.current = { id: ordem[indice], acao: passo < 0 ? "subir" : "descer" };
    setOrdem((atual) => {
      const nova = [...atual];
      [nova[indice], nova[indice + passo]] = [nova[indice + passo], nova[indice]];
      return nova;
    });
  }

  function sairDaConta() {
    sair();
    navigate("/login", { replace: true });
  }

  async function enviar(e) {
    e.preventDefault();
    setErro("");
    if (!completo) {
      const faltam = ESCOLHAS - ordem.length;
      setErro(`Escolha mais ${faltam} competência${faltam > 1 ? "s" : ""} para continuar.`);
      return;
    }

    setEnviando(true);
    try {
      gravarOrdem(ordem);
      escolherTrilha(ordem[0]);
      const lista = await salvarCompetenciasEscolhidas(ordem, {
        aoDemorar: () => setDemorando(true),
      });
      const primeira = lista?.find((c) => c.competencia_id === ordem[0]);
      registrarSinalEngajamento("competencias_salvas");
      // A próxima tela é o nivelamento da trilha (a prioridade 1), no mesmo
      // layout. Se ele já foi feito (a pessoa voltou a uma competência que já
      // tinha escolhido), o cérebro do painel voa direto até o logo da Home.
      if (primeira?.nivelamento?.status === "concluida") {
        transicao(() => navigate("/", { replace: true }), "entrar");
      } else {
        navigate("/nivelamento", { replace: true });
      }
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
      setDemorando(false);
    }
  }

  return (
    <div className="competencias">
      <h1 className="titulo-menor">Quais competências você quer desenvolver?</h1>
      <p className="subtitulo">
        Para começar, escolha {ESCOLHAS} competências socioemocionais, da mais para a menos
        importante para você agora. A primeira que você marcar será a sua prioridade 1.
      </p>

      {(carregando || enviando) && demorando && (
        <p className="aviso aviso-espera" role="status">
          Conectando ao servidor. Se ele estava parado, pode levar até 1 minuto…
        </p>
      )}

      <form onSubmit={enviar} noValidate>
        {erroCarga ? (
          <div className="aviso aviso-erro competencias-aviso-linha" role="alert">
            <span>Não foi possível carregar as competências. {erroCarga}</span>
            <button type="button" className="link" onClick={() => setTentativa((t) => t + 1)}>
              Tentar de novo
            </button>
          </div>
        ) : (
          <>
            <fieldset className="competencias-grupo" aria-busy={carregando}>
              <legend className="so-leitor">Competências socioemocionais</legend>
              <p className="competencias-contagem" aria-live="polite">
                {carregando ? "Carregando competências…" : textoContagem(ordem.length)}
              </p>
              <ul className="competencias-lista">
                {carregando
                  ? Array.from({ length: 6 }, (_, i) => (
                      <li key={i} className="competencia-esqueleto" aria-hidden="true" />
                    ))
                  : competencias.map((c) => {
                      const posicao = ordem.indexOf(c.id) + 1;
                      return (
                        <li key={c.id}>
                          <CartaoCompetencia
                            competencia={c}
                            posicao={posicao}
                            bloqueada={posicao === 0 && completo}
                            aoAlternar={() => alternar(c.id)}
                          />
                        </li>
                      );
                    })}
              </ul>
            </fieldset>

            <section className="prioridades" aria-labelledby="prioridades-titulo">
              <h2 id="prioridades-titulo" className="prioridades-titulo">
                Sua ordem de prioridade
              </h2>
              <ListaPrioridades ordem={ordem} porId={porId} aoMover={mover} />
            </section>
          </>
        )}

        {erro && (
          <p className="aviso aviso-erro" role="alert">
            {erro}
          </p>
        )}

        <div className="acoes-etapa">
          <button type="button" className="botao-secundario" onClick={sairDaConta}>
            Sair
          </button>
          <button
            type="submit"
            className="botao-azul"
            disabled={enviando || carregando || Boolean(erroCarga)}
            aria-busy={enviando}
          >
            {enviando && <span className="spinner" aria-hidden="true" />}
            {enviando ? "Salvando…" : "Salvar e continuar"}
          </button>
        </div>
      </form>
    </div>
  );
}
