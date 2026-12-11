# Modelo de nível: o que mudou no front

Branches `feat/nivel-rf` e `feat/nivel-escolha` (que parte dela), 09/12/2026. Dependem das branches de mesmo nome
do back-end. O lado do back-end, com o modelo, a tabela nova e a API, está em
`backend/docs/mudancas-modelo-nivel.md`.

## Em uma frase

A Home passa a usar e mostrar o **nível em uso** que o back-end guarda. O modelo de nível (random forest
`nivel_rf_v1`) é recalculado a cada interação. Quando ele dá outro nível, a Home abre uma janela, como a de abrir uma
tarefa, com uma frase geral, e a pessoa escolhe mudar de nível ou continuar no mesmo (`feat/nivel-escolha`; na
`feat/nivel-rf` o nível mudava sozinho, com um aviso curto). Depois de uma ausência longa, a Home pergunta se a pessoa
quer recomeçar com tarefas mais leves.

## O que a pessoa vê

- **Nível da trilha.** Vem de `nivel_atual`, que o back-end manda na lista de competências escolhidas. Antes vinha
  só do nivelamento concluído.
- **Janela de mudança de nível** (`feat/nivel-escolha`, `NivelCartao` em `components/EtapaCartao.jsx`). Quando o
  back-end manda `sugestao_mudanca`, a Home abre a janela, com a mesma moldura do cartão de uma tarefa:
  - topo: "Seu nível na trilha Criatividade", "Que tal tarefas um pouco mais leves?" (ou "Que tal um desafio
    maior?") e "Agora: nível 3 · Sugerido: nível 2 (Básico)";
  - em destaque, a frase que o back-end mandou: "De acordo com o seu histórico, o nível 2 parece combinar mais com
    você agora.";
  - "No nível 2, as próximas tarefas ficam mais leves. As tarefas que você já começou não mudam.";
  - botões "Descer para o nível 2" (ou "Subir para o nível 4") e "Continuar no nível 3".

  Ela só abre com a trilha carregada e sem tarefa nem cartão aberto. Uma recusa ou conclusão que gere a sugestão
  espera a pessoa fechar o cartão da tarefa. Aceitar refaz a trilha no nível novo e mostra "Seu nível nesta trilha
  agora é 2. As próximas tarefas seguem esse nível."; continuar mostra "Combinado: você continua no nível 3.".
  Fechar a janela (X, Esc ou clique fora) deixa para depois: ela volta na próxima vez que a Home abrir. O back-end
  só manda uma sugestão depois de 3 tarefas concluídas, recusadas ou puladas desde o nivelamento ou a última
  resposta.
- **Aviso quando o nível muda.** Quando o nível em uso muda (a pessoa aceitou a sugestão, ou, com o back-end da
  `feat/nivel-rf`, o modelo mudou sozinho), a Home mostra "Seu nível nesta trilha agora é N. As próximas tarefas
  seguem esse nível." e refaz a trilha no nível novo. Isso só acontece quando não há tarefa nem cartão aberto,
  para não fechar nada no meio.
- **Cartão de boas-vindas na volta.** Depois de 14 dias sem nada na competência (regra do back-end), aparece:
  "Que bom ver você de volta! Quer recomeçar com tarefas um pouco mais leves (nível X)?", com os botões
  "Sim, tarefas mais leves" e "Seguir no nível N". Aceitar desce um nível até 3 tarefas concluídas; recusar mostra
  "Combinado: você segue no mesmo nível."
- **Convite ao nivelamento.** O texto mudou de "Sem o nivelamento, a trilha começa no nível 1." para "Sem o
  nivelamento, o nível da trilha é uma estimativa.", porque sem nivelamento o modelo estima o nível (hoje, 2).

## Como o nível chega à tela

1. Toda resposta das recomendações traz o nível em uso. A da competência (GET, POST, `/nivel/retorno` e
   `/nivel/mudanca`) traz `nivel_atual`, `sugestao_retorno` e, na `feat/nivel-escolha`, `sugestao_mudanca`. A de uma
   sub-trilha (concluir, recusar, pular, refazer, desfazer) traz `nivel` e, na `feat/nivel-escolha`, os mesmos três
   campos.
2. `hooks/useRecomendacao.js` guarda o nível da última resposta e o expõe como `nivelServidor`.
3. `pages/Home.jsx` compara com a lista (`nivelMudou`: o nível ou uma das sugestões). Se mudou e não há tarefa nem
   cartão aberto, chama `atualizarNivelAtual` do `AuthContext`.
4. `hooks/useTrilha.js` monta a trilha com `nivel_atual`. Como a chave da trilha inclui o id do nível, ela é refeita.
   Também devolve `sugestaoMudanca`, e a Home abre a janela (`cartao === "nivel"`) quando há uma e nada está aberto.
   A resposta da pessoa vai por `rec.responderMudanca(aceitar, para)` e volta pelos passos 2 a 4.

**Back-end anterior.** Se a resposta não tem `nivel_atual`, nada disso acontece e a trilha usa o nivelamento, como
antes. O front funciona com as duas versões do back-end.

## Arquivos alterados

| Arquivo | O que mudou |
|---|---|
| `src/services/recomendador.js` | `responderRetorno(competenciaId, aceitar, corpo)` chama `POST competencias/{id}/nivel/retorno`. `nivelDaResposta(r)` tira o nível de uma resposta da competência ou da sub-trilha. `nivelMudou(info, competencia)` diz se o nível ou a sugestão de volta mudaram. Comentário do formato das respostas atualizado |
| `src/hooks/useRecomendacao.js` | Guarda o nível que veio em cada resposta (carga e ações) e expõe `nivelServidor` e `responderRetorno(aceitar)`. A resposta à volta já traz as tarefas trocadas |
| `src/context/AuthContext.jsx` | Nova `atualizarNivelAtual(competenciaId, { nivel_atual, sugestao_retorno })`, que só troca a lista quando algo mudou. `atualizarNivelamento` também atualiza `nivel_atual` quando o nivelamento é concluído: sem histórico, o modelo devolve o próprio nivelamento |
| `src/hooks/useTrilha.js` | O nível é `nivel_atual`, com o nivelamento concluído como reserva. Devolve `sugestaoRetorno` |
| `src/pages/Home.jsx` | O efeito que aplica o nível novo e avisa a pessoa, o cartão de volta (`responderVolta`) e o texto do convite |
| `tests/recomendador.test.mjs` | 4 testes novos (abaixo) |
| `docs/backend-api.md` | Os campos `nivel_atual` e `sugestao_retorno` em `GET /api/usuarios/me/competencias`, e a rota `POST /api/usuarios/me/competencias/{competencia_id}/nivel/retorno` |
| `docs/mudancas-modelo-nivel.md` | Este documento |

Nenhuma dependência nova e nenhum CSS novo: o cartão de volta usa as classes do convite ao nivelamento
(`home-nivelamento`, `home-nivelamento-acao`).

Na `feat/nivel-escolha`:

| Arquivo | O que mudou |
|---|---|
| `src/components/EtapaCartao.jsx` | Novo `NivelCartao`, na mesma `Moldura` do cartão da tarefa: a frase do back-end e os botões de mudar ou continuar |
| `src/pages/Home.jsx` | Abre a janela quando há sugestão e nada está aberto; `responderMudanca` e `adiarMudanca` |
| `src/services/recomendador.js` | `responderMudanca(competenciaId, aceitar, para, corpo)` chama `POST competencias/{id}/nivel/mudanca`. `nivelDaResposta` e `nivelMudou` também olham `sugestao_mudanca` (ausente = a resposta não diz nada dela) |
| `src/hooks/useRecomendacao.js` | `responderMudanca(aceitar, para)`, com a mesma lógica de `responderRetorno` (`responderSugestao`) |
| `src/context/AuthContext.jsx` | `atualizarNivelAtual` guarda `sugestao_mudanca`; o nivelamento concluído a apaga |
| `src/hooks/useTrilha.js` | Devolve `sugestaoMudanca` |
| `tests/recomendador.test.mjs` | 3 testes novos (abaixo) |
| `docs/backend-api.md` | `sugestao_mudanca`, `origem: mantido` e a rota `POST .../nivel/mudanca` |

Também sem CSS novo: a janela usa as classes do cartão da tarefa.

## Eventos de rastreio novos

| Evento | Dados | Quando |
|---|---|---|
| `nivel_ajustado` | `{ de, para }` | O nível em uso mudou e a trilha foi refeita |
| `retorno_respondido` | `{ aceitar, nivel }` | A pessoa respondeu ao cartão de volta |
| `mudanca_nivel_exibida` | `{ de, para, direcao }` | A janela de mudança de nível abriu |
| `mudanca_nivel_respondida` | `{ aceitar, de, para, direcao }` | A pessoa escolheu mudar (`aceitar: true`) ou continuar |
| `mudanca_nivel_adiada` | `{ de, para }` | A pessoa fechou a janela sem escolher |
| `cartao_nivel` | `{ de, para, ms }` | Quanto tempo a janela ficou aberta (como `cartao_etapa`) |

O front já mandava `oferta_visualizada` ao abrir o cartão de uma tarefa. O modelo usa esse evento para saber quando a
tarefa foi vista.

## Como foi testado

- `node --test tests/recomendador.test.mjs`: 21 testes passam, 4 deles novos:
  - o POST da resposta à volta vai para `/nivel/retorno` com `aceitar` no corpo;
  - `nivelDaResposta` lê respostas da competência, da sub-trilha, do back-end anterior e vazias;
  - `nivelMudou` só dá verdadeiro quando o nível ou a sugestão mudam;
  - com o back-end anterior, nada muda.
- `vite build` passa.
- Rodado em localhost com o back-end da branch `feat/nivel-rf`, em 09/12/2026.
- **Na `feat/nivel-escolha`**: 24 testes passam, 3 deles novos:
  - o POST da resposta vai para `/nivel/mudanca` com `aceitar` e `para`, e um 409 chega como erro;
  - `nivelDaResposta` lê `sugestao_mudanca` da competência e da sub-trilha, e não inventa o campo quando ele não vem;
  - `nivelMudou` dá verdadeiro quando a sugestão aparece, troca ou some, e não com a resposta do back-end anterior.

  `vite build` passa. A janela foi vista com os estilos do app (captura sem janela no Firefox, de uma página que
  monta só o cartão), nas versões de descer e de subir, ao lado do cartão de uma tarefa. O fluxo completo na Home,
  com login e back-end, ainda não foi visto num navegador.

## Para rodar localmente

Por padrão, o Vite manda `/api` para a API no Render, que não tem o modelo de nível. Para usar o back-end local:

```bash
echo "VITE_API_ALVO=http://localhost:5000" > .env.local
npm run dev
```

O back-end local precisa das colunas e das questões de nivelamento que faltam em `main`. Os detalhes estão em
`backend/docs/mudancas-modelo-nivel.md`, seção "Para rodar localmente".

## Pontos a revisar

- **Progresso por nível.** O progresso das sub-trilhas sem recomendação é guardado por conta, competência e nível de
  origem (`useEngajamento`). Quando o nível muda, a trilha mostra o progresso salvo naquele nível, e o de antes não
  aparece (continua guardado). Isso vale também para quem não fez o nivelamento, que agora começa no nível 2, e não
  no 1. Nas sub-trilhas com recomendação (Criatividade), o progresso vem do banco e não muda com o nível.
- **O nível novo espera o que estiver aberto.** Enquanto houver uma tarefa ou um cartão aberto, a trilha não é refeita
  e a janela de mudança não abre. Elas aparecem quando a pessoa fecha.
- **Mudar de nível troca o progresso mostrado** nas sub-trilhas sem recomendação (ver "Progresso por nível"). A janela
  não avisa disso.
- **Fechar a janela deixa para depois** só até a próxima visita à Home. Se preferirem que fechar conte como
  "continuar", basta chamar `responderMudanca(false)` em `adiarMudanca`.
- **Se a resposta falhar** (rede ou 409), a janela fecha com um aviso e só volta quando a sugestão mudar ou a Home abrir
  de novo.
- **Ainda não feito:** atualizar a cópia de `docs/recomendacao-tarefas.md` para o modelo novo.
