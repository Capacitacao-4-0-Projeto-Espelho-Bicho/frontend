import { useEffect, useRef, useState } from "react";
import { Campo } from "./Campo";
import { IconeConfiguracoes } from "./IconesHome";
import { cadastrarQuestao } from "../services/questoes";

// Formulário "Nova pergunta de nivelamento" do painel admin (POST /api/tarefas, ver services/questoes.js).
// Cada alternativa vale pontos: a mais madura vale mais. A soma das respostas, em %, dá o nível de
// partida da pessoa. `aoCadastrar(questao)` recebe o 201.

const ALTERNATIVAS_INICIAIS = [4, 3, 2, 1].map((pontos, i) => ({ chave: i, texto: "", pontuacao: String(pontos) }));
const VAZIO = { competenciaId: "", habilidadeId: "", nivelId: "", enunciado: "", instrucoes: "" };

function validar(form, alternativas) {
  const erros = {};
  if (!form.competenciaId) erros.competenciaId = "Escolha a competência.";
  if (!form.habilidadeId) erros.habilidadeId = "Escolha a sub-trilha (habilidade).";
  if (!form.nivelId) erros.nivelId = "Escolha o nível.";
  if (!form.enunciado.trim()) erros.enunciado = "Escreva a pergunta.";
  const preenchidas = alternativas.filter((a) => a.texto.trim());
  if (preenchidas.length < 2) erros.alternativas = "Preencha pelo menos 2 alternativas.";
  for (const a of preenchidas) {
    const n = Number(a.pontuacao.replace(",", "."));
    if (a.pontuacao === "" || !Number.isFinite(n) || n < 0 || n > 99999.99) {
      erros.alternativas = "Cada alternativa precisa de uma pontuação de 0 para cima.";
    }
  }
  if (preenchidas.length && preenchidas.every((a) => Number(a.pontuacao.replace(",", ".")) === 0)) {
    erros.alternativas = "Pelo menos uma alternativa precisa valer mais de 0 pontos.";
  }
  return erros;
}

export function FormularioNivelamento({ catalogo, aoCadastrar }) {
  const { competencias, niveis, habilidadesDe, carregando, erro: erroCatalogo } = catalogo;
  const [form, setForm] = useState(VAZIO);
  const [alternativas, setAlternativas] = useState(ALTERNATIVAS_INICIAIS);
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [demorando, setDemorando] = useState(false);
  const [tentativas, setTentativas] = useState(0);
  const formRef = useRef(null);
  const proximaChave = useRef(ALTERNATIVAS_INICIAIS.length);

  useEffect(() => {
    if (tentativas) formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [tentativas]);

  function atualizar(e) {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value, ...(name === "competenciaId" ? { habilidadeId: "" } : {}) }));
    if (erros[name]) setErros((n) => ({ ...n, [name]: undefined }));
  }

  function mudarAlternativa(chave, campo, valor) {
    setAlternativas((lista) => lista.map((a) => (a.chave === chave ? { ...a, [campo]: valor } : a)));
    if (erros.alternativas) setErros((n) => ({ ...n, alternativas: undefined }));
  }

  async function enviar(e) {
    e.preventDefault();
    setErroGeral("");
    const novos = validar(form, alternativas);
    setErros(novos);
    if (Object.keys(novos).length) {
      setTentativas((t) => t + 1);
      return;
    }
    const preenchidas = alternativas.filter((a) => a.texto.trim());
    setEnviando(true);
    try {
      const nova = await cadastrarQuestao(
        {
          habilidade_id: Number(form.habilidadeId),
          nivel_id: Number(form.nivelId),
          enunciado: form.enunciado.trim(),
          ...(form.instrucoes.trim() ? { instrucoes: form.instrucoes.trim() } : {}),
          ordem: 1,
          alternativas: preenchidas.map((a, i) => ({
            ordem: i + 1,
            texto: a.texto.trim(),
            pontuacao: Math.round(Number(a.pontuacao.replace(",", ".")) * 100) / 100,
          })),
        },
        { aoDemorar: () => setDemorando(true) }
      );
      aoCadastrar(nova);
      // mantém competência e nível: o comum é cadastrar uma pergunta por sub-trilha, em sequência
      setForm((f) => ({ ...f, habilidadeId: "", enunciado: "", instrucoes: "" }));
      setAlternativas(ALTERNATIVAS_INICIAIS.map((a) => ({ ...a, chave: proximaChave.current++ })));
      // o fieldset desabilitado tirou o foco: volta para a próxima escolha de sub-trilha
      requestAnimationFrame(() => formRef.current?.querySelector("#q-habilidadeId")?.focus());
    } catch (err) {
      setErroGeral(err.message);
    } finally {
      setEnviando(false);
      setDemorando(false);
    }
  }

  const ligacao = (campo) => ({
    "aria-invalid": Boolean(erros[campo]),
    "aria-describedby": erros[campo] ? `q-${campo}-erro` : undefined,
  });
  const habilidades = form.competenciaId ? habilidadesDe(form.competenciaId) : [];
  const bloqueado = carregando || Boolean(erroCatalogo);

  return (
    <section className="admin-cartao admin-formulario" aria-labelledby="admin-q-titulo">
      <h2 id="admin-q-titulo" className="admin-cartao-titulo">
        <IconeConfiguracoes className="admin-icone" />
        Nova pergunta de nivelamento
      </h2>
      <p className="admin-ajuda">
        O nivelamento de uma competência só abre quando todas as sub-trilhas dela têm uma pergunta. A pessoa escolhe a
        alternativa mais parecida com o que faz hoje; a soma dos pontos define o nível de partida (1 a 4).
      </p>

      <form ref={formRef} onSubmit={enviar} noValidate>
        <fieldset className="admin-grupo" disabled={enviando}>
          <Campo id="q-competenciaId" rotulo="Competência" erro={erros.competenciaId}>
            <select id="q-competenciaId" name="competenciaId" value={form.competenciaId} onChange={atualizar} disabled={bloqueado} {...ligacao("competenciaId")}>
              <option value="">{carregando ? "Carregando…" : "Selecione a competência"}</option>
              {competencias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>

          <Campo id="q-habilidadeId" rotulo="Sub-trilha (habilidade)" erro={erros.habilidadeId}>
            <select id="q-habilidadeId" name="habilidadeId" value={form.habilidadeId} onChange={atualizar} disabled={bloqueado || !form.competenciaId} {...ligacao("habilidadeId")}>
              <option value="">{form.competenciaId ? "Selecione a sub-trilha" : "Escolha antes a competência"}</option>
              {habilidades.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nome}
                </option>
              ))}
            </select>
          </Campo>

          <Campo id="q-nivelId" rotulo="Nível da pergunta" erro={erros.nivelId}>
            <select id="q-nivelId" name="nivelId" value={form.nivelId} onChange={atualizar} disabled={bloqueado} {...ligacao("nivelId")}>
              <option value="">Selecione o nível</option>
              {niveis.map((n) => (
                <option key={n.id} value={n.id}>
                  Nível {n.ordem}
                  {n.nome ? ` · ${n.nome}` : ""}
                </option>
              ))}
            </select>
          </Campo>

          <Campo id="q-enunciado" rotulo="Pergunta" erro={erros.enunciado}>
            <textarea id="q-enunciado" name="enunciado" rows={3} placeholder="Ex.: Quando surge um problema novo na equipe, o que você costuma fazer?" value={form.enunciado} onChange={atualizar} {...ligacao("enunciado")} />
          </Campo>

          <Campo id="q-instrucoes" rotulo="Instrução (opcional)">
            <input id="q-instrucoes" name="instrucoes" autoComplete="off" placeholder="Ex.: Escolha a alternativa mais parecida com o que você faz hoje." value={form.instrucoes} onChange={atualizar} />
          </Campo>
        </fieldset>

        <fieldset className="admin-alternativas" disabled={enviando} aria-describedby={erros.alternativas ? "q-alternativas-erro" : undefined}>
          <legend>Alternativas e pontos</legend>
          <p className="admin-ajuda">Da mais madura para a menos. Deixe em branco as que não usar (mínimo 2, máximo 5).</p>
          {alternativas.map((a, i) => (
            <div key={a.chave} className="admin-alternativa">
              <label className="so-leitor" htmlFor={`alt-${a.chave}`}>
                Alternativa {i + 1}
              </label>
              <input id={`alt-${a.chave}`} value={a.texto} placeholder={`Alternativa ${i + 1}`} autoComplete="off" onChange={(e) => mudarAlternativa(a.chave, "texto", e.target.value)} />
              <label className="so-leitor" htmlFor={`pts-${a.chave}`}>
                Pontos da alternativa {i + 1}
              </label>
              <input id={`pts-${a.chave}`} className="admin-pontos" inputMode="decimal" value={a.pontuacao} onChange={(e) => mudarAlternativa(a.chave, "pontuacao", e.target.value)} />
              <span aria-hidden="true">pts</span>
            </div>
          ))}
          <div className="admin-alternativas-acoes">
            {alternativas.length < 5 && (
              <button type="button" className="admin-link" onClick={() => setAlternativas((l) => [...l, { chave: proximaChave.current++, texto: "", pontuacao: "0" }])}>
                Adicionar alternativa
              </button>
            )}
            {alternativas.length > 2 && (
              <button type="button" className="admin-link" onClick={() => setAlternativas((l) => l.slice(0, -1))}>
                Remover a última
              </button>
            )}
          </div>
          {erros.alternativas && (
            <p id="q-alternativas-erro" className="campo-erro" role="alert">
              {erros.alternativas}
            </p>
          )}
        </fieldset>

        {erroGeral && (
          <p className="aviso aviso-erro" role="alert">
            {erroGeral}
          </p>
        )}
        {enviando && demorando && (
          <p className="aviso aviso-espera" role="status">
            Conectando ao servidor. Se ele estava parado, pode levar até 1 minuto…
          </p>
        )}

        <button type="submit" className="botao-primario admin-enviar" disabled={enviando || bloqueado} aria-busy={enviando}>
          {enviando && <span className="spinner" aria-hidden="true" />}
          {enviando ? "Cadastrando…" : "Cadastrar pergunta"}
        </button>
      </form>
    </section>
  );
}
