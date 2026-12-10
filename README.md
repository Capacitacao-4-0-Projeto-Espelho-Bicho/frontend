# Front-end: Capacitação 4.0 (Projeto Espelho)

Front-end em React + Vite. Telas de login e cadastro integradas à API Flask (SCRUM-60).

## Rodando

Pré-requisito: Node 18+.

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. Em desenvolvimento, as chamadas para `/api` são repassadas pelo proxy do Vite (`vite.config.js`) para a API no Render: `https://capacitacao-4-0-api.onrender.com` (documentação das rotas em `/dev`). Não precisa rodar o back-end no seu computador.

**Rotas do back-end:** [`docs/backend-api.md`](docs/backend-api.md) resume todas as rotas da API (o que cada uma faz, corpo, respostas, quem pode chamar e o que ainda falta), conferidas no código do back-end. Leia antes de integrar uma tela nova.

**Trilhas, sub-trilhas e tarefas:** [`docs/trilhas.md`](docs/trilhas.md) explica a hierarquia (trilha = competência, sub-trilha = habilidade, tarefa = passo prático), os nomes de cada nível na tela, no código e na API, de onde vem cada dado e como a Home mostra os dois níveis.

O Render gratuito dorme depois de 15 minutos sem uso. A primeira chamada pode levar até 1 minuto: o login e o cadastro mostram "Conectando ao servidor…" nesse caso, e a tela de login já manda uma chamada leve para acordá-lo assim que abre.

Para usar um back-end rodando no seu computador, crie um `.env.local` com:

```
VITE_API_ALVO=http://localhost:5000
```

`VITE_API_BASE` (no `.env`) só é necessário quando o front for publicado fora do Vite, para chamar a API direto. Nesse caso o back-end precisa liberar CORS para o domínio do front.

## Estrutura

```
src/
  services/api.js        cliente HTTP (fetch, token JWT, tratamento de erro)
  services/auth.js       rotas /api/auth/register e /api/auth/login
  services/catalogo.js   competências, habilidades (sub-trilhas) e níveis
  services/atividades.js listar e cadastrar atividades (tarefas práticas)
  services/nivelamento.js competências escolhidas pela pessoa e o questionário de nivelamento
  context/AuthContext.jsx estado de login compartilhado (useAuth), incluindo as competências escolhidas
  pages/Competencias.jsx escolha das 3 competências, em ordem de prioridade, depois do primeiro login
  pages/Nivelamento.jsx  nivelamento da competência da trilha (uma pergunta por tela), logo depois da escolha
  styles/nivelamento.css estilo do nivelamento (dentro do layout do login)
  styles/competencias.css estilo da escolha de competências (dentro do layout do login)
  pages/Admin.jsx        painel admin em /admin: cadastro e lista de tarefas práticas
  components/FormularioAtividade.jsx, TabelaAtividades.jsx  partes do painel admin
  hooks/useCatalogo.js   carrega o catálogo do painel admin uma única vez
  hooks/useTrilha.js     trilha da Home: competência escolhida + habilidades dela (sub-trilhas)
  hooks/useVistasTrilhas.js  caminho e progresso das outras trilhas escolhidas, para o carrossel
  data/trilhas.js        monta trilha -> sub-trilhas -> tarefas a partir da API (modelo de tarefas provisório)
  data/missaoDemo.js     tarefas escritas à mão da habilidade 20 e listas fixas (motivos, tempo por dia)
  constants/atividade.js opções, validação e payload do cadastro de tarefas
  styles/admin.css       estilo do painel admin (sobre o tema escuro da Home)
  components/            LayoutAuth, PainelCeu, Campo, IconesSociais, RotaProtegida
  assets/                imagens (cérebro do painel)
  constants/perfil.js    opções dos campos de perfil do cadastro
  pages/                 Login, Cadastro, Home
  styles/home.css        estilo da Home (Figma "HOME PAGE", SCRUM-78)
  components/Trilha.jsx  caminho da Home (SVG, nós e troféu clicáveis), usado nos dois níveis
  components/CarrosselTrilhas.jsx  trilhas escolhidas lado a lado, com setas para rolar entre elas
  components/IconesHome.jsx  ícones, nós e troféu da Home em SVG
  styles/global.css      tokens de cor e estilo
```

## Pendências

- **Painel admin (`/admin`):** abre para qualquer pessoa logada, porque o login só devolve o token e a API não tem `GET /me` nem o papel no JWT. Quem não é gestor/admin recebe 403 ao publicar, e a tela mostra a mensagem. Quando o papel estiver disponível, esconder a rota de quem não tem permissão. Cada tarefa é enviada com uma questão fixa de autoavaliação (1 a 4), porque `POST /api/atividades` exige questões e alternativas, e a duração (`duracao_min`) é derivada do tempo escolhido (15/30/60). A coluna "Status" do design ficou de fora: a API não tem esse dado.
- **Sessão expirada:** chamadas autenticadas que voltam 401/422 apagam o token e levam ao login com aviso (`services/api.js`).
- **Escolha de competências (`/competencias`):** depois do login, quem ainda não tem competências escolhidas (`GET /api/usuarios/me/competencias` devolve `[]`) escolhe 3 das competências de `GET /api/competencias`, da maior para a menor prioridade. A Home confere o mesmo e manda para essa tela quem ainda não escolheu. Como **o back-end ainda não guarda a ordem** (`usuario_competencia` não tem coluna de prioridade e o GET devolve a lista ordenada por ID), por enquanto só a prioridade 1 é enviada em `PUT /api/usuarios/me/competencias`; as outras duas ficam só na tela. Quando o back-end guardar a prioridade (ex.: coluna `prioridade` preenchida pela posição em `competencia_ids` e GET ordenado por ela), basta trocar `ENVIADAS` para `ESCOLHAS` em `pages/Competencias.jsx`.
- **Nivelamento (`/nivelamento`):** depois de salvar as competências, a pessoa responde ao nivelamento da prioridade 1 (uma pergunta por habilidade, rotas `/api/usuarios/me/.../nivelamento`). O resultado define o nível de partida da trilha na Home. A pessoa pode deixar para depois, e a Home convida a voltar enquanto o nivelamento não estiver concluído. **O banco inicial não tem questões de nivelamento:** enquanto gestor ou admin não cadastrarem uma questão para cada habilidade (`POST /api/tarefas`, ainda sem tela no painel admin), a API devolve 409 e a tela avisa que o nivelamento ainda não está pronto (a trilha começa no nível 1).

- **Opções do cadastro:** os valores enviados em `constants/perfil.js` seguem o Figma. A API aceita qualquer texto de até 30 caracteres nesses campos; a lista oficial ainda precisa ser fechada com o back-end.
- **CORS:** a API ainda não usa `flask-cors`. Em desenvolvimento não faz falta (o proxy do Vite chama a API pelo servidor), mas é necessário antes de publicar o front.
- **Home:** montada a partir do Figma (SCRUM-78). Histórico, configurações e busca mostram "em breve" porque o backend ainda não tem essas rotas. O nome do usuário vem do JWT ou do e-mail do login, até existir uma rota de perfil.
- **Trilha da Home (trilha -> sub-trilhas -> tarefas):** do nível mais alto ao mais baixo. A **trilha** é a competência que a pessoa escolheu (a primeira de `GET /api/usuarios/me/competencias`). As **sub-trilhas** são as habilidades dessa competência (`GET /api/competencias/{id}/habilidades`; o banco tem de 3 a 6 por competência) e são os nós do caminho; o troféu no fim fecha a trilha. Tocar numa sub-trilha entra nela: um painel próprio mostra as **tarefas** (discos verdes, num quadro com borda) e a medalha fecha a sub-trilha; no nível da trilha os discos são azuis e o troféu fecha a trilha. A sub-trilha aberta fica na URL (`/?subtrilha=<id da habilidade>`), então o "voltar" do navegador ou do celular, o botão "Voltar à trilha principal" e o item Home do menu levam de volta à trilha. As sub-trilhas abrem em ordem, cada uma depois do fechamento da anterior. O nível de partida vem do nivelamento concluído (sem ele, nível 1). **Provisório:** o back-end ainda não tem as tarefas nem rotas de trilha ou progresso, então cada sub-trilha usa o modelo de 6 tarefas de `data/trilhas.js` com o nome da habilidade (a habilidade 20 usa as tarefas escritas à mão) e o progresso fica só na memória da tela. Se uma competência vier sem habilidades, a Home mostra 4 sub-trilhas genéricas com um aviso.
