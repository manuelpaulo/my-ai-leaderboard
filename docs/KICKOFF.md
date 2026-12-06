# Arranque da sessão: versão mínima para os convites

Escrito a 06/12/2026 pela sessão do scor.es, a pedido do dono (@Ze), para a primeira sessão de trabalho neste repositório. Responde-lhe sempre em português de Portugal. Código, comentários, README e docs são em inglês (ver CLAUDE.md).

## 1. Contexto

- **O dono mantém o scor.es**, um agregador de rankings de modelos de IA (benchmarks públicos, Laravel, `/home/scores/web/scor.es/public_html`). Vai enviar convites a testers e embaixadores do scor.es e quer pôr neles um link para este repositório. A ideia é dar a quem faz experiências algo novo e útil: publicar o seu próprio ranking.
- **Este repositório é o my-ai-leaderboard:** uma ferramenta open source para cada pessoa publicar os seus "vibe tests" como site estático, num formato aberto (pelicanos em SVG, cenas Three.js, música, jogos).
- **O agregador airankingaggregator.com** é um projeto separado, para mais tarde.
- Desenho completo: `docs/SPEC.md`. Página do ranking: `docs/PAGE-SPEC.md`. Maquete (tema Galeria): `docs/mockup/pelican-gallery/Main.dc.html`, com dados de exemplo. Regras fixas: `CLAUDE.md`. Lê os quatro antes de propor seja o que for.

## 2. Objetivo desta primeira fase: versão mínima para os convites

A fase 1 da spec (schema completo, 16 critérios, 3 temas, kit para redes, README com GIFs automáticos, 5 rankings de exemplo) são semanas de trabalho. Quem recebe o convite não precisa disso tudo: precisa de fazer uma coisa do princípio ao fim em poucos minutos. Nesta fase constrói só isto:

| O tester faz | O que tem de existir |
|---|---|
| 1. Cria o seu ranking a partir de um modelo pronto | `npx create-my-ai-leaderboard --template pelican`: gera uma pasta com `ranking.yaml`, os pelicanos de exemplo (marcados como exemplo) e `methodology.md` |
| 2. Mete os seus próprios resultados | Importer de pasta: um ficheiro por concorrente (`fable.svg`, `sol.svg`…) passa a tentativas em `runs/<teste>/<concorrente>/<n>/` com `run.json` (estado, hash SHA-256 do artefacto) |
| 3. Julga às cegas | Comparador local: dois SVG sem nomes, lados sorteados, ~10% de pares repetidos com os lados trocados, teclas ← A / ↓ empate / → B, botões com 48 px de altura; grava cada voto em `judgments.jsonl` e revela os nomes no fim |
| 4. Verifica e gera o site | `validate` (schema da spec `ranking/0.1`, erros claros; falha o build se algo faltar) e `build` (página igual à maquete, tema Galeria: classificação ordenada pelo limite inferior do intervalo, destaque do 1.º, galeria, comparador, custo/tempo se existir, metodologia, rodapé com crédito ao teste) |
| 5. Publica | Workflow de GitHub Actions que publica o site no GitHub Pages do próprio tester |
| 6. Percebe o que é | README em inglês (e `README.pt.md`): uma frase, uma captura ou GIF do comparador, os passos acima como arranque rápido, licença e créditos |

Regras que já se aplicam nesta fase (da spec):
- Uma falha (`failed`, `refused`, `timeout`, `invalid`, `truncated`) é um resultado e perde contra qualquer tentativa válida.
- `selection` (`first` por omissão) aparece na página.
- A metodologia não se pode tirar da página.
- O selo "Dados de exemplo" aparece sempre que os dados são os do template.
- Estimativa simples e honesta: Bradley-Terry com intervalos (ou outro método com intervalos, justificado). Nada de números sem incerteza.
- Acessibilidade: contraste AA, o comparador usa-se só com teclado, cada artefacto tem texto alternativo. Funciona no telemóvel: abaixo de 640 px, a barra de intervalo desce para uma segunda linha.
- SVG de terceiros pode trazer scripts: mostra-o de forma segura (`<img>` ou iframe com sandbox), nunca inline sem limpeza.

## 2a. Pensado para agentes desde o início

O dono, 06/12/2026: "desenhar pensado para agentes desde o início". Muitos testers vão pedir ao seu agente (Claude Code, Codex, Cursor…) para fazer o trabalho: "corre o teste do pelicano nestes modelos, importa e publica". Tudo o que um humano faz pela CLI, um agente tem de conseguir fazer sem ajuda, e o formato tem de deixar claro o que foi feito por um agente.

- **CLI sem perguntas interativas obrigatórias.**
  - Cada comando aceita todos os dados por flags e tem `--yes` / `--no-input`.
  - Tem `--json` para saída legível por máquina e `--dry-run` onde altera ficheiros.
  - Os códigos de saída são estáveis e documentados.
  - Pode ser idempotente: correr duas vezes não estraga nada.
- **Erros que um agente consegue corrigir.** `validate --json` devolve uma lista de erros com o caminho do campo, a regra violada e uma sugestão concreta ("falta `selection` em tests[0]; valores: first | best_of_n | author_pick").
- **Schema publicado.** JSON Schema de `ranking.yaml`, `run.json` e `judgments.jsonl` no pacote e num URL estável, para o agente o ler antes de escrever ficheiros.
- **Instruções para o agente dentro de cada ranking criado.**
  - O template gera um `AGENTS.md` (lido por Codex, Cursor e outros) e um `CLAUDE.md` curto que aponta para ele.
  - Explicam como adicionar um concorrente, gravar uma tentativa, importar, validar e publicar, com os comandos exatos.
  - O próprio repositório também tem `AGENTS.md`.
- **Documentação legível por máquinas.** `llms.txt` na raiz da documentação e páginas em Markdown simples.
- **Proveniência honesta.**
  - Uma tentativa gerada através de um agente grava `interface: agent:<nome>@<versão>` e as definições conhecidas.
  - Uma tentativa em que o agente apenas copiou um ficheiro que o humano gerou noutro sítio grava a interface real.
  - O agente nunca sobe o nível de evidência: sem respostas brutas da API e hashes, não é N2.
- **O voto humano é humano.**
  - Um agente pode preparar sessões, importar e publicar, mas nunca grava julgamentos como `human:`.
  - Se julgar, é `llm:<modelo>@<sha do prompt>`, e isso fica fora desta fase (juiz LLM).
  - O comparador grava `judge` a partir de quem está ao teclado, e a CLI recusa `--judge human:` em modo `--no-input`.
- **Mais tarde, não agora:** um servidor MCP com as mesmas operações da CLI (o scor.es já tem um, em `/mcp`) e um tipo `runner` para o agente correr testes por API (fase 3 da spec). Desenha a CLI para que o MCP seja só uma camada fina por cima.

Critério extra de "pronto": um agente (Claude Code numa pasta vazia, só com o README do pacote) faz os passos 1, 2, 4 e 5 do quadro acima sem perguntas e sem ajuda humana. Só o passo 3 (julgar) fica para a pessoa.

## 3. Fora desta fase (não construir agora)

- Temas Arcade e Editorial (só Galeria).
- Categorias além de `svg`: 3D, música, vídeo e testes com resposta certa.
- Kit para redes (grelha PNG, MP4, Open Graph).
- Juiz LLM.
- Nível N3 e atestações.
- Registos de modelos, testes e critérios como repositórios próprios: nesta fase o teste do pelicano e os critérios usados podem viver dentro do repositório.
- O agregador, a votação, a Arena.
- Plug-ins além do mínimo (importer de pasta, validator de SVG, renderer de SVG, judge do comparador). Desenha os manifestos como diz a spec, mas não construas o sistema de plug-ins de terceiros se não for preciso.

## 4. Critério de "pronto para os convites"

Alguém de fora, sem ajuda, numa máquina limpa com Node LTS, faz os passos 1 a 5 e acaba com uma página publicada no GitHub Pages. Prova:
- Faz tu este percurso de raiz numa pasta vazia, usando o pacote como um tester o usaria.
- Tira capturas da página gerada a 1920, 1000, 780 e 400 px e confirma que bate com a maquete.
- Corre o Lighthouse ou equivalente: 90 ou mais em desempenho e acessibilidade é a meta.

Depois o dono experimenta uma vez, antes de o repositório passar a público.

## 5. Tecnologia e servidor

- **Onde corre:** a ferramenta corre no computador do tester e no GitHub Actions; o resultado são ficheiros estáticos. Nada disto precisa de correr no servidor em produção.
- **Porque não PHP aqui:** o dono perguntou se podia ser só PHP. Para a ferramenta, não: os testers usam `npx`, o PHP não vem instalado em Mac e Windows, e o GitHub Pages não corre PHP. **O agregador (fase 4, no servidor do dono) pode e deve ser PHP/Laravel**, como o scor.es. Não o construas agora.
- **Leveza:** o dono quer que não seja pesado. A spec diz pnpm monorepo, TypeScript, Astro. Antes de adotar o Astro ou qualquer dependência grande:
  - diz quanto pesa (`node_modules`, tempo de instalação via `npx`);
  - compara com uma alternativa mais leve (por exemplo um gerador próprio com templates simples);
  - recomenda uma e justifica.

  O `npx create-my-ai-leaderboard` deve instalar depressa.
- **Servidor de desenvolvimento** (VPS Ubuntu): 4 CPUs, 7,6 GB de RAM (cerca de 5 GB livres), cerca de 19 GB livres em disco, partilhado com o scor.es em produção.
  - Node 22 em `/home/coder/.nvm/versions/node/v22.23.2/bin`, com corepack (pnpm via `corepack enable` ou `corepack pnpm`). Não há `gh`.
  - Não corras builds pesados em paralelo nem processos que fiquem a correr: o scor.es está em produção na mesma máquina.
- **Navegador para capturas:** existe um Chromium headless com Playwright em `/home/scores/web/scor.es/public_html/.scor-es/browser-qa/runtime` (`PLAYWRIGHT_BROWSERS_PATH=.../runtime/browsers`). Podes usá-lo para capturas; não instales outro sem perguntar.

## 6. Regras de trabalho

- **Primeiro o plano.** Antes de escrever código, mostra ao dono:
  - o plano por passos;
  - a escolha de tecnologia com o peso;
  - a estrutura de pastas;
  - uma estimativa de esforço.

  Espera pelo OK.
- **Git:**
  - Repositório: github.com/manuelpaulo/my-ai-leaderboard, **privado** até o dono decidir.
  - Commits pequenos, por pacote. Cada mensagem acaba com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Nunca `git add .`: adiciona ficheiros pelo nome.
  - **Nunca faças push sem o dono pedir.** Acesso ao GitHub já existe: o utilizador `coder` tem a chave SSH `~/.ssh/github` (conta manuelpaulo), ligada a `github.com` em `~/.ssh/config`. O remote `origin` = `git@github.com:manuelpaulo/my-ai-leaderboard.git` (privado) já está configurado. Testar com `ssh -T git@github.com` (responde "Hi manuelpaulo!") e `git ls-remote origin`. Nunca mostrar, copiar nem alterar a chave. Não há `gh` CLI; operações da API do GitHub (criar PR, mudar visibilidade, Pages) pede ao dono que as faça no site.
  - Atenção: a chave dá acesso a **todos** os repositórios da conta, incluindo o do scor.es. Só faças push para `origin` deste repositório.
- **Segredos:** nunca mostres chaves nem passwords. O dono não deve colar chaves no chat.
- **Custos:** nenhuma chamada a modelos de IA pagos (por exemplo para gerar pelicanos reais ou para um juiz LLM) sem dizer o modelo e o custo e ter o OK do dono.
- **Dados:** os dados de exemplo ficam sempre marcados como exemplo. Nunca apresentes resultados inventados de modelos reais como reais: na maquete os concorrentes chamam-se Modelo A a F por isso.
- **Créditos:** o teste do pelicano é de Simon Willison; crédito na página e no README. Não copies artefactos publicados por outras pessoas no X sem autorização (questão em aberto da spec).
- **Pastas:**
  - Não toques em `/home/scores/web/scor.es` (outro projeto, em produção).
  - `/home/scores/web/airankingaggregator.com/public_html` fica reservado ao futuro site do agregador. Não publiques lá nada sem o dono pedir.
  - Os documentos originais em `public_html/docs` são cópias destes. Diz ao dono para os apagar depois de confirmares que estão aqui.
- **Antes de dizeres que uma mudança visual está feita, tira as capturas** (1920, 1000, 780, 400 px) e olha para elas.
- **Erros:** se um teste ou build falhar, diz e mostra o erro; não o escondas.

## 7. Quando terminares esta fase

Entrega ao dono:
- o que existe;
- como experimentar (os comandos exatos);
- o que ficou de fora;
- a lista de passos para tornar o repositório público.

O link para os convites do scor.es é tratado na sessão do scor.es, não aqui.
