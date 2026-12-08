import { getToken, lerPayload } from "./api";

// A API guarda a ordem das competências. A trilha aberta e as trilhas fechadas
// ficam no navegador, por conta.

const conta = () => lerPayload(getToken() || "").sub ?? "anon";
const CHAVE_ATIVA = () => `trilha_ativa:${conta()}`;

function ler(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? "null");
  } catch {
    return null;
  }
}

function gravar(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // sem armazenamento: vale a ordem do back-end
  }
}

export const lerAtiva = () => ler(CHAVE_ATIVA());
export const gravarAtiva = (id) => gravar(CHAVE_ATIVA(), Number(id));

// trilhas fechadas nesta conta (todas as sub-trilhas concluídas), para abrir a próxima
const CHAVE_FECHADAS = () => `trilhas_fechadas:${conta()}`;
export const lerFechadas = () => ler(CHAVE_FECHADAS()) ?? [];
export function marcarFechada(id) {
  const atuais = lerFechadas();
  if (!atuais.includes(Number(id))) gravar(CHAVE_FECHADAS(), [...atuais, Number(id)]);
}
