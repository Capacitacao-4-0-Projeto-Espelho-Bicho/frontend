# API do back-end: referência das rotas

Referência para agentes e para a equipe do front: o que cada rota da API Flask faz,
o que recebe, o que devolve e quem pode chamar. Assim não é preciso ler o back-end
de novo a cada tarefa.

- **Fonte:** código do repositório
  [`Capacitacao-4-0-Projeto-Espelho-Bicho/backend`](https://github.com/Capacitacao-4-0-Projeto-Espelho-Bicho/backend),
  commit `16bbbcd` (29/11/2026), conferido com o Swagger publicado em 30/11/2026.
  As rotas estão em `app/routes/`, as regras em `app/services/` e o banco e os dados
  iniciais em `db/init.sql`.
- **Documentação viva:** Swagger UI em `/dev` e spec em `/apispec_1.json`
  (`https://capacitacao-4-0-api.onrender.com/dev`). Se este arquivo e o Swagger
  divergirem, confira o código: o back-end pode ter mudado depois desta data.

## Como chamar a API

- **Base:** `https://capacitacao-4-0-api.onrender.com`. Em desenvolvimento o front chama
  `/api/...` na mesma origem e o proxy do Vite repassa (`vite.config.js`, `VITE_API_ALVO`).
  A API **não tem CORS**, então chamar direto do navegador em outro domínio falha.
- **Render gratuito:** dorme após 15 min sem uso. A primeira chamada pode levar até
  1 min e devolver 502/503/504 enquanto sobe (o `services/api.js` já espera e tenta de novo).
- **Autenticação:** `Authorization: Bearer <access_token>`. O token vem do login.
  Todas as rotas em `/api/*` exigem token, exceto `POST /api/auth/login` e
  `POST /api/auth/register` (um `before_request` global confere).
- **Token:** JWT de acesso com validade de **15 minutos** (padrão do Flask-JWT-Extended,
  `JWT_ACCESS_TOKEN_EXPIRES` não é configurado). Não há rota de refresh. O `sub` do token
  é o **ID do usuário** (string), e o token não traz nome, e-mail nem papel.
- **Papéis:** `usuario` (padrão no cadastro), `gestor` e `admin`. Nas rotas com checagem de
  papel, o papel e o campo `ativo` são lidos do banco a cada requisição, então uma mudança
  de papel vale na hora, sem novo login. As rotas de catálogo (competências, habilidades,
  níveis) só conferem o token, sem olhar papel nem `ativo`.
- **Erros:** o corpo é `{ "error": "mensagem em português" }`. Os erros de token vêm do
  Flask-JWT-Extended em inglês, no formato `{ "msg": "..." }`: 401 para token ausente ou
  vencido, 422 para token inválido. Rotas com papel também devolvem 401 para conta
  inexistente/inativa e 403 para papel sem permissão. O front trata 401/422 em rota
  autenticada como sessão expirada (`services/api.js`).
- **IDs e números inteiros:** precisam ser inteiros JSON positivos (até 2147483647).
  `"5"` (texto), `true` e `5.0` são recusados com 400 ("deve ser um inteiro positivo").
- **Gravações:** as rotas de escrita são atômicas. Com erro (400/409), nada é gravado.

## Resumo das rotas

| Método | Rota | Quem pode | O que faz | Uso no front |
|---|---|---|---|---|
| POST | `/api/auth/register` | público | Cria a conta (papel `usuario`) e o perfil de prática da pessoa. | `services/auth.js` |
| POST | `/api/auth/login` | público | Confere e-mail e senha e devolve o token de acesso. | `services/auth.js` |
| GET | `/api/competencias` | qualquer token | Lista as competências (soft skills) do catálogo, hoje 10. | `services/catalogo.js` |
| GET | `/api/competencias/{competencia_id}/habilidades` | qualquer token | Lista as habilidades (sub-trilhas) de uma competência, na ordem. | `services/catalogo.js` (Home: `hooks/useTrilha.js`; admin: `hooks/useCatalogo.js`) |
| GET | `/api/niveis` | qualquer token | Lista os 4 níveis de desenvolvimento e as faixas de pontuação. | `services/catalogo.js` |
| GET | `/api/atividades` | usuario, gestor, admin | Lista resumos das atividades práticas, com filtros opcionais. | `services/atividades.js` |
| POST | `/api/atividades` | gestor, admin | Cria uma atividade prática completa, com questões e alternativas. | `services/atividades.js` |
| GET | `/api/atividades/{atividade_id}` | usuario, gestor, admin | Mostra uma atividade com questões; pontuações só para gestor/admin. | não usada |
| POST | `/api/tarefas` | gestor, admin | Cria uma questão de nivelamento (tarefa) com 2 a 5 alternativas. | não usada |
| GET | `/api/usuarios/me` | usuario, gestor, admin | Dados da conta logada (nome, e-mail, papel) e o perfil de prática, com o tempo. Na branch `feat/random-forest` do back-end. | `services/auth.js` (`context/AuthContext.jsx`: nome e papel; `/admin` só para gestor e admin) |
| GET | `/api/usuarios/me/competencias` | usuario, gestor, admin | Lista as competências que a pessoa escolheu, a situação do nivelamento e o nível em uso (`nivel_atual`) de cada uma. | `services/nivelamento.js` |
| POST | `/api/usuarios/me/competencias/{competencia_id}/nivel/retorno` | usuario, gestor, admin | Responde à sugestão de recomeçar um nível abaixo depois de uma ausência. Branch `feat/nivel-rf` do back-end. | `services/recomendador.js` (`pages/Home.jsx`) |
| POST | `/api/usuarios/me/competencias/{competencia_id}/nivel/mudanca` | usuario, gestor, admin | Responde à sugestão do modelo de nível de mudar de nível (aceitar ou continuar no mesmo). Branch `feat/nivel-escolha` do back-end. | `services/recomendador.js` (`pages/Home.jsx`) |
| PUT | `/api/usuarios/me/competencias` | usuario, gestor, admin | Substitui a seleção de competências da pessoa. | `services/nivelamento.js` |
| POST | `/api/usuarios/me/competencias/{competencia_id}/nivelamento` | usuario, gestor, admin | Inicia ou retoma o questionário de nivelamento de uma competência escolhida. | `services/nivelamento.js` (`pages/Nivelamento.jsx`) |
| PUT | `/api/usuarios/me/nivelamentos/{avaliacao_id}/questoes/{tarefa_id}/resposta` | usuario, gestor, admin | Grava (ou troca) a alternativa escolhida numa questão do nivelamento. | `services/nivelamento.js` (`pages/Nivelamento.jsx`) |
| POST | `/api/usuarios/me/nivelamentos/{avaliacao_id}/concluir` | usuario, gestor, admin | Fecha o nivelamento, calcula o percentual e define o nível da pessoa. | `services/nivelamento.js` (`pages/Nivelamento.jsx`) |
| PATCH | `/api/usuarios/{usuario_id}/papel` | admin | Muda o papel de um usuário (usuario, gestor ou admin). | não usada |

Fora de `/api`: `GET /dev` (Swagger UI) e `GET /apispec_1.json` (spec OpenAPI 2.0).

As rotas `/me` sempre usam a pessoa do token. Campos de usuário no corpo são ignorados,
e não dá para ler nem alterar dados de outra pessoa por elas.

---

## Autenticação

### POST `/api/auth/register`
Cria a conta e o perfil de prática (ambiente, tempo, recursos, interlocutores) numa
transação só. O papel é sempre `usuario`. Não faz login: o front manda a pessoa para a
tela de login em seguida.

- **Corpo** (todos obrigatórios, texto não vazio):
  `{ "nome", "email", "senha", "ambiente", "tempo", "recursos", "interlocutores" }`
- O e-mail é gravado com `trim` e em minúsculas, e a duplicidade é conferida sem
  diferenciar maiúsculas. A API não exige tamanho mínimo de senha (o front exige 8).
- **Valores do perfil:** o banco publicado aceita só os valores listados em
  `src/constants/perfil.js` (conferidos no Render em 28/10). Esses CHECKs não estão no
  SQL do repositório do back-end. Outro valor faz o cadastro devolver **500**.
- **201** `{ "message": "Usuário cadastrado com sucesso.", "user": { "id", "nome", "email" } }`
- **400** campo ausente/vazio (`"O campo 'nome' é obrigatório."`) ou corpo que não é JSON
- **409** `"Email já cadastrado."`

### POST `/api/auth/login`
Confere as credenciais e devolve o JWT de acesso. Também grava `ultimo_login_em`.

- **Corpo:** `{ "email", "senha" }`
- **200** `{ "access_token": "eyJ..." }`. É a única coisa devolvida: nome e papel não vêm.
- **400** e-mail ou senha ausentes · **401** `"Email ou senha inválidos."` (também para conta inativa)
- `GET` nessa rota devolve **401** `{ "msg": "Missing Authorization Header" }`, não 405: o
  `before_request` global exige token antes de o Flask recusar o método. O front faz esse
  `GET` só para acordar o Render (`acordarServidor`), e qualquer resposta serve.

## Catálogo

### GET `/api/competencias`
Lista todas as competências (as soft skills que a pessoa pode desenvolver), por ID.

- **200** `[{ "id", "nome", "descricao" }]` (`descricao` pode ser `null`)
- Catálogo inicial (`db/init.sql`):

| id | nome |
|---|---|
| 1 | Pensamento Crítico e Inovação |
| 2 | Aprendizagem Ativa e Estratégias de Aprendizagem |
| 3 | Criatividade, Originalidade e Iniciativa |
| 4 | Resolução de Problemas Complexos |
| 5 | Liderança e Influência Social |
| 6 | Empreendedorismo |
| 7 | Inteligência Emocional - Autoconhecimento |
| 8 | Inteligência Emocional - Autorregulação |
| 9 | Inteligência Emocional - Percepção Social |
| 10 | Inteligência Emocional - Habilidades de Relacionamento |

### GET `/api/competencias/{competencia_id}/habilidades`
Lista as habilidades de uma competência (no front se chamam "sub-trilhas"), por `ordem`.
O catálogo inicial tem 46 habilidades no total.

- **200** `[{ "id", "competencia_id", "nome", "descricao", "ordem" }]` (pode ser `[]`)
- **404** `"Competência não encontrada."`
- Por competência, o catálogo inicial tem: 1 → 6, 2 → 4, 3 → 6, 4 → 3, 5 → 6, 6 → 5, 7 → 4,
  8 → 4, 9 → 4, 10 → 4. Na Home, cada habilidade é uma sub-trilha da trilha da competência.

### GET `/api/niveis`
Lista os níveis de desenvolvimento, por `ordem`, com a faixa de percentual de cada um.
O nível também serve de "dificuldade" das atividades e das questões.

- **200** `[{ "id", "nome", "descricao", "ordem", "pontuacao_minima", "pontuacao_maxima" }]`
- Catálogo inicial:

| id | nome | faixa (% de acerto) |
|---|---|---|
| 1 | Iniciante | 0,00 a 25,00 |
| 2 | Básico | 25,01 a 50,00 |
| 3 | Intermediário | 50,01 a 75,00 |
| 4 | Avançado | 75,01 a 100,00 |

## Atividades práticas (desenvolvimento)

Atividades são as tarefas práticas para desenvolver uma habilidade. Não confundir com as
**tarefas de nivelamento** (`/api/tarefas`), que são as questões do diagnóstico inicial.

### GET `/api/atividades`
Lista resumos das atividades, por ID, sem questões nem pontuações.

- **Query (opcional, combinável):** `competencia_id`, `habilidade_id`, `dificuldade` (ID do nível), inteiros positivos.
- **200** `[{ "id", "nome", "descricao", "competencia_id", "habilidade_id", "dificuldade",
  "duracao_min", "ambiente", "tempo", "recursos", "interlocutores" }]` (pode ser `[]`)
- **400** filtro que não é inteiro positivo

### POST `/api/atividades`
Cria a atividade com todas as questões e alternativas, numa transação só. Só gestor e admin.

- **Corpo:**
  ```json
  {
    "nome": "até 200 caracteres*", "descricao": "opcional",
    "competencia_id": 1, "habilidade_id": 1, "dificuldade": 1, "duracao_min": 15,
    "ambiente": "opcional", "tempo": "opcional", "recursos": "opcional", "interlocutores": "opcional",
    "questoes": [{
      "ordem": 1, "enunciado": "...", "instrucoes": "opcional",
      "alternativas": [
        { "ordem": 1, "texto": "...", "pontuacao": 3, "justificativa": "opcional" },
        { "ordem": 2, "texto": "...", "pontuacao": 0 }
      ]
    }]
  }
  ```
- **Regras:** a habilidade precisa pertencer à competência; `dificuldade` precisa ser um
  nível existente; pelo menos 1 questão e 2 alternativas por questão; `ordem` positiva e
  sem repetição dentro de cada lista; `pontuacao` explícita, de 0 a 99999.99, com até 2
  casas decimais. Campos de contexto (`ambiente`, `tempo`, `recursos`, `interlocutores`)
  omitidos viram `"qualquer"`. Quando enviados, são texto livre de até 30 caracteres, sem lista fixa.
- **201** a atividade completa com IDs, incluindo `pontuacao` e `justificativa`
- **400** dados inválidos · **403** papel `usuario` · **409** conflito de integridade

### GET `/api/atividades/{atividade_id}`
Mostra uma atividade com questões e alternativas em ordem. Para `usuario`, as alternativas
vêm sem `pontuacao` e `justificativa`; para gestor e admin, vêm completas.

- **200** `{ ...campos do resumo, "questoes": [{ "id", "enunciado", "instrucoes", "ordem",
  "alternativas": [{ "id", "texto", "ordem", ["pontuacao", "justificativa"] }] }] }`
- **404** `"Atividade não encontrada."`

## Nivelamento (diagnóstico inicial)

O nivelamento mede o nível atual da pessoa numa competência escolhida, com uma questão por
habilidade. Fluxo:

1. `PUT /api/usuarios/me/competencias`: a pessoa escolhe as competências.
2. `POST /api/usuarios/me/competencias/{id}/nivelamento`: abre (201) ou retoma (200) o questionário.
3. `PUT .../nivelamentos/{avaliacao_id}/questoes/{tarefa_id}/resposta`: uma vez por questão.
4. `POST .../nivelamentos/{avaliacao_id}/concluir`: devolve o percentual e o nível.
5. `GET /api/usuarios/me/competencias` passa a mostrar `concluida` com o nível.

Antes disso, gestor ou admin cadastram as questões em `POST /api/tarefas`. Sem uma questão
para **cada** habilidade da competência, o passo 2 devolve 409. **O `db/init.sql` não traz
nenhuma questão**, então num banco novo todo nivelamento dá 409 até alguém cadastrar.

**No front:** depois de salvar a escolha em `/competencias`, a pessoa vai para `/nivelamento`
(`pages/Nivelamento.jsx`), que faz os passos 2 a 4 para a primeira competência escolhida (a
trilha da Home). O PUT de resposta só é enviado quando a alternativa marcada muda. O resultado
atualiza a lista guardada no `AuthContext` (`atualizarNivelamento`), sem outro GET. Com 409
de questões faltando, a tela diz que o nivelamento ainda não está pronto e a trilha fica no
nível 1. A Home convida para o nivelamento enquanto ele não estiver concluído.

### POST `/api/tarefas`
Cria uma questão de nivelamento (no banco, "tarefa") com as alternativas. Só gestor e admin.
A competência vem da habilidade.

- **Corpo:**
  ```json
  {
    "habilidade_id": 1, "nivel_id": 1, "ordem": 1, "tempo_estimado_min": 15,
    "enunciado": "...", "instrucoes": "opcional",
    "alternativas": [
      { "ordem": 1, "texto": "...", "pontuacao": 0 },
      { "ordem": 2, "texto": "...", "pontuacao": 3, "justificativa": "opcional" }
    ]
  }
  ```
- **Regras:** habilidade e nível precisam existir; de 2 a 5 alternativas, com `ordem` única
  de 1 a 5; `pontuacao` de 0 a 99999.99 com até 2 casas; `ordem` da questão é um inteiro
  positivo; `tempo_estimado_min` é positivo e vale 15 se omitido. Atenção: o Swagger diz que
  a `ordem` da questão vai até 5, mas o código só exige que seja positiva.
- **201** a questão com IDs, `pontuacao` e `justificativa` · **400** dados inválidos · **403** papel `usuario` · **409** conflito

### GET `/api/usuarios/me/competencias`
Lista as competências **ativas** escolhidas pela pessoa do token, **ordenadas por ID**, com a
situação do nivelamento de cada uma. Devolve `[]` quando ela ainda não escolheu nada: o front
usa isso para mandar a pessoa à tela de escolha depois do login.

- **200**
  ```json
  [{
    "competencia_id": 5, "nome": "...", "descricao": "...",
    "nivelamento": {
      "status": "pendente | em_andamento | concluida",
      "avaliacao_id": null,
      "nivel": null
    },
    "nivel_atual": {
      "id": 3, "nome": "Intermediário", "origem": "modelo | mantido | teste",
      "chance_pelo_menos": [1.0, 0.77, 0.45, 0.04]
    },
    "sugestao_retorno": null,
    "sugestao_mudanca": {
      "nivel": { "id": 2, "nome": "Básico" }, "direcao": "descer",
      "motivo": "Você recusou ou pulou três tarefas nos últimos 14 dias."
    }
  }]
  ```
  `pendente` quando não há tentativa ou a última foi cancelada (`avaliacao_id` e `nivel`
  nulos). Em `concluida`, `nivel` é `{ "id", "nome" }`.

  `nivel_atual` é o **nível em uso**: o que a Home mostra e o recomendador usa para escolher as
  tarefas. Na branch `feat/nivel-escolha` do back-end, ele só muda por escolha da pessoa: o
  nivelamento o define, e ele troca quando a pessoa aceita uma sugestão. O modelo de nível (random
  forest `nivel_rf_v1`) é recalculado a cada interação a partir do nivelamento e do que a pessoa fez
  com as tarefas (concluiu, recusou, pulou, pontuação, tempo). `nivelamento.nivel` continua sendo o
  resultado do nivelamento; sem nivelamento, o modelo estima (hoje, nível 2). `chance_pelo_menos` é
  P(nível >= 1..4) do modelo; o nível do modelo é o mais alto com 70% ou mais. `origem` é `modelo`
  quando o nível em uso é o do modelo e `mantido` quando é outro. (Na `feat/nivel-rf`, o nível em
  uso era sempre o do modelo, e `origem` era `retorno` enquanto valia uma volta aceita.)

  `sugestao_mudanca` (`feat/nivel-escolha`) aparece quando o modelo dá outro nível e a pessoa ainda
  não respondeu. Ela só vem depois de 3 tarefas concluídas, recusadas ou puladas desde o nivelamento
  ou a última resposta, e nunca junto com `sugestao_retorno`. `direcao` é `descer` ou `subir`, e
  `motivo` é uma frase curta com o que mais pesou na mudança. A Home abre uma janela, como a de
  abrir uma tarefa, com o motivo e duas saídas (ver `POST .../nivel/mudanca`).

  `sugestao_retorno` é `{ "nivel": { "id", "nome" } }` quando a pessoa voltou depois de 14 dias ou
  mais sem nada na competência e ainda não respondeu: a Home pergunta se ela quer recomeçar um
  nível abaixo (ver `POST .../nivel/retorno`). A ausência sozinha nunca baixa o nível.

  As respostas das recomendações da competência (GET e POST) trazem os mesmos campos. As de uma
  sub-trilha (concluir, recusar, pular, refazer, desfazer) trazem o nível em uso em `nivel` e, na
  `feat/nivel-escolha`, também `nivel_atual`, `sugestao_retorno` e `sugestao_mudanca`. Quando algo
  disso muda, o front atualiza a lista, refaz a trilha se o nível mudou e abre a janela se houver
  sugestão (`pages/Home.jsx`, sem fechar uma tarefa ou cartão aberto).

### POST `/api/usuarios/me/competencias/{competencia_id}/nivel/retorno`
Resposta à sugestão de volta (`sugestao_retorno`). Branch `feat/nivel-rf` do back-end.

- **Corpo:** `{ "aceitar": true | false }`.
- `true`: o nível sugerido passa a ser o nível em uso, e as tarefas ainda não começadas são
  trocadas. Depois de 3 tarefas, o modelo pode sugerir voltar ao nível de antes (`sugestao_mudanca`).
  Na `feat/nivel-rf`, ele valia até 3 tarefas concluídas e o nível voltava sozinho. `false`: nada
  muda, e a sugestão só volta depois de outra ausência.
- **200** o mesmo que o POST das recomendações, com `nivel_atual` e `sugestao_retorno: null` ·
  **400** `aceitar` ausente ou não booleano · **404** competência não escolhida ·
  **409** não há sugestão pendente

### POST `/api/usuarios/me/competencias/{competencia_id}/nivel/mudanca`
Resposta à sugestão do modelo de nível (`sugestao_mudanca`). Branch `feat/nivel-escolha` do back-end.

- **Corpo:** `{ "aceitar": true | false, "para": 2 }`. `para` (opcional) é o nível que a pessoa viu.
- `true`: o nível sugerido passa a ser o nível em uso, e as tarefas ainda não começadas são
  trocadas. `false`: o nível continua, e a sugestão pode voltar depois de mais 3 tarefas.
- **200** o mesmo que o POST das recomendações, com `nivel_atual` e `sugestao_mudanca: null` ·
  **400** `aceitar` não booleano ou `para` fora de 1 a 4 · **404** competência não escolhida ·
  **409** não há sugestão pendente, ou ela mudou desde que a pessoa a viu (nada é gravado)

### PUT `/api/usuarios/me/competencias`
Substitui a seleção inteira da pessoa do token. A operação é atômica e idempotente.

- **Corpo:** `{ "competencia_ids": [5, 10] }`: IDs existentes, positivos e sem repetição.
  `[]` remove todas as escolhas. A API não limita a quantidade.
- Competências tiradas da lista ficam inativas, mas as avaliações não são apagadas.
  Escolher a mesma competência de novo reativa a seleção e permite retomar uma avaliação aberta.
- **A ordem da lista não é guardada:** `usuario_competencia` não tem coluna de prioridade,
  e a resposta e o GET vêm ordenados por ID. Por isso a tela `/competencias` envia, por
  enquanto, só a prioridade 1 (`ENVIADAS` em `src/pages/Competencias.jsx`).
- **200** a seleção atual, no mesmo formato do GET
- **400** JSON inválido, IDs repetidos ou inexistentes (a seleção anterior fica) · **409** conflito

### POST `/api/usuarios/me/competencias/{competencia_id}/nivelamento`
Inicia o nivelamento da competência ou retoma o que já está aberto. A competência precisa
estar escolhida e ativa. Uma nova avaliação pega, para cada habilidade, a primeira questão
com 2 ou mais alternativas (pela `ordem`, com o ID como desempate) e guarda a pontuação
máxima de cada uma. Questões cadastradas depois não entram numa avaliação já aberta.

- **Sem corpo.**
- **201** avaliação criada · **200** avaliação aberta retomada:
  ```json
  {
    "avaliacao_id": 12, "competencia_id": 5, "status": "em_andamento",
    "questoes": [{
      "id": 3, "habilidade_id": 20, "enunciado": "...", "instrucoes": null,
      "ordem": 1, "tempo_estimado_min": 15,
      "alternativa_escolhida_id": 7,
      "alternativas": [{ "id": 7, "texto": "...", "ordem": 1 }]
    }]
  }
  ```
  Questões em ordem de habilidade. `alternativa_escolhida_id` só aparece nas já respondidas.
  Pontuações e justificativas nunca são enviadas.
- **404** competência inexistente ou não escolhida (ou escolha inativa)
- **409** nivelamento já concluído (não reabre sozinho), reavaliação aberta, alguma habilidade
  sem questão completa, ou pontuação máxima total igual a zero

### PUT `/api/usuarios/me/nivelamentos/{avaliacao_id}/questoes/{tarefa_id}/resposta`
Grava a alternativa escolhida numa questão da avaliação. A resposta pode ser trocada até a
conclusão. O servidor registra os pontos, mas não os devolve.

- **Corpo:** `{ "alternativa_id": 7 }`
- **200** `{ "avaliacao_id", "tarefa_id", "alternativa_id" }`. Reenviar a mesma alternativa
  depois de concluir também devolve 200.
- **400** corpo inválido ou alternativa de outra questão
- **404** avaliação de outra pessoa/inexistente, ou questão fora da avaliação
- **409** avaliação fechada (concluída ou cancelada)

### POST `/api/usuarios/me/nivelamentos/{avaliacao_id}/concluir`
Fecha o nivelamento: exige resposta em todas as questões, soma os pontos e calcula
`percentual = total × 100 / máximo` (2 casas). O nível é o da faixa do percentual
(tabela de `/api/niveis`). Grava o resultado na avaliação e no progresso da pessoa
naquela competência. Chamar de novo devolve o resultado já salvo.

- **Sem corpo.**
- **200** `{ "avaliacao_id", "competencia_id", "status": "concluida", "pontuacao_total",
  "pontuacao_maxima", "percentual_pontuacao", "nivel": { "id", "nome" } }`
- **404** avaliação de outra pessoa ou inexistente
- **409** questões sem resposta, avaliação cancelada ou pontuação inconsistente

## Usuários

### GET `/api/usuarios/me`
Dados da pessoa do token e o perfil de prática do cadastro. Ainda só na branch `feat/random-forest`
do back-end (não publicada). Nunca devolve a senha.

- **Sem corpo.**
- **200** `{ "id", "nome", "email", "papel", "perfil": { "ambiente", "tempo", "faixa_tempo", "recursos",
  "interlocutores", "atualizado_em" } }`. `tempo` vem como foi gravado (`ate_15_min`, `15_a_45_min`,
  `mais_45_min`); `faixa_tempo` é a faixa do recomendador (1, 2 ou 3; `null` se o valor não tem faixa).
  `perfil` é `null` para conta sem perfil.
- **401** token ausente/expirado ou conta inativa
- **No front:** `AuthContext` busca a conta a cada token. O nome da Home e do admin vem daqui, e `/admin`
  só abre para `gestor` e `admin` (`RotaProtegida papeis`). Se a rota faltar (back-end antigo, 404) ou a
  rede falhar, o front segue como antes: nome guardado no cadastro e `/admin` protegido só pelo 403 da API.
- O tempo é o escolhido no cadastro. Nenhuma rota o altera, e as de recomendação usam sempre o do perfil.

### PATCH `/api/usuarios/{usuario_id}/papel`
Muda o papel de um usuário. Só admin. Vale na hora, inclusive para tokens já emitidos.
Nenhuma conta vira admin automaticamente: o primeiro admin é promovido no servidor com
`flask --app run definir-perfil <email> admin` (ver `db/README.md` do back-end).

- **Corpo:** `{ "papel": "usuario" | "gestor" | "admin" }`
- **200** `{ "id", "papel" }` · **400** papel inválido · **404** usuário não encontrado

---

## O que a API ainda não tem

Útil antes de prometer uma tela. Algumas dessas tabelas já existem no banco, mas sem rota:

- **Prioridade das competências escolhidas:** veja o PUT acima.
- **Editar o perfil de prática** depois do cadastro (`perfil_usuario`; há histórico em `historico_perfil`).
- **Executar ou responder atividades práticas** (tabelas `execucao`, `execucao_questao`, `resposta_atividade`).
- **Recomendações** fora das tarefas por sub-trilha (`atividade_embedding`; as tarefas gravadas em `recomendacao` já têm
  rotas: ver `recomendacao-tarefas.md`), **feedback de atividade** para leitura (`feedback_atividade`),
  **trilhas** (`trilha`) e **progresso** para leitura (`progresso_usuario`
  é gravado pela conclusão do nivelamento, mas não tem rota de consulta).
- **Reavaliação** de uma competência já nivelada (o banco tem o tipo `reavaliacao`, mas nenhuma rota abre uma).
- Recuperação de senha, refresh de token, login social, notificações, histórico, busca.
- **CORS:** sem `flask-cors`. O front publicado fora do proxy do Vite não consegue chamar a API.
