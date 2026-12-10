import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { listarHabilidades } from "../services/catalogo";
import { montarTrilha } from "../data/trilhas";

// Trilha da Home: a competência que a pessoa escolheu (GET /api/usuarios/me/competencias)
// e as habilidades dela como sub-trilhas (GET /api/competencias/{id}/habilidades).
// O nível é o nível em uso (`nivel_atual`): o nivelamento (pages/Nivelamento.jsx) o define, e ele
// muda quando a pessoa aceita uma sugestão do modelo de nível do back-end. Sem esse campo
// (back-end anterior), vale o nivelamento concluído.
// Usa a trilha aberta (services/trilhaAtiva.js): a prioridade 1 até a pessoa fechar a trilha
// e passar para a próxima.
// Nível em uso de uma competência escolhida: `nivel_atual` ou, em back-end sem esse campo, o do
// nivelamento concluído.
export function nivelDaCompetencia(c) {
  const doNivelamento = c?.nivelamento?.status === "concluida" ? c.nivelamento.nivel : null;
  return c?.nivel_atual ?? doNivelamento;
}

export function useTrilha() {
  const { competenciasEscolhidas, competenciaAtiva, carregarCompetenciasEscolhidas } = useAuth();
  const [tentativa, setTentativa] = useState(0);
  const [montada, setMontada] = useState({ chave: null, trilha: null });
  const [erro, setErro] = useState("");
  const [demorando, setDemorando] = useState(false);

  const aguardando = competenciasEscolhidas === null;
  const escolhida = competenciaAtiva;
  const id = escolhida?.competencia_id ?? null;
  const nivel = nivelDaCompetencia(escolhida);
  const nivelId = nivel?.id ?? null;
  const chave = `${id}:${nivelId}`;

  useEffect(() => {
    let ativo = true;
    const opcoes = { aoDemorar: () => ativo && setDemorando(true) };
    setErro("");

    // A lista de escolhidas ainda não veio: o contexto busca (a mesma chamada
    // da RotaProtegida) e este efeito roda de novo quando ela chegar.
    if (aguardando) {
      carregarCompetenciasEscolhidas(opcoes)
        .then((lista) => {
          if (ativo && lista == null) setErro("Não foi possível carregar as competências que você escolheu.");
        })
        .finally(() => ativo && setDemorando(false));
      return () => {
        ativo = false;
      };
    }
    // lista vazia: a RotaProtegida leva para /competencias
    if (!id) return undefined;

    listarHabilidades(id, opcoes)
      .then((habilidades) => {
        if (!ativo) return;
        const competencia = { id, nome: escolhida.nome, descricao: escolhida.descricao };
        setMontada({ chave, trilha: montarTrilha({ competencia, habilidades, nivel }) });
      })
      .catch((e) => ativo && setErro(e.message))
      .finally(() => ativo && setDemorando(false));
    return () => {
      ativo = false;
    };
    // `escolhida` e `nivel` mudam de referência a cada busca; id e nível bastam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa, aguardando, chave, carregarCompetenciasEscolhidas]);

  const recarregar = useCallback(() => setTentativa((t) => t + 1), []);
  // só vale a trilha montada para a competência (e o nível) escolhidos agora
  const atual = montada.chave === chave ? montada.trilha : null;

  // situação do nivelamento da trilha ({ status, avaliacao_id, nivel }): a Home
  // convida para o nivelamento enquanto ele não estiver concluído
  const nivelamento = escolhida?.nivelamento ?? null;

  // depois de 14 dias sem nada na competência, o back-end sugere recomeçar um nível abaixo
  const sugestaoRetorno = escolhida?.sugestao_retorno ?? null;
  // o modelo de nível dá outro nível: { nivel: { id, nome }, direcao, motivo } (a pessoa decide)
  const sugestaoMudanca = escolhida?.sugestao_mudanca ?? null;

  return {
    trilha: atual, nivelamento, sugestaoRetorno, sugestaoMudanca, carregando: !atual && !erro, demorando, erro, recarregar,
  };
}
