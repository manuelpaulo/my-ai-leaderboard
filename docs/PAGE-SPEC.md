# Página do ranking — especificação a partir da maquete

Dec 6, 2026 · @Ze

Esta especificação descreve a página de um ranking gerado pelo my-ai-leaderboard, tal como aparece na maquete do ranking do pelicano com o tema Galeria.

## Estrutura

A página é uma só coluna centrada, com largura máxima de 1280 px, e seis blocos por esta ordem:

1. **Cabeçalho:** marca, título do ranking, autor, data, selos e navegação.
2. **Classificação e destaque:** a tabela de concorrentes à esquerda e o artefacto vencedor num cartão escuro à direita.
3. **Galeria:** uma grelha de miniaturas do teste escolhido.
4. **Comparador às cegas:** dois artefactos lado a lado e três botões de voto.
5. **Três cartões:** custo e tempo, evolução da família e metodologia.
6. **Rodapé:** créditos do teste, licença dos dados e "Feito com my-ai-leaderboard".

A navegação do cabeçalho liga às âncoras `#classificacao`, `#galeria`, `#comparar` e `#metodologia`.

## Componentes

| Bloco | Mostra | Dados que usa |
| --- | --- | --- |
| Cabeçalho | Logótipo (bicicleta em traço), título "Os meus testes", linha "@autor · atualizado a … · 3 testes, 6 concorrentes", selo do nível ("N2 · Reproduzível", azul), selo "Dados de exemplo" (amarelo), quatro links de navegação; "Comparar às cegas" em botão escuro | `title`, `author`, data do build, número de testes e concorrentes, nível de confiança |
| Classificação | Título do teste, chips para trocar de teste, tabela com posição, ícone colorido com a letra do concorrente, nome, configuração, barra de intervalo (faixa clara + ponto laranja ao centro) e % de vitórias; o 1.º lugar tem fundo rosado; nota "Ordenado pelo limite inferior do intervalo. A falha conta como derrota." | Concorrentes, limites inferior e superior da estimativa, taxa de vitórias |
| Destaque | Cartão escuro com "Destaque · 1.º lugar", o artefacto vencedor em grande sobre fundo branco, nome, linha técnica (interface, esforço, tentativa, tempo, custo) e botão laranja "Comparar com outro →" | Artefacto e `run.json` do vencedor |
| Galeria | "Galeria · \<teste>", nota "Primeira tentativa de cada concorrente · selection: first", grelha de cartões com miniatura, nome e tempo; a falha aparece como "Falhou — esgotou os tokens sem SVG" | Artefactos por concorrente, estado da tentativa, `selection` |
| Comparador | Contorno laranja de 2 px, contador "Julgaste N de 30 pares · nomes revelados no fim", dois painéis A e B, botões "← A é melhor", "↓ Empate", "B é melhor →" e a dica do teclado | Pares sorteados, contagem de julgamentos |
| Custo e tempo | Lista concorrente · custo · tempo, com a falha indicada | `usage.cost_usd`, `latency_s` |
| Evolução | Linha laranja de vitórias por versão (v1 a v4) da mesma família, último ponto a escuro | Resultados do mesmo teste por versão |
| Metodologia | Tentativas, seleção, juízes, âncoras, modo de execução, declarações e link "Ver em airankingaggregator.com →" | `methodology.md`, `disclosures` |

## Interações

- **Chips de teste:** três botões (Pelicano · SVG, Cozy Lisbon · 3D, Orçamentos · resposta certa). O escolhido fica escuro, com `aria-pressed`, e muda o título da galeria.
- **Voto no comparador:** cada botão soma um julgamento (até 30) e passa ao par seguinte. Na maquete os três botões fazem o mesmo; no produto gravam A, B ou empate em `judgments.jsonl`.
- **Teclado:** ← A melhor, ↓ empate, → B melhor. Está indicado na página, mas a maquete ainda não o implementa.
- **Miniaturas da galeria:** cada cartão é um link para o comparador.
- **Destaque:** "Comparar com outro →" leva ao comparador.
- **Foco:** contorno azul de 3 px em links e botões quando se navega com o teclado.
- **Alvos de toque:** botões com pelo menos 44 px de altura; os do comparador com 48 px.

## Tokens visuais

O tema Galeria usa um fundo cinza claro, cartões brancos e uma única cor de destaque, o laranja.

| Token | Valor | Onde |
| --- | --- | --- |
| Fundo | #F4F5F7 | Página |
| Superfície | #FFFFFF | Cartões |
| Tinta | #16181D | Texto principal, botões escuros, cartão de destaque |
| Texto secundário | #5B616E | Notas e legendas |
| Destaque | #FF5A36 | Ponto da barra, contorno do comparador, botão do destaque, linha da evolução |
| Destaque claro | #FFD3C7 / #FFF4F0 | Faixa do intervalo / fundo do 1.º lugar |
| Linhas | #DDE0E6 / #EDEEF2 | Separadores |
| Selo de nível | #E3EEFF com texto #1D4FB8 | "N2 · Reproduzível" |
| Selo de exemplo | #FFF1D6 com texto #7A4B00 | "Dados de exemplo" |
| Falha | #9A2A12 | "Falhou" na galeria |
| Foco | #2F6FEB | Contorno de foco |
| Títulos | Space Grotesk 500/700 | Títulos e números de posição |
| Texto | Inter 400/500/600 | Todo o resto |
| Cantos | 20 px cartões, 16 px painéis, 12 px botões, 999 px chips | — |
| Espaço | 24 px entre blocos, 28 px dentro dos cartões | — |

O destaque é o único ajuste exposto (`accent`), com três opções: laranja #FF5A36, azul #2F6FEB e verde #12A150.

## Telemóvel

Abaixo de 640 px de largura, a página passa a uma coluna e a classificação muda de forma.

- **Classificação:** cada linha fica com posição, ícone + nome + configuração e % de vitórias; a barra de intervalo desce para uma segunda linha, a toda a largura. O título de coluna "Força estimada e intervalo" desaparece.
- **Cartões:** margem interior de 18 px e cantos de 16 px.
- **Margens da página:** entre 12 e 32 px, conforme a largura do ecrã.
- **Título do teste:** entre 26 e 34 px, conforme a largura.
- **Blocos lado a lado:** classificação e destaque, os painéis A e B e os três cartões finais empilham-se quando não cabem.
- **Galeria:** colunas automáticas de pelo menos 180 px.
- **Navegação e chips:** passam à linha seguinte quando não cabem.

## Dados de exemplo e lacunas

Os dados da maquete são fictícios: seis concorrentes chamados Modelo A a F, com vitórias entre 12% e 74%, tempos e custos inventados, e pelicanos desenhados à mão em SVG.

- [ ] Ligar o ajuste `accent` às cores: hoje está declarado, mas o laranja está escrito diretamente no código.
- [ ] Implementar as teclas ← ↓ → no comparador.
- [ ] Gravar o voto (A, B ou empate) e revelar os nomes no fim da sessão.
- [ ] Mostrar as tentativas 2 e 3 na galeria quando `selection` não é `first`.
- [ ] Desenhar os modos dos testes 3D e com resposta certa: os chips mudam o título, mas a galeria continua a mostrar pelicanos.
- [ ] Modo escuro do tema Galeria.
- [ ] Logotipos reais dos laboratórios (via models.dev) em vez das letras.
