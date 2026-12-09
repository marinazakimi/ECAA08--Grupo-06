# Etapa 04 — Simulador Gráfico de Relações da Planta (`SCADA · AgroDrone`)

Módulo 4 da disciplina **ECAA08 — Arquitetura de Sistemas SCADA** (UNIFEI), desenvolvido pelo **Grupo 06** sobre a planta do **Drone Agrícola de Pulverização** (Estação de Solo de preparo/abastecimento de calda + Unidade Embarcada em voo).

---

## 1. Visão Geral e Aderência à Planta (Grupo 06)

O simulador modela o sistema físico e lógico do drone agrícola como uma **relação binária** $R \subseteq V \times V$, em que:

- **Vértices ($V$)** representam componentes reais e estados operacionais do projeto SCADA · AgroDrone, identificados pelas tags ISA 5.1 da planta:
  - `EST_TNQ` (`EST_LT_01`) — Tanque de Calda da Estação de Solo
  - `EST_ABAST` (`EST_PMP_01` / `EST_XV_01`) — Skid de Abastecimento
  - `DRN_RES` (`DRN_LT_01`) — Reservatório Embarcado do VANT
  - `DRN_PMP` (`DRN_PMP_01` / `DRN_PT_01`) — Bomba de Pulverização e Pressão
  - `DRN_BIC` (`DRN_XV_01` / `DRN_FT_01`) — Válvulas Seccionadoras, Bicos e Fluxômetro
  - `DRN_BAT` (`DRN_ET_01`) — Bateria LiPo 14S
  - `DRN_NAV` (`DRN_GPS_01` / `DRN_ZT_01`) — Controlador GNSS RTK & Altitude LiDAR
  - `SCADA_SRV` (`RTU / HMI`) — Servidor SCADA de Intertravamento e Telemetria
- **Arestas direcionadas ($R$)** representam fluxos de calda, alimentação elétrica, comandos de atuação, telemetria e transições operacionais — incluindo **auto-laços** $(v, v)$ e **pares bidirecionais** $(u, v) \land (v, u)$.

---

## 2. Funcionalidades Implementadas

1. **Cenários Pré-configurados da Planta:**
   - **Planta Completa:** grafo realista de operação do drone com auto-laços e pares bidirecionais.
   - **Ordem Parcial:** hierarquia causal de permissivos ($u \preceq v$), satisfazendo Reflexividade, Antissimetria e Transitividade, com ramos incomparáveis (`EST_TNQ` e `DRN_BAT`).
   - **Ordem Total:** sequência linear dos estados da missão (`S0_SOLO` $\le$ `S1_ABAST` $\le$ `S2_DECOL` $\le$ `S3_PULV` $\le$ `S4_POUSO`).
   - **Equivalência:** partição por subsistema físico (Reflexiva, Simétrica e Transitiva).
2. **Edição Dinâmica em Tempo Real:**
   - Inclusão e remoção de novos vértices ($V$) e arestas direcionadas ($R$), incluindo atalho para auto-laços $(u, u)$ e pares bidirecionais $(u \leftrightarrow v)$.
   - Matriz de Adjacência $M_R$ interativa: clicar em qualquer célula alterna a presença de $(u, v)$ em $R$.
   - Botões de **Fecho Reflexivo**, **Fecho Simétrico** e **Fecho Transitivo (Warshall)**.
3. **Análise Matemática Instantânea de $R$:**
   - Verificação em tempo real de **Reflexiva**, **Simétrica**, **Antissimétrica**, **Transitiva** e **Total (Conexa)**.
   - Classificação automática em **Ordem Total**, **Ordem Parcial** ou **Nenhuma das anteriores** (com indicação adicional de Relação de Equivalência quando aplicável).
   - Listagem exata dos pares que **atendem** e que **violam** cada propriedade, com botão para destacar as evidências e arestas ausentes diretamente no grafo.
4. **Renderização SVG Clara e Interativa:**
   - Auto-laços projetados radialmente para fora do centroide do grafo.
   - Arestas bidirecionais separadas por curvas quadráticas simétricas com rótulos próprios.
   - Destaque de vizinhança no hover/seleção, arraste livre de vértices (`drag-and-drop`) e controles de zoom.

---

## 3. Divisão de Arquivos por Integrante (Grupo 06)

| Integrante | Responsabilidade | Arquivos |
|---|---|---|
| **Arthur** | Modelo de domínio e dados do Drone Agrícola | `etapa-04-relacoes/data/drone-relacoes.json`<br>`etapa-04-relacoes/js/domain-model.js` |
| **Caique** | Motor matemático de análise de relações e fechos | `etapa-04-relacoes/js/relations-engine.js` |
| **Luis Felipe** | Renderizador SVG interativo do grafo direcionado | `etapa-04-relacoes/js/graph-renderer.js` |
| **Marina** | Interface HTML/CSS, integração e documentação | `etapa-04-relacoes/index.html`<br>`etapa-04-relacoes/css/styles.css`<br>`etapa-04-relacoes/js/app.js`<br>`etapa-04-relacoes/README.md` |

---

## 4. Execução Local e Publicação Estática (GitHub Pages)

- O módulo utiliza apenas **HTML, CSS e JavaScript puro (ES5/ES6 sem bundler)**, com caminhos relativos e *fallback* embutido para o JSON caso seja aberto diretamente via `file://`.
- **Uso local:** abra `etapa-04-relacoes/index.html` diretamente no navegador ou sirva a raiz do repositório com qualquer servidor HTTP estático.
- **GitHub Pages:** basta manter a pasta `etapa-04-relacoes/` na raiz do repositório junto com `assets/` e acessar `<url-do-pages>/etapa-04-relacoes/`.

