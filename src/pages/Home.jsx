import { useEngajamento } from "../hooks/useEngajamento";
import { useTempoTrilha } from "../hooks/useTempoTrilha";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTransicao } from "../hooks/useTransicao";
import { Trilha } from "../components/Trilha";
import { CarrosselTrilhas } from "../components/CarrosselTrilhas";
import { EtapaCartao, LembretesCartao, NivelCartao, TrilhaTrofeuCartao, TrofeuCartao } from "../components/EtapaCartao";
import { TarefaFluxo } from "../components/TarefaFluxo";
import { PainelAtividades } from "../components/PainelAtividades";
import { TEMPOS_DIA } from "../data/missaoDemo";
import { contarFeitas, textoNiveis } from "../data/trilhas";
import { useTrilha } from "../hooks/useTrilha";
import { useVistasTrilhas } from "../hooks/useVistasTrilhas";
import { nivelMudou, progressoSalvo } from "../services/recomendador";
import { useRecomendacao } from "../hooks/useRecomendacao";
import { TempoAgora } from "../components/TempoAgora";
import { registrarEvento } from "../services/rastreio";
import { nivelamentoIndisponivel } from "../services/nivelamento";
import { FundoHome, useTema } from "../components/FundoHome";
import { LogoCerebro } from "../components/LogoCerebro";
import { CarregandoTrilha } from "../components/CarregandoTrilha";
import { lerFechadas, marcarFechada } from "../services/trilhaAtiva";
import {
  IconeAtividades,
  IconeNotificacoes,
  IconeHome,
  IconeHistorico,
  IconeConfiguracoes,
  IconeAdmin,
  IconeBusca,
  IconeUsuario,
  Medalha,
} from "../components/IconesHome";
import "../styles/home.css";
import "../styles/fundos.css";
import "../styles/moderno.css";
import "../styles/tarefa.css";

// Home conforme o Figma "HOME PAGE" (SCRUM-78), do nível mais alto ao mais baixo:
//   trilha (a competência escolhida) -> sub-trilhas (as habilidades dela) -> tarefas.
// O caminho começa no nível da trilha: cada nó é uma sub-trilha (disco azul) e o
// troféu fecha a trilha. Tocar numa sub-trilha "entra" nela: um painel próprio
// mostra as tarefas (discos verdes) e a medalha fecha a sub-trilha. A sub-trilha
// aberta fica na URL (?subtrilha=<id da habilidade>), então o "voltar" do
// navegador ou do celular leva de volta à trilha. As sub-trilhas abrem em ordem.
// Competência e habilidades vêm da API (hooks/useTrilha.js); as tarefas, de
// data/trilhas.js. As trilhas das competências escolhidas ficam lado a lado, na ordem de
// prioridade, e as setas rolam de uma para outra (components/CarrosselTrilhas.jsx). O back-end ainda não tem rotas de tarefas, progresso,
// notificações, histórico, configurações nem busca: o progresso vive só na
// memória desta tela. O sino (e "Notificações" no menu) abre os lembretes.

const MENU = [
  { id: "atividades", rotulo: "Atividades", Icone: IconeAtividades, visao: "atividades" },
  { id: "notificacoes", rotulo: "Notificações", Icone: IconeNotificacoes, soDesktop: true },
  { id: "home", rotulo: "Home", Icone: IconeHome, visao: "trilha" },
  { id: "historico", rotulo: "Histórico", Icone: IconeHistorico },
  { id: "configuracoes", rotulo: "Configurações", Icone: IconeConfiguracoes },
];

const ITEM_ADMIN = { id: "admin", rotulo: "Painel Admin", Icone: IconeAdmin, destino: "/admin" };

function ItemMenu({ item, atual, onEmBreve }) {
  return (
    <button
      type="button"
      className={`home-menu-item${atual ? " atual" : ""}${item.soDesktop ? " so-desktop" : ""}`}
      aria-current={atual ? "page" : undefined}
      title={item.rotulo}
      onClick={() => onEmBreve(item)}
    >
      <item.Icone className="home-menu-icone" />
      <span>{item.rotulo}</span>
    </button>
  );
}

export default function Home() {
  const { nome, token, papel, sair: encerrar, competenciasEscolhidas, competenciaAtiva, escolherTrilha, atualizarNivelAtual } =
    useAuth();
  const menu = papel === "admin" || papel === "gestor" ? [...MENU, ITEM_ADMIN] : MENU;
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const transicao = useTransicao();
  // sair com a transição de volta: o logo encolhe de volta para o painel do login
  const sair = () =>
    transicao(() => {
      encerrar();
      navigate("/login", { replace: true });
    }, "sair");
  const tema = useTema();
  const { trilha: trilhaBase, nivelamento, sugestaoRetorno, sugestaoMudanca, demorando, erro, recarregar } = useTrilha();
  // As sub-trilhas com recomendação (competência 3) trocam o modelo de tarefas pelas tarefas
  // que o back-end escolheu e gravou para a pessoa (hooks/useRecomendacao.js).
  const rec = useRecomendacao(trilhaBase, token);
  const trilha = rec.trilha;
  // Convite para o nivelamento enquanto ele não estiver concluído (a pessoa
  // escolheu "Fazer depois" ou parou no meio). Some nesta aba se a API disse
  // que a competência ainda não tem as questões cadastradas.
  const convite =
    competenciaAtiva && nivelamento && nivelamento.status !== "concluida"
      && !nivelamentoIndisponivel(competenciaAtiva.competencia_id)
      ? nivelamento.status === "em_andamento"
        ? { texto: "Você começou o nivelamento e ainda não terminou.", acao: "Continuar o nivelamento" }
        : { texto: "Sem o nivelamento, o nível da trilha é uma estimativa.", acao: "Descobrir meu nível" }
      : null;
  const abrirNivelamento = () => {
    registrarEvento("nivelamento_pela_home", { status: nivelamento?.status });
    transicao(() => navigate("/nivelamento"), "sair");
  };
  const [aviso, setAviso] = useState(""); // texto do aviso no rodapé
  const [desfazer, setDesfazer] = useState(null); // ação opcional do aviso
  const [rolou, setRolou] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  // Progresso na tela: sub-trilhas antes de `subAtual` estão fechadas.
  const [subAtual, setSubAtual] = useState(0);
  const [feitas, setFeitas] = useState({}); // id da sub-trilha -> nº de tarefas concluídas
  const [recusas, setRecusas] = useState({}); // id da sub-trilha -> { índice da tarefa -> nº de recusas }
  // { indice, estado } (tarefa) | "trofeu" (sub-trilha) | "trofeu-trilha" | "lembretes"
  // | "nivel" (sugestão de mudar de nível)
  const [cartao, setCartao] = useState(null);
  const [tempoDia, setTempoDia] = useState(""); // respondido no ponto de partida
  const [visao, setVisao] = useState("trilha"); // "trilha" | "atividades"
  const [tarefa, setTarefa] = useState(null); // { indice, reduzida } da etapa aberta
  const [introVista, setIntroVista] = useState(false); // explicação da tarefa só na 1ª vez
  const fecharTarefa = useCallback(() => setTarefa(null), []);
  const timer = useRef();
  const fecharCartao = useCallback(() => setCartao(null), []);
  const tituloRef = useRef(null);

  // O back-end recalcula o modelo de nível a cada ação. Quando a resposta traz outro nível em uso
  // (a pessoa aceitou uma sugestão, ou um back-end anterior, que muda o nível sozinho) ou outra
  // sugestão, a lista de competências é atualizada e a trilha é refeita no nível novo; isso espera
  // não haver tarefa nem cartão aberto, para não fechar nada no meio.
  const { nivelServidor } = rec;
  const ocupada = Boolean(tarefa || cartao);
  useEffect(() => {
    if (ocupada || !trilhaBase || !nivelMudou(nivelServidor, competenciaAtiva)) return;
    const antes = competenciaAtiva.nivel_atual?.id;
    const depois = nivelServidor.nivel_atual?.id;
    atualizarNivelAtual(trilhaBase.id, nivelServidor);
    if (antes && depois && antes !== depois) {
      registrarEvento("nivel_ajustado", { de: antes, para: depois });
      avisar(`Seu nível nesta trilha agora é ${depois}. As próximas tarefas seguem esse nível.`);
    }
    // `avisar` é refeita a cada render e não muda o que este efeito decide
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ocupada, trilhaBase, nivelServidor, competenciaAtiva, atualizarNivelAtual]);

  // Volta depois de uma ausência: a pessoa escolhe recomeçar um nível abaixo ou seguir no atual.
  const [respondendoVolta, setRespondendoVolta] = useState(false);
  function responderVolta(aceitar) {
    registrarEvento("retorno_respondido", { aceitar, nivel: sugestaoRetorno?.nivel?.id });
    setRespondendoVolta(true);
    rec.responderRetorno(aceitar)
      .then(() => {
        if (!aceitar) avisar("Combinado: você segue no mesmo nível.");
      })
      .catch((e) => avisar(`Não foi possível salvar a sua resposta. ${e.message}`))
      .finally(() => setRespondendoVolta(false));
  }

  // O progresso é separado por conta, competência e nível de origem.
  const trilhaId = trilha?.id;
  useEffect(() => {
    setSubAtual(0);
    setFeitas({});
    setRecusas({});
    setTarefa(null);
    setCartao(null);
  }, [token, trilhaId, trilha?.nivelOrigem]);

  const { inicial } = rec;
  const temSubtrilhaModelo = Boolean(inicial && trilhaBase.subtrilhas.some((sub) => !inicial[sub.id]?.tarefas?.length));
  const engajamento = useEngajamento(token, trilhaBase, temSubtrilhaModelo);
  const { carregando: consultandoModelo, progresso: progressoModelo } = engajamento;
  const [inicialAplicado, setInicialAplicado] = useState(null);
  useEffect(() => {
    if (!inicial || consultandoModelo) return;
    const progresso = progressoSalvo(trilhaBase, inicial, progressoModelo);
    setFeitas(progresso?.feitas ?? {});
    setSubAtual(progresso?.subAtual ?? 0);
    setInicialAplicado(inicial);
  }, [trilhaBase, inicial, consultandoModelo, progressoModelo]);

  const carregandoProgresso = consultandoModelo || rec.carregando || Boolean(inicial && inicialAplicado !== inicial);
  useTempoTrilha(
    engajamento.habilitado && !carregandoProgresso && visao === "trilha",
    engajamento.registrar,
  );

  // Sugestão do modelo de nível (sugestao_mudanca): abre a janela com o motivo quando a trilha
  // está pronta e não há tarefa nem cartão aberto. Respondida, não reabre até a lista de
  // competências receber a resposta; fechada sem resposta, só volta na próxima visita à Home.
  const nivelEmUso = competenciaAtiva?.nivel_atual?.id ?? null;
  const chaveMudanca =
    sugestaoMudanca && trilhaBase ? `${trilhaBase.id}:${nivelEmUso}>${sugestaoMudanca.nivel.id}` : null;
  const [mudancaRespondida, setMudancaRespondida] = useState(null);
  const [mudancaAdiada, setMudancaAdiada] = useState(null);
  const [respondendoMudanca, setRespondendoMudanca] = useState(false);
  useEffect(() => {
    if (!chaveMudanca) setMudancaRespondida(null);
  }, [chaveMudanca]);
  useEffect(() => {
    if (!chaveMudanca || ocupada || carregandoProgresso) return;
    if (chaveMudanca === mudancaRespondida || chaveMudanca === mudancaAdiada) return;
    registrarEvento("mudanca_nivel_exibida", {
      de: nivelEmUso, para: sugestaoMudanca.nivel.id, direcao: sugestaoMudanca.direcao,
    });
    setCartao("nivel");
  }, [chaveMudanca, ocupada, carregandoProgresso, mudancaRespondida, mudancaAdiada, nivelEmUso, sugestaoMudanca]);
  // a sugestão sumiu da lista com a janela aberta (outra resposta a trouxe sem ela): fecha
  useEffect(() => {
    if (cartao === "nivel" && !chaveMudanca) setCartao(null);
  }, [cartao, chaveMudanca]);

  // Aceitar: a resposta traz o nível novo, e o efeito do nível (acima) refaz a trilha e avisa.
  function responderMudanca(aceitar) {
    const chave = chaveMudanca;
    const de = nivelEmUso;
    const para = sugestaoMudanca.nivel.id;
    registrarEvento("mudanca_nivel_respondida", { aceitar, de, para, direcao: sugestaoMudanca.direcao });
    setRespondendoMudanca(true);
    rec.responderMudanca(aceitar, para)
      .then(() => {
        if (!aceitar) avisar(`Combinado: você continua no nível ${de}.`);
      })
      .catch((e) => avisar(`Não foi possível salvar a sua resposta. ${e.message}`))
      .finally(() => {
        setMudancaRespondida(chave);
        setRespondendoMudanca(false);
        setCartao((c) => (c === "nivel" ? null : c));
      });
  }
  const adiarMudanca = useCallback(() => {
    registrarEvento("mudanca_nivel_adiada", { de: nivelEmUso, para: sugestaoMudanca?.nivel?.id });
    setMudancaAdiada(chaveMudanca);
    setCartao(null);
  }, [chaveMudanca, nivelEmUso, sugestaoMudanca]);
  const subtrilhas = trilha?.subtrilhas ?? [];
  const totalSubs = subtrilhas.length;
  const trilhaConcluida = Boolean(trilha) && subAtual >= totalSubs;
  // Trilha fechada fica marcada, para o troféu e o seletor mostrarem a próxima.
  useEffect(() => {
    if (trilhaConcluida && !carregandoProgresso) marcarFechada(trilha.id);
  }, [trilhaConcluida, carregandoProgresso, trilha?.id]);
  const outrasTrilhas = (competenciasEscolhidas ?? [])
    .filter((c) => c.competencia_id !== competenciaAtiva?.competencia_id)
    .map((c) => ({ id: c.competencia_id, nome: c.nome, fechada: lerFechadas().includes(c.competencia_id) }));
  // Altura do texto acima da faixa: guardada na troca, para as setas não saírem do lugar quando a
  // outra trilha tem menos avisos.
  const introRef = useRef(null);
  const [alturaIntro, setAlturaIntro] = useState(0);
  useEffect(() => {
    const zerar = () => setAlturaIntro(0);
    window.addEventListener("resize", zerar);
    return () => window.removeEventListener("resize", zerar);
  }, []);
  // `aoTopo`: pelas setas a página fica onde está
  function trocarTrilha(id, { aoTopo = true } = {}) {
    registrarEvento("trilha_trocada", { de: competenciaAtiva?.competencia_id, para: id });
    setAlturaIntro((h) => Math.max(h, introRef.current?.offsetHeight ?? 0));
    setCartao(null);
    setTarefa(null);
    setVisao("trilha");
    escolherTrilha(id);
    // a outra trilha pode ainda não ter nivelamento: a Home convida, como na primeira
    if (aoTopo) window.scrollTo({ top: 0 });
  }
  const rolarPara = (id) => trocarTrilha(id, { aoTopo: false });

  const subRetomada = subtrilhas[subAtual];
  const etapaRetomada = subRetomada?.etapas[feitas[subRetomada.id] ?? 0];
  const podeRetomar = engajamento.habilitado && Boolean(etapaRetomada)
    && (subAtual > 0 || Boolean(feitas[subRetomada?.id]));
  const [retomadaDispensada, setRetomadaDispensada] = useState(null);
  const chaveRetomada = podeRetomar
    ? JSON.stringify([token, trilhaId, trilha.nivelOrigem, subRetomada.id, etapaRetomada.id])
    : null;
  const mostrada = useRef(null);
  const dadosRetomada = podeRetomar ? {
    incentivo_id: "retomar_trilha",
    variante: "proxima_etapa",
    subtrilha_ref: String(subRetomada.id),
    etapa_ref: String(etapaRetomada.id),
  } : null;

  // Sub-trilha aberta: vem da URL e só vale se existir e já estiver liberada
  const idNaUrl = params.get("subtrilha");
  const indiceNaUrl = idNaUrl == null ? -1 : subtrilhas.findIndex((s) => String(s.id) === idNaUrl);
  const subAberta = indiceNaUrl >= 0 && indiceNaUrl <= subAtual ? indiceNaUrl : null;
  const sub = subAberta != null ? subtrilhas[subAberta] : null;

  const exibirRetomada = Boolean(chaveRetomada && chaveRetomada !== retomadaDispensada
    && !carregandoProgresso && visao === "trilha" && sub == null && !tarefa);
  useEffect(() => {
    if (!exibirRetomada || mostrada.current === chaveRetomada) return;
    mostrada.current = chaveRetomada;
    engajamento.registrar("incentivo_exibido", dadosRetomada);
  }, [exibirRetomada, chaveRetomada, dadosRetomada, engajamento.registrar]);

  // Valida a URL após consultar quais sub-trilhas estão liberadas.
  useEffect(() => {
    if (!carregandoProgresso && trilha && idNaUrl != null && subAberta == null) {
      setParams({}, { replace: true });
    }
  }, [carregandoProgresso, trilha, idNaUrl, subAberta, setParams]);

  // sub-trilha aberta agora, para uma resposta da API não reabrir um cartão em outra
  const subAbertaId = useRef(null);
  useEffect(() => {
    subAbertaId.current = sub?.id ?? null;
  });

  // Troca de nível (botões, menu ou "voltar" do navegador): topo da página e
  // foco no título. Ao sair da sub-trilha, fecha o que era dela.
  const nivelAnterior = useRef(subAberta);
  useEffect(() => {
    if (nivelAnterior.current === subAberta) return;
    nivelAnterior.current = subAberta;
    if (subAberta == null) {
      setTarefa(null);
      setCartao((c) => (c === "trofeu" || (c && typeof c === "object") ? null : c));
    }
    window.scrollTo({ top: 0 });
    tituloRef.current?.focus({ preventScroll: true });
  }, [subAberta]);
  // tarefas concluídas de uma sub-trilha: as fechadas contam todas; as bloqueadas, nenhuma
  const feitasDe = useCallback(
    (i) => contarFeitas(subtrilhas, subAtual, feitas, i),
    [subtrilhas, subAtual, feitas]
  );

  // o que o carrossel desenha: a trilha aberta (quando pronta) e as outras escolhidas
  const escolhidas = competenciasEscolhidas ?? [];
  const idAtiva = competenciaAtiva?.competencia_id ?? null;
  const indiceAtivo = escolhidas.findIndex((c) => c.competencia_id === idAtiva);
  const pronta = Boolean(trilha) && !carregandoProgresso;
  const aberta = pronta ? { trilha, subAtual, feitas } : null;
  const guardadas = useVistasTrilhas(competenciasEscolhidas, idAtiva, aberta);
  const vistas = aberta ? { ...guardadas, [idAtiva]: aberta } : guardadas;

  // menu do celular fecha com Esc
  useEffect(() => {
    if (!menuAberto) return;
    const aoTeclar = (e) => e.key === "Escape" && setMenuAberto(false);
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [menuAberto]);

  useEffect(() => {
    const aoRolar = () => setRolou(window.scrollY > 8);
    aoRolar();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      clearTimeout(timer.current);
    };
  }, []);

  // Com `aoDesfazer`, o aviso ganha o botão "Desfazer" e fica mais tempo na tela
  function avisar(texto, aoDesfazer = null) {
    setAviso(texto);
    setDesfazer(() => aoDesfazer);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setAviso("");
      setDesfazer(null);
    }, aoDesfazer ? 6000 : 2800);
  }

  // itens do menu: os que têm `visao` trocam a área principal; os outros
  // ainda não existem ("em breve"), exceto Notificações, que abre os lembretes
  const emBreve = (item) => {
    const rotulo = typeof item === "string" ? item : item?.rotulo;
    setMenuAberto(false);
    if (item?.destino) {
      navigate(item.destino);
      return;
    }
    if (item?.visao) {
      setTarefa(null);
      if (item.visao === "trilha") sairParaTrilha();
      setVisao(item.visao);
      registrarEvento("menu", { destino: item.visao });
      return;
    }
    if (rotulo === "Notificações") return abrirLembretes();
    if (rotulo) avisar(`${rotulo}: em breve.`);
  };

  function abrirLembretes() {
    setMenuAberto(false);
    registrarEvento("lembretes_abertos", { quantidade: lembretes.length });
    setCartao("lembretes");
  }

  // Entrar na sub-trilha i: nova entrada no histórico, para o "voltar" do
  // navegador trazer de volta à trilha. De uma sub-trilha para outra, troca no lugar.
  function entrar(i) {
    const id = String(subtrilhas[i].id);
    if (idNaUrl === id) return;
    // o aviso do nível da trilha não vale dentro da sub-trilha
    setAviso("");
    setDesfazer(null);
    const dentro = idNaUrl != null;
    setParams({ subtrilha: id }, { replace: dentro, state: dentro ? location.state : { daTrilha: true } });
  }

  // Voltar à trilha principal: desfaz a entrada no histórico quando foi esta
  // tela que a criou; se a página abriu já dentro da sub-trilha, só troca a URL.
  function sairParaTrilha() {
    if (idNaUrl == null) return;
    if (location.state?.daTrilha) navigate(-1);
    else setParams({}, { replace: true });
  }

  function abrirSubtrilha(i) {
    registrarEvento("subtrilha_aberta", { subtrilha: subtrilhas[i].id, indice: i });
    setTarefa(null);
    setCartao(null);
    setVisao("trilha");
    entrar(i);
  }

  function voltarATrilha() {
    registrarEvento("trilha_principal", { de: sub?.id });
    setCartao(null);
    sairParaTrilha();
  }

  // nó do nível da trilha: abre a sub-trilha, exceto as que ainda estão bloqueadas
  function aoClicarSubtrilha(i, estado) {
    if (estado === "bloqueada") {
      registrarEvento("subtrilha_bloqueada", { subtrilha: subtrilhas[i].id });
      avisar(`Feche a sub-trilha ${subAtual + 1} para abrir esta.`);
      return;
    }
    abrirSubtrilha(i);
  }

  function aoClicarEtapa(etapa, estado) {
    registrarEvento("etapa_aberta", { subtrilha: sub.id, etapa: etapa.id, estado });
    if (etapa.recomendacaoId && estado === "atual") {
      registrarVisualizacaoOferta(etapa);
      registrarEvento("recomendacao", { subtrilha: sub.id, tarefa: etapa.codigo, ...etapa.recomendacao });
    }
    setCartao({ indice: sub.etapas.indexOf(etapa), estado });
  }

  // "Começar etapa" no cartão abre a tela de tarefa no lugar da trilha
  function aoComecar({ reduzida }) {
    registrarInicioEtapa(sub, cartao.indice);
    setTarefa({ indice: cartao.indice, reduzida });
    setCartao(null);
  }

  function registrarVisualizacaoOferta(etapa) {
    if (etapa.recomendacaoId) {
      engajamento.registrar("oferta_visualizada", { recomendacao_id: etapa.recomendacaoId });
    }
  }

  function registrarInicioEtapa(subtrilha, indice) {
    const dados = referenciaEtapa(subtrilha, indice);
    const recomendacaoId = subtrilha.etapas[indice].recomendacaoId;
    if (recomendacaoId) dados.recomendacao_id = recomendacaoId;
    engajamento.registrar("etapa_iniciada", dados);
  }

  function referenciaEtapa(subtrilha, indice) {
    const etapa = subtrilha.etapas[indice];
    return {
      subtrilha_ref: String(subtrilha.id),
      etapa_ref: String(etapa.id),
      etapa_indice: indice,
    };
  }

  function escolherTempoDisponivel(faixa) {
    rec.escolherTempo(faixa).catch((e) => avisar(`As tarefas não foram ajustadas ao novo tempo. ${e.message}`));
    engajamento.registrar("tempo_disponivel_selecionado", {
      subtrilha_ref: String(sub.id),
      faixa,
    });
  }

  // Abre a próxima tarefa, a medalha ou o troféu da trilha.
  function abrirEtapaAtual() {
    setVisao("trilha");
    if (trilhaConcluida) {
      sairParaTrilha();
      setCartao("trofeu-trilha");
      return;
    }
    entrar(subAtual);
    const k = feitasDe(subAtual);
    if (k >= subtrilhas[subAtual].etapas.length) setCartao("trofeu");
    else {
      registrarVisualizacaoOferta(subtrilhas[subAtual].etapas[k]);
      registrarInicioEtapa(subtrilhas[subAtual], k);
      setTarefa({ indice: k, reduzida: false });
    }
  }

  function marcarFeitas(id, n) {
    setFeitas((f) => ({ ...f, [id]: n }));
  }

  // fim da tela de tarefa: a tarefa conta como concluída e a sub-trilha avança
  // Tarefa recomendada: a conclusão (com respostas e utilidade) é gravada no back-end. A tela
  // avança já; se a API recusar, volta. Se falhar por sessão ou rede, fica na fila de envio.
  function aoConcluir(dados) {
    const { tempo } = dados;
    const { indice } = tarefa;
    const { id } = sub;
    const total = sub.etapas.length;
    if (tempo) setTempoDia(tempo);
    rec.concluir(sub.etapas[indice], dados).then(() => {
      engajamento.salvar("etapa_concluida", referenciaEtapa(sub, indice));
    }).catch((e) => {
      if (e.guardada) {
        avisar("Suas respostas ficaram guardadas neste navegador e serão enviadas quando você abrir a trilha de novo.");
        return;
      }
      marcarFeitas(id, indice);
      avisar(`A conclusão não foi salva. ${e.message}`);
    });
    setTarefa(null);
    setVisao("trilha");
    marcarFeitas(sub.id, indice + 1);
    avisar(
      indice + 1 < total
        ? `Tarefa ${indice + 1} concluída. Próxima: ${sub.etapas[indice + 1].tipo}.`
        : "Todas as tarefas concluídas. Toque na medalha para fechar a sub-trilha."
    );
  }

  function contarRecusa(id, indice) {
    setRecusas((r) => {
      const daSub = r[id] || {};
      return { ...r, [id]: { ...daSub, [indice]: (daSub[indice] || 0) + 1 } };
    });
  }

  // "Não consegui fazer agora" na tela de tarefa: conta como recusa e volta
  // ao cartão da tarefa, que já abre oferecendo a versão menor
  function aoNaoPosso() {
    const { indice } = tarefa;
    registrarEvento("etapa_nao_feita", { subtrilha: sub.id, etapa: sub.etapas[indice].id });
    setTarefa(null);
    contarRecusa(sub.id, indice);
    engajamento.registrar("etapa_adiada", referenciaEtapa(sub, indice));
    setCartao({ indice, estado: "atual" });
  }

  function aoRecusar({ pular, motivo, texto }) {
    const { indice } = cartao;
    const { id } = sub;
    const etapa = sub.etapas[indice];
    if (pular) {
      rec.pular(etapa).then(() => {
        engajamento.salvar("etapa_pulada", referenciaEtapa(sub, indice));
      }).catch((e) => {
        marcarFeitas(id, indice);
        avisar(`Não foi possível pular a tarefa. ${e.message}`);
      });
      setCartao(null);
      marcarFeitas(sub.id, indice + 1);
      avisar("Tarefa pulada por agora. O motivo fica registrado.");
      return;
    }
    contarRecusa(sub.id, indice);
    engajamento.registrar("etapa_recusada", { ...referenciaEtapa(sub, indice), motivo });
    if (!etapa.recomendacaoId) return;
    // o back-end troca a tarefa da vaga ("tempo": faixa mais curta; "dificil": um nível abaixo).
    // O cartão fecha enquanto isso e reabre com a tarefa nova.
    setCartao(null);
    rec.recusar(etapa, motivo, texto)
      .then((nova) => {
        if (subAbertaId.current !== id) return;
        // sem outra tarefa no catálogo, a vaga fica vazia: não reabre um cartão sem tarefa
        if (nova?.tarefas && indice >= nova.tarefas.length) {
          avisar("Não há outra tarefa para trocar agora. Siga para a próxima da sub-trilha.");
          return;
        }
        setCartao({ indice, estado: "atual" });
      })
      .catch((e) => avisar(`Não foi possível trocar a tarefa. ${e.message}`));
  }

  // Reiniciar apaga o progresso da sub-trilha aberta, então o aviso oferece desfazer. Nas
  // recomendadas, o back-end abre uma nova rodada (outras tarefas, se houver) e o "Desfazer"
  // volta à anterior enquanto nenhuma tarefa nova tiver sido decidida.
  async function aoRefazer({ contexto }) {
    const daVez = sub;
    const { id } = daVez;
    const antes = { feitas: feitas[id], recusas: recusas[id] };
    setCartao(null);
    try {
      await rec.refazer(daVez);
    } catch (e) {
      avisar(`Não foi possível reiniciar a sub-trilha. ${e.message}`);
      return;
    }
    marcarFeitas(id, 0);
    setRecusas((r) => ({ ...r, [id]: {} }));
    const reinicioId = engajamento.salvar("subtrilha_reiniciada", { subtrilha_ref: String(id) });
    registrarEvento("missao_refeita", { subtrilha: id, contexto });
    avisar(
      contexto === "outro"
        ? "Sub-trilha reiniciada. Desta vez, escolha outra situação do seu dia para praticar."
        : "Sub-trilha reiniciada no mesmo contexto.",
      async () => {
        try {
          await rec.desfazer(daVez);
        } catch (e) {
          avisar(`Não foi possível desfazer. ${e.message}`);
          return;
        }
        marcarFeitas(id, antes.feitas || 0);
        setRecusas((r) => ({ ...r, [id]: antes.recusas || {} }));
        if (reinicioId) {
          engajamento.salvar("reinicio_desfeito", { subtrilha_ref: String(id), reinicio_id: reinicioId });
        }
        registrarEvento("missao_refeita_desfeita", { subtrilha: id, contexto });
        avisar("Progresso da sub-trilha restaurado.");
      }
    );
  }

  // medalha da sub-trilha confirmou o nível-alvo: fecha a sub-trilha, libera a
  // próxima e volta ao nível da trilha
  function aoFecharSubtrilha() {
    const i = subAberta;
    registrarEvento("subtrilha_fechada", { subtrilha: sub.id, indice: i });
    setSubAtual(i + 1);
    engajamento.salvar("subtrilha_concluida", { subtrilha_ref: String(sub.id) });
    setCartao(null);
    sairParaTrilha();
    avisar(
      i + 1 < totalSubs
        ? `Sub-trilha ${sub.nome} fechada. Próxima: ${subtrilhas[i + 1].nome}.`
        : "Todas as sub-trilhas fechadas. Toque no troféu para fechar a trilha."
    );
  }

  const porSemana = TEMPOS_DIA.find((t) => t.id === tempoDia)?.lembretesPorSemana;

  // Lembretes com frases genéricas (reunião de 14/10): a pessoa lê e
  // contextualiza sozinha. Na demonstração eles saem do estado da trilha.
  const lembretes = useMemo(() => {
    if (!trilha) return [];
    if (trilhaConcluida) {
      return [{ id: "trofeu-trilha", texto: "Você fechou todas as sub-trilhas. Falta só o fechamento da trilha.", acao: "Abrir o troféu" }];
    }
    const atual = subtrilhas[subAtual];
    const k = feitasDe(subAtual);
    if (k >= atual.etapas.length) {
      return [{ id: "trofeu", texto: `Falta só a medalha da sub-trilha ${atual.nome}. Leva poucos minutos.`, acao: "Abrir a medalha" }];
    }
    const etapa = atual.etapas[k];
    const lista = [
      {
        id: "proxima",
        texto: `Lembra de fazer a tarefa ${k + 1} de ${atual.nome}, ${etapa.tipo}. Leva cerca de ${etapa.duracao} minutos.`,
        acao: "Abrir tarefa",
        indice: k,
      },
    ];
    // as tarefas recomendadas não têm versão menor: a recusa troca a tarefa
    if (recusas[atual.id]?.[k] && etapa.reduzida) {
      lista.push({
        id: "reduzida",
        texto: `Sem tempo hoje? A versão menor desta tarefa leva ${etapa.reduzida.duracao} minutos.`,
        acao: "Ver versão menor",
        indice: k,
      });
    } else if (k > 0 || subAtual > 0) {
      lista.push({ id: "ritmo", texto: "Está indo bem. Uma tarefa por dia já é um bom ritmo." });
    }
    return lista;
  }, [trilha, trilhaConcluida, subtrilhas, subAtual, feitasDe, recusas]);

  function aoAbrirLembrete(l) {
    registrarEvento("lembrete_usado", { lembrete: l.id });
    setTarefa(null);
    setVisao("trilha");
    if (l.id === "trofeu-trilha") {
      sairParaTrilha();
      return setCartao("trofeu-trilha");
    }
    entrar(subAtual);
    if (l.id === "trofeu") return setCartao("trofeu");
    setCartao({ indice: l.indice, estado: "atual" });
  }

  // ---------- conteúdo de cada nível ----------
  const carregamento = (
    <section className="home-intro home-carga" aria-busy={!erro}>
      <div className="home-intro-texto">
        <h1>Sua trilha</h1>
        {erro ? (
          <div className="home-carga-erro" role="alert">
            <p>Não foi possível carregar a sua trilha. {erro}</p>
            <button type="button" className="botao-primario" onClick={recarregar}>
              Tentar de novo
            </button>
          </div>
        ) : (
          <p role="status">
            {demorando
              ? "Conectando ao servidor. Se ele estava parado, pode levar até 1 minuto…"
              : "Carregando a sua trilha…"}
          </p>
        )}
      </div>
    </section>
  );

  function nivelTrilha() {
    // sem `vista`, a trilha para a qual se rolou ainda está chegando
    const vista = vistas[idAtiva];
    const subs = vista?.trilha.subtrilhas ?? [];
    const total = subs.length;
    const fechadas = Math.min(vista?.subAtual ?? 0, total);
    const concluida = Boolean(vista) && vista.subAtual >= total;
    const atual = subs[Math.min(fechadas, total - 1)];
    const parcial = !vista || concluida
      ? 0
      : contarFeitas(subs, vista.subAtual, vista.feitas, vista.subAtual) / atual.etapas.length;
    const progresso = total ? (fechadas + parcial) / total : 0;
    return (
      <>
        <section
          className="home-intro"
          ref={introRef}
          style={alturaIntro ? { minHeight: alturaIntro, alignContent: "start" } : undefined}
        >
          <div className="home-intro-texto">
            <h1 ref={tituloRef} tabIndex={-1}>
              {competenciaAtiva.nome}
            </h1>
            {vista && (
              <>
                <p>
                  {total} sub-trilhas, uma para cada habilidade da competência. Cada sub-trilha tem tarefas
                  curtas e termina numa medalha; o troféu fecha a trilha.
                </p>
                <p>
                  {textoNiveis(vista.trilha)}.
                  <span className="so-desktop"> Toque na sub-trilha atual para ver as tarefas dela.</span>
                </p>
              </>
            )}
            {erro && !pronta && (
              <div className="home-carga-erro" role="alert">
                <p>Não foi possível carregar esta trilha. {erro}</p>
                <button type="button" className="home-nivelamento-acao" onClick={recarregar}>
                  Tentar de novo
                </button>
              </div>
            )}
            {convite && (
              <p className="home-nivelamento">
                <span>{convite.texto}</span>
                <button type="button" className="home-nivelamento-acao" onClick={abrirNivelamento}>
                  {convite.acao}
                </button>
              </p>
            )}
            {sugestaoRetorno && vista && (
              <p className="home-nivelamento">
                <span>
                  Que bom ver você de volta! Quer recomeçar com tarefas um pouco mais leves (nível{" "}
                  {sugestaoRetorno.nivel.id})?
                </span>
                <button type="button" className="home-nivelamento-acao" disabled={respondendoVolta || !pronta}
                  onClick={() => responderVolta(true)}>
                  Sim, tarefas mais leves
                </button>
                <button type="button" className="home-nivelamento-acao" disabled={respondendoVolta || !pronta}
                  onClick={() => responderVolta(false)}>
                  Seguir no nível {vista.trilha.nivelOrigem}
                </button>
              </p>
            )}
            {exibirRetomada && (
              <p className="home-nivelamento">
                <span>Próxima tarefa: {etapaRetomada.tipo}{Number(etapaRetomada.duracao) > 0
                  ? ` (cerca de ${etapaRetomada.duracao} min)`
                  : ""}.</span>
                <button type="button" className="home-nivelamento-acao" onClick={() => {
                  engajamento.registrar("incentivo_aceito", dadosRetomada);
                  abrirEtapaAtual();
                }}>
                  Continuar de onde parei
                </button>
                <button type="button" className="home-nivelamento-acao" onClick={() => {
                  engajamento.registrar("incentivo_dispensado", dadosRetomada);
                  setRetomadaDispensada(chaveRetomada);
                }}>
                  Dispensar
                </button>
              </p>
            )}
            {vista?.trilha.provisoria && (
              <p className="home-nota">
                Esta competência ainda não tem habilidades cadastradas, então as sub-trilhas são provisórias.
              </p>
            )}
          </div>
        </section>

        <div className="home-progresso" aria-label="Seu progresso na trilha">
          <span className="progresso-trilho-home" aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.max(progresso, 0.02)})` }} />
          </span>
          <span className="progresso-texto">
            {vista ? (
              <>
                <b>
                  {fechadas} de {total}
                </b>{" "}
                sub-trilhas fechadas.{" "}
                {concluida ? "Falta o fechamento da trilha no troféu." : `Agora: ${atual.nome}.`}
              </>
            ) : (
              "Carregando a trilha…"
            )}
          </span>
        </div>

        <CarrosselTrilhas
          competencias={escolhidas}
          indice={indiceAtivo}
          vistas={vistas}
          pronta={pronta}
          aoTrocar={rolarPara}
          aoClicarSubtrilha={aoClicarSubtrilha}
          aoClicarTrofeu={() => setCartao("trofeu-trilha")}
        />
      </>
    );
  }

  const botaoVoltar = (classe) => (
    <button type="button" className={classe} onClick={voltarATrilha}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      Voltar à trilha principal
    </button>
  );

  // Nível da sub-trilha: painel de vidro com o "voltar", a posição na trilha e
  // o progresso; abaixo, as tarefas num quadro próprio (discos verdes e medalha).
  function nivelSubtrilha() {
    const total = sub.etapas.length;
    const etapaAtual = feitasDe(subAberta);
    const fechada = subAberta < subAtual;
    const tarefasFeitas = etapaAtual >= total;
    return (
      <div className="home-subtrilha">
        <section className="home-intro subtrilha-painel" aria-labelledby="subtrilha-titulo">
          <div className="subtrilha-painel-texto">
            <nav className="home-migalhas" aria-label="Onde você está">
              {botaoVoltar("migalhas-voltar")}
            </nav>
            <p className="subtrilha-sobre">
              <span className="subtrilha-chip">
                Sub-trilha {subAberta + 1} de {totalSubs}
              </span>
              <span className="subtrilha-de">
                Trilha <strong>{trilha.competencia.nome}</strong>
              </span>
            </p>
            <h1 id="subtrilha-titulo" ref={tituloRef} tabIndex={-1}>
              {sub.nome}
            </h1>
            <p>Habilidade: {sub.habilidade.charAt(0).toLowerCase() + sub.habilidade.slice(1)}.</p>
            <p>
              {textoNiveis(sub)}. São {total} tarefas curtas, e a medalha fecha a sub-trilha.
              <span className="so-desktop"> Toque no nó ativo para ver a próxima tarefa.</span>
            </p>
            {sub.recomendada && <TempoAgora tempo={rec.tempo} aoEscolher={escolherTempoDisponivel} />}
            <div className="home-progresso subtrilha-progresso" aria-label="Seu progresso na sub-trilha">
              <span className="progresso-trilho-home" aria-hidden="true">
                <span style={{ transform: `scaleX(${Math.max(etapaAtual / total, 0.02)})` }} />
              </span>
              <span className="progresso-texto">
                <b>
                  {etapaAtual} de {total}
                </b>{" "}
                tarefas concluídas.{" "}
                {fechada
                  ? "Sub-trilha fechada."
                  : tarefasFeitas
                    ? "Falta a medalha."
                    : `Agora: ${sub.etapas[etapaAtual].tipo}.`}
              </span>
            </div>
          </div>
          <div className={`subtrilha-emblema${fechada ? " fechada" : ""}`} aria-hidden="true">
            <Medalha />
          </div>
        </section>

        <section className="home-trilha home-trilha-sub" aria-label={`Tarefas da sub-trilha ${sub.nome}`}>
          <Trilha
            key={`nivel-sub-${sub.id}`}
            variante="subtrilha"
            etapas={sub.etapas}
            etapaAtual={etapaAtual}
            onEtapa={aoClicarEtapa}
            onTrofeu={() => setCartao("trofeu")}
          />
        </section>

        {/* no celular as tarefas descem bastante: um segundo "voltar" no fim */}
        <div className="subtrilha-fim so-mobile">{botaoVoltar("subtrilha-voltar-fim")}</div>
      </div>
    );
  }

  let principal;
  if (tarefa && sub) {
    principal = (
      <TarefaFluxo
        key={`${sub.id}-${tarefa.indice}-${tarefa.reduzida}`}
        missao={sub}
        indice={tarefa.indice}
        reduzida={tarefa.reduzida}
        mostrarIntro={!introVista}
        aoIntroVista={() => setIntroVista(true)}
        aoIniciarPratica={rec.iniciar}
        aoConcluir={aoConcluir}
        aoNaoPosso={aoNaoPosso}
        aoSair={fecharTarefa}
      />
    );
  } else if (visao === "trilha" && idNaUrl == null && indiceAtivo >= 0 && Object.keys(vistas).length > 0) {
    // o carrossel fica na tela enquanto a trilha para a qual se rolou carrega
    principal = nivelTrilha();
  } else if (!trilha) {
    principal = carregamento;
  } else if (carregandoProgresso) {
    principal = <CarregandoTrilha />;
  } else if (visao === "atividades") {
    principal = (
      <PainelAtividades
        trilha={trilha}
        subAtual={subAtual}
        feitasDe={feitasDe}
        aoRetomar={abrirEtapaAtual}
        aoAbrirSubtrilha={abrirSubtrilha}
        aoVerTrilha={() => {
          setVisao("trilha");
          sairParaTrilha();
        }}
      />
    );
  } else {
    principal = sub ? nivelSubtrilha() : nivelTrilha();
  }

  return (
    <div className="home">
      <a className="pular-conteudo" href="#conteudo">Pular para o conteúdo</a>
      <FundoHome tema={tema} />
      <div className={`home-cabecalho${rolou ? " rolou" : ""}`}>
        <header className="home-topo">
          <div className="home-usuario">
            <button
              type="button"
              className={`home-hamburguer so-mobile${menuAberto ? " aberto" : ""}`}
              aria-label={menuAberto ? "Fechar menu" : "Abrir menu"}
              aria-expanded={menuAberto}
              aria-controls="menu-celular"
              onClick={() => setMenuAberto((v) => !v)}
            >
              <span />
              <span />
              <span />
            </button>
            <IconeUsuario className="home-avatar" />
            <div className="home-usuario-texto">
              <span className="home-nome">{nome}</span>
              <button type="button" className="home-sair" onClick={sair}>
                Sair
              </button>
            </div>
          </div>

          <div className="home-logo">
            <LogoCerebro titulo="Capacitação 4.0" atrasoInicial={700} />
          </div>

          {/* SCRUM-110: no computador o menu fica na mesma barra do logo */}
          <nav className="home-menu" aria-label="Principal">
            {menu.map((item) => (
              <ItemMenu key={item.id} item={item} atual={item.visao === visao} onEmBreve={emBreve} />
            ))}
          </nav>

          <div className="home-direita">
            <form
            className="home-busca so-desktop-flex"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              emBreve("Busca");
            }}
          >
            <IconeBusca className="home-busca-icone" />
            <input type="search" placeholder="Buscar" aria-label="Buscar" />
          </form>
            {/* no celular, o sino fica à direita e a busca vai para o menu */}
            <button
              type="button"
              className="home-sino so-mobile"
              aria-label="Notificações"
              onClick={abrirLembretes}
            >
              <IconeNotificacoes className="home-sino-icone" />
              {lembretes.length > 0 && <span className="home-sino-contador">{lembretes.length}</span>}
            </button>
          </div>
        </header>

        {/* Celular: menu hambúrguer que desce do topo */}
        <div
          id="menu-celular"
          className={`home-gaveta${menuAberto ? " aberta" : ""}`}
          inert={menuAberto ? undefined : ""}
        >
          <div className="gaveta-usuario">
            <IconeUsuario className="gaveta-avatar" />
            <strong className="gaveta-nome">{nome}</strong>
          </div>
          <form
          className="home-busca gaveta-busca"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            emBreve("Busca");
          }}
          >
          <IconeBusca className="home-busca-icone" />
          <input type="search" placeholder="Buscar" aria-label="Buscar" />
          </form>
          <nav className="gaveta-itens" aria-label="Principal (celular)">
            {menu.map((item) => (
              <ItemMenu key={item.id} item={{ ...item, soDesktop: false }} atual={item.visao === visao} onEmBreve={emBreve} />
            ))}
          </nav>
          <button type="button" className="gaveta-sair" onClick={sair}>
            Sair da conta
          </button>
        </div>
      </div>
      <div
        className={`home-veu${menuAberto ? " visivel" : ""}`}
        onClick={() => setMenuAberto(false)}
        aria-hidden="true"
      />

      <main className="home-conteudo" id="conteudo" tabIndex={-1}>
        {engajamento.erro && <p role="status" className="home-nota">{engajamento.erro}</p>}
        {rec.erro && rec.erro.status !== 404 && (
          <p role="status" className="home-nota">
            Não foi possível carregar as tarefas recomendadas para você. A trilha mostra as tarefas-modelo.
          </p>
        )}
        {principal}

        <footer className="home-rodape">© 2026 Capacitação 4.0</footer>
      </main>

      {cartao === "trofeu" && sub && (
        <TrofeuCartao
          missao={sub}
          concluida={feitasDe(subAberta) >= sub.etapas.length}
          fechada={subAberta < subAtual}
          aoRefazer={aoRefazer}
          aoConcluir={aoFecharSubtrilha}
          aoFechar={fecharCartao}
        />
      )}
      {cartao === "trofeu-trilha" && trilha && (
        <TrilhaTrofeuCartao
          trilha={trilha}
          fechadas={Math.min(subAtual, totalSubs)}
          outras={outrasTrilhas}
          aoTrocar={trocarTrilha}
          aoEscolherMais={() => transicao(() => navigate("/competencias"), "sair")}
          aoFechar={fecharCartao}
        />
      )}
      {cartao === "lembretes" && (
        <LembretesCartao
          lembretes={lembretes}
          porSemana={porSemana}
          aoAbrir={aoAbrirLembrete}
          aoFechar={fecharCartao}
        />
      )}
      {cartao && typeof cartao === "object" && sub?.etapas[cartao.indice] && (
        <EtapaCartao
          key={`${sub.id}-${cartao.indice}-${cartao.estado}`}
          missao={sub}
          indice={cartao.indice}
          estado={cartao.estado}
          recusas={recusas[sub.id]?.[cartao.indice] || 0}
          aoComecar={aoComecar}
          aoRecusar={aoRecusar}
          aoFechar={fecharCartao}
        />
      )}
      {cartao === "nivel" && sugestaoMudanca && trilha && (
        <NivelCartao
          trilha={trilha}
          atual={nivelEmUso}
          sugestao={sugestaoMudanca}
          respondendo={respondendoMudanca}
          aoResponder={responderMudanca}
          aoFechar={adiarMudanca}
        />
      )}

      <div className={`home-aviso${aviso ? " visivel" : ""}`} role="status" aria-live="polite">
        <span>{aviso}</span>
        {desfazer && (
          <button type="button" className="home-aviso-acao" onClick={desfazer}>
            Desfazer
          </button>
        )}
      </div>
    </div>
  );
}
