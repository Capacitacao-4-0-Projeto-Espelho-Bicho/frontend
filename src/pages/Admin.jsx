import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCatalogo } from "../hooks/useCatalogo";
import { listarAtividades } from "../services/atividades";
import { FundoHome, useTema } from "../components/FundoHome";
import { FormularioAtividade } from "../components/FormularioAtividade";
import { TabelaAtividades } from "../components/TabelaAtividades";
import { FormularioNivelamento } from "../components/FormularioNivelamento";
import "../styles/home.css";
import "../styles/fundos.css";
import "../styles/moderno.css";
import "../styles/admin.css";

// Painel admin (mockup "Painel de Controle e Gestão"), em duas abas:
// - Nivelamento: cadastra perguntas de nivelamento (POST /api/tarefas). Sem elas o
//   nivelamento da competência fica "ainda não está pronto" (relatório de testes de 07/12).
// - Atividades: o cadastro antigo (POST /api/atividades). As trilhas usam as tarefas do
//   recomendador, que não têm rota de cadastro, então o que entra aqui não aparece nelas.
// Só gestor e admin chegam aqui: App.jsx protege a rota com o papel de GET /api/usuarios/me.
// Se a conta não puder ser lida (back-end sem a rota), a página abre e o 403 da API protege.

function iniciais(nome) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (primeira + ultima).toUpperCase();
}

const ROTULO_PAPEL = { admin: "Administrador do Sistema", gestor: "Gestor", usuario: "Usuário" };

export default function Admin() {
  const { nomeCompleto, papel, sair } = useAuth();
  const tema = useTema();
  const catalogo = useCatalogo();

  const [atividades, setAtividades] = useState([]);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [demorandoLista, setDemorandoLista] = useState(false);
  const [erroLista, setErroLista] = useState("");
  const [tentativaLista, setTentativaLista] = useState(0);
  const [aviso, setAviso] = useState("");
  const timer = useRef();
  const [aba, setAba] = useState("nivelamento");
  const [questoes, setQuestoes] = useState([]); // cadastradas nesta visita (não há GET)

  useEffect(() => {
    let ativo = true;
    setCarregandoLista(true);
    setErroLista("");
    listarAtividades({}, { aoDemorar: () => ativo && setDemorandoLista(true) })
      .then((lista) => ativo && setAtividades(lista))
      .catch((e) => ativo && setErroLista(e.message))
      .finally(() => {
        if (!ativo) return;
        setCarregandoLista(false);
        setDemorandoLista(false);
      });
    return () => {
      ativo = false;
    };
  }, [tentativaLista]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // o 201 devolve a atividade completa: entra no topo da lista sem nova consulta
  const aoCadastrar = useCallback((nova) => {
    setAtividades((lista) => [nova, ...lista.filter((a) => a.id !== nova.id)]);
    setAviso("Tarefa cadastrada e publicada.");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAviso(""), 4000);
  }, []);

  const aoCadastrarQuestao = useCallback((nova) => {
    setQuestoes((lista) => [nova, ...lista]);
    setAviso("Pergunta de nivelamento cadastrada.");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAviso(""), 4000);
  }, []);

  const conectando = (catalogo.carregando && catalogo.demorando) || (carregandoLista && demorandoLista);

  return (
    <div className="home admin">
      <a className="pular-conteudo" href="#conteudo">
        Pular para o conteúdo
      </a>
      <FundoHome tema={tema} />

      <main className="admin-pagina" id="conteudo" tabIndex={-1}>
        <header className="admin-cartao admin-topo">
          <div className="admin-usuario">
            <span className="admin-avatar" aria-hidden="true">
              {iniciais(nomeCompleto)}
            </span>
            <div>
              <p className="admin-nome">{nomeCompleto}</p>
              <p className="admin-papel">{ROTULO_PAPEL[papel] ?? "Painel de gestão"}</p>
            </div>
          </div>
          <div className="admin-topo-acoes">
            <Link to="/" className="admin-link">
              Voltar à Home
            </Link>
            <button type="button" className="admin-link" onClick={sair}>
              Sair
            </button>
            <span className="admin-selo">Capacitação 4.0 · Painel Admin</span>
          </div>
        </header>

        <section className="admin-titulo">
          <h1>Painel de controle e gestão</h1>
          <p>Cadastro das perguntas de nivelamento e das atividades práticas das competências socioemocionais.</p>
        </section>

        {conectando && (
          <p className="aviso aviso-espera" role="status">
            Conectando ao servidor. Se ele estava parado, pode levar até 1 minuto…
          </p>
        )}
        {catalogo.erro && (
          <div className="aviso aviso-erro admin-aviso-linha" role="alert">
            <span>Não foi possível carregar competências e sub-trilhas. {catalogo.erro}</span>
            <button type="button" className="admin-link" onClick={catalogo.recarregar}>
              Tentar de novo
            </button>
          </div>
        )}

        <div className="admin-abas" role="tablist" aria-label="Cadastros">
          {[
            ["nivelamento", "Perguntas de nivelamento"],
            ["atividades", "Atividades práticas"],
          ].map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`aba-${id}`}
              aria-selected={aba === id}
              aria-controls={`painel-${id}`}
              className={`admin-aba${aba === id ? " atual" : ""}`}
              onClick={() => setAba(id)}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {aba === "nivelamento" ? (
          <div className="admin-grade" role="tabpanel" id="painel-nivelamento" aria-labelledby="aba-nivelamento">
            <FormularioNivelamento catalogo={catalogo} aoCadastrar={aoCadastrarQuestao} />
            <section className="admin-cartao" aria-labelledby="admin-q-lista">
              <h2 id="admin-q-lista" className="admin-cartao-titulo">
                Cadastradas agora
              </h2>
              {questoes.length === 0 ? (
                <div className="admin-vazio">
                  <p>Nenhuma pergunta cadastrada nesta visita.</p>
                  <p>O servidor ainda não lista as perguntas já existentes; as que você cadastrar aparecem aqui.</p>
                </div>
              ) : (
                <ul className="admin-questoes">
                  {questoes.map((q) => (
                    <li key={q.id}>
                      <span className="admin-questao-sub">
                        {catalogo.nomes.habilidade.get(q.habilidade_id) ?? `Habilidade ${q.habilidade_id}`}
                      </span>
                      <strong>{q.enunciado}</strong>
                      <span className="admin-questao-alts">
                        {q.alternativas.length} alternativas, até {Math.max(...q.alternativas.map((a) => a.pontuacao))} pts
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <div role="tabpanel" id="painel-atividades" aria-labelledby="aba-atividades">
            <p className="aviso aviso-espera admin-nota">
              As trilhas usam as tarefas do recomendador, que ainda não têm cadastro pelo painel. As atividades
              cadastradas aqui ficam no banco, mas não aparecem nas trilhas.
            </p>
            <div className="admin-grade">
              <FormularioAtividade catalogo={catalogo} aoCadastrar={aoCadastrar} />
              <TabelaAtividades
                atividades={atividades}
                nomes={catalogo.nomes}
                carregando={carregandoLista || catalogo.carregando}
                erro={erroLista}
                aoTentarDeNovo={() => setTentativaLista((t) => t + 1)}
              />
            </div>
          </div>
        )}

        <footer className="home-rodape">© 2026 Capacitação 4.0</footer>
      </main>

      <div className={`home-aviso${aviso ? " visivel" : ""}`} role="status" aria-live="polite">
        <span>{aviso}</span>
      </div>
    </div>
  );
}
