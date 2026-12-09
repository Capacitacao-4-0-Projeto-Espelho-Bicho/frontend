import { useEffect, useRef, useState } from "react";
import {
  MOTIVOS_RECUSA,
  MOTIVOS_NAO_ATINGIU,
} from "../data/missaoDemo";
import { textoNiveis } from "../data/trilhas";
import { medirTempo, registrarEvento } from "../services/rastreio";
import { ehPratica, minutosMinimos } from "../services/tempoMinimo";

// Cartão que abre ao tocar num nó da trilha (Especificação, item 8.3).
// Mostra a etapa, a habilidade e a duração, com duas saídas:
// "Começar tarefa" e "Não posso realizar agora". A recusa pede um motivo
// (lista fechada, item 9.2) e oferece a versão reduzida; uma segunda recusa
// libera a etapa seguinte, exceto no desafio, que é obrigatório.
//
// "Começar tarefa" abre a tela de tarefa (TarefaFluxo.jsx), que termina com
// a autoavaliação de 1 a 5 (reunião de 14/10: nada de texto ou gravação).

function useDialogo(aoFechar) {
  const ref = useRef(null);
  useEffect(() => {
    const anterior = document.activeElement;
    ref.current?.querySelector("[data-foco]")?.focus();
    const aoTeclar = (e) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      anterior?.focus?.();
    };
  }, [aoFechar]);
  return ref;
}

function Moldura({ titulo, rotuloId, aoFechar, children }) {
  const ref = useDialogo(aoFechar);
  return (
    <div className="cartao-fundo" onClick={aoFechar}>
      <div
        ref={ref}
        className="cartao-etapa"
        role="dialog"
        aria-modal="true"
        aria-labelledby={rotuloId}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="cartao-fechar" onClick={aoFechar} aria-label="Fechar">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {titulo}
        {children}
      </div>
    </div>
  );
}


// Escala Likert de 1 a N (padrão da missão: missao.escala), botões lado a lado
export function Escala({ nome, pergunta, valor, aoMudar, foco, pontos = 5, pontas = ["Nada", "Muito"] }) {
  return (
    <fieldset className="cartao-escala">
      <legend>{pergunta}</legend>
      <div className="escala-opcoes" style={{ "--pontos": pontos }}>
        {Array.from({ length: pontos }, (_, i) => i + 1).map((n) => (
          <label key={n} className="escala-opcao">
            <input
              type="radio"
              name={nome}
              value={n}
              checked={valor === n}
              onChange={() => aoMudar(n)}
              data-foco={foco && n === 1 ? "" : undefined}
            />
            <span>{n}</span>
          </label>
        ))}
      </div>
      <p className="escala-pontas" aria-hidden="true">
        <span>{pontas[0]}</span>
        <span>{pontas[1]}</span>
      </p>
    </fieldset>
  );
}

export function Opcoes({ legenda, nome, opcoes, valor, aoMudar, foco }) {
  return (
    <fieldset>
      <legend>{legenda}</legend>
      {opcoes.map((o, i) => (
        <label key={o.id} className="cartao-motivo">
          <input
            type="radio"
            name={nome}
            checked={valor === o.id}
            onChange={() => aoMudar(o.id)}
            data-foco={foco && i === 0 ? "" : undefined}
          />
          <span>{o.rotulo}</span>
        </label>
      ))}
    </fieldset>
  );
}

export const LIMITE_PULOS = 1;

export function EtapaCartao({ missao, indice, estado, recusas, aoComecar, aoRecusar, aoFechar }) {
  const etapa = missao.etapas[indice];
  const total = missao.etapas.length;
  // As tarefas do recomendador não têm versão reduzida: a recusa troca a tarefa por outra
  // (o motivo "tempo" traz uma mais curta, "difícil" uma mais fácil).
  const temReduzida = Boolean(etapa.reduzida);
  const [tela, setTela] = useState(recusas > 0 && estado === "atual" && temReduzida ? "reduzida" : "detalhe");
  const [motivo, setMotivo] = useState("");
  const [outro, setOutro] = useState("");
  const reduzida = tela === "reduzida" && temReduzida;
  const duracao = reduzida ? etapa.reduzida.duracao : etapa.duracao;

  // ao trocar de tela dentro do cartão, o foco vai para o primeiro campo
  useEffect(() => {
    document.querySelector(".cartao-etapa [data-foco]")?.focus();
  }, [tela]);

  // feedback implícito: quanto tempo o cartão ficou aberto
  useEffect(() => medirTempo("cartao_etapa", { etapa: etapa.id, estado }), [etapa.id, estado]);

  const cabecalho = (
    <header className="cartao-topo">
      <p className="cartao-sobre" id={`etapa-${etapa.id}-rotulo`}>
        Tarefa {indice + 1} de {total}: {etapa.tipo}
      </p>
      <h2 className="cartao-titulo">{etapa.titulo}</h2>
      <p className="cartao-meta">
        <span>{missao.habilidadeCurta}</span>
        <span aria-hidden="true">·</span>
        <span>{duracao} minutos</span>
      </p>
    </header>
  );
  const moldura = (filhos) => (
    <Moldura titulo={cabecalho} rotuloId={`etapa-${etapa.id}-rotulo`} aoFechar={aoFechar}>
      {filhos}
    </Moldura>
  );

  if (tela === "recusa") {
    const pode = motivo && (motivo !== "outro" || outro.trim());
    return moldura(
      <form
        className="cartao-recusa"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pode) return;
          registrarEvento("etapa_recusada", { etapa: etapa.id, motivo });
          aoRecusar({ motivo, texto: outro.trim() });
          setTela(temReduzida ? "reduzida" : "detalhe");
          setMotivo("");
        }}
      >
        <Opcoes
          legenda="O que impede você de fazer esta tarefa agora?"
          nome="motivo"
          opcoes={MOTIVOS_RECUSA}
          valor={motivo}
          aoMudar={setMotivo}
          foco
        />
        {motivo === "outro" && (
          <textarea
            className="cartao-outro"
            rows={3}
            placeholder="Conte em poucas palavras…"
            value={outro}
            onChange={(e) => setOutro(e.target.value)}
            aria-label="Outro motivo"
          />
        )}
        <div className="cartao-acoes">
          <button type="submit" className="botao-primario" disabled={!pode}>
            Enviar motivo
          </button>
          <button type="button" className="cartao-link" onClick={() => setTela("detalhe")}>
            Voltar
          </button>
        </div>
      </form>
    );
  }

  const bloqueada = estado === "bloqueada";
  const feita = estado === "feita";
  const segundaRecusa = (reduzida || !temReduzida) && recusas >= 1;
  // Pular tem limite por sub-trilha: sem ele dava para fechar a trilha (e subir de nível)
  // pulando quase tudo (relatório de testes de 07/12).
  const pulos = missao.etapas.filter((e) => e.status === "pulada").length;
  const podePular = pulos < LIMITE_PULOS;

  return moldura(
    <>
      {reduzida ? (
        <p className="cartao-aviso">
          Preparamos uma versão menor desta tarefa. O objetivo continua o mesmo.
        </p>
      ) : (
        etapa.ajustada && <p className="cartao-aviso">{etapa.ajustada}</p>
      )}

      <p className="cartao-atividade">{reduzida ? etapa.reduzida.atividade : etapa.atividade}</p>
      <p className="cartao-evidencia">
        <span>Ao terminar</span>
        {etapa.questoes && ehPratica(etapa)
          ? `É uma prática fora do app. Depois de pelo menos ${minutosMinimos(etapa)} minutos fazendo, você responde ${etapa.questoes.length} questões sobre como foi e diz de 1 a 5 se a tarefa foi útil.`
          : etapa.questoes
          ? `Você responde ${etapa.questoes.length} questões de múltipla escolha e diz de 1 a 5 se a tarefa foi útil. Não precisa enviar texto nem gravação.`
          : etapa.escalas
            ? `Você responde ${etapa.escalas.length} escalas de 1 a ${missao.escala} e o seu tempo disponível.`
            : etapa.acoes
              ? "Você escolhe uma ação numa lista."
              : `Você avalia de 1 a ${missao.escala} como se saiu e quanto foi difícil. Não precisa enviar texto nem gravação.`}
      </p>

      {bloqueada && (
        <p className="cartao-estado">Conclua a tarefa {indice} para desbloquear esta.</p>
      )}
      {feita && <p className="cartao-estado feita">Tarefa concluída.</p>}

      {estado === "atual" && (
        <div className="cartao-acoes">
          <button
            type="button"
            className="botao-primario"
            onClick={() => {
              registrarEvento("etapa_comecada", { etapa: etapa.id, reduzida });
              aoComecar({ reduzida });
            }}
            data-foco=""
          >
            {reduzida ? "Começar versão reduzida" : "Começar tarefa"}
          </button>
          {!reduzida && (
            <button type="button" className="cartao-link" onClick={() => setTela("recusa")}>
              Não posso realizar agora
            </button>
          )}
          {segundaRecusa && !etapa.obrigatoria && podePular && (
            <button type="button" className="cartao-link" onClick={() => aoRecusar({ pular: true })}>
              Pular esta tarefa por agora
            </button>
          )}
        </div>
      )}
      {segundaRecusa && !etapa.obrigatoria && !podePular && estado === "atual" && (
        <p className="cartao-nota">
          Você já pulou {LIMITE_PULOS === 1 ? "uma tarefa" : `${LIMITE_PULOS} tarefas`} nesta sub-trilha. Para
          avançar, faça esta ou use "Não posso realizar agora" para receber outra.
        </p>
      )}
      {segundaRecusa && etapa.obrigatoria && (
        <p className="cartao-nota">
          Esta é a tarefa principal da sub-trilha: sem ela a medalha não consegue atualizar o seu nível.
        </p>
      )}
      {estado !== "atual" && (
        <div className="cartao-acoes">
          <button type="button" className="botao-secundario" onClick={aoFechar} data-foco="">
            Fechar
          </button>
        </div>
      )}
    </>
  );
}

// Mais da metade das tarefas pulada: a medalha não sobe o nível.
function puladasDemais(missao) {
  const total = missao.etapas.length;
  const feitas = missao.etapas.filter((e) => e.status === "concluida").length;
  const puladas = missao.etapas.filter((e) => e.status === "pulada").length;
  const minimo = Math.ceil(total / 2);
  return puladas > 0 && feitas < minimo ? { feitas, minimo } : null;
}

// Fechamento da sub-trilha (medalha; item 7.3 da Especificação): a pessoa se posiciona entre os
// descritores do nível de origem e do nível-alvo. Se atingiu, `aoConcluir`
// fecha a sub-trilha e libera a próxima. Se não, diz o que pesou e escolhe
// refazer no mesmo contexto ou em outro (reunião de 14/10). `fechada`: a
// sub-trilha já foi fechada antes e o cartão só confirma isso.
export function TrofeuCartao({ missao, concluida, fechada = false, aoRefazer, aoConcluir, aoFechar }) {
  const [escolha, setEscolha] = useState(null);
  const [motivo, setMotivo] = useState("");
  const titulo = (
    <header className="cartao-topo">
      <p className="cartao-sobre" id="trofeu-rotulo">
        Fechamento da sub-trilha
      </p>
      <h2 className="cartao-titulo">{missao.nome}</h2>
      <p className="cartao-meta">
        <span>Trilha {missao.competencia}</span>
        <span aria-hidden="true">·</span>
        <span>{textoNiveis(missao, { curto: true })}</span>
      </p>
    </header>
  );

  let conteudo;
  if (fechada) {
    conteudo = (
      <>
        <p className="cartao-aviso">Você já fechou esta sub-trilha.</p>
        <div className="cartao-acoes">
          <button type="button" className="botao-secundario" onClick={aoFechar} data-foco="">
            Fechar
          </button>
        </div>
      </>
    );
  } else if (!concluida) {
    conteudo = (
      <>
        <p className="cartao-atividade">
          Conclua as {missao.etapas.length} tarefas para abrir o fechamento. Nele você relê o seu desafio,
          compara com o ponto de partida e o seu nível é atualizado.
        </p>
        <div className="cartao-acoes">
          <button type="button" className="botao-secundario" onClick={aoFechar} data-foco="">
            Fechar
          </button>
        </div>
      </>
    );
  } else if (puladasDemais(missao)) {
    const { feitas, minimo } = puladasDemais(missao);
    conteudo = (
      <>
        <p className="cartao-aviso">
          Você concluiu {feitas} de {missao.etapas.length} tarefas e pulou as outras. Para a medalha atualizar o
          seu nível, faça pelo menos {minimo}.
        </p>
        <div className="cartao-acoes">
          <button type="button" className="botao-primario" onClick={() => aoRefazer({ contexto: "mesmo", motivo: "puladas" })} data-foco="">
            Refazer a sub-trilha
          </button>
          <button type="button" className="cartao-link" onClick={aoFechar}>
            Fechar
          </button>
        </div>
      </>
    );
  } else if (escolha === null) {
    conteudo = (
      <fieldset className="cartao-recusa">
        <legend>Pense no seu desafio. Qual frase descreve melhor você agora?</legend>
        {["origem", "alvo"].map((qual, i) => (
          <label key={qual} className="cartao-motivo">
            <input
              type="radio"
              name="nivel"
              onChange={() => {
                registrarEvento("trofeu_autoavaliacao", {
                  nivel: qual === "alvo" ? missao.nivelAlvo : missao.nivelOrigem,
                });
                setEscolha(qual);
              }}
              data-foco={i === 0 ? "" : undefined}
            />
            <span>{missao.descritores[qual]}</span>
          </label>
        ))}
      </fieldset>
    );
  } else if (escolha === "alvo") {
    conteudo = (
      <>
        <p className="cartao-aviso">Nível estimado: {missao.nivelAlvo}. Você atingiu a meta desta sub-trilha.</p>
        <p className="cartao-atividade">
          O nível oficial é confirmado na próxima avaliação do ciclo.{" "}
          {missao.proxima
            ? `Próxima sub-trilha: ${missao.proxima}.`
            : "Esta era a última sub-trilha: depois dela vem o fechamento da trilha."}
        </p>
        <div className="cartao-acoes">
          <button type="button" className="botao-primario" onClick={aoConcluir} data-foco="">
            Concluir sub-trilha
          </button>
        </div>
      </>
    );
  } else {
    conteudo = (
      <div className="cartao-recusa">
        <p className="cartao-aviso">
          Nível estimado: {missao.nivelOrigem}. Isso acontece, e refazer a sub-trilha costuma funcionar.
        </p>
        <Opcoes
          legenda="O que mais pesou nesta sub-trilha?"
          nome="nao-atingiu"
          opcoes={MOTIVOS_NAO_ATINGIU}
          valor={motivo}
          aoMudar={setMotivo}
          foco
        />
        <div className="cartao-acoes">
          <button
            type="button"
            className="botao-primario"
            disabled={!motivo}
            onClick={() => aoRefazer({ contexto: motivo === "contexto" ? "outro" : "mesmo", motivo })}
          >
            {motivo === "contexto" ? "Refazer em outro contexto" : "Refazer a sub-trilha"}
          </button>
          {motivo && (
            <button
              type="button"
              className="cartao-link"
              onClick={() => aoRefazer({ contexto: motivo === "contexto" ? "mesmo" : "outro", motivo })}
            >
              {motivo === "contexto" ? "Prefiro o mesmo contexto" : "Refazer em outro contexto"}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <Moldura titulo={titulo} rotuloId="trofeu-rotulo" aoFechar={aoFechar}>
      {conteudo}
    </Moldura>
  );
}

// Fechamento da trilha (a competência inteira): abre depois que todas as
// sub-trilhas foram fechadas. O nível estimado vem das autoavaliações dos
// medalhas das sub-trilhas; o oficial depende da próxima avaliação.
export function TrilhaTrofeuCartao({ trilha, fechadas, outras = [], aoTrocar, aoEscolherMais, aoFechar }) {
  const total = trilha.subtrilhas.length;
  const concluida = fechadas >= total;
  const faltam = total - fechadas;
  useEffect(() => {
    registrarEvento("trilha_trofeu_aberto", { competencia: trilha.id, concluida });
  }, [trilha.id, concluida]);

  const titulo = (
    <header className="cartao-topo">
      <p className="cartao-sobre" id="trofeu-trilha-rotulo">
        Fechamento da trilha
      </p>
      <h2 className="cartao-titulo">{trilha.competencia.nome}</h2>
      <p className="cartao-meta">
        <span>{total} sub-trilhas</span>
        <span aria-hidden="true">·</span>
        <span>{textoNiveis(trilha, { curto: true })}</span>
      </p>
    </header>
  );
  return (
    <Moldura titulo={titulo} rotuloId="trofeu-trilha-rotulo" aoFechar={aoFechar}>
      {concluida ? (
        <>
          <p className="cartao-aviso">Você fechou todas as sub-trilhas desta trilha.</p>
          <p className="cartao-atividade">
            Pelas suas autoavaliações, o seu nível estimado nesta competência é {trilha.nivelAlvo}. O nível
            oficial é confirmado na próxima avaliação do ciclo.
          </p>
        </>
      ) : (
        <p className="cartao-atividade">
          Feche as {total} sub-trilhas para abrir o fechamento da trilha.{" "}
          {faltam === 1 ? "Falta 1 sub-trilha." : `Faltam ${faltam} sub-trilhas.`}
        </p>
      )}
      {concluida && (() => {
        const proxima = outras.find((t) => !t.fechada);
        return (
          <div className="cartao-acoes">
            {proxima ? (
              <button type="button" className="botao-primario" onClick={() => aoTrocar(proxima.id)} data-foco="">
                Começar a trilha {proxima.nome}
              </button>
            ) : outras.length === 0 ? (
              <button type="button" className="botao-primario" onClick={aoEscolherMais} data-foco="">
                Escolher a próxima competência
              </button>
            ) : (
              <p className="cartao-nota">Você fechou todas as trilhas que escolheu.</p>
            )}
            {outras
              .filter((t) => t !== proxima)
              .map((t) => (
                <button key={t.id} type="button" className="cartao-link" onClick={() => aoTrocar(t.id)}>
                  {t.fechada ? `Rever a trilha ${t.nome}` : `Ir para ${t.nome}`}
                </button>
              ))}
            <button type="button" className="cartao-link" onClick={aoFechar}>
              Fechar
            </button>
          </div>
        );
      })()}
      {!concluida && (
        <div className="cartao-acoes">
          <button type="button" className="botao-secundario" onClick={aoFechar} data-foco="">
            Fechar
          </button>
        </div>
      )}
    </Moldura>
  );
}

// Sugestão de mudar de nível: o modelo de nível do back-end dá outro nível que o nível em uso. O
// cartão diz o motivo, em uma frase, e a pessoa escolhe mudar ou continuar no mesmo nível. Fechar
// sem escolher deixa para depois: a sugestão volta na próxima vez que a Home abrir.
export function NivelCartao({ trilha, atual, sugestao, respondendo, aoResponder, aoFechar }) {
  const descer = sugestao.direcao === "descer";
  const para = sugestao.nivel;
  useEffect(() => medirTempo("cartao_nivel", { de: atual, para: para.id }), [atual, para.id]);
  const titulo = (
    <header className="cartao-topo">
      <p className="cartao-sobre" id="nivel-rotulo">
        Seu nível na trilha {trilha.competencia.nome}
      </p>
      <h2 className="cartao-titulo">{descer ? "Que tal tarefas um pouco mais leves?" : "Que tal um desafio maior?"}</h2>
      <p className="cartao-meta">
        <span>Agora: nível {atual}</span>
        <span aria-hidden="true">·</span>
        <span>
          Sugerido: nível {para.id}
          {para.nome ? ` (${para.nome})` : ""}
        </span>
      </p>
    </header>
  );
  return (
    <Moldura titulo={titulo} rotuloId="nivel-rotulo" aoFechar={aoFechar}>
      {sugestao.motivo && <p className="cartao-aviso">{sugestao.motivo}</p>}
      <p className="cartao-atividade">
        {descer
          ? `No nível ${para.id}, as próximas tarefas ficam mais leves.`
          : `No nível ${para.id}, as próximas tarefas ficam mais desafiadoras.`}{" "}
        As tarefas que você já começou não mudam.
      </p>
      <div className="cartao-acoes">
        <button
          type="button"
          className="botao-primario"
          disabled={respondendo}
          onClick={() => aoResponder(true)}
          data-foco=""
        >
          {descer ? "Descer" : "Subir"} para o nível {para.id}
        </button>
        <button type="button" className="cartao-link" disabled={respondendo} onClick={() => aoResponder(false)}>
          Continuar no nível {atual}
        </button>
      </div>
    </Moldura>
  );
}

// Lembretes (sino): frases curtas e genéricas, que a pessoa contextualiza
// sozinha. A quantidade por semana segue o tempo que ela informou.
export function LembretesCartao({ lembretes, porSemana, aoAbrir, aoFechar }) {
  const titulo = (
    <header className="cartao-topo">
      <p className="cartao-sobre" id="lembretes-rotulo">
        Notificações
      </p>
      <h2 className="cartao-titulo">Lembretes da trilha</h2>
    </header>
  );
  return (
    <Moldura titulo={titulo} rotuloId="lembretes-rotulo" aoFechar={aoFechar}>
      {lembretes.length === 0 ? (
        <p className="cartao-atividade">Nenhum lembrete agora.</p>
      ) : (
        <ul className="lembretes-lista">
          {lembretes.map((l, i) => (
            <li key={l.id}>
              <p>{l.texto}</p>
              {l.acao && (
                <button
                  type="button"
                  className="cartao-link"
                  onClick={() => aoAbrir(l)}
                  data-foco={i === 0 ? "" : undefined}
                >
                  {l.acao}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="cartao-nota">
        {porSemana
          ? `Com o tempo que você informou, você recebe até ${porSemana} lembretes por semana.`
          : "Quando você responder o ponto de partida, ajustamos quantos lembretes você recebe."}
      </p>
    </Moldura>
  );
}
