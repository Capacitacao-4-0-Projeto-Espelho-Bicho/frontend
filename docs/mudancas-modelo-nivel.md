# Modelo de nível: o que mudou no front

Branch `feat/nivel-rf`, 09/12/2026. Depende da branch de mesmo nome do back-end. O lado do back-end, com o modelo,
a tabela nova e a API, está em `backend/docs/mudancas-modelo-nivel.md`.

## Em uma frase

A Home passa a usar e mostrar o **nível em uso** que o back-end calcula com o modelo de nível (random forest
`nivel_rf_v1`). Esse nível é recalculado a cada interação, não só no nivelamento. Depois de uma ausência longa, a
Home pergunta se a pessoa quer recomeçar com tarefas mais leves.

## O que a pessoa vê

- **Nível da trilha.** Vem de `nivel_atual`, que o back-end manda na lista de competências escolhidas. Antes vinha
  só do nivelamento concluído.
- **Aviso quando o nível muda.** Concluir, recusar, pular, refazer ou desfazer pode mudar o nível. A Home então
  mostra "Seu nível nesta trilha agora é N. As próximas tarefas seguem esse nível." e refaz a trilha no nível novo.
  Isso só acontece quando não há tarefa nem cartão aberto, para não fechar nada no meio.
- **Cartão de boas-vindas na volta.** Depois de 14 dias sem nada na competência (regra do back-end), aparece:
  "Que bom ver você de volta! Quer recomeçar com tarefas um pouco mais leves (nível X)?", com os botões
  "Sim, tarefas mais leves" e "Seguir no nível N". Aceitar desce um nível até 3 tarefas concluídas; recusar mostra
  "Combinado: você segue no mesmo nível."
- **Convite ao nivelamento.** O texto mudou de "Sem o nivelamento, a trilha começa no nível 1." para "Sem o
  nivelamento, o nível da trilha é uma estimativa.", porque sem nivelamento o modelo estima o nível (hoje, 2).

## Como o nível chega à tela

1. Toda resposta das recomendações traz o nível em uso. A da competência (GET, POST e `/nivel/retorno`) traz
   `nivel_atual` e `sugestao_retorno`. A de uma sub-trilha (concluir, recusar, pular, refazer, desfazer) traz `nivel`.
2. `hooks/useRecomendacao.js` guarda o nível da última resposta e o expõe como `nivelServidor`.
3. `pages/Home.jsx` compara com o nível da lista (`nivelMudou`). Se mudou e não há tarefa nem cartão aberto, chama
   `atualizarNivelAtual` do `AuthContext`.
4. `hooks/useTrilha.js` monta a trilha com `nivel_atual`. Como a chave da trilha inclui o id do nível, ela é refeita.

**Back-end anterior.** Se a resposta não tem `nivel_atual`, nada disso acontece e a trilha usa o nivelamento, como
antes. O front funciona com as duas versões do back-end.

## Arquivos alterados

| Arquivo | O que mudou |
|---|---|
| `src/services/recomendador.js` | `responderRetorno(competenciaId, aceitar, corpo)` chama `POST competencias/{id}/nivel/retorno`. `nivelDaResposta(r)` tira o nível de uma resposta da competência ou da sub-trilha. `nivelMudou(info, competencia)` diz se o nível ou a sugestão de volta mudaram. Comentário do formato das respostas atualizado |
| `src/hooks/useRecomendacao.js` | Guarda o nível que veio em cada resposta (carga, ações, troca de tempo) e expõe `nivelServidor` e `responderRetorno(aceitar)`. A resposta à volta já traz as tarefas trocadas |
| `src/context/AuthContext.jsx` | Nova `atualizarNivelAtual(competenciaId, { nivel_atual, sugestao_retorno })`, que só troca a lista quando algo mudou. `atualizarNivelamento` também atualiza `nivel_atual` quando o nivelamento é concluído: sem histórico, o modelo devolve o próprio nivelamento |
| `src/hooks/useTrilha.js` | O nível é `nivel_atual`, com o nivelamento concluído como reserva. Devolve `sugestaoRetorno` |
| `src/pages/Home.jsx` | O efeito que aplica o nível novo e avisa a pessoa, o cartão de volta (`responderVolta`) e o texto do convite |
| `tests/recomendador.test.mjs` | 4 testes novos (abaixo) |
| `docs/backend-api.md` | Os campos `nivel_atual` e `sugestao_retorno` em `GET /api/usuarios/me/competencias`, e a rota `POST /api/usuarios/me/competencias/{competencia_id}/nivel/retorno` |
| `docs/mudancas-modelo-nivel.md` | Este documento |

Nenhuma dependência nova e nenhum CSS novo: o cartão de volta usa as classes do convite ao nivelamento
(`home-nivelamento`, `home-nivelamento-acao`).

## Eventos de rastreio novos

| Evento | Dados | Quando |
|---|---|---|
| `nivel_ajustado` | `{ de, para }` | O nível em uso mudou e a trilha foi refeita |
| `retorno_respondido` | `{ aceitar, nivel }` | A pessoa respondeu ao cartão de volta |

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
- **O nível novo espera o que estiver aberto.** Enquanto houver uma tarefa ou um cartão aberto, a trilha não é refeita.
  O nível novo e o aviso aparecem quando a pessoa fecha. As tarefas que o back-end devolve já seguem o nível novo.
- **Ainda não feito:** atualizar a cópia de `docs/recomendacao-tarefas.md` para o modelo novo. A branch ainda não foi
  enviada ao GitHub.
