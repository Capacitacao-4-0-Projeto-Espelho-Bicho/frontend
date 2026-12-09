import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from "react";
import { getToken, lerPayload, setToken, SESSAO_EXPIRADA } from "../services/api";
import * as authService from "../services/auth";
import * as nivelamento from "../services/nivelamento";
import { gravarAtiva, lerAtiva } from "../services/trilhaAtiva";

const AuthContext = createContext(null);
const EMAIL_KEY = "usuario_email";
const NOME_KEY = (email) => `usuario_nome:${email}`;

// O nome vem de GET /api/usuarios/me. Ele também fica guardado por e-mail (o cadastro
// já guardava): assim a Home mostra o nome certo antes da resposta e com um back-end
// que ainda não tem a rota.
function lerNome(email) {
  try {
    return email ? localStorage.getItem(NOME_KEY(email)) : null;
  } catch {
    return null;
  }
}

export function lembrarNome(email, nome) {
  try {
    if (email && nome) localStorage.setItem(NOME_KEY(email), nome);
  } catch {
    // sem armazenamento: a Home usa o começo do e-mail
  }
}

function lerEmail() {
  try {
    return localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

function gravarEmail(email) {
  try {
    if (email) localStorage.setItem(EMAIL_KEY, email);
    else localStorage.removeItem(EMAIL_KEY);
  } catch {
    // sem armazenamento disponível: o nome cai no padrão
  }
}

// Sem o nome de GET /api/usuarios/me nem um guardado, usa o JWT (se trouxer nome ou e-mail)
// ou o e-mail digitado no login.
function nomeParaExibir(token, email, nomeDaConta) {
  const salvo = nomeDaConta || lerNome(email);
  if (salvo) return salvo.split(" ")[0];
  const p = lerPayload(token || "");
  const sub = typeof p.sub === "string" ? p.sub : "";
  const candidato = p.nome || p.name || p.email || (sub.includes("@") ? sub : "") || email || "";
  const base = candidato.split("@")[0] || "Usuário";
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => getToken());
  const [email, setEmail] = useState(() => lerEmail());
  // true quando uma chamada autenticada perdeu a sessão; a tela de login avisa
  const [sessaoExpirada, setSessaoExpirada] = useState(false);
  // Competências que a pessoa escolheu desenvolver (GET /api/usuarios/me/competencias).
  // Guardadas junto do token que as buscou: assim uma resposta atrasada de
  // outra sessão nunca vale para quem entrou depois.
  const [escolhas, setEscolhas] = useState({ token: null, lista: null });
  // null = ainda não sabemos; [] = ainda não escolheu (vai para /competencias)
  const competenciasEscolhidas = escolhas.token === token ? escolhas.lista : null;
  // Trilha aberta na Home e no nivelamento: a guardada, se ainda for uma das escolhidas,
  // senão a prioridade 1. `escolherTrilha` troca (botão do troféu ou seletor de trilhas).
  const [ativaId, setAtivaId] = useState(() => lerAtiva());
  useEffect(() => setAtivaId(lerAtiva()), [token]);
  const competenciaAtiva =
    competenciasEscolhidas?.find((c) => c.competencia_id === ativaId) ?? competenciasEscolhidas?.[0] ?? null;
  const escolherTrilha = useCallback((id) => {
    gravarAtiva(id);
    setAtivaId(Number(id));
  }, []);

  // Conta logada (GET /api/usuarios/me): nome, papel e perfil de prática. Também presa ao token.
  // estado: "carregando" | "ok" | "erro" (rede, ou back-end sem a rota: o front segue como antes)
  const [conta, setConta] = useState({ token: null, usuario: null, estado: "carregando" });
  useEffect(() => {
    if (!token) return undefined;
    let ativo = true;
    const vale = () => ativo && getToken() === token;
    authService.meuUsuario().then(
      (usuario) => {
        if (!vale()) return;
        setConta({ token, usuario, estado: "ok" });
        lembrarNome(lerEmail(), usuario?.nome);
      },
      () => vale() && setConta({ token, usuario: null, estado: "erro" })
    );
    return () => {
      ativo = false;
    };
  }, [token]);
  const usuario = conta.token === token ? conta.usuario : null;
  const usuarioEstado = !token ? "sem-sessao" : conta.token === token ? conta.estado : "carregando";

  // Não lança erro: sem resposta, devolve null e a pessoa segue para a Home.
  // Chamadas ao mesmo tempo (RotaProtegida e a trilha da Home) dividem uma
  // única requisição; as `opcoes` (ex.: aoDemorar) valem as da primeira.
  const pendente = useRef(null);
  const carregarCompetenciasEscolhidas = useCallback((opcoes) => {
    if (pendente.current) return pendente.current;
    const tokenDaChamada = getToken();
    const chamada = nivelamento
      .listarEscolhidas(opcoes)
      .then(
        (lista) => {
          setEscolhas({ token: tokenDaChamada, lista });
          return lista;
        },
        () => null
      )
      .finally(() => {
        if (pendente.current === chamada) pendente.current = null;
      });
    pendente.current = chamada;
    return chamada;
  }, []);

  const salvarCompetenciasEscolhidas = useCallback(async (ids, opcoes) => {
    const tokenDaChamada = getToken();
    const lista = await nivelamento.salvarEscolhidas(ids, opcoes);
    setEscolhas({ token: tokenDaChamada, lista });
    return lista;
  }, []);

  // A tela de nivelamento abre ou conclui uma avaliação: a situação muda na
  // lista guardada sem outra chamada ao GET, e a Home já monta a trilha a
  // partir do nível novo. O nivelamento concluído define o nível em uso no
  // back-end e apaga a sugestão de mudança que houvesse; a próxima resposta
  // das recomendações corrige se houver diferença.
  const atualizarNivelamento = useCallback((competenciaId, situacao) => {
    setEscolhas((atual) =>
      atual.lista
        ? {
            ...atual,
            lista: atual.lista.map((c) => {
              if (c.competencia_id !== competenciaId) return c;
              const nivel = situacao?.status === "concluida" ? situacao.nivel : null;
              return {
                ...c,
                nivelamento: situacao,
                ...(nivel && c.nivel_atual
                  ? { nivel_atual: { ...c.nivel_atual, id: nivel.id, nome: nivel.nome }, sugestao_mudanca: null }
                  : {}),
              };
            }),
          }
        : atual
    );
  }, []);

  // Nível em uso e sugestões (de volta e de mudança) que vieram numa resposta das
  // recomendações. Só os campos enviados mudam; sem mudança, nada é refeito.
  const atualizarNivelAtual = useCallback((competenciaId, { nivel_atual, sugestao_retorno, sugestao_mudanca }) => {
    setEscolhas((atual) => {
      const c = atual.lista?.find((item) => item.competencia_id === competenciaId);
      if (!c) return atual;
      const nivel = nivel_atual ? { ...c.nivel_atual, ...nivel_atual } : c.nivel_atual;
      const retorno = sugestao_retorno === undefined ? c.sugestao_retorno : sugestao_retorno;
      const mudanca = sugestao_mudanca === undefined ? c.sugestao_mudanca : sugestao_mudanca;
      const antes = [c.nivel_atual, c.sugestao_retorno, c.sugestao_mudanca];
      if (JSON.stringify([nivel, retorno, mudanca]) === JSON.stringify(antes)) return atual;
      return {
        ...atual,
        lista: atual.lista.map((item) =>
          item === c ? { ...item, nivel_atual: nivel, sugestao_retorno: retorno, sugestao_mudanca: mudanca } : item
        ),
      };
    });
  }, []);

  const entrar = useCallback(async (credenciais, opcoes) => {
    const dados = await authService.login(credenciais, opcoes);
    setToken(dados.access_token);
    setTokenState(dados.access_token);
    gravarEmail(credenciais.email);
    setEmail(credenciais.email);
    setSessaoExpirada(false);
    return dados;
  }, []);

  const sair = useCallback(() => {
    pendente.current = null;
    setToken(null);
    setTokenState(null);
    gravarEmail(null);
    setEmail(null);
  }, []);

  // api.js já apagou o token; aqui o estado acompanha e RotaProtegida leva ao login
  useEffect(() => {
    const aoExpirar = () => {
      sair();
      setSessaoExpirada(true);
    };
    window.addEventListener(SESSAO_EXPIRADA, aoExpirar);
    return () => window.removeEventListener(SESSAO_EXPIRADA, aoExpirar);
  }, [sair]);

  const nome = useMemo(() => nomeParaExibir(token, email, usuario?.nome), [token, email, usuario]);
  // nome completo da conta (ou o guardado no cadastro); sem ele, cai no nome curto
  const nomeCompleto = useMemo(() => usuario?.nome || lerNome(email) || nome, [usuario, email, nome]);

  return (
    <AuthContext.Provider
      value={{
        token,
        autenticado: Boolean(token),
        nome,
        nomeCompleto,
        usuario,
        usuarioEstado,
        papel: usuario?.papel ?? null,
        sessaoExpirada,
        entrar,
        sair,
        competenciasEscolhidas,
        competenciaAtiva,
        escolherTrilha,
        carregarCompetenciasEscolhidas,
        salvarCompetenciasEscolhidas,
        atualizarNivelamento,
        atualizarNivelAtual,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de <AuthProvider>");
  return ctx;
}
