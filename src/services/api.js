// Cliente HTTP único do projeto. Todas as chamadas ao backend passam por aqui.
const API_BASE = import.meta.env.VITE_API_BASE ?? "";
const TOKEN_KEY = "access_token";

// Disparado no window quando uma chamada autenticada volta 401/422 (token
// vencido, ausente ou inválido). O AuthContext escuta e leva para o login.
export const SESSAO_EXPIRADA = "sessao-expirada";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function lerPayload(token) {
  try {
    const parte = token.split(".")[1];
    const json = atob(parte.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decodeURIComponent(escape(json)));
  } catch {
    return {};
  }
}

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

// O back-end devolve { error: "..." } (rotas em app/routes/auth.py);
// as outras chaves ficam por compatibilidade.
function extrairMensagem(body, status) {
  const msg = body?.erro || body?.error || body?.mensagem || body?.message || body?.msg;
  if (msg) return msg;
  if (status === 401) return "E-mail ou senha incorretos.";
  if (status === 409) return "Este e-mail já está cadastrado.";
  if (status === 400) return "Dados inválidos. Verifique os campos.";
  if (status === 403) return "Seu perfil não tem permissão para esta ação.";
  if (status === 404) return "Não encontramos o que você procurou.";
  if (status >= 500) return `O servidor encontrou um erro (código ${status}). Tente de novo mais tarde.`;
  if (status) return `Não foi possível concluir (código ${status}). Tente novamente.`;
  return "Não foi possível concluir. Tente novamente.";
}

// O Render gratuito dorme depois de 15 min sem uso e leva até ~1 min para
// acordar (SCRUM-86). Por isso: espera longa, aviso quando demora e uma
// nova tentativa se o Render responder 502/503/504 enquanto sobe.
const TEMPO_LIMITE = 90_000;
const AVISO_DEMORA = 4_000;
const ACORDANDO = new Set([502, 503, 504]);

export async function request(path, { method = "GET", body, auth = false, aoDemorar, keepalive = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), TEMPO_LIMITE);
  const aviso = aoDemorar ? setTimeout(aoDemorar, AVISO_DEMORA) : null;

  try {
    for (let tentativa = 0; ; tentativa++) {
      let resposta;
      try {
        resposta = await fetch(`${API_BASE}${path}`, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
          signal: controle.signal,
          keepalive,
        });
      } catch (erro) {
        if (erro.name === "AbortError") {
          throw new ApiError("O servidor demorou demais para responder. Tente de novo em instantes.", 0, null);
        }
        throw new ApiError("Erro de conexão com o servidor.", 0, null);
      }

      if (ACORDANDO.has(resposta.status) && tentativa < 2) {
        aoDemorar?.();
        await new Promise((r) => setTimeout(r, 5_000));
        continue;
      }

      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        // Em rota autenticada, 401 (vencido/ausente) e 422 (token inválido, é o
        // que o Flask-JWT devolve) significam sessão perdida, não "senha errada".
        // Esse caso vem antes da mensagem do corpo, que o Flask-JWT manda em inglês.
        if (auth && (resposta.status === 401 || resposta.status === 422)) {
          if (getToken() === token) {
            setToken(null);
            window.dispatchEvent(new Event(SESSAO_EXPIRADA));
          }
          throw new ApiError("Sua sessão expirou. Entre novamente.", resposta.status, dados);
        }
        throw new ApiError(extrairMensagem(dados, resposta.status), resposta.status, dados);
      }
      return dados;
    }
  } finally {
    clearTimeout(limite);
    clearTimeout(aviso);
  }
}

// Chamada leve só para acordar o servidor enquanto a pessoa preenche o
// formulário. Sem token, a API responde 401 (o JWT é conferido antes de o
// método ser recusado), e tudo bem: o que importa é o Render começar a subir.
export function acordarServidor() {
  fetch(`${API_BASE}/api/auth/login`, { method: "GET" }).catch(() => {});
}
