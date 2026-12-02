import { useEffect, useRef, useState } from "react";
import { Trilha, ilustracaoDe } from "./Trilha";
import { Escala, Opcoes } from "./EtapaCartao";
import { DiscoNo } from "./IconesHome";
import { TEMPOS_DIA } from "../data/missaoDemo";
import { medirTempo, registrarEvento } from "../services/rastreio";

// Tela de tarefa (design do João, SCRUM-88; implementação SCRUM-89).
// Abre quando a pessoa começa uma tarefa de uma sub-trilha (`missao` é a
// sub-trilha). Na primeira vez mostra antes duas telas de explicação: o que a
// sub-trilha treina e como as tarefas funcionam. Depois vêm a etapa em si e a autoavaliação de 1 a N (como se
// saiu e quanto foi difícil), que é o feedback objetivo pedido na reunião
// de 14/10. Ponto de partida e reflexão já são respostas, então não pedem
// a autoavaliação extra.

const PASSOS_INTRO = ["apresentacao", "funciona"];

function Disco({ etapa, indice }) {
  const Ilustracao = ilustracaoDe(etapa, indice);
  return (
    <div className="tarefa-disco" aria-hidden="true">
      <DiscoNo id={`tarefa-${etapa.id}`} Ilustracao={Ilustracao} atual />
    </div>
  );
}

function Pontos({ total, atual }) {
  return (
    <ol className="tarefa-pontos" aria-label={`Passo ${atual + 1} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={i < atual ? "feito" : i === atual ? "atual" : ""} aria-hidden="true" />
      ))}
    </ol>
  );
}

export function TarefaFluxo({ missao, indice, reduzida = false, mostrarIntro, aoIntroVista, aoConcluir, aoNaoPosso, aoSair }) {
  const etapa = missao.etapas[indice];
  const total = missao.etapas.length;
  // Tarefa do recomendador: questionário de múltipla escolha (uma questão por passo) e,
  // no fim, "Esta tarefa foi útil...?" de 1 a 5 (o rótulo que o modelo aprenderá a prever)
  const questoes = etapa.questoes ?? null;
  const precisaAvaliar = !etapa.escalas && !etapa.acoes && !questoes;
  // a lista de passos é decidida ao abrir e não muda no meio do fluxo
  const [passos] = useState(() => [
    ...(mostrarIntro ? PASSOS_INTRO : []),
    ...(questoes ? [...questoes.map((_, i) => `q${i}`), "utilidade"] : ["tarefa"]),
    ...(precisaAvaliar ? ["avaliacao"] : []),
  ]);
  const [passo, setPasso] = useState(0);
  const tela = passos[passo];
  const titulo = useRef(null);
  const [abertaEm] = useState(() => Date.now()); // a duração vai junto com a conclusão

  // respostas
  const [escalas, setEscalas] = useState({});
  const [tempo, setTempo] = useState("");
  const [acao, setAcao] = useState("");
  const [saiu, setSaiu] = useState(0);
  const [dificuldade, setDificuldade] = useState(0);
  const [respostas, setRespostas] = useState({}); // ordem da questão -> letra da alternativa
  const [utilidade, setUtilidade] = useState(0);

  useEffect(() => medirTempo("tarefa_aberta", { etapa: etapa.id }), [etapa.id]);

  // a cada passo: volta ao topo e leva o foco para o título (leitor de tela
  // anuncia a tela nova; quem usa teclado continua dali)
  useEffect(() => {
    window.scrollTo({ top: 0 });
    titulo.current?.focus({ preventScroll: true });
    registrarEvento("tarefa_passo", { etapa: etapa.id, tela });
  }, [tela, etapa.id]);

  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && aoSair();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aoSair]);

  function avancar() {
    if (tela === PASSOS_INTRO[PASSOS_INTRO.length - 1]) aoIntroVista();
    setPasso((p) => p + 1);
  }

  function voltar() {
    if (passo === 0) return aoSair();
    setPasso((p) => p - 1);
  }

  function concluir(extra = {}) {
    const dados = { reduzida, escalas, tempo, acao, saiu, dificuldade, ...extra };
    if (questoes) {
      // tarefa do recomendador: as respostas e a utilidade (1 a 5) são o resultado que o modelo vai aprender
      dados.respostas = respostas;
      dados.utilidade = utilidade;
      dados.duracaoSeg = Math.round((Date.now() - abertaEm) / 1000);
      dados.recomendacao = etapa.recomendacao;
    }
    registrarEvento("etapa_concluida", { etapa: etapa.id, ...dados });
    aoConcluir(dados);
  }

  let conteudo;
  if (tela === "apresentacao") {
    conteudo = (
      <div className="tarefa-grade">
        <div className="tarefa-texto">
          <p className="tarefa-sobre">Trilha {missao.competencia} · sub-trilha {missao.nome}</p>
          <h1 ref={titulo} tabIndex={-1}>
            Esta sub-trilha treina uma habilidade da sua trilha
          </h1>
          <p>{missao.habilidade}.</p>
          <p>
            Ela foi dividida em {total} tarefas curtas para você praticar aos poucos, cerca de{" "}
            {missao.duracaoTotal.replace("cerca de ", "")} no total:
          </p>
          <ol className="tarefa-etapas">
            {missao.etapas.map((e, i) => (
              <li key={e.id} className={i === indice ? "atual" : ""}>
                <span className="tarefa-etapa-tipo">{e.tipo}</span>
                <span>{e.titulo}</span>
                <span className="tarefa-etapa-min">{e.duracao} min</span>
              </li>
            ))}
          </ol>
        </div>
        <Disco etapa={missao.etapas[0]} indice={0} />
      </div>
    );
  } else if (tela === "funciona") {
    conteudo = (
      <div className="tarefa-texto tarefa-texto-largo">
        <p className="tarefa-sobre">Como funciona</p>
        <h1 ref={titulo} tabIndex={-1}>
          Cada tarefa é um passo da sub-trilha até a medalha
        </h1>
        <div className="tarefa-previa">
          <Trilha etapas={missao.etapas} etapaAtual={indice} previa />
        </div>
        {missao.recomendada ? (
          <p>
            Escolhemos estas tarefas pelo seu nível e pelo tempo que você tem. Cada uma tem questões de múltipla
            escolha, e no fim você diz de 1 a 5 se ela foi útil. Não precisa escrever nada nem enviar arquivo.
          </p>
        ) : (
          <p>
            Ao terminar cada etapa, você avalia de 1 a {missao.escala} como se saiu e quanto ela foi difícil. Não
            precisa escrever nada nem enviar arquivo.
          </p>
        )}
        <div className="tarefa-escala-exemplo" aria-hidden="true">
          {Array.from({ length: missao.escala }, (_, i) => i + 1).map((n) => (
            <span key={n} className={n === missao.escala - 1 ? "marcado" : ""}>
              {n}
            </span>
          ))}
        </div>
      </div>
    );
  } else if (questoes && tela.startsWith("q")) {
    const i = Number(tela.slice(1));
    const q = questoes[i];
    const escolhida = respostas[q.ordem];
    conteudo = (
      <div className="tarefa-grade">
        <div className="tarefa-texto">
          <p className="tarefa-sobre">
            Tarefa {indice + 1} de {total}: {etapa.tipo} · {etapa.duracao} minutos
          </p>
          <h1 ref={titulo} tabIndex={-1}>
            {etapa.titulo}
          </h1>
          {i === 0 && etapa.ajustada && <p className="cartao-aviso">{etapa.ajustada}</p>}
          {i === 0 && <p className="tarefa-atividade">{etapa.atividade}</p>}
          <div className="tarefa-respostas">
            <Opcoes
              legenda={`Questão ${i + 1} de ${questoes.length}: ${q.enunciado}`}
              nome={`questao-${q.ordem}`}
              opcoes={q.alternativas.map((a) => ({ id: a.letra, rotulo: a.texto }))}
              valor={escolhida}
              aoMudar={(letra) => setRespostas((r) => ({ ...r, [q.ordem]: letra }))}
            />
          </div>
          <div className="tarefa-acoes">
            <button type="button" className="botao-primario" disabled={!escolhida} onClick={avancar}>
              {i === questoes.length - 1 ? "Continuar" : "Próxima questão"}
            </button>
            <button type="button" className="cartao-link" onClick={aoNaoPosso}>
              Não consegui fazer agora
            </button>
          </div>
        </div>
        <Disco etapa={etapa} indice={indice} />
      </div>
    );
  } else if (questoes && tela === "utilidade") {
    conteudo = (
      <div className="tarefa-texto">
        <p className="tarefa-sobre">
          Tarefa {indice + 1} de {total}: {etapa.tipo}
        </p>
        <h1 ref={titulo} tabIndex={-1}>
          Como foi esta tarefa?
        </h1>
        <div className="tarefa-respostas tarefa-avaliacao">
          <Escala
            nome="utilidade"
            pontos={5}
            pergunta="Esta tarefa foi útil para desenvolver esta habilidade."
            valor={utilidade}
            aoMudar={setUtilidade}
            pontas={["Discordo totalmente", "Concordo totalmente"]}
          />
        </div>
        <div className="tarefa-acoes">
          <button type="button" className="botao-primario" disabled={!utilidade} onClick={() => concluir()}>
            Enviar avaliação
          </button>
        </div>
      </div>
    );
  } else if (tela === "tarefa") {
    const pode = etapa.escalas ? etapa.escalas.every((e) => escalas[e.id]) && tempo : etapa.acoes ? acao : true;
    conteudo = (
      <div className="tarefa-grade">
        <div className="tarefa-texto">
          <p className="tarefa-sobre">
            Tarefa {indice + 1} de {total}: {etapa.tipo} · {reduzida ? etapa.reduzida.duracao : etapa.duracao} minutos
          </p>
          <h1 ref={titulo} tabIndex={-1}>
            {etapa.titulo}
          </h1>
          {reduzida ? (
            <p className="cartao-aviso">Versão menor desta tarefa. O objetivo continua o mesmo.</p>
          ) : (
            etapa.ajustada && <p className="cartao-aviso">{etapa.ajustada}</p>
          )}
          <p className="tarefa-atividade">{reduzida ? etapa.reduzida.atividade : etapa.atividade}</p>

          {etapa.escalas && (
            <div className="tarefa-respostas">
              {etapa.escalas.map((e) => (
                <Escala
                  key={e.id}
                  nome={e.id}
                  pontos={missao.escala}
                  pontas={e.pontas}
                  pergunta={e.pergunta}
                  valor={escalas[e.id]}
                  aoMudar={(n) => setEscalas((v) => ({ ...v, [e.id]: n }))}
                />
              ))}
              <Opcoes
                legenda="Quanto tempo por dia você tem para a sub-trilha?"
                nome="tempo"
                opcoes={TEMPOS_DIA}
                valor={tempo}
                aoMudar={setTempo}
              />
            </div>
          )}
          {etapa.acoes && (
            <div className="tarefa-respostas">
              <Opcoes
                legenda="Qual ação você vai tomar a partir daqui?"
                nome="acao"
                opcoes={etapa.acoes.map((rotulo, i) => ({ id: String(i), rotulo }))}
                valor={acao}
                aoMudar={setAcao}
              />
            </div>
          )}

          <div className="tarefa-acoes">
            <button
              type="button"
              className="botao-primario"
              disabled={!pode}
              onClick={() => (precisaAvaliar ? avancar() : concluir())}
            >
              {precisaAvaliar ? "Tarefa concluída" : "Concluir tarefa"}
            </button>
            <button type="button" className="cartao-link" onClick={aoNaoPosso}>
              Não consegui fazer agora
            </button>
          </div>
        </div>
        <Disco etapa={etapa} indice={indice} />
      </div>
    );
  } else {
    conteudo = (
      <div className="tarefa-texto">
        <p className="tarefa-sobre">
          Tarefa {indice + 1} de {total}: {etapa.tipo}
        </p>
        <h1 ref={titulo} tabIndex={-1}>
          Como foi esta tarefa?
        </h1>
        <div className="tarefa-respostas tarefa-avaliacao">
          <Escala
            nome="saiu"
            pontos={missao.escala}
            pergunta="Como você se saiu nesta tarefa?"
            valor={saiu}
            aoMudar={setSaiu}
            pontas={["Muito mal", "Muito bem"]}
          />
          <Escala
            nome="dificuldade"
            pontos={missao.escala}
            pergunta="Quanto esta tarefa foi difícil para você?"
            valor={dificuldade}
            aoMudar={setDificuldade}
            pontas={["Muito fácil", "Muito difícil"]}
          />
        </div>
        <div className="tarefa-acoes">
          <button type="button" className="botao-primario" disabled={!saiu || !dificuldade} onClick={() => concluir()}>
            Enviar avaliação
          </button>
        </div>
      </div>
    );
  }

  const ultimoIntro = PASSOS_INTRO.includes(tela);
  return (
    <section className="tarefa" aria-label={`Tarefa ${indice + 1}: ${etapa.titulo}`}>
      <header className="tarefa-topo">
        <button type="button" className="tarefa-voltar" onClick={voltar}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {passo === 0 ? "Voltar à sub-trilha" : "Voltar"}
        </button>
        {passos.length > 1 && <Pontos total={passos.length} atual={passo} />}
      </header>

      <div className="tarefa-painel" key={tela}>
        {conteudo}
        {ultimoIntro && (
          <div className="tarefa-acoes tarefa-acoes-fim">
            <button type="button" className="botao-primario" onClick={avancar}>
              {tela === "funciona" ? "Ir para a tarefa" : "Próximo"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
