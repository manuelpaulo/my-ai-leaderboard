# Spec v0 — rankings pessoais de IA e agregador

Dec 5, 2026 · @Ze

## Objetivo e princípios

Cada criador publica o seu ranking num repositório próprio, num formato aberto; um agregador lê esses rankings e compara-os numa escala por categoria. Hoje, os testes que circulam no X usam escalas e condições diferentes e não se comparam entre si.

O framework open source chama-se **my-ai-leaderboard**; o agregador vive em **airankingaggregator.com**. Ligar um ranking ao agregador é opcional: cada site pode desligar-se ou publicar para outro agregador que leia o mesmo formato.

&#91;embedded content: visão geral · 3 registos, 1 repositório por criador, 1 agregador\]

Os registos dão a todos os rankings o mesmo vocabulário; o agregador só compara o que estiver ligado a eles, e os votos ficam fora da escala.

### Princípios

- **O ranking são dados; a página é uma vista.** O criador mantém ficheiros num repositório; o site e o `ranking.json` saem deles.
- **Normalização por construção.** Três registos partilhados (modelos, testes, critérios) dão IDs estáveis; só o que estiver ligado a eles entra nas comparações globais.
- **A moeda comum são pares.** Notas, estrelas e ordenações viram comparações "A melhor que B" dentro do mesmo teste, critério e juiz.
- **Declarar em vez de proibir.** Escolher a melhor tentativa, ter acesso antecipado ou patrocínio é permitido, desde que fique declarado.
- **Falhas são resultados.** Uma tentativa sem artefacto válido conta como derrota.
- **Votos não mexem nos modelos.** A comunidade vota nos rankings; a escala dos modelos sai só dos julgamentos.
- **O gosto conta, às cegas.** A preferência geral julgada às cegas entra no índice; critérios pessoais ficam na página do autor.
- **Nada corre fora de sandbox.** O agregador nunca executa plug-ins e mostra artefactos só em iframes isolados, noutro domínio.

### Fora da v0

- Contas, base de dados ou serviço alojado do lado do criador.
- Um índice único de 0 a 100 que junte categorias diferentes.
- Execução por API, que entra na fase 3.

## Conceitos

Nove termos chegam para descrever qualquer ranking.

| Termo | Definição |
| --- | --- |
| Concorrente | Um modelo numa configuração concreta: ID, versão, interface, fornecedor e definições. Pode ser humano (`human:<id>`). |
| Teste | Prompt exato, condições e categoria. Vem do registo (`canon/<categoria>/<nome>@<versão>`) ou é próprio. |
| Tentativa | Uma execução de um teste por um concorrente, com estado (`ok`, `failed`…) e, se correr bem, artefactos. |
| Artefacto | Ficheiro produzido (SVG, HTML, MIDI, vídeo, render, texto), identificado pelo seu SHA-256. |
| Critério | O que se avalia. É local, ou liga-se a um critério do registo com `maps_to`. |
| Julgamento | Uma avaliação registada: par, nota, ordenação ou comparação com a resposta certa, com o juiz identificado. |
| Âncora | Artefacto de referência de um teste do registo, gerado uma vez e misturado às cegas nas sessões de julgamento. |
| Ranking | O que um criador publica: concorrentes, testes, critérios, tentativas e julgamentos. |
| Registo | Repositório público e versionado de modelos, testes ou critérios, mantido por pull requests. |

## Formato do ranking

Um ranking é uma pasta com `ranking.yaml`, as tentativas e os julgamentos; o build gera o site e o `ranking.json` que o agregador lê.

```text
meu-ranking/
├── ranking.yaml        configuração (abaixo)
├── ranking.lock        plug-ins fixados por versão e hash
├── methodology.md      metodologia em texto livre (obrigatória)
├── prompts/            prompts dos testes próprios
├── keys/               respostas certas dos testes que as têm
├── runs/<teste>/<concorrente>/<n>/
│   ├── run.json        estado, uso, tempo, nível de evidência
│   └── artefactos      .svg, .html, .mid, .mp4…
└── judgments.jsonl     um julgamento por linha
```

### ranking.yaml

```yaml
spec: ranking/0.1
title: "Os meus testes"
author: { x: "@exemplo", github: "exemplo" }
license: { data: CC-BY-4.0, artifacts: CC-BY-4.0 }
disclosures:
  early_access: []                     # laboratórios que deram acesso antecipado
  sponsored: false
  affiliation: null

contenders:
  - id: fable-api-high
    model: anthropic/claude-fable-5-2  # ID do registo de modelos
    interface: api                     # api | chat-app | agent:<nome>@<versão>
    provider: anthropic
    settings: { effort: high }
  - id: sol-app
    model: openai/gpt-6.2-sol
    interface: chat-app

tests:
  - use: canon/svg/pelican-bicycle@1   # do registo: comparável com outros rankings
    attempts: 3
    selection: first                   # first | best_of_n | author_pick
  - id: cozy-lisbon                    # teste próprio
    prompt: prompts/cozy-lisbon.md
    category: 3d-webgl
    conditions: { one_shot: true, single_file: true, max_followups: 0 }
    validators: [html-single-file, no-network]
    attempts: 1
    selection: first
  - id: orcamentos-obra                # teste com resposta certa
    prompt: prompts/orcamentos.md
    category: ground-truth
    answer_key: keys/orcamentos.csv
    metric: mape                       # erro percentual absoluto médio
    attempts: 1
    selection: first

criteria:
  - id: preferencia
    maps_to: canon/overall.preference
  - id: pelicanidade
    maps_to: canon/visual.subject_fidelity
  - id: corre-sem-erros
    maps_to: canon/artifact.runs_clean
    judge: auto:html-console@2
  - id: piada                          # sem maps_to: só conta nesta página
    scale: { kind: ordinal, min: 0, max: 5 }

judging:
  mode: blind-pairwise
  anchors: auto                        # mistura âncoras do registo nas sessões
  repeat_pairs: 0.1                    # 10% dos pares voltam com os lados trocados

page:
  blocks: [hero, gallery, compare, table, cost, evolution, methodology, disclosures]

weights: { preferencia: 2, pelicanidade: 1, piada: 1 }  # total pessoal; o agregador ignora
```

### Campos obrigatórios

| Campo | Regra |
| --- | --- |
| `spec`, `title`, `author` | O autor tem pelo menos uma conta: X, GitHub ou Bluesky. |
| `license` | Sem licença, o agregador lista o ranking mas não guarda cópias. |
| `disclosures` | Tem de existir, mesmo vazio. |
| `contenders[]` | `model` do registo (ou `human`) e `interface`. |
| `tests[]` | `use`, ou `prompt` + `category`; sempre `attempts` e `selection`. |
| `criteria[]` | Pelo menos um; sem `maps_to`, o critério é local. |
| `judging.mode` | `blind-pairwise`, `rating`, `ordering` ou `key`. |
| `page.blocks` | Opcional; `methodology` não se pode tirar. |
| `weights` | Opcional; serve só o total pessoal. |

### run.json

Uma tentativa tem um destes estados: `ok`, `failed`, `refused`, `timeout`, `invalid` ou `truncated`.

```json
{
  "test": "canon/svg/pelican-bicycle@1",
  "contender": "fable-api-high",
  "attempt": 1,
  "status": "ok",
  "started_at": "2026-12-05T18:02:11Z",
  "prompt_sha256": "<sha256 do prompt enviado>",
  "artifacts": [{ "path": "pelican.svg", "sha256": "<sha256>", "type": "svg" }],
  "usage": { "input_tokens": 31, "output_tokens": 2840, "reasoning_tokens": 9120, "cost_usd": 0.21 },
  "latency_s": 48.2,
  "evidence": { "level": "N2", "raw": "raw/response.json", "transcript_url": null }
}
```

### judgments.jsonl

Um julgamento por linha: um par, uma nota ou uma comparação com a resposta certa.

```text
{"type":"pair","test":"canon/svg/pelican-bicycle@1","criterion":"preferencia","judge":"human:x/@exemplo","a":"fable-api-high#1","b":"sol-app#1","winner":"a","blind":true,"left":"b","at":"2026-12-05T19:10:00Z"}
{"type":"rating","test":"cozy-lisbon","criterion":"piada","judge":"human:x/@exemplo","target":"sol-app#1","value":4}
{"type":"key","test":"orcamentos-obra","judge":"key:keys/orcamentos.csv","target":"fable-api-high#1","metric":"mape","value":0.083}
```

## Concorrentes e testes

Dois concorrentes só são o mesmo se coincidirem em modelo, versão, interface, fornecedor e definições; um teste só compara rankings se vier do registo.

### Identidade do concorrente

| Campo | O que guarda |
| --- | --- |
| `model` | ID do registo de modelos, que parte do [models.dev](https://github.com/anomalyco/models.dev): base aberta (MIT) que separa os factos do modelo dos de cada fornecedor. |
| `snapshot` | Versão ou data do modelo, quando o fornecedor a expõe; senão, a data da tentativa. |
| `interface` | `api`, `chat-app` ou `agent:<nome>@<versão>`. A app de chat tem instruções de sistema próprias, por isso conta como outro concorrente. |
| `provider` | Quem serviu o modelo: o laboratório, um intermediário como o OpenRouter, ou uma máquina local. |
| `settings` | Esforço de raciocínio, temperatura, ferramentas ligadas e hash das instruções de sistema. |
| `human` | Concorrente humano de referência: o próprio Bach num teste de corais, um ilustrador no pelicano. |

### Testes do registo e testes próprios

- Um teste do registo tem ID e versão (`canon/svg/pelican-bicycle@1`), prompt exato com SHA-256, autor, licença, categoria, condições e validadores.
- Mudar uma palavra do prompt cria uma versão nova; versões diferentes nunca se misturam.
- Um teste próprio declara os mesmos campos e escolhe a categoria da lista abaixo.
- Condições declaráveis: `one_shot`, `max_followups`, `single_file`, `no_network` e `time_limit_s`.
- Um teste com resposta certa traz `answer_key` (ficheiro) e `metric` (por exemplo, erro percentual).

### Testes com variáveis

Um teste famoso perde valor quando todos os modelos o fazem bem; um molde com variáveis gera variantes novas a cada ronda.

- Exemplo: `Generate an SVG of a {animal} riding a {vehicle}`, com as listas de valores no registo.
- O registo sorteia as variantes de cada ronda e guarda-as até à publicação dos resultados.
- Simon Willison desaconselha usar o pelicano para comparar modelos, mas continua a achá-lo útil para comparar versões da mesma família ([post de julho de 2026](https://simonwillison.net/2026/jul/16/kimi-k3)).
- Já existe um benchmark neste formato: o de [Tom Gally](https://gally.net/temp/20251107pelican-alternatives/index.html), com prompts `Generate an SVG of [A] [doing] [B]` ([apresentação](https://simonwillison.net/2025/Nov/25/llm-svg-generation-benchmark/)).
- O desenho cruzado também mede contaminação: o estudo de [Dylan Castillo](https://dylancastillo.co/posts/pelicanmaxxing.html) cruzou 8 animais com 6 veículos e não encontrou sinal de treino dirigido ao pelicano ([resumo](https://simonwillison.net/2026/Jul/22/)).

### Categorias v0

As comparações entre rankings só acontecem dentro da mesma categoria.

| Categoria | Artefactos típicos |
| --- | --- |
| `svg` | Ilustração em SVG |
| `image` | Imagem gerada |
| `html-ui` | Página ou componente HTML |
| `3d-webgl` | Cena Three.js ou WebGL |
| `browser-game` | Jogo no browser |
| `music` | Partitura, MIDI, MusicXML ou áudio |
| `video` | Vídeo ou animação |
| `blender` | Script e render de Blender |
| `writing` | Texto |
| `ground-truth` | Tarefas com resposta certa |

## Critérios do registo v0

A v0 tem 16 critérios; um critério local só entra nas comparações entre rankings se apontar para um deles com `maps_to`.

| Critério | Família | Escala | Juízes | Entre rankings |
| --- | --- | --- | --- | --- |
| `artifact.parses` | Validade | binária | auto | sim |
| `artifact.runs_clean` | Validade | binária | auto | sim |
| `instruction.adherence` | Instrução | pares ou 1–5 | humano, LLM | sim |
| `instruction.completeness` | Instrução | % de uma checklist | humano, auto | sim |
| `answer.error` | Instrução | métrica do teste, menor é melhor | chave | só no mesmo teste |
| `overall.preference` | Qualidade | pares às cegas | humano, LLM | sim |
| `visual.aesthetics` | Qualidade | pares ou 1–5 | humano, LLM | sim |
| `visual.subject_fidelity` | Qualidade | pares ou 1–5 | humano, LLM | sim |
| `spatial.coherence` | Qualidade | pares ou 1–5 | humano, LLM | sim |
| `creativity.originality` | Qualidade | pares | humano | sim |
| `motion.quality` | Modo | pares | humano | sim, em `video`, `3d-webgl` e `browser-game` |
| `game.playable` | Modo | binária + pares | humano, auto | sim, em `browser-game` |
| `audio.musical_grammar` | Modo | erros contados + 1–5 | auto, humano | sim, em `music` |
| `cost.usd` | Custo | USD, menor é melhor | auto | só com mesmo teste, configuração e fornecedor |
| `latency.s` | Custo | segundos, menor é melhor | auto | só no mesmo ambiente de execução |
| `tokens.reasoning` | Custo | tokens | auto | só com mesmo teste e configuração |

"Entre rankings" quer dizer entre rankings da mesma categoria; nada se compara entre categorias.

- Cada critério do registo traz definição de uma frase, escala, direção, juízes aceites, versão e um artefacto de exemplo por nível ("isto é um 2, isto é um 4").
- Um critério local, sem `maps_to`, aparece na página do autor e no total pessoal, nunca no agregador.
- Critérios novos entram por proposta pública no repositório do registo.

## Julgamento e escalas

O autor pode usar qualquer escala; para comparar, o agregador usa só pares dentro do mesmo teste, critério e juiz.

### Escalas e juízes

| Escala | Forma |
| --- | --- |
| `binary` | Sim ou não |
| `ordinal` | `min`, `max` e um rótulo por nível |
| `continuous` | Valor com `unit` e `direction` |
| `pair` | A, B ou empate |
| `ordering` | Lista do melhor para o pior |
| `key` | Erro face à resposta certa, na `metric` do teste |

Há quatro tipos de juiz: `human:<conta>`, `llm:<modelo>@<sha do prompt do juiz>`, `auto:<plug-in>@<versão>` e `key:<ficheiro>`.

### Protocolo às cegas

1. O comparador mostra dois artefactos do mesmo teste, sem nomes, em posições sorteadas.
2. O juiz escolhe A, B ou empate, critério a critério.
3. Cerca de 10% dos pares voltam mais tarde com os lados trocados, para medir a coerência do juiz.
4. As âncoras do registo entram misturadas, sem aviso.
5. Cada decisão grava a posição, a hora e se o juiz viu os nomes.

### LLM como juiz

- Modelo e prompt fixos; cada par é julgado nas duas posições e a justificação fica guardada.
- Para contar entre rankings, o juiz não pode ser da mesma família de nenhum concorrente desse teste.
- Há precedente: Simon Willison pôs o GPT-4.1 Mini a escolher entre pares de pelicanos, cerca de 500 confrontos por 18 cêntimos, e montou uma classificação ao estilo Elo ([palestra](https://www.ai.engineer/talks/YpY83-kA7Bo-llm-pelican-benchmark)).

### Seleção e falhas

- `first` conta a primeira tentativa; `best_of_n` diz que o autor escolheu a melhor de n; `author_pick` é escolha livre. O valor aparece na página e no agregador.
- Uma tentativa `failed`, `refused`, `timeout`, `invalid` ou `truncated` perde contra qualquer tentativa válida e empata com outras falhas.
- Assim, um modelo que gasta os tokens a pensar e não entrega o ficheiro desce no ranking, em vez de desaparecer dele.

## Níveis de confiança e sinais de método

O nível diz quão certo é que o artefacto saiu do modelo tal como está; só o N3 se chama verificado.

| Nível | Exige | No agregador |
| --- | --- | --- |
| N0 · Declarado | Só imagens ou vídeos do resultado | Listado, fora da escala |
| N1 · Documentado | Artefactos originais, prompt exato, link da conversa e `selection` | Entra na escala |
| N2 · Reproduzível | Corrido pela CLI via API, com parâmetros, respostas brutas e hashes | Entra; qualquer pessoa pode repetir |
| N3 · Verificado | Corrido em CI público, com atestação de proveniência assinada | Entra, com selo de verificado |

- O N3 usa as atestações de artefactos do GitHub Actions (`actions/attest`), verificáveis por qualquer pessoa com `gh attestation verify` ([documentação](https://docs.github.com/actions/security-guides/using-artifact-attestations-to-establish-provenance-for-builds)). Nos planos gratuitos só funcionam em repositórios públicos, que é o que o N3 exige.
- A assinatura do autor prova quem publicou, não como o ficheiro foi gerado. Um recibo assinado pelo runner do próprio autor também não prova geração.

### Sinais de método

- Julgamento às cegas.
- Todas as tentativas reportadas (`selection: first`).
- Âncoras incluídas.
- Número de juízes e a coerência de cada um, medida nos pares repetidos.
- Declarações de interesse preenchidas.
- Repetições feitas por outras pessoas e a sua concordância com o original.

Os sinais aparecem como selos e somam para a lista "Mais rigorosos" (secção Votação). No modelo estatístico, cada juiz pesa pela sua coerência, não pelo nível do ranking.

## Página do criador

O criador configura a página escolhendo blocos; o conteúdo vem sempre dos dados e a metodologia não se pode tirar.

| Bloco | Mostra |
| --- | --- |
| `hero` | Título, autor, data e nível de confiança |
| `gallery` | Os artefactos de cada teste, com filtro por concorrente |
| `compare` | Dois concorrentes lado a lado: vídeo sincronizado, áudio A/B, HTML vivo num iframe isolado |
| `table` | Resultados por critério, com o intervalo de incerteza |
| `cost` | Custo, tokens e tempo, quando existem |
| `evolution` | O mesmo teste ao longo das versões de uma família |
| `methodology` | Gerada dos metadados, mais o texto de `methodology.md` |
| `disclosures` | Acessos antecipados, patrocínios e afiliações |

- Sem texto em `methodology.md`, o build avisa e o agregador marca o ranking como incompleto.
- O tema (cores, tipo de letra) pode vir de um plug-in; o conteúdo não.

### Kit para redes

O kit faz parte do núcleo, porque é o que poupa tempo aos criadores logo no primeiro dia.

- Grelha PNG com os artefactos de um teste e os nomes por baixo.
- Vídeo MP4 lado a lado, com legendas, pronto para o X.
- Imagens Open Graph por página, para os links aparecerem com pré-visualização.

## Design do site gerado

Cada site gerado sai bonito sem esforço do criador: o tema de origem põe os artefactos à frente, funciona no telemóvel e carrega depressa.

&#91;embedded content: layout da página de um ranking · 8 zonas, 3 de artefactos\]

No telemóvel, as zonas empilham-se pela mesma ordem e o comparador mostra A e B um de cada vez.

### Requisitos

- **Artefactos primeiro.** O destaque, a galeria e o comparador ocupam o primeiro ecrã; tabelas e metodologia vêm depois.
- **Pensado para o telemóvel.** O comparador passa a deslizar entre A e B e a galeria cai para uma coluna.
- **Rápido.** Páginas estáticas, imagens otimizadas e artefactos interativos carregados só quando entram no ecrã. Meta: 90 ou mais no Lighthouse, em desempenho e em acessibilidade.
- **Claro e escuro.** Os dois modos seguem a preferência do sistema do visitante.
- **Acessível.** Contraste AA, comparador usável só com o teclado (← A melhor, → B melhor, ↓ empate) e texto alternativo em cada artefacto.
- **Partilhável.** Cada teste e cada comparação têm URL próprio e imagem Open Graph gerada.
- **Laboratórios reconhecíveis.** Cada concorrente aparece com o logótipo do laboratório, servido pelo [models.dev](https://github.com/anomalyco/models.dev).

### Temas

- Três temas de origem: Galeria (fundo neutro, para SVG e imagem), Arcade (escuro e vibrante, para jogos e 3D) e Editorial (sóbrio, para música e texto).
- O criador ajusta cores, tipo de letra e cantos com tokens em `ranking.yaml`, sem tocar em código.
- O agregador usa o mesmo sistema de design, para que os sites do ecossistema pareçam da mesma família.

```yaml
theme:
  preset: gallery      # gallery | arcade | editorial
  accent: "#ff5a36"
  font: Inter
  radius: 12
```

## Repositório open source e README

O repositório é a montra do projeto: o README mostra o resultado no primeiro ecrã e leva alguém a publicar o primeiro ranking em poucos minutos.

### Estrutura do repositório

```text
my-ai-leaderboard/
├── packages/
│   ├── spec/        JSON Schema e tipos
│   ├── cli/         create, import, judge, validate, build
│   ├── site/        temas de origem e blocos de página
│   └── plugins/     importers, validators, renderers e judges oficiais
├── examples/
│   ├── pelican/     o exemplo do README e do arranque rápido
│   ├── threejs/
│   └── music/
├── docs/            guia, spec e como escrever plug-ins
└── .github/         workflows que geram as capturas e os GIFs do README
```

Os registos de modelos, testes e critérios vivem em repositórios próprios, com regras de contribuição suas. Licenças: Apache-2.0 para o código, CC0 para a spec e os registos, CC-BY por omissão para os dados dos rankings.

### O README, de cima para baixo

1. **Topo:** logótipo, uma frase e um GIF do comparador às cegas a funcionar, gravado do exemplo do pelicano.
2. **Selos:** licença, versão, estado do CI e número de rankings publicados.
3. **Como funciona:** três passos num diagrama — importar, julgar às cegas, publicar.
4. **Porque se comparam:** um gráfico que passa de notas a pares e de pares a uma escala comum.
5. **Galeria:** capturas de três rankings de exemplo (SVG, Three.js e música), cada uma com link para o site ao vivo.
6. **Arranque rápido:** os comandos até ao primeiro site no GitHub Pages.
7. **Níveis de confiança:** a escada de N0 a N3 num gráfico.
8. **Plug-ins:** os quatro tipos e o link para o guia.
9. **Contribuir:** como propor testes e critérios aos registos.
10. **Licença e créditos,** a começar pelo pelicano de Simon Willison.

### Regras para os gráficos

- **Mermaid sempre que der.** O GitHub desenha diagramas a partir de blocos de código `mermaid` no próprio README, por isso ficam editáveis como texto ([documentação](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams)).
- **Claro e escuro.** Cada imagem tem as duas versões, trocadas com o elemento `<picture>` e `prefers-color-scheme` ([documentação](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/quickstart-for-writing-on-github)).
- **Sempre atuais.** Capturas e GIFs são gerados pelo CI a partir dos exemplos.
- **Autoexplicativos.** Cada gráfico tem um título que diz a conclusão, poucas palavras e texto alternativo.
- **Pré-visualização social.** Imagem de 1280 × 640 px, com menos de 1 MB, no visual do topo do README ([documentação](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)).
- **Língua.** README em inglês, com uma versão em português ao lado (`README.pt.md`).

## Plug-ins v1

A v1 tem quatro tipos de plug-in e mais nenhum; cada tipo a mais seria um segundo produto para manter.

| Tipo | Faz | Exemplos |
| --- | --- | --- |
| `importer` | Converte o que o criador já tem em tentativas | Pasta com um ficheiro por modelo, export de uma app de chat, CSV |
| `validator` | Aplica as regras de um teste a cada artefacto | HTML num só ficheiro, SVG sem scripts externos, jogo que expõe `window.score` |
| `renderer` | Mostra um tipo de artefacto na página e no comparador | SVG inline, iframe para HTML e Three.js, leitor MIDI, vídeo |
| `judge` | Produz julgamentos | Comparador cego, LLM como juiz, erros de consola, regras de harmonia com music21, chave de respostas |

Ficam no núcleo, fora dos plug-ins: validação do schema, build do site, kit para redes e exportação para `ranking.json` e para o [Every Eval Ever](https://evalevalai.com/projects/every-eval-ever/), o formato aberto de resultados de avaliação da EvalEval Coalition. O tipo `runner`, para execução por API e em CI, chega na fase 3.

### Manifesto

```json
{
  "name": "html-console",
  "version": "2.0.1",
  "type": "judge",
  "media": ["html-ui", "3d-webgl", "browser-game"],
  "measures": ["canon/artifact.runs_clean"],
  "runtime": "node",
  "needs": { "network": false, "browser": true }
}
```

- O `ranking.lock` fixa cada plug-in por versão e hash; cada julgamento grava a versão do plug-in que o produziu.
- Plug-ins em TypeScript correm no processo; os outros falam JSON por stdin/stdout, o que abre a porta a Python e Blender.
- Tudo o que executa artefactos corre num contentor sem rede e com limite de tempo.
- O agregador nunca executa plug-ins: lê os resultados e mostra os artefactos em iframes isolados, noutro domínio.

## Agregador

O agregador lê os rankings publicados, converte todos os julgamentos em pares e estima uma escala por categoria, com a incerteza à vista.

### Fluxo

1. **Descobrir.** Um registo público de rankings, mantido por pull requests, lista os URLs; o agregador lê o `ranking.json` de cada um.
2. **Validar.** Schema, licença, hashes dos artefactos, autoria (link de volta na conta do X, GitHub ou Bluesky) e atestações N3. Guarda uma cópia imutável de cada versão.
3. **Converter.** Dentro de cada teste, critério e juiz, notas e ordenações viram pares. Uma ordenação de n concorrentes conta como uma observação Plackett-Luce, não como n(n−1)/2 pares independentes.
4. **Estimar.** Um modelo Bradley-Terry hierárquico por categoria estima a força de cada concorrente, a severidade de cada juiz e o poder de discriminação de cada teste. Notas absolutas usam um modelo de Rasch de múltiplas facetas.
5. **Mostrar.** Cada categoria aparece ordenada por uma estimativa conservadora (o limite inferior do intervalo), com o número de rankings e de julgamentos por trás.

### Âncoras

- Para cada teste do registo, o registo guarda os artefactos de dois ou três concorrentes de referência, gerados uma vez em N3.
- O comparador cego mistura-os nas sessões de todos os criadores; assim, todos os rankings partilham concorrentes sem custo extra.
- Um juiz que ordena as âncoras ao contrário do consenso perde peso.
- Sem concorrentes em comum, a comparação fica vazia; nada é imputado.
- Há precedente: o [Epoch Capabilities Index](https://epoch.ai/benchmarks/eci) junta mais de 50 benchmarks numa escala e infere a dificuldade de cada um a partir dos modelos testados em vários.

### Vistas

- **Categoria:** a escala, com intervalos.
- **Teste:** a galeria de todos os criadores, ao longo do tempo.
- **Família:** o mesmo teste nas versões sucessivas de um modelo.
- **Ranking e criador:** resultados, sinais de método e discordâncias com o consenso.
- **Playlist:** o visitante escolhe criadores e recebe a escala só com os julgamentos deles.
- **Pesos de um criador:** os pesos pessoais de alguém aplicados aos dados de todos.

### Contaminação e saturação

- Nos testes com variáveis, o agregador ajusta um modelo aditivo (efeito do animal mais efeito do veículo) e assinala combinações que saem melhor do que os componentes preveem.
- Um teste que deixa de distinguir modelos perde peso sozinho, pelo seu poder de discriminação estimado.

### Índice composto e dados abertos

- O índice composto só aparece se o visitante o pedir, com a fórmula publicada; um dado em falta aparece como falta, nunca como zero.
- Há dumps completos em CC-BY, uma API pública e exportação para o Every Eval Ever.

## Votação

A comunidade vota nos rankings, não nos modelos; os votos nunca entram na escala dos modelos.

- **O que se vota:** um voto por conta em cada ranking, sobre se os testes são interessantes e originais. O rigor e o poder de discriminação calculam-se e não vão a votos.
- **Quem vota:** contas do GitHub, X ou Bluesky; contas muito recentes pesam menos.
- **Contagens escondidas:** cada pessoa só vê os totais depois de votar, para evitar o efeito de manada.
- **Contra campanhas:** limite de votos por período e deteção de picos vindos da mesma origem.
- **Duas listas lado a lado:** "Preferidos da comunidade", pelos votos, e "Mais rigorosos", calculada a partir do nível de confiança, do julgamento às cegas, das âncoras, da coerência dos juízes e das repetições.
- **Página inicial:** mostra os rankings em que as pessoas confiam, não "o melhor modelo".
- **Arena (fase 4):** comparações às cegas abertas a todos, com artefactos dos testes do registo cuja licença o permita. Entram como julgamentos de um juiz coletivo.

## Roteiro

Quatro fases; cada uma termina com algo publicável e só se passa à seguinte quando o critério de passagem se cumpre.

&#91;embedded content: roteiro · 4 fases, 3 critérios de passagem\]

Cada fase entrega algo que já se pode publicar; o agregador vem no fim porque só faz sentido com rankings publicados e ligados por âncoras.

### Arranque a frio

- Publicar 5 a 10 rankings de exemplo a partir de testes públicos conhecidos, com crédito e autorização dos autores.
- Oferecer a 3 ou 4 criadores converter em rankings as threads que já publicaram.
- Usar o pelicano como modelo inicial: `npx create-my-ai-leaderboard --template pelican`.

## Questões em aberto e referências

### Questões em aberto

- [ ] Nome do formato e marca curta para o agregador, se se quiser além do domínio.
- [ ] Quem aprova testes e critérios no registo, e com que processo.
- [ ] Autorização para guardar cópias de artefactos publicados no X.
- [ ] Como tratar atualizações silenciosas de modelos com o mesmo nome.
- [ ] Condições para testes com agentes de longa duração: tempo, passos e ferramentas.
- [ ] Se o N1 deve pesar o mesmo que o N2 no modelo estatístico.
- [ ] Publicar a spec em inglês a partir da v0.1.

### Referências

- [Simon Willison: Kimi K3, and what we can still learn from the pelican benchmark](https://simonwillison.net/2026/jul/16/kimi-k3)
- [Simon Willison: resumo do estudo de Dylan Castillo sobre pelicanmaxxing](https://simonwillison.net/2026/Jul/22/) · [estudo original](https://dylancastillo.co/posts/pelicanmaxxing.html)
- [Simon Willison: 2025 in LLMs so far, illustrated by Pelicans on Bicycles](https://www.ai.engineer/talks/YpY83-kA7Bo-llm-pelican-benchmark)
- [Simon Willison sobre o LLM SVG Generation Benchmark de Tom Gally](https://simonwillison.net/2025/Nov/25/llm-svg-generation-benchmark/)
- [models.dev](https://github.com/anomalyco/models.dev)
- [Every Eval Ever](https://evalevalai.com/projects/every-eval-ever/)
- [Epoch Capabilities Index](https://epoch.ai/benchmarks/eci)
- [GitHub Docs: Using artifact attestations to establish provenance for builds](https://docs.github.com/actions/security-guides/using-artifact-attestations-to-establish-provenance-for-builds)
- [GitHub Docs: Creating diagrams](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams)
- [GitHub Docs: Quickstart for writing on GitHub](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/quickstart-for-writing-on-github)
- [GitHub Docs: Customizing your repository's social media preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)
