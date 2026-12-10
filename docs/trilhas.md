# Trilhas, sub-trilhas e tarefas: como o sistema se organiza

Referência para agentes e para a equipe do front. Leia antes de mexer na Home, nas
telas de tarefa, na aba Atividades ou no painel admin. As rotas da API estão em
[`backend-api.md`](backend-api.md).

Estado descrito: front na branch `feat/recom`, 01/12/2026; back-end no commit `16bbbcd`.

## A hierarquia em uma figura

O objetivo do produto é fazer a pessoa melhorar numa soft skill. A organização vai do
nível mais alto ao mais baixo:

```
Trilha  = 1 competência (soft skill) escolhida pela pessoa
│         ex.: "Liderança e Influência Social"
│         fecha com o TROFÉU
│
├── Sub-trilha 1 = 1 habilidade da competência
│   │              ex.: "Comunicar de forma objetiva, simples e clara, ..."
│   │              fecha com a MEDALHA
│   │
│   ├── Tarefa 1  Ponto de partida
│   ├── Tarefa 2  Entender
│   ├── ...       (6 tarefas hoje)
│   └── Tarefa 6  Reflexão
│
├── Sub-trilha 2  (abre depois que a 1 é fechada)
└── ...           (3 a 6 sub-trilhas, conforme a competência)
```

- Uma **trilha** é sempre uma competência inteira. Ela leva a pessoa de um nível ao
  seguinte (nível 1 a 4, ver `GET /api/niveis`).
- Uma **sub-trilha** é uma habilidade dessa competência. As sub-trilhas abrem **em ordem**:
  a próxima só abre depois que a anterior é fechada na medalha.
- Uma **tarefa** é um passo prático e curto que treina a habilidade. As tarefas também
  seguem em ordem dentro da sub-trilha.

## Glossário: o mesmo conceito tem nomes diferentes

| Na tela | No código do front | No back-end / API | Observação |
|---|---|---|---|
| Trilha | `trilha` (objeto de `montarTrilha`) | `competencia` (e a tabela `trilha`, ainda sem rota) | Uma por competência escolhida. |
| Sub-trilha | `subtrilha`, `sub`; o objeto às vezes chega como prop **`missao`** | `habilidade` | O painel admin já chama a habilidade de "Sub-trilha". |
| Tarefa | **`etapa`** / `etapas` | ainda não existe para a Home | O código manteve "etapa" para não espalhar a troca de nomes. |
| Medalha | `TrofeuCartao`, `Medalha`, `cartao === "trofeu"` | — | Fecha a **sub-trilha**. O nome "trofeu" no código é histórico. |
| Troféu | `TrilhaTrofeuCartao`, `Trofeu`, `cartao === "trofeu-trilha"` | — | Fecha a **trilha**. |

**Armadilhas de nome:**
- No back-end, **"tarefa" (`POST /api/tarefas`) é uma questão do nivelamento** (o diagnóstico
  inicial), **não** uma tarefa da sub-trilha.
- As tarefas práticas do back-end se chamam **"atividades"** (`/api/atividades`). Elas são o
  candidato natural para virar as tarefas das sub-trilhas no futuro, mas hoje a Home não as usa.
- O objeto de uma sub-trilha mantém o formato da antiga "missão" de demonstração. Por isso
  `EtapaCartao`, `TarefaFluxo` e `TrofeuCartao` recebem a sub-trilha numa prop chamada `missao`.

## De onde vem cada nível

| Nível | Fonte | Detalhe |
|---|---|---|
| Trilha | API: `GET /api/usuarios/me/competencias` | Uma trilha por competência escolhida, lado a lado na ordem de prioridade. A Home mostra uma por vez, e as setas rolam de uma para outra. Nenhuma fica bloqueada. |
| Nível de partida | Mesma rota, `nivelamento.nivel` | Se `status === "concluida"`, a trilha vai do nível `nivel.id` para o seguinte. Sem nivelamento, vai do 1 para o 2. No nível 4 a pessoa trabalha para se manter. O nivelamento é feito em `/nivelamento` (`pages/Nivelamento.jsx`), logo depois da escolha das competências. |
| Sub-trilhas | API: `GET /api/competencias/{id}/habilidades` | Ordenadas por `ordem`. O banco tem de 3 a 6 por competência, 46 no total (contagem em `backend-api.md`). **Não invente sub-trilhas:** se vier `[]`, a Home mostra 4 genéricas (`subtrilhasGenericas`) com um aviso. |
| Tarefas | **Front**: `data/trilhas.js` | Provisório: o back-end não tem tarefas por habilidade. Ver abaixo. |
| Progresso | **Front**: memória da Home | Não há rota de progresso. Recarregar a página zera o progresso. |

> **Exceção (competência 3, Criatividade):** as sub-trilhas das habilidades 11 a 16 não usam o modelo abaixo. O hook
> `useRecomendacao` (chamado pela Home) troca as `etapas` pelas 3 tarefas que o back-end escolheu **e gravou** para a pessoa
> (`GET /api/usuarios/me/competencias/{id}/recomendacoes` para ler; o `POST` da mesma rota grava no primeiro acesso ou
> quando as tarefas venceram; tabela `recomendacao`). Essas etapas têm `codigo`, `recomendacaoId`,
> `questoes` (múltipla escolha) e `reduzida: null`, e a sub-trilha ganha `recomendada: true`. O progresso delas (concluídas,
> puladas, recusadas, rodadas de "refazer") também vem do banco, então sobrevive a recarregar e vale em outro aparelho. Ver
> `recomendacao-tarefas.md` ("Aplicado no front").

### As tarefas de cada sub-trilha (provisório)

`tarefasPara(habilidade)` em `src/data/trilhas.js` gera o mesmo modelo de 6 tarefas para
toda habilidade, com o nome dela nas frases. O modelo usa que todo nome de habilidade começa
com um verbo no infinitivo ("Quão bem você consegue reconhecer seu estado emocional?").

| `id` | Tipo | O que a pessoa faz | Como termina |
|---|---|---|---|
| `partida` | Ponto de partida | Lembra de uma situação recente | 3 escalas de 1 a 4 + tempo por dia (`escalas`) |
| `entender` | Entender | Observa alguém que faz bem | Autoavaliação 1 a 4 |
| `guiada` | Prática guiada | Planeja em 3 passos | Autoavaliação 1 a 4 |
| `contexto` | Prática no contexto | Aplica numa situação real | Autoavaliação 1 a 4 |
| `desafio` | Desafio | Situação mais difícil. **`obrigatoria`**: não pode ser pulada. | Autoavaliação 1 a 4 |
| `reflexao` | Reflexão | Escolhe uma ação para seguir | Escolha numa lista (`acoes`) |

- Toda tarefa tem uma versão menor em `reduzida`, oferecida depois de uma recusa.
- **Exceção:** a habilidade **20** ("Comunicar de forma objetiva…", competência 5) usa as tarefas
  escritas à mão de `SUBTRILHA_COMUNICACAO`, em `src/data/missaoDemo.js`.
- Reunião de 14/10: o sistema **não** avalia texto nem gravação. Toda tarefa termina em
  autoavaliação ou escolha.

## Formato dos objetos (`src/data/trilhas.js`)

```js
// montarTrilha({ competencia, habilidades, nivel }) devolve:
trilha = {
  id,                         // id da competência
  competencia: { id, nome, descricao },
  nivelOrigem, nivelAlvo,     // 1..4; alvo = origem + 1, no máximo 4
  niveis: 4, escala: 4,
  provisoria,                 // true se a competência veio sem habilidades
  subtrilhas: [subtrilha, ...],
}

subtrilha = {                 // mesmo formato da antiga "missão"
  id,                         // id da habilidade (ou "provisoria-N")
  nome, habilidadeCurta,      // nome até a 1ª vírgula
  habilidade,                 // nome completo da habilidade
  descricao, competencia,     // competencia = nome da competência (texto)
  nivelOrigem, nivelAlvo, niveis, escala,
  duracaoTotal,               // "cerca de N minutos"
  descritores: { origem, alvo },  // frases que a pessoa escolhe na medalha
  proxima,                    // nome da próxima sub-trilha, ou null na última
  etapas: [etapa, ...],       // as TAREFAS
}

etapa = {                     // uma tarefa
  id, tipo, titulo, atividade, duracao,
  reduzida: { duracao, atividade },
  escalas?, acoes?, obrigatoria?, ajustada?,
}
```

Helpers do mesmo arquivo: `nomeCurto`, `textoNiveis(obj, { curto })`, `tarefasPara`,
`subtrilhasGenericas`, `NIVEIS`, `ESCALA`.

## Como a Home mostra os níveis (`src/pages/Home.jsx`)

A Home tem dois níveis e usa o mesmo componente `Trilha` nos dois.

| | Nível da trilha | Nível da sub-trilha |
|---|---|---|
| URL | `/` | `/?subtrilha=<id da habilidade>` |
| Cabeçalho | Direto no céu, o nome da trilha aberta | Painel de vidro: "Voltar à trilha principal", selo "SUB-TRILHA i DE n", nome da trilha, progresso e uma medalha apagada até ser conquistada |
| Caminho | Faixa de ponta a ponta | Quadro com borda verde e curvas topográficas (`.home-trilha-sub`) |
| Nós | Sub-trilhas: discos **azuis** com contador "k/n" (`selo`) | Tarefas: discos **verdes** |
| Prêmio no fim | **Troféu**: fecha a trilha (`TrilhaTrofeuCartao`) | **Medalha**: fecha a sub-trilha (`TrofeuCartao`) |
| `<Trilha variante>` | `"trilha"` | `"subtrilha"` (padrão; também na prévia de `TarefaFluxo`) |

**Navegação:**
- Tocar numa sub-trilha liberada chama `entrar(i)`, que põe `?subtrilha=<id>` na URL.
- Para voltar à trilha principal servem:
  - o botão "Voltar à trilha principal" (no topo e, no celular, também no fim das tarefas);
  - o "voltar" do navegador ou do celular;
  - o item **Home** do menu;
  - o fechamento da medalha.
  Todos passam por `sairParaTrilha()`: se a Home criou a entrada no histórico
  (`location.state.daTrilha`), faz `navigate(-1)`; senão, só limpa a URL.
- A sub-trilha aberta é derivada da URL: `subAberta` só vale se a sub-trilha existir e já estiver
  liberada. Uma URL para uma sub-trilha bloqueada é limpa e a pessoa fica na trilha.
- Ao sair de uma sub-trilha, a tarefa ou o cartão abertos dela fecham.
- Dentro da sub-trilha, a tela de tarefa (`TarefaFluxo`) substitui o caminho. O botão dela é
  "Voltar à sub-trilha".

**Estado do progresso** (só na memória; zera se a competência mudar):

| Estado | Significado |
|---|---|
| `subAtual` | Índice da primeira sub-trilha ainda não fechada. As anteriores estão fechadas; as seguintes, bloqueadas. |
| `feitas[subId]` | Quantas tarefas da sub-trilha já foram concluídas. |
| `recusas[subId][indice]` | Quantas vezes a pessoa recusou aquela tarefa. |
| `feitasDe(i)` | Leitura segura: as fechadas contam todas, as bloqueadas contam 0. |
| `cartao` | `{ indice, estado }` (tarefa), `"trofeu"` (medalha), `"trofeu-trilha"` ou `"lembretes"`. |
| `tarefa` | `{ indice, reduzida }` quando a tela de tarefa está aberta. |

## Regras do fluxo

1. A pessoa entra na sub-trilha atual e faz as tarefas em ordem. Cada nó tem um estado:
   `feita`, `atual` ou `bloqueada`.
2. **"Não posso realizar agora"** pede um motivo (`MOTIVOS_RECUSA`) e oferece a versão
   reduzida. Na segunda recusa, a tarefa pode ser pulada, exceto se for `obrigatoria`.
3. Com todas as tarefas feitas, a **medalha** abre. A pessoa escolhe entre os descritores de
   origem e de alvo:
   - **Alvo:** "Concluir sub-trilha" incrementa `subAtual`, volta à trilha e libera a próxima.
   - **Origem:** a pessoa diz o que pesou (`MOTIVOS_NAO_ATINGIU`) e refaz a sub-trilha no
     mesmo contexto ou em outro. O aviso tem "Desfazer".
4. Com todas as sub-trilhas fechadas, o **troféu** da trilha mostra o fechamento com o nível
   estimado. O nível oficial depende da próxima avaliação, que ainda não tem rota.
5. Os lembretes (sino) e o "Retomar" da aba Atividades sempre apontam para a tarefa atual da
   sub-trilha atual.
6. As ações chamam `registrarEvento` (`services/rastreio.js`). Por enquanto os eventos ficam
   só no console em desenvolvimento. Exemplos: `subtrilha_aberta`, `subtrilha_fechada`,
   `trilha_principal`, `etapa_concluida`.

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `src/hooks/useTrilha.js` | Busca a competência escolhida e as habilidades e devolve `{ trilha, nivelamento, carregando, demorando, erro, recarregar }`. A Home usa `nivelamento` para o convite ao nivelamento. |
| `src/data/trilhas.js` | Monta trilha → sub-trilhas → tarefas. Modelo de tarefas, descritores e sub-trilhas genéricas. |
| `src/data/missaoDemo.js` | Tarefas escritas à mão da habilidade 20, `MOTIVOS_RECUSA`, `TEMPOS_DIA`, `MOTIVOS_NAO_ATINGIU`. |
| `src/pages/Home.jsx` | Os dois níveis, a navegação pela URL, o estado do progresso, os lembretes e os cartões. |
| `src/components/Trilha.jsx` | Caminho em SVG. Props: `variante`, `rotulo`, `rotuloTrofeu`, `textoBalao`. Cada item tem `id`, `tipo`, `titulo?`, `meta?`, `selo?`. |
| `src/components/CarrosselTrilhas.jsx` | As trilhas escolhidas lado a lado, com as setas. Só a que está à vista aceita cliques e foco. |
| `src/hooks/useVistasTrilhas.js` | O que o carrossel desenha de cada trilha. As que ainda não foram abertas são só lidas da API (GET), sem gravar nada. |
| `src/components/IconesHome.jsx` | `DiscoNo` (`tom="azul"` ou `"verde"`), `Trofeu`, `Medalha` e as ilustrações dos nós. |
| `src/components/EtapaCartao.jsx` | Cartão da tarefa, `TrofeuCartao` (medalha da sub-trilha), `TrilhaTrofeuCartao`, `LembretesCartao`. |
| `src/components/TarefaFluxo.jsx` | Tela de uma tarefa: introdução (só na 1ª vez), a tarefa e a autoavaliação. |
| `src/components/PainelAtividades.jsx` | Aba "Atividades": progresso da sub-trilha atual e a lista de sub-trilhas. |
| `src/context/AuthContext.jsx` | `competenciasEscolhidas`. Chamadas simultâneas de `carregarCompetenciasEscolhidas` dividem uma requisição. `atualizarNivelamento` troca a situação do nivelamento na lista guardada. |
| `src/pages/Competencias.jsx` | Escolha das competências depois do primeiro login. Define qual é a trilha. Ao salvar, leva a `/nivelamento` (ou direto à Home, se o nivelamento já foi feito). |
| `src/pages/Nivelamento.jsx` | Nivelamento da competência da trilha: abre ou retoma, uma pergunta por tela, conclui e mostra o nível. "Fazer depois" leva à Home. Com 409 de questões faltando, a trilha fica no nível 1. |
| `src/pages/Admin.jsx` | Cadastro de atividades por competência e "sub-trilha" (habilidade). Ainda não alimenta a Home. |
| `src/styles/home.css` | Seção "Níveis da trilha": selo, painel, botão de voltar e quadro das tarefas. |

## O que falta no back-end (e onde ligar quando existir)

- **Tarefas por sub-trilha:** quando houver, trocar `tarefasPara` em `data/trilhas.js` pelos
  dados da API. O mais provável é `GET /api/atividades?habilidade_id=<id>`, mapeando cada
  atividade para o formato `etapa`. As telas leem tudo do objeto, então não precisam mudar.
- **Trilha publicada e progresso** (tabelas `trilha`, `trilha_atividade`, `usuario_trilha` e
  `progresso_usuario` já existem no banco, sem rotas): trocar o estado em memória da Home
  (`subAtual`, `feitas`, `recusas`) por leitura e gravação na API.
- **Reavaliação:** o troféu da trilha só mostra o nível estimado até existir essa rota.

## Como testar

- `npm run build` precisa passar.
- **Não** cadastre contas nem grave dados na API do Render: ela usa o banco compartilhado
  da equipe. Use um mock local que siga `backend-api.md`, com as 46 habilidades de
  `db/init.sql` do back-end, e rode o front com `VITE_API_ALVO=http://localhost:<porta> npm run dev`.
- Confira os dois níveis no computador e no celular (390 px, sem rolagem horizontal). Confira
  também:
  - o "voltar" do navegador saindo da sub-trilha;
  - um link direto `/?subtrilha=<id>` para uma sub-trilha liberada (abre nela) e para uma
    bloqueada (fica na trilha);
  - uma competência com 3 sub-trilhas (a 4);
  - um nivelamento concluído (muda o nível de partida);
  - o nivelamento em `/nivelamento`: o mock precisa ter questões para uma competência (o
    banco inicial não tem nenhuma) e devolver 409 para outra, para ver os dois caminhos.
