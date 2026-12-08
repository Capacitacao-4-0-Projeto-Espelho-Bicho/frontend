import { getToken, lerPayload } from "./api";

// A pessoa escolhe 3 competências em ordem de prioridade e faz uma trilha por vez.
// O back-end guarda as 3 (PUT /api/usuarios/me/competencias), mas devolve em ordem de id e não
// sabe qual está aberta. Por isso a ordem de prioridade e a trilha aberta ficam no navegador,
// por conta. Sem elas (outro aparelho), vale a ordem do back-end e a primeira trilha não fechada.

const conta = () => lerPayload(getToken() || "").sub ?? "anon";
const CHAVE_ORDEM = () => `competencias_ordem:${conta()}`;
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

export const lerOrdem = () => ler(CHAVE_ORDEM()) ?? [];
export const gravarOrdem = (ids) => gravar(CHAVE_ORDEM(), ids.map(Number));
export const lerAtiva = () => ler(CHAVE_ATIVA());
export const gravarAtiva = (id) => gravar(CHAVE_ATIVA(), Number(id));

// lista do back-end na ordem de prioridade guardada (as que não estão nela vão para o fim)
export function ordenar(lista) {
  if (!lista) return lista;
  const ordem = lerOrdem();
  const pos = (c) => {
    const i = ordem.indexOf(c.competencia_id);
    return i < 0 ? ordem.length + c.competencia_id : i;
  };
  return [...lista].sort((a, b) => pos(a) - pos(b));
}

// trilhas fechadas nesta conta (todas as sub-trilhas concluídas), para abrir a próxima
const CHAVE_FECHADAS = () => `trilhas_fechadas:${conta()}`;
export const lerFechadas = () => ler(CHAVE_FECHADAS()) ?? [];
export function marcarFechada(id) {
  const atuais = lerFechadas();
  if (!atuais.includes(Number(id))) gravar(CHAVE_FECHADAS(), [...atuais, Number(id)]);
}
