import { registrarSinalEngajamento } from "../services/engajamento";
import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTransicao } from "../hooks/useTransicao";
import {
  concluirNivelamento,
  iniciarNivelamento,
  marcarIndisponivel,
  responderQuestao,
} from "../services/nivelamento";
import { registrarEvento } from "../services/rastreio";
import { NIVEIS, textoNiveis } from "../data/trilhas";
import "../styles/nivelamento.css";

// Nivelamento (diagnóstico inicial) logo depois da escolha das competências.
// Mede o nível de partida da pessoa na competência da trilha (a primeira
// escolhida, como na Home): uma pergunta de múltipla escolha por habilidade.
// Fluxo na API (detalhes em services/nivelamento.js e docs/backend-api.md):
//   1. "Começar" abre a avaliação, ou retoma a que ficou aberta, com as questões;
//   2. "Próxima" grava a alternativa marcada (só se mudou) e avança;
//   3. na última, grava e conclui: a API devolve o percentual e o nível.
// O nível vai para a lista de competências do AuthContext, e a Home monta a
// trilha a partir dele. "Fazer depois" leva à Home, que convida a voltar aqui.
// Se a competência ainda não tem questões cadastradas (409), a trilha começa
// no nível 1 e a Home deixa de convidar nesta aba.

const LETRAS = "ABCDE"; // a API aceita de 2 a 5 alternativas por questão

const formatarPercentual = (valor) =>
  `${Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

// alternativa já gravada no servidor, pelo ID da questão (vem na retomada)
function respostasGravadas(questoes) {
  return Object.fromEntries(
    questoes.filter((q) => q.alternativa_escolhida_id != null).map((q) => [q.id, q.alternativa_escolhida_id])
  );
}

function AvisoDemora() {
  return (
    <p className="aviso aviso-espera" role="status">
      Conectando ao servidor. Se ele estava parado, pode levar até 1 minuto…
    </p>
  );
}

function BotaoEnviar({ ocupado, rotuloOcupado, children, ...resto }) {
  return (
    <button className="botao-azul" disabled={ocupado} aria-busy={ocupado} {...resto}>
      {ocupado && <span className="spinner" aria-hidden="true" />}
      {ocupado ? rotuloOcupado : children}
    </button>
  );
}

export default function Nivelamento() {
  const { competenciasEscolhidas, carregarCompetenciasEscolhidas, atualizarNivelamento } = useAuth();
  const navigate = useNavigate();
  const transicao = useTransicao();

  // a mesma competência que a Home usa como trilha
  const escolhida = competenciasEscolhidas?.[0] ?? null;
  const competenciaId = escolhida?.competencia_id ?? null;
  const situacao = escolhida?.nivelamento?.status ?? "pendente";

  const [fase, setFase] = useState("inicio"); // inicio | questoes | resultado | indisponivel
  const [avaliacao, setAvaliacao] = useState(null); // { avaliacao_id, questoes }
  const [indice, setIndice] = useState(0);
  const [direcao, setDirecao] = useState("avancar");
  const [marcadas, setMarcadas] = useState({}); // questão -> alternativa marcada na tela
  const [gravadas, setGravadas] = useState({}); // questão -> alternativa gravada na API
  const [resultado, setResultado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [demorando, setDemorando] = useState(false);
  const [erro, setErro] = useState("");
  const [erroCarga, setErroCarga] = useState(false);
  const [tentativaCarga, setTentativaCarga] = useState(0);
  const titulo = useRef(null);

  // A lista de competências ainda não veio (ex.: link direto ou recarga): a
  // RotaProtegida já pediu, e esta chamada divide a mesma requisição.
  const aguardando = competenciasEscolhidas === null;
  useEffect(() => {
    if (!aguardando) return undefined;
    let ativo = true;
    setErroCarga(false);
    carregarCompetenciasEscolhidas({ aoDemorar: () => ativo && setDemorando(true) })
      .then((lista) => ativo && lista == null && setErroCarga(true))
      .finally(() => ativo && setDemorando(false));
    return () => {
      ativo = false;
    };
  }, [aguardando, tentativaCarga, carregarCompetenciasEscolhidas]);

  // Vem do fim de outra tela (o botão de salvar das competências, a Home):
  // começa do topo, senão a tela curta abre no meio no celular.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // A cada troca de passo, o foco vai para o título novo (o leitor de tela
  // anuncia a pergunta). Não roda ao abrir a página.
  const passo = `${fase}:${indice}`;
  const passoAnterior = useRef(passo);
  useEffect(() => {
    if (passoAnterior.current === passo) return;
    passoAnterior.current = passo;
    titulo.current?.focus();
  }, [passo]);

  const questoes = avaliacao?.questoes ?? [];
  const questao = questoes[indice];
  const ultima = indice === questoes.length - 1;
  const aoDemorar = () => setDemorando(true);

  function irParaTrilha(motivo) {
    registrarEvento(motivo, { competencia: competenciaId, pergunta: fase === "questoes" ? indice + 1 : null });
    // a Home não volta ao topo sozinha: sem isto, abre na altura destes botões
    window.scrollTo(0, 0);
    transicao(() => navigate("/", { replace: true }), "entrar");
  }

  function irPara(novo) {
    setErro("");
    setDirecao(novo > indice ? "avancar" : "voltar");
    setIndice(novo);
  }

  async function comecar() {
    setErro("");
    setOcupado(true);
    try {
      const dados = await iniciarNivelamento(competenciaId, { aoDemorar });
      const lista = dados?.questoes ?? [];
      if (lista.length === 0) {
        marcarIndisponivel(competenciaId);
        setFase("indisponivel");
        return;
      }
      const salvas = respostasGravadas(lista);
      const semResposta = lista.findIndex((q) => salvas[q.id] == null);
      setAvaliacao(dados);
      setGravadas(salvas);
      setMarcadas(salvas);
      setDirecao("avancar");
      setIndice(semResposta >= 0 ? semResposta : lista.length - 1);
      setFase("questoes");
      registrarSinalEngajamento("nivelamento_iniciado", {}, competenciaId);
      registrarEvento("nivelamento_aberto", {
        competencia: competenciaId,
        retomado: Object.keys(salvas).length > 0,
      });
      if (situacao !== "em_andamento") {
        atualizarNivelamento(competenciaId, { status: "em_andamento", avaliacao_id: dados.avaliacao_id, nivel: null });
      }
    } catch (e) {
      if (e.status === 409) {
        // Já concluído (em outra aba, por exemplo) ou sem questões cadastradas
        // para alguma habilidade. Com a lista atualizada, o primeiro caso cai
        // no redirecionamento para a Home logo abaixo.
        const lista = await carregarCompetenciasEscolhidas();
        const atual = lista?.find((c) => c.competencia_id === competenciaId);
        if (atual?.nivelamento?.status === "concluida") return;
        marcarIndisponivel(competenciaId);
        registrarEvento("nivelamento_indisponivel", { competencia: competenciaId });
        setFase("indisponivel");
        return;
      }
      if (e.status === 404) {
        // a escolha mudou em outra aba: a lista nova troca a competência da tela
        carregarCompetenciasEscolhidas();
        setErro("Esta competência não está mais entre as suas escolhas. Confira e tente de novo.");
        return;
      }
      setErro(e.message);
    } finally {
      setOcupado(false);
      setDemorando(false);
    }
  }

  function marcar(alternativaId) {
    setErro("");
    setMarcadas((atual) => ({ ...atual, [questao.id]: alternativaId }));
  }

  async function avancar(e) {
    e.preventDefault();
    const alternativa = marcadas[questao.id];
    if (alternativa == null) {
      setErro("Escolha uma alternativa para continuar.");
      return;
    }
    setErro("");
    setOcupado(true);
    try {
      let salvas = gravadas;
      if (gravadas[questao.id] !== alternativa) {
        await responderQuestao(avaliacao.avaliacao_id, questao.id, alternativa, { aoDemorar });
        salvas = { ...gravadas, [questao.id]: alternativa };
        setGravadas(salvas);
      }
      if (!ultima) {
        irPara(indice + 1);
        return;
      }
      // a API recusa concluir com pergunta sem resposta: leva até ela antes
      const semResposta = questoes.findIndex((q) => salvas[q.id] == null);
      if (semResposta >= 0) {
        irPara(semResposta);
        setErro("Falta responder esta pergunta.");
        return;
      }
      const final = await concluirNivelamento(avaliacao.avaliacao_id, { aoDemorar });
      setResultado(final);
      setFase("resultado");
      atualizarNivelamento(competenciaId, {
        status: "concluida",
        avaliacao_id: final.avaliacao_id,
        nivel: final.nivel,
      });
      registrarSinalEngajamento("nivelamento_concluido", {}, competenciaId);
      registrarEvento("nivelamento_concluido", {
        competencia: competenciaId,
        nivel: final.nivel?.id,
        percentual: final.percentual_pontuacao,
      });
    } catch (err) {
      // avaliação fechada em outra aba: com a lista atualizada, um nivelamento
      // já concluído leva à Home
      if (err.status === 404 || err.status === 409) carregarCompetenciasEscolhidas();
      setErro(err.message);
    } finally {
      setOcupado(false);
      setDemorando(false);
    }
  }

  // ---------- telas ----------

  if (aguardando) {
    return (
      <div className="nivelamento">
        <h1 className="titulo-menor">Nivelamento</h1>
        {erroCarga ? (
          <div className="aviso aviso-erro nivelamento-aviso-linha" role="alert">
            <span>Não foi possível carregar as suas competências.</span>
            <button type="button" className="link" onClick={() => setTentativaCarga((t) => t + 1)}>
              Tentar de novo
            </button>
          </div>
        ) : demorando ? (
          <AvisoDemora />
        ) : (
          <p className="subtitulo" role="status">
            Carregando…
          </p>
        )}
      </div>
    );
  }

  // Nivelamento já feito (ou concluído em outra aba enquanto esta estava
  // aberta): não há o que responder. O resultado recém-calculado fica na tela.
  if (!escolhida || (situacao === "concluida" && fase !== "resultado")) {
    return <Navigate to="/" replace />;
  }

  if (fase === "resultado") {
    const nivel = resultado.nivel;
    const origem = Math.min(Math.max(Number(nivel?.id) || 1, 1), NIVEIS);
    const alvo = Math.min(origem + 1, NIVEIS);
    return (
      <div className="nivelamento">
        <h1 ref={titulo} tabIndex={-1} className="titulo-menor">
          Seu ponto de partida
        </h1>
        <p className="subtitulo">
          Em <strong>{escolhida.nome}</strong>, você começa no:
        </p>

        <div className="nivelamento-resultado">
          <p className="nivelamento-nivel">
            <span className="nivelamento-nivel-numero">Nível {origem}</span>
            <span className="nivelamento-nivel-nome">{nivel?.nome}</span>
          </p>
          <div className="nivelamento-escala" role="img" aria-label={`Nível ${origem} de ${NIVEIS}`}>
            {Array.from({ length: NIVEIS }, (_, i) => (
              <span key={i} className={i < origem ? "cheio" : undefined} />
            ))}
          </div>
          <p className="nivelamento-pontos">
            Você fez {formatarPercentual(resultado.percentual_pontuacao)} dos pontos do nivelamento.
          </p>
        </div>

        <p className="subtitulo">
          A sua trilha foi montada a partir deste nível: {textoNiveis({ nivelOrigem: origem, nivelAlvo: alvo }).toLowerCase()}.
        </p>

        <div className="acoes-etapa nivelamento-acoes-fim">
          <button type="button" className="botao-azul" onClick={() => irParaTrilha("nivelamento_para_trilha")}>
            Ir para a minha trilha
          </button>
        </div>
      </div>
    );
  }

  if (fase === "indisponivel") {
    return (
      <div className="nivelamento">
        <h1 ref={titulo} tabIndex={-1} className="titulo-menor">
          O nivelamento ainda não está pronto
        </h1>
        <p className="subtitulo">
          As perguntas de nivelamento de <strong>{escolhida.nome}</strong> ainda não foram cadastradas.
        </p>
        <p className="subtitulo">Por enquanto, a sua trilha começa no nível 1 (de {NIVEIS}).</p>
        <div className="acoes-etapa nivelamento-acoes-fim">
          <button
            type="button"
            className="botao-azul"
            onClick={() => irParaTrilha("nivelamento_indisponivel_para_trilha")}
          >
            Ir para a minha trilha
          </button>
        </div>
      </div>
    );
  }

  if (fase === "inicio") {
    const retomar = situacao === "em_andamento";
    return (
      <div className="nivelamento">
        <h1 ref={titulo} tabIndex={-1} className="titulo-menor">
          {retomar ? "Continue o seu nivelamento" : "Qual é o seu ponto de partida?"}
        </h1>
        <p className="subtitulo">
          Antes da trilha <strong>{escolhida.nome}</strong>, responda ao nivelamento: uma pergunta de
          múltipla escolha para cada habilidade da competência.
        </p>
        <p className="subtitulo">
          {retomar
            ? "As respostas que você já deu estão salvas. Você volta na primeira pergunta sem resposta."
            : `Escolha a alternativa mais parecida com o que você faz hoje. O resultado define o nível de partida da sua trilha, de 1 a ${NIVEIS}. Sem o nivelamento, a trilha começa no nível 1.`}
        </p>

        {erro && (
          <p className="aviso aviso-erro" role="alert">
            {erro}
          </p>
        )}
        {ocupado && demorando && <AvisoDemora />}

        <div className="acoes-etapa">
          <button
            type="button"
            className="botao-secundario"
            onClick={() => irParaTrilha("nivelamento_adiado")}
            disabled={ocupado}
          >
            Fazer depois
          </button>
          <BotaoEnviar type="button" onClick={comecar} ocupado={ocupado} rotuloOcupado="Abrindo…">
            {retomar ? "Continuar" : "Começar"}
          </BotaoEnviar>
        </div>
      </div>
    );
  }

  // fase "questoes"
  const idEnunciado = `nivelamento-enunciado-${questao.id}`;
  const idInstrucoes = `nivelamento-instrucoes-${questao.id}`;
  return (
    <form className="nivelamento" onSubmit={avancar} noValidate>
      <h1 className="titulo-menor">Nivelamento</h1>
      <p className="nivelamento-competencia">{escolhida.nome}</p>

      <div className="progresso">
        <span className="progresso-trilho" aria-hidden="true">
          <span className="progresso-barra" style={{ transform: `scaleX(${(indice + 1) / questoes.length})` }} />
        </span>
        <span className="etapa-rotulo">
          Pergunta {indice + 1} de {questoes.length}
        </span>
      </div>

      {/* key: cada pergunta entra de novo, da direita ao avançar e da esquerda ao voltar */}
      <fieldset
        key={questao.id}
        className={`nivelamento-questao entra-${direcao}`}
        aria-labelledby={idEnunciado}
        aria-describedby={questao.instrucoes ? idInstrucoes : undefined}
      >
        <h2 ref={titulo} tabIndex={-1} id={idEnunciado} className="nivelamento-enunciado">
          {questao.enunciado}
        </h2>
        {questao.instrucoes && (
          <p id={idInstrucoes} className="nivelamento-instrucoes">
            {questao.instrucoes}
          </p>
        )}
        <ul className="nivelamento-alternativas">
          {questao.alternativas.map((a, i) => {
            const marcada = marcadas[questao.id] === a.id;
            return (
              <li key={a.id}>
                <label className={`nivelamento-alternativa${marcada ? " marcada" : ""}`}>
                  <input
                    type="radio"
                    name={`questao-${questao.id}`}
                    value={a.id}
                    checked={marcada}
                    onChange={() => marcar(a.id)}
                    disabled={ocupado}
                  />
                  <span className="nivelamento-letra" aria-hidden="true">
                    {LETRAS[i] ?? i + 1}
                  </span>
                  <span className="nivelamento-alternativa-texto">{a.texto}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {erro && (
        <p className="aviso aviso-erro" role="alert">
          {erro}
        </p>
      )}
      {ocupado && demorando && <AvisoDemora />}

      <div className="acoes-etapa">
        {indice > 0 ? (
          <button type="button" className="botao-secundario" onClick={() => irPara(indice - 1)} disabled={ocupado}>
            Anterior
          </button>
        ) : (
          <button
            type="button"
            className="botao-secundario"
            onClick={() => irParaTrilha("nivelamento_adiado")}
            disabled={ocupado}
          >
            Continuar depois
          </button>
        )}
        <BotaoEnviar type="submit" ocupado={ocupado} rotuloOcupado="Salvando…">
          {ultima ? "Ver meu resultado" : "Próxima"}
        </BotaoEnviar>
      </div>

      <p className="nivelamento-nota">
        Cada resposta fica salva quando você avança.
        {indice > 0 && (
          <>
            {" "}
            <button
              type="button"
              className="link"
              onClick={() => irParaTrilha("nivelamento_adiado")}
              disabled={ocupado}
            >
              Continuar depois
            </button>
          </>
        )}
      </p>
    </form>
  );
}
