# Arquitetura e Padrões Técnicos — Referência

Padrões consolidados do sistema. O estado atual (versões, contagens de
colunas, funções mais recentes) vive no `status_projeto_vmc.md` do
Projeto e no próprio código — em caso de dúvida, conferir a fonte real.

## Stack

- **Frontend:** single-page app `index-dev.html` (index oficial desde 07/10/2026), vanilla JavaScript sem
  framework, Chart.js 4.4.1 via jsDelivr com SRI (18.3), `sessionStorage` apenas (localStorage não
  é usado). Sem service worker (removido no Pacote 15.0).
  `admin.html` é arquivo separado e independente.
  **Index oficial (decisão do usuário, 07/10/2026):** o `index-dev.html` é o único
  arquivo de frontend que recebe pacotes, e todo link que o sistema gera ou mostra
  (`SITE_URL` do `Código.js` — convite, redefinição e WhatsApp —, "Voltar ao
  COGNIATIVO" da `privacidade.html`, "página principal" do `admin.html`) aponta
  para ele. O `index.html` só redireciona (`location.replace` levando `?ativar=` e
  `#`; CSP com o hash do script; link de reserva "Se a página não abrir sozinha,
  toque aqui.") para quem tem a raiz do site salva; não é copiado, atualizado nem
  validado. A versão congelada de 05/10/2026 (Pacote 18.8.1) fica na tag `v18.8.1`
  e em `..\VMC-offline\index_18_8_1_consulta.html`.
- **Backend:** Google Apps Script publicado como Web App (`doPost` com
  roteador de ações). Deploy por `clasp push` + `clasp deploy
  --deploymentId` na mesma implantação (URL fixa); `VERSAO_PACOTE` no
  topo do `Código.js`, devolvida pelo `ping` como `versao_pacote`.
- **Dados:** Google Sheets. Planilha global `Sistema_VMC` + uma planilha
  Controle por profissional + uma planilha individual por paciente.
- **Hospedagem:** GitHub Pages (repo público `clinica-vmc`).
- **Scripts administrativos:** Python local (gspread + OAuth) para
  migrações e operações em lote.

## Princípio aditivo (não-negociável)

Colunas nunca são removidas, apenas adicionadas. Funções existentes
nunca são modificadas — apenas estendidas. Cada registro carrega
`versao_formulario`.

Implicações práticas:
- Campo substituído por outro → o antigo continua na planilha, vazio nos
  registros novos; registros antigos permanecem legíveis.
- Texto de `data-item` alterado → itens novo e antigo coexistem no
  Painel. Se a alteração for equivalente (mesmo conteúdo, texto
  refinado), o correto é trocar o `data-item` no HTML **e** migrar as
  planilhas via script Python (referência: Pacote 13.6.9.1) para manter
  os gráficos limpos.
- Seção removida do frontend → colunas **sem dados** são removidas num
  pacote de limpeza, com script de dry-run (ex.: `neg_dist_*` no 15.0).

Chaves técnicas que NÃO podem mudar: `data-grupo`, prefixos de coluna
(`neg_emo_*`, `pos_fis_*`...), IDs de seções/botões, nomes de funções
globais. O que PODE mudar livremente: textos visíveis, cores,
espaçamentos, ordem visual, internals de funções auxiliares.

> **Revisão de 14/09/2026 (ver CLAUDE.md e status):** o princípio aditivo
> passa a valer apenas para contratos de dados vivos. Código, abas e
> colunas sem função são removidos em pacotes de limpeza (ex.: 15.0 —
> `neg_dist_*`, aba `Painel`, funções nunca chamadas, ramos v3, service worker).

## Arquitetura DOM-first

Listas hardcoded duplicando o HTML divergem silenciosamente (41 de 49
grupos divergentes na auditoria do Pacote 2.1). Ler do DOM em runtime:

- `pevConstruirCacheSubitens()` — varre `.auto-group[data-grupo]` uma vez
- `pevObterSubitensGrupo(coluna)` / `pevListarColunasSubitens()`
- Títulos visíveis via `revTituloGrupo()` (Pacotes 6/7)

Regra: prestes a criar um array com textos que já estão no HTML? Pare e
leia do DOM.

## Catálogo de padrões reusáveis

### Modal flutuante `.p5-modal-*`
Criado no Pacote 5; reusado em 9, 11.6, 12.2. Estrutura
overlay → card (role="dialog") → head/body/footer. Fecha por ×, ESC e
clique no backdrop.

### Cadeado de card `.card.locked`
Opacidade + cursor proibido + badge "🔒 Bloqueado". Usado para gating de
primeira vez ("Como Usar", `autoComoUsarLido`) e para a janela lenta (16.4.6).
**Desde o 18.1.1 (02/10/2026) a anamnese pendente não tranca mais nada:** o
Início mostra a faixa clicável `.ini-faixa-anamnese` ("Anamnese pendente —
toque para preencher quando puder.", `abrirModulo('anamnese')`), escondida por
`atualizarMenuConformeSessao` quando `anamnese_preenchida`; o modal `p9Modal`
e a faixa da senha (`.pac-senha-destaque`) saíram.

### Cache 30s (padrão `pev*`)
Para dados do servidor que mudam pouco na sessão (`lerHistorico`,
`lerEscalas`). SEMPRE invalidar após operação de escrita correspondente.
**Todo cache por paciente é descartado no logout** (Pacote 16.5d-3.2, débito
8.28): `descartarCachesPaciente_()`, chamada pela saída única `sairDoSistema()`
(18.3), zera `PEV_STATE` (registros, `carregadoEm`, `invalidado`,
`charts` destruídos), `ESC_HIST_STATE` (inclusive `visaoProfissional`),
`CHK_ENV.chart` e `window._HIST_REGS`. Cache novo por paciente = entrar nessa
função.

### Detecção de veterano
"Paciente tem ≥1 registro = já passou pelo onboarding". Derivar de
`lerHistorico`/`lerEscalas`; zero coluna nova, zero mudança de backend.

### Tintura dinâmica `.esc-tint-*`
Tela recebe classe única via JS; 12 regras CSS por cor (cabeçalho,
progresso, número, hover, seleção, botões, alertas; item funcional
mantém azul). Toda cor nova ganha o conjunto completo.

### Motor de cálculo aditivo (escalas)
`escCalcularEscoreEAlerta` detecta propriedades opcionais do item/escala:
`reverso`, `multiSubescalas`, `criticoLimiar`, `dicotomica`, `naoPontua`,
`condicional` (17.1). Escala nova = entrada no dicionário `ESC_ESCALAS`
(+ branch se necessário) e a entrada gêmea em `ESCALAS_CALCULO` no
`Código.js` (o gabarito `teste_escores.js` e a seção S de `backend_18_5.js`
conferem os dois lados). Nunca reescrever o motor.

**Subescalas genéricas (17.2, URICA):** nada no motor cita o DASS-21 pelo
nome. Propriedades da escala: `multSub` (multiplicador de cada soma; DASS-21
= 2), `subescalasMeta[k] = { sigla, nome, icone, corPrefix, tri? }` (a ordem
das chaves é a ordem de cálculo, de gravação e de tela — a mesma de `sub`
no servidor), `faixasSubescalas` opcional (sem ela, o box mostra a média),
`composto = { chave, sigla, nome, legenda, mais, menos, casas }` (escore
derivado das **médias** das subescalas, gravado em `escore_<chave>`),
`eduGeralDesc` (texto geral no lugar do texto por faixa). Servidor: `min`
(menor valor da resposta; URICA = 1), `multSub`, `siglaSub`, `faixasSub`
opcional, `composto`. Colunas gravadas: `escore_<subescala>` para cada chave
(as três do DASS-21 existem sempre), `escore_<composto>`, e `faixa` com o
resumo textual (`Dep:Leve | Ans:Normal | Est:Normal`; `PC:14 | C:22 | A:19
| M:17 | Prontidão: 7,3`) — montado por `escCamposSubescalas_` no cliente e
por `_escoresDaEscala_` no servidor, com o mesmo formato. Desde o **21.4.6 (1A)**, `salvarEscala` recalcula `_escoresDaEscala_` no servidor (fechando o débito `8.89`) e devolve `escores` no JSON; `HEADERS_ESCALAS` e `COLUNAS_LEITURA_ESCALAS` cobrem `item_01..item_36`, garantindo colunas via `_garantirColunas_(aba, HEADERS_ESCALAS)` inclusive em `profCriarEscala`. No catálogo `ESC_ESCALAS`, toda escala declara `tipoInstrumento` (`'escala_padronizada'`) e `direcaoEscore` (`'maior_pior'` \| `'maior_melhor'` \| `'neutro'`), alimentando o Motor Psicométrico v2 (`escSeriesPsicometricas_`, deltas vs anterior/1ª, mudança de faixa e sequência), exibido exclusivamente quando `ESC_HIST_STATE.visaoProfissional === true`. Âncoras vindas da aba
(`ancora_rotulo`) são lidas em ordem numérica, qualquer faixa (BAI 0–3,
URICA 1–5). A linha do histórico esconde o escore (`escoreOculto`) **antes**
de desenhar subescalas.

**Escala simples com âncoras na aba (17.3, lote A da HumanTrack):** PCL-5,
PSWQ, EAR, AAQ-II, SWLS, MAAS e WBSI são escalas de escore único cujos
itens, instrução e âncoras vivem em `Itens_Instrumentos` (1 `instrucao` +
n `item` + k `ancora_rotulo`, códigos numéricos lidos em ordem). Propriedades
novas do catálogo: `valorMin`/`valorMax` (espelho de `min`/`max` em
`ESCALAS_CALCULO`; sem `opcoes`, o cliente inverte item reverso com
`valorMin + valorMax − bruto`, a mesma conta do servidor) e `mediaPor`
(MAAS = 15: o cabeçalho do resultado mostra "média x,x" ao lado do total;
grava-se só o total). Faixas (`faixas` + `faixasLista`) só onde há fonte
publicada (PCL-5, PSWQ, SWLS); as demais entram sem `faixas`, com a nota e
a direção em `faixasLista`. Todas `soProfissional` e `escoreOculto`; três
pares de cor por família (`trauma`, `bemestar`, `processo`). Carga e
liberação parciais pela tabela genérica `GRADES_SIMPLES` de
`gerar_modelo_itens_17_0.py` / `carga_itens_17_0.py`.

**Liberação universal e molde único das escalas (17.3.1):** toda escala do
catálogo é por liberação do profissional, paciente a paciente: `ESCALAS_MENU`
(servidor) mapeia o código do catálogo ao id de `escalas_liberadas`
(Controle); `INSTRUMENTOS_SO_PROFISSIONAL` são os 20 ids; o cliente
esconde os 20 cartões do menu até `lerItensInstrumento` (sem instrumento)
devolver os liberados — ids do 12.x entram direto, ids da aba só quando a
aba os libera. O cadeado fica dentro do cartão de cada escala na tela do
profissional (`profRenderizarEscalas_` desenha as 20, com ou sem aplicação;
`profCadeadoHtml_` / `profLiberarEscala_`); `profCriarEscala` abre a escala
que o profissional aplicou (`_abrirEscalaParaPaciente_`) e devolve a lista.
Molde do paciente: cartão com `.esc-card-desc` + 3 fichas (itens · tempo ·
recorte), subtítulo "N itens · X a Y minutos · Pensando em …", grade de
opções do 12.x para âncoras da aba (só `opcoesPorItem` empilha), resultado
com escore, faixa, "O que isso significa?" (`descricao`/`sugestao` por
faixa ou `eduGeral*`) e "Sobre a faixa"; `escoreOculto` só na BSS. A
migração única `rodarMigracaoLiberacoes` (20/11/2026, removida depois)
abriu para cada paciente as escalas que ele já tinha respondido.

**Nome original, ficha e tags (17.3.2 piloto em PHQ-9, BDI-II, BSS, AAQ-II,
PCL-5; 17.4 nas outras 15 — as 20 desde 20/11/2026; o menu do paciente é
HTML estático: mudança de nome passa pelo catálogo e pelos cartões):** `nomeCompleto` = nome original em inglês +
(SIGLA) e `nomeTraducao` = tradução em letra menor, mostrada por
`escNomeTraducaoHtml_` nos cinco lugares do nome (cartão do menu, cabeçalho
do preenchimento, resultado, histórico, cartão do profissional). A grade de
opções é `display:grid` com `data-n` colunas (nº de opções do item; celular =
2; `opcoesPorItem` empilha; dicotômica = 2). `ESC_ESCALAS[cod].ficha` guarda
a ficha da escala — `tags`, `descricao`, `tempo`, `populacao`, `usos`,
`interpretacao[]`, `desenvolvedores`, `validacaoBr`, `referencias[]` — como
HTML simples, conteúdo original escrito a partir das publicações e aprovado
pelo usuário (nunca copiado de outra plataforma); `fichaAbrir_` monta o modal
`#fichaModal` com as abas Informações (da ficha), Escalas (gerada do catálogo)
e Questões (itens e opções pela mesma leitura da aplicação; nada da aba entra
no repositório). A busca do profissional (`profBuscaHtml_`,
`profFiltrarEscalas_`) filtra cartões e lista "Nova escala" por sigla, nome,
tradução e chips de tag (união das `ficha.tags`). **Molde de inserção:** escala
nova entra com `nomeTraducao`, `ficha` (com validação brasileira e
referências) e `tags`. A lupa "Minhas respostas" carrega os textos da aba
antes de montar a lista (`rrGarantirTextos_`) e mostra o rótulo da opção.

**Lote B e motor de subescalas (17.5, 20/11/2026):** 25 escalas. Além de `sub`/`multi`/`multSub`/`composto`
(17.2), `ESCALAS_CALCULO` (servidor) e `ESC_ESCALAS` (cliente) aceitam `subMedia: <casas>` (a subescala é a
média dos itens, arredondada — SCS), `composto.dividir` (média das médias — SCS: total de 1 a 5) e `faixas` numa
escala `multi` (OCI-R: a faixa do total entra como `Total:…` antes das subescalas no resumo gravado em `faixa`).
Decimais no resumo com vírgula nos dois lados. Colunas por subescala (`escore_<chave>`) e `item_25`/`item_26`
são aditivas (`_garantirColunas_`). Escala nova de escore simples ou com subescalas entra pelo mesmo caminho do
lote A: `ESCALAS_SIMPLES` nos dois scripts Python (modelo + carga), `INSTRUMENTOS_VALIDOS` + `ESCALAS_MENU` +
`ESCALAS_CALCULO` no servidor, catálogo + cartão estático + `ESC_CARTOES_POR_INSTRUMENTO` + `ESC_HIST_ORDEM` no
cliente, casos no gabarito e listas das suítes (20 → 25).

**Lotes E e F — dependências e compulsões (17.6 e 17.7, 21–22/11/2026):** 35 escalas, todas com ficha. Três acréscimos ao motor, sempre por propriedade do catálogo e espelhados em `ESCALAS_CALCULO` (nenhuma escala é citada pelo nome no cálculo — lição 118):
- **Opções por item fora do BDI-II** (`opcoesPorItem: true` em AUDIT, FTND, G-SAS e DUDIT): cada item tem as suas opções e o **código da opção é o peso** (AUDIT 9/10 e DUDIT 10/11 valem 0, 2 ou 4; FTND com itens de 2 ou 4 opções). Na carga, essas escalas ficam na tabela `ESCALAS_POR_ITEM` de `gerar_modelo_itens_17_0.py` e `carga_itens_17_0.py` (linhas `item` + `opcao`); as demais continuam em `ESCALAS_SIMPLES`. O servidor ordena as opções pelo código.
- **`composto.mediaItens`** (17.6): o composto é a média dos itens pontuados — EAAD e ESTUD (média por subescala com `subMedia` e média geral dos 24 itens, de 1 a 5).
- **`composto.somaItens`** (17.7): o composto é a soma dos itens — EPM (dois fatores por soma + total 20–100) e SAS-LV (cinco fatores pela média + total 33–198).
Escala só de total e sem corte validado (PIUQ-SF-9) segue o molde da MAAS: total, "Como ler" e lista de faixas sem corte; percentis, quando há fonte, vão na ficha. Colunas novas, todas aditivas por `_garantirColunas_`: no 17.6, sete `escore_*` (subescalas e média geral da EAAD/ESTUD, fatores da FTND); no 17.7, `escore_cognitivos`, `escore_comportamentais`, `escore_total_processos`, `escore_perturbacao`, `escore_antecipacao`, `escore_abstinencia`, `escore_ciberespaco`, `escore_uso_excessivo` e `escore_total_sas`. O modelo `docs/escalas/itens_instrumentos_modelo.xlsx` tem 994 posições; o gabarito `scripts/testes/teste_escores.js` cobre os dois lados (397 casos no fechamento do 17.7). Listas que crescem a cada lote: `INSTRUMENTOS_VALIDOS`, `ESCALAS_MENU` (35 códigos → ids) e `ESCALAS_CALCULO` no servidor; catálogo `ESC_ESCALAS`, cartão estático do menu, `ESC_CARTOES_POR_INSTRUMENTO` e `ESC_HIST_ORDEM` no cliente; `backend_17_1_2.js` confere a contagem de ids. **Método, ordem das fontes e scripts-molde** de um lote novo ficam fora do repositório: `..\VMC-offline\METODO_INSERCAO_ESCALAS.md` e `..\scripts_escalas\`. **Ainda sem molde:** ASSIST (matriz de 10 substâncias × 7 perguntas, com saltos — exige extensão do motor e do carregador) e CORE-OM (escore clínico = média × 10, uma linha nova nos dois motores).

### Renderer unificado de resultado (Pacote 12.7.2)
`escRenderizarConteudoResultado(modo)` serve a tela imediata E o modal
do histórico — 1 função, 2 modos. Mudança na tela de resultado é feita
uma vez só.

### Padrão "empréstimo" de função
Função faz várias coisas e você quer uma: chame, capture o output,
desfaça o efeito colateral. Ex.: o gráfico de humor da "Checagem enviada" reusa as
funções do Painel (16.5d-3). (O exemplo antigo — modal "+N" sobre `autoAbrirResumo()` —
saiu no 16.5e: "ver tudo" abre a própria tela de revisão em leitura.)

### Cores neutras para estados compartilhados
Estado com mesmo significado em contextos de cores diferentes usa azul
institucional (ex: pill "Preenchida" nos dois lados do registro).

### Modal > navegação durante um fluxo
Consulta no meio de um preenchimento abre modal sobre a tela atual —
nunca navegar para fora ("voltar pra onde eu estava" confunde).

### Validação completa antes de ação definitiva
Botões que gravam/enviam/excluem só habilitam com TODAS as pré-condições
válidas; ao falhar, alerta amigável + navegação para a seção pendente.
Exclusões permanentes: confirmação dupla digitando a sigla exata.

### Presença (aviso) + carimbo de auditoria (Pacote 13.6; presença sem trava desde o 18.5)
Colunas `editando_quem/editando_desde/editado/editado_por/editado_em`.
A marca de presença é gravada sem await ao abrir a edição e lida em tempo real ao
abrir o modal; limpa ao salvar/cancelar. **Desde o 18.5 ela só avisa** ("<quem>
também está editando este registro"): o botão Editar continua, ninguém é bloqueado,
e a edição é por campo com carimbo (seção "Registro e edição pelo profissional").
Após salvar, a linha mostra "Editado por X em DD/MM HH:MM".

### Telas read-only do profissional
Cards colapsáveis por módulo (`.prof-pv-mod`, chevron rotativo,
`profToggleModulo_()`) — nunca despejar tudo aberto.

### Colunas garantidas em runtime
Padrão `_garantirColunasX_()`: planilhas existentes recebem colunas
novas na primeira operação que precisa delas (aditivo, sem migração).

### Container largo
`body.vmc-largo` (hook em `abrirSecao`) libera `max-width` maior para
telas que precisam (agenda/calendário); demais telas mantêm 800px.

## Registro: estrutura única por etapa (Pacote 16.5d-1)

Em `index-dev.html` o registro de automonitoramento tem **5 seções físicas**,
`sec-auto-sit`, `sec-auto-emo`, `sec-auto-fis`, `sec-auto-pens` e
`sec-auto-comp` (uma por etapa), em vez das 10 antigas. Dentro de cada uma,
os dois tipos de registro são blocos `<div class="auto-tipo" data-tipo="neg|pos">`
que **conservam os ids lógicos de sempre** (`sec-auto-emo-a` = Negativo,
`sec-auto-emo-b` = Positivo) e carregam `data-barra-titulo`/`data-barra-voltar`
do seu tipo. O conteúdo clínico continua no HTML, no bloco do seu tipo
(DOM-first; nenhum array JS com textos).

- `abrirSecao(id)` aceita o id lógico ou o físico: com id lógico, ativa a seção
  física, chama `autoMostrarTipo(secao, bloco)` (mostra só o bloco daquele tipo
  via `hidden`, copia título/voltar para a seção, esconde o cabeçalho cumulativo
  no Positivo) e segue com `topbarAtualizar(físico)` + `progressoParaTela(lógico)`.
- `secaoAtivaId()` devolve o id lógico do bloco visível (ou o id da seção nas
  demais telas); é o que `autoAvancarSequencial`, `fluxoEmAndamento` e
  `fluxoGuardarRascunho` usam. `PROG_REGISTRO_TELAS` contém os 5 ids físicos
  além dos 10 lógicos, e `progressoParaTela` lê o tipo do `data-tipo` da seção
  quando recebe um id físico.
- Coleta (`autoColetarDadosDaSecao`), validação (`autoValidarSecao`),
  `autoTemConteudoNaSecao`, `AUTO_SEC_MAP`, `AUTO_SEQ_*`, `autoFinalizarTipo`,
  a revisão (`revisar*`, 16.5e) e o rascunho continuam trabalhando pelos ids lógicos: cada
  `getElementById('sec-auto-emo-a')` devolve o bloco, que contém exatamente os
  campos e grupos de antes. Payload, chaves de coluna, `AUTO_SEPARADOR`,
  `data-grupo`/`data-item`/`data-tem-likert` e `versao_formulario` não mudam
  (prova: payloads iguais campo a campo antes e depois, relatório do 16.5d-1).
- Um registro pode levar Negativo **e** Positivo (os dois blocos existem sempre
  no DOM); por isso a coleta final percorre os 10 ids lógicos, como antes.
- O cabeçalho cumulativo (`#cabHdr-{etapa}`; v2 desde o 16.5d-3) vive na seção física e é
  renderizado para os dois tipos pelo hook de `abrirSecao` (ver "Registro: interior das 5 etapas").

## Registro: fluxo do paciente a partir do Pacote 16.5c

Desde o 18.1.1 o Início não exige anamnese: "Novo registro" e as escalas abrem
sempre, e a anamnese pendente é só a faixa clicável (ver "Cadeado de card").

**Início → checagem breve (`#sec-auto-passo1`) → página Automonitoramento
(`#sec-automonitoramento`, escolha do tipo, D3) → menu "Suas 5 etapas"
(`#sec-auto-menu`) → 5 etapas → Revisar e Enviar → envio.** A tela "Tipo de
registro" (`sec-auto-passo2`) e os dois menus antigos saíram; a checagem não
tem mais contador ("Etapa 1 de 8" acabou: o trilho `#prog` só conta as 5
etapas, `PROG_REGISTRO_TELAS` com 1–5, e checagem/menu/revisão ficam no fluxo
com valor -1, isto é, sem trilho).

- **Checagem breve (AUT-03):** 5 faixas `.chk-faixa[role=radio]` com número,
  rostinho `i-humor-N` e o nome de `HUMOR_NOMES` (D6: Muito mal · Mal · Mais ou
  menos · Bem · Muito bem — **única fonte** dos nomes do humor, usada por
  checagem, menu, revisão, Meus Registros, modal e visão do profissional; os
  valores gravados continuam 1–5); pílula "Hoje, dd/mm · hh:mm" com "alterar"
  (`chkMostrarCampos`; desde o 16.5d-3 ela já nasce preenchida com a data e a hora
  de agora — `chkAtualizarPill` em `chkAbrir`, `chkEditar` e na troca dos campos,
  contrato v4 item 25); caixa descritiva (`HUMOR_DESC`, textos do catálogo);
  observação com a pergunta fora do campo. Termina em "QUER CONTINUAR?" →
  `chkIniciarNovoRegistro()` (guarda a checagem em `AUTO_STATE.dados`, nada é
  enviado, e abre a página) ou `chkConcluirSoChecagem()` →
  `autoEnviarRegistro({ soChecagem: true })`.
- **Linha "só checagem":** a mesma ação `salvarAutomonitoramento` com apenas
  `data_registro`, `hora_registro`, `humor_nivel`, `humor_observacoes`
  (`neg_preenchido` e `pos_preenchido` vazios); nenhuma coluna nova, `Código.js`
  intocado. Quem lê a linha: Meus Registros mostra o chip "Checagem de humor"
  (`.histc-tipo.chk`) e não oferece a lupa; o Painel de Evolução usa
  `humor_nivel` como em qualquer registro; a revisão nunca é aberta por esse
  caminho. Depois de enviada, `chkMostrarEnviada()` abre AUT-03b
  (`#sec-auto-checagem-enviada`, barra sem voltar) e um novo registro começa
  outra checagem. **AUT-03b desde o 16.5d-3 (§18/§19 da rodada 4, contrato v4
  itens 26–27):** cartão `role="status"` em grade de 24 px — `i-thermometer` +
  HUMOR · rostinho + nome do nível · `i-calendar` + data completa e hora
  (`formatarDataBR` + `autoFormatarHora`, o formato de Meus Registros) · a
  observação em itálico como 4.ª linha só quando houver (D3) — e, abaixo, o
  gráfico "Humor ao longo do tempo" **do Painel, emprestado**: `chkCarregarGrafico()`
  (sem `await`; a confirmação não depende dele) lê o cache `PEV_STATE` ou busca
  `lerHistorico` por `iniLerQuieto` e preenche o cache como o Início faz, escolhe o
  recorte por `pevPeriodoInicial` e chama `chkRenderGrafico(regs)` →
  `pevMontarBlocoHumor('chkEnvCanvas', {…})` + `pevMontarSeletor(periodo)` +
  `pevBindSeletor(contêiner, aoEscolher)` + `pevDesenharHumor(recorte, canvas)`;
  rodapé "Humor médio nos N dias" / "em todos os registros" com a média de
  `pevCalcularResumo` (a mesma string do cartão HUMOR MÉDIO, "2.8" — decisão D4) e
  o chip `HUMOR_NOMES[Math.round(média)]`; estados carregando (legenda sem linha,
  "—"), sem registros no recorte ("Nenhum registro nesse período"), falha
  ("Falha de conexão" + "Tentar de novo"). Estado próprio `CHK_ENV`
  (`periodo`, `chart`, `seq`); nenhuma segunda implementação de gráfico.
- **Página Automonitoramento (AUT-02):** `hubAtualizar()` (chamado por
  `abrirSecao`, e de novo quando `p5VerificarPrimeiraVez` responde) decide:
  aviso D11 + CartõesTipo `.ctipo.bloqueado` (`aria-disabled`) enquanto
  `p5DeveBloquear()` — nenhum registro gravado **e** "Como Usar" não aberto
  nesta sessão (`sessionStorage.autoComoUsarLido`, gravado ao abrir a seção
  de instruções); Painel e Meus Registros ficam livres; linha HUMOR
  (`#hubHumor`) quando há checagem nesta sessão sem tipo; aviso de rascunho
  (`#hubRascunho`, `hubRascunhoEmAndamento()` = rascunho com `humor_nivel` e
  `tipo`) **no lugar** do bloco "QUE TIPO DE REGISTRO?" (dúvida 2), com
  "Continuar registro" / "Descartar". Regra dos Pacotes 5/10 preservada: na
  primeira vez o Positivo fica trancado até o primeiro Negativo
  (`hubPositivoTrancado()`). `hubEscolherTipo(tipo)`: sem checagem nesta
  sessão abre a checagem primeiro; com checagem, grava `AUTO_STATE.tipoAtual`
  (vai para o rascunho como `tipo`) e abre o menu.
- **Menu "Suas 5 etapas" (AUT-03c):** uma seção física `#sec-auto-menu` com
  os dois tipos como blocos `.auto-tipo` (`#sec-auto-menu-neg` /
  `#sec-auto-menu-pos` continuam sendo os ids lógicos, então
  `abrirSecao('sec-auto-menu-neg')` das etapas e da revisão não mudou). Bloco
  HUMOR com "editar" (`chkEditar()`), "Toque em uma etapa para abrir.", cinco
  `.metapa` (ícone, nome completo em caixa alta, pergunta da etapa) sem estado
  e sem trilho, rodapé fixo "Começar: Situação ›" (`menuComecar()`). Barra com
  sobretítulo "Registro Negativo/Positivo" e ação "Salvar e sair"
  (`menuSalvarESair()`: grava o rascunho e volta à página, que mostra o aviso).
  Voltar (‹) vai para a página sem confirmação (`destinoForaDoFluxo` trata
  `sec-automonitoramento`, `autoAbrirMenuTipo(` e `autoVoltarEditarRevisar(`
  como destinos dentro do fluxo). O hook de `abrirSecao` chama
  `menuAoAbrir(id)` por qualquer caminho de entrada.
- **Barra única, atributos novos (16.5c):** `data-barra-sobretitulo` (linha em
  caixa alta acima do título, cor da ação ou do tipo via `data-tipo`) e
  `data-barra-acao` + `data-barra-acao-onclick` (pílula à direita; esconde badge
  e hambúrguer enquanto existe). `autoMostrarTipo` copia o sobretítulo do bloco
  para a seção física.

## Registro: interior das 5 etapas (Pacote 16.5d-2)

Em `index-dev.html` cada etapa (os dois tipos) segue `03_componentes.md` da rodada 3:

- **BarraEtapa + Trilho:** a barra única ganha altura automática (`--topbar-h`, escrita por um
  `ResizeObserver` em `#topbar`; `body.com-barra .app` usa `calc(var(--topbar-h) + 8px)`); com
  sobretítulo, o título quebra em até 3 linhas (17 px, `text-wrap:balance`) em vez de cortar — fecha
  o débito 8.22. `progressoParaTela` escreve "Etapa N de 5 · nome completo" no `#topbarTitulo` (nome
  lido do `data-barra-titulo` do bloco) e, **desde o 16.5d-3 (decisão P1)**, esconde o `#prog` em todas
  as telas do registro: o progresso das 5 etapas é a trilha de ícones do cabeçalho cumulativo
  (abaixo); `progressoDefinir` perdeu `soTrilho` e as cores `neg`/`pos-reg` e serve só à anamnese e às
  escalas. Os blocos
  carregam `data-barra-sobretitulo` e `data-barra-acao="Salvar e sair"` (`etapaSalvarESair()`:
  coleta a seção ativa, grava o rascunho com `etapa` e volta à página); `autoMostrarTipo` copia
  também a ação para a seção física.
- **TítuloEtapa:** `h2.auto-etapa-titulo` com a pergunta da etapa (mesmo texto do menu) +
  `.auto-etapa-instr`; o `.auto-sec-header` (ícone + instrução) saiu das etapas. Os campos de texto
  usam `aria-labelledby` para o h2 e a dica que era `placeholder` virou `p.auto-dica` visível
  (`aria-describedby`); as caixas extras de Pensamentos (`p8AdicionarPensamento`) nascem sem
  placeholder. O cartão branco `.anam-card` dentro das 5 seções vira só contêiner (sem fundo nem
  padding): os grupos são os cartões.
- **GrupoRecolhível:** `.auto-group[data-grupo]` (sem classe de cor; a cor vem do
  `[data-tipo]` ancestral) com `.auto-group-head[role=button][aria-expanded]`, título,
  `.auto-group-cont` ("5 itens" / "N marcado(s)", `autoAtualizarContagemGrupo`) e chevron; corpo com
  `.auto-group-desc` (texto literal) e `.auto-lista[role=group]` (`aria-label` = título, lido do DOM em
  `autoIniciarGrupos`). `autoToggleGrupo` abre um por vez dentro do bloco (`autoGrupoAbrir`).
- **ListaSubgrupo:** todas as etapas usam a mesma estrutura — `.auto-option` > `label.auto-option-lbl`
  com o **mesmo** `<input type="checkbox" data-item>` de sempre (visualmente oculto, semântica
  nativa), `.auto-check` (28 px, `i-check`), `.auto-option-nome` e, com intensidade,
  `.auto-option-nota` ("3 · Moderado"). "Outro:" é a última linha (`.auto-option-is-outro`:
  `label.auto-option-other-chk` + `.auto-option-other-lbl` + `.auto-option-other-inp`; com texto
  conta como marcado, apagar desmarca, tocar o check ou o rótulo abre o campo). A ramificação
  "legacy" da Situação (checkbox solto) deixou de existir em `autoColetarDadosDaSecao`,
  `autoContarItensMarcados` e `autoHidratarFormulario`.
- **BarraDeslizante (controle nativo):** `.auto-item-likert` guarda só o rótulo no HTML
  (`.auto-item-likert-label`, caixa alta por CSS) e a nota em `data-nota` (fonte da coleta:
  `autoNotaDoItem`). Ao marcar o item, `autoBarraGarantir` constrói `.auto-slider` — trilha de
  10 % a 90 % com 5 pontos, preenchimento e marcador de 44 px (`--hit-thumb`) com o número, posicionados
  pela variável `--v` — e a legenda (`.auto-slider-legenda`, 5 colunas) lida da `.auto-scale
  .auto-legenda-fonte` do bloco (DOM-first); por cima fica um `<input type="range" min=1 max=5
  step=1>` transparente (largura `80% + 44px`, centrado nos pontos) que dá toque no ponto, arrasto,
  setas/Home/End e leitor de tela (`aria-label` = "rótulo item", `aria-valuetext` = "N · Palavra").
  `autoBarraDefinirValor(op, v|null)` atualiza tudo; `.sem-valor` (nasce assim) esconde marcador e
  preenchimento; teclas 1–5 e o primeiro toque de seta no estado sem valor são tratados no `keydown`;
  o `click` confirma a nota quando o toque cai no valor interno do controle (3), caso em que o
  nativo não dispara `input`. Sangria `margin:0 -12px` no celular (5 colunas de 70 px em 390 px);
  `max-width: var(--w-slider-desktop)` a partir de 900 px; só a palavra da legenda que não cabe
  desce a 13 px (`autoLegendaAjustar`, medido ao construir, ao abrir a etapa e no `resize`).
  Gravação inalterada: "Item:nota" com `AUTO_SEPARADOR`; desmarcar apaga a nota. O modal de edição
  de Meus Registros (`p136RenderGrupo_`) monta a mesma lista e barra a partir do grupo original
  (`p136InicializarBarras_`); sem nota, o item vai sem ":n" (antes recebia 3 em silêncio).
- **Cabeçalho cumulativo v2 (`cab*`, Pacote 16.5d-3; §3 da rodada 4, contrato v4 item 17):**
  `#cabHdr-{etapa}` na seção física, renderizado por `cabRenderizar(idLógico)` no hook de
  `abrirSecao` para os dois tipos. Cartão em tinte do tipo com quatro blocos separados por filete
  `--c-line-alpha`: **(1)** `.cab-humor` — rostinho `i-humor-N` num círculo `--c-surface` de 40 px
  (tinta do próprio nível, P4), "HUMOR" + `HUMOR_NOMES` e, à direita, "PREENCHENDO" + nome curto da
  etapa (`CAB_ROTULOS`, fonte única dos rótulos curtos; `PROG_REGISTRO_NOMES` saiu); **(2)**
  `.cab-trilha` — 5 nós de 36 px com o ícone da etapa (`CAB_ICONES`), traço de 4 px; feita = fundo
  `reg` e ícone `--c-ink-inv`, tocável (`<button>` → `cabIrEtapa` → `autoEntrarSecao`, o mesmo
  caminho do trilho antigo, D2); atual = `--c-surface` com borda `reg`, anel `--c-reg-*-mid` e
  `aria-current="step"`; futura = contorno `--c-line-strong`; o traço à esquerda de um nó fica cheio
  quando esse nó é feito ou atual; **(3)** `.cab-lin` — uma linha por etapa **feita ou atual**
  (`cabEtapaFeita`: grupo marcado ou texto livre em `AUTO_STATE.dados`), ícone + rótulo em caixa alta
  correndo em linha (`.cab-rot`, `--t-label`, nunca quebra) + **só os nomes curtos dos grupos
  marcados** separados por " · " (`cabGruposMarcados`: chave e título lidos do DOM por
  `histTituloGrupo`; `cabNomeCurtoGrupo` tira o prefixo da etapa — `Situações (de )?`,
  `Pensamentos (sobre (os? )?|de )` — e, sobrando parêntese, usa só o seu conteúdo quando é uma
  palavra, senão a parte antes: "Autocrítica", "Internas" — decisão D1); nunca subgrupo, nunca nota;
  "…" quando vazia; a Situação acrescenta a frase em itálico 13 px numa linha cortada (D5); no
  Positivo a etapa 1 mostra só a frase; a linha atual tem fundo `--c-surface` e a região
  `aria-live` fica só no trecho dos grupos (`.cab-grupos`), atualizado por `cabAtualizarAtual()` no
  mesmo caminho da contagem do rodapé (`autoAposMudancaNoGrupo` e `autoAposMudancaNoTexto`, o
  caminho único dos campos de texto nos listeners de `change`/`input`); **(4)** `.cab-acoes` —
  "editar" (`cabEditar` → `autoAbrirMenuTipo`, abre "Suas 5 etapas") e "ver tudo" (desde o 16.5e
  `revisarVerTudo(tipo)`: a tela "Revisar e Enviar" em leitura, sem botão de envio, e o voltar da barra
  retorna à etapa de origem — débito 8.27a; o modal "+N" `p11a*` saiu, o casco `.p11-m*` fica só para o
  detalhe do histórico de escalas), sempre presentes, inclusive na etapa 1 (P3). **Só lê
  `AUTO_STATE.dados`** — mantido atual por `autoColetarSecaoAtiva()` (inclusive ao remover uma caixa de
  pensamento, `p8RemoverPensamento` → `autoAposMudancaNoTexto`, 8.27b) — e nunca escreve nele (débito
  8.21 continua fechado). Nuance aceita: item marcado sem nota num grupo com escala só entra na linha
  quando ganha a nota (a coleta o omite; a nota é obrigatória, D9).
- **RodapéEtapa:** `.auto-rodape.barra-acao` com `.auto-rodape-cont` (textos nos atributos
  `data-cont-0/1/n` do próprio rodapé; `autoRodapeAtualizar(bloco)`), "‹" 56 px
  (`aria-label="Etapa anterior"`; "Voltar" na etapa 1) e o primário com o nome da próxima etapa ou
  "Concluir e Revisar". A Situação do Positivo não tem contagem (contrato v3, item 23).
- **Obrigatório na tela (D9):** `autoValidarSecao` devolve `{ ok:false, msg, campo|itens|grupos }` e
  `autoExibirAviso` põe a frase de sempre (`.auto-aviso[role=alert]`, `i-alert`, `--c-risk-ink`) sob o
  campo (`aria-invalid` + borda de risco), sob a barra do item sem nota (`.auto-item-likert.erro`,
  rótulo em risco; abre o grupo) ou após o bloco de grupos, e rola até o primeiro aviso;
  `autoLimparAvisos` a cada mudança. `autoAvancarSequencial` e `autoFinalizarTipo` não usam mais
  `alert()`. **Avisos na tela no lugar de `alert()` (16.5e):** o mesmo `autoAvisoEl(msg)` serve ao erro
  do servidor no envio (`#rvsAviso` na revisão, `#chkAviso` na checagem) e a Meus Registros
  (`histAvisoNaTela`, no topo de `#autoHistLista`); o sucesso do envio é a tela "Registro enviado".
  Nenhum diálogo nativo resta no fluxo do registro nem nas escalas desde o 18.4 (regra dos avisos na
  seção "Regressões visuais"; os `alert()` da anamnese e do profissional ficam para 18.6 e 18.5).
- **Revisar e Enviar (AUT-09, §13 BlocoRevisão, Pacote 16.5e):** seção `#sec-auto-revisar`
  (substituiu `#sec-auto-resumo`/`autoAbrirResumo`), aberta por `autoFinalizarTipo(tipo)` → coleta as
  10 seções lógicas (as mesmas 56 chaves de sempre no payload; o outro tipo vai vazio), grava
  `<tipo>_preenchido='sim'` e chama `revisarAbrir(tipo)`. A revisão **só lê** `AUTO_STATE.dados` + DOM:
  bloco HUMOR = o mesmo `.menu-humor` do menu (`humorLinhaPreencher('rvs')`, "editar" →
  `revisarEditarHumor` → checagem, cujo "Iniciar novo registro" volta à revisão); um `.rvs-bloco` por
  etapa (`revisarBlocoHtml`): ícone `CAB_ICONES`, rótulo em caixa alta com o nome completo lido do
  `data-barra-titulo` do bloco e a contagem "· N" de itens marcados (Situação sem contagem), chip
  "feita" (`.rvs-feita`) quando há conteúdo, "editar" (`revisarEditar` → `autoEntrarSecao` com
  `AUTO_STATE.revisaoRetorno = tipo`: o rodapé da etapa vira "Concluir e Revisar" —
  `revisarAjustarRodape` no hook de `abrirSecao` — e `autoAvancarSequencial` volta à revisão em vez de
  avançar; a flag zera no menu, na página e ao reabrir a revisão); corpo = textos livres
  (`cabTextoLivre`, Pensamentos em itálico entre aspas `<q>`), chips dos itens marcados nas etapas 1 e 5
  (`.rvs-chip`) e linhas item + barra (largura = nota/5, `.rvs-barra-fill`) + nota nas etapas 2–4
  (`revisarItens`: texto gravado "Item:nota" por `data-grupo`, inclusive "Outro (…)"). Rodapé
  "Você pode corrigir depois em Meus Registros." + `#autoBtnEnviar` (`.b56`, `i-send`); enviando =
  `disabled` + `.enviando` (spinner) + `aria-busy`. `data-tipo` e `data-barra-sobretitulo` da seção
  são escritos por `revisarAbrir`; voltar da barra (`autoVoltarEditarRevisar`) → etapa 5 do tipo, ou
  à etapa de origem quando aberta por "ver tudo" (`AUTO_STATE.revisaoLeitura`).
- **Registro enviado (AUT-10, 16.5e):** `autoEnviarRegistro` guarda `AUTO_STATE.ultimoEnvio`
  (tipo + os 4 campos da checagem) antes de `autoResetState()`, invalida `PEV_STATE`/`INI_STATE`
  como antes e abre `#sec-auto-enviado` por `enviadoMostrar(dados, tipo)` (barra sem voltar,
  `i-check`, "Hoje, dd/mm · hh:mm" por `chkTextoDataHora`, lista "SE QUISER CONTINUAR"). "Fazer também
  um Registro Positivo/Negativo" → `enviadoFazerTambem()` → `autoReaproveitarChecagem(ultimoEnvio)`
  (estado zerado + só data, hora, humor e observação de volta, formulário hidratado) → etapa 1 do outro
  tipo, sem nova checagem e com o mesmo humor/hora no payload. "Abrir o Painel de Evolução" e "Voltar
  ao início" são `abrirSecao`. O espaço do cartão de risco fica para o 16.6. A mesma
  `autoReaproveitarChecagem` serve ao botão "Fazer um registro completo" da "Checagem enviada"
  (`chkFazerRegistroCompleto`, `CHK_ENV.dados`), que leva à página Automonitoramento com a linha
  HUMOR preenchida.
- **(Substituído no 13.7 — ver "Edição do registro pelo fluxo", no fim.)** **Edição em Meus Registros (16.5e, débitos 8.24/8.26/8.27c):** `p136RenderGrupo_` monta a linha
  "Outro:" das etapas já preenchida quando o registro tem "Outro (…)" gravado (texto e nota) e
  `p136ColetarDados_` grava de volta "Outro (texto)[:nota]" como a coleta das etapas
  (`p136OutroInput` aplica a regra §5: texto = marcado); `p136RenderSecao_` usa `--c-reg-neg*`/
  `--c-reg-pos*`; `p136SalvarEdicao` chama `pevInvalidarCache()` e `iniInvalidar()` ao salvar.
- **Rascunho:** grava `etapa` (`AUTO_STATE.etapaAtual`, definida ao abrir uma etapa e zerada no
  menu); `hubContinuarRascunho` reabre essa etapa (ou o menu) e `hubRenderRascunho` mostra
  "Etapa N de 5 · nome" a partir dela. `autoAtualizarBadgesData`, os `[data-auto-badge]` e o
  subtítulo `#topbarSub` saíram (só mostravam a data nas etapas).

## Convenções de namespace (prefixos CSS/JS)

| Prefixo | Escopo |
|---|---|
| `anam*` | Módulo 1 Anamnese |
| `auto*` / `AUTO_*` | Módulo 2 Automonitoramento base |
| `pev*` / `PEV_*` | Painel de Evolução |
| `rev-*` | Infográfico Revisar |
| `hist-*` | Meus Registros (lista) |
| `p5*`, `p8*`, `p9*`, `p10*`, `p11*` | Pacotes 5–11.6 (`p11a*`, o modal "+N", saiu no 16.5e) |
| `rvs-*` / `revisar*`, `env-*` / `enviado*`, `folha*` | Revisar e Enviar, Registro enviado, FolhaInferior (16.5e) |
| `esc*` / `ESC_*` | Módulo 4 Escalas (inclui histórico 12.7) |
| `rr-*` | Telas de resultado unificadas (12.7.2) |
| `prof-*`, `prof-pv-*`, `prof-cad-*`, `prof-edit-*` | Área do profissional (13.2+) |
| `pac-*` | Ações do paciente (senha, edição anamnese — 13.4.1) |
| `p135*` | Ciclo de vida do paciente (13.5) |
| `p136*` | Edição de automonitoramento (13.6) |
| `gra*` | Grade de Atendimento (14.1) |
| `cal*` | Agenda Visual (14.2) |
| `ADM_*` / `--adm*` | admin.html (arquivo separado) |

Pacote novo = prefixo novo (ou continuação do namespace do módulo).
Sugeridos já reservados: `p11b*` (cabeçalho no Positivo), `form*`
(Módulo 3 Formulação).

## Modelo de dados

```
Sistema_VMC (planilha global)
├── Profissionais   (dados dos profissionais, com email, telefone e crp; controle_id desde o
│                    18.10 — id da Controle; nunca retorna senha_hash)
├── Admins          (email desde o 18.1)
├── Indice_Siglas   (sigla → tipo → profissional dono + email do login; gravado por
│                    nome de cabeçalho desde o 18.1; resolução server-side)
├── Tokens          (18.1: links de convite/redefinição — só o SHA-256 do token,
│                    tipo, sigla, profissional_id, finalidade, expira, usado, criado_em;
│                    18.1.2: + email_destino)
├── Itens_Instrumentos (17.0) · Backups (E3)

Profissional_<sigla>/ (uma pasta por profissional)
├── Clinica VMC - Controle   (pacientes, com email, telefone e nome desde o
│                             18.1 — única fonte do contato; indicadores ind_* de
│                             cada paciente desde o 18.10; + abas Config_Agenda e
│                             Grade_Horarios a partir do 14.1)
├── Pacientes/<sigla>        (uma planilha por paciente)
└── Pacientes_Desativados/   (planilhas movidas ao desativar)

Planilha individual do paciente — abas:
├── Anamnese          (registro único na row 2 — criada uma vez por `salvarAnamnese`; depois, só edição por campo)
├── Anamnese_Historico (18.6: campo, valor_anterior, por, em — 1 linha por campo alterado;
│                      nasce na primeira edição; só o servidor grava; nenhuma ação lê)
├── Automonitoramento (1 linha por registro; versao_formulario)
├── Escalas           (1 linha por aplicação; escores e alertas)
└── Rascunho          (18.10b: 1 linha por tipo — tipo, atualizado_em, dados_json;
                       nasce no primeiro "Salvar e sair"; nenhuma leitura clínica a usa)
(as três primeiras têm a coluna id_envio desde o 18.10 — identificador do envio)
```

- Contagens de colunas evoluem — a fonte é o cabeçalho real da aba
  (`montarLinha` grava por nome de coluna lido em runtime).
- Formato de grupo do Automonitoramento: itens separados por ` | `, com
  Likert após `:` (ex: `Triste:4 | Solitário(a):3`).
- `Grade_Horarios`/`Config_Agenda` usam formato `@` (texto puro) e
  leitura via `getDisplayValues()` — o bug de hora 1899 não existe ali.
  A grade é estado de configuração: linhas substituídas a cada save (o
  princípio aditivo aplica-se ao schema, não a essas linhas).

## Backend (Apps Script)

- `doPost` roteia por `acao` (44 ações desde o 18.5 — as três novas são `profCriarAutomonitoramento`, `profCriarEscala` e `profEditarEscala`; eram 41 desde o 18.10; o `switch` mora em `_despachar_`, e as
  ações de `ACOES_COM_TRAVA` rodam dentro da trava de gravação — seção do 18.10). Um **portão
  único** antes do despacho exige o crachá (`payload.token`) em toda ação fora de
  `ACOES_PUBLICAS`; cada `case` cabe numa linha e recebe a sessão `s`
  (`_exigir_(s, 'paciente')`, `_authProfissional_(s)`, `_admDaSessao_(s)`).
  Famílias de funções:
  - **Públicas:** `ping`, `autenticar(tipo, email, senha)`,
    `pedirRedefinicao(tipo, email)`, `definirSenha(ativar, senha?)`.
  - **Paciente (sigla do crachá):** `salvarAnamnese`,
    `salvarAutomonitoramento`, `lerHistorico`, `salvarEscala`, `lerEscalas`,
    `alterarSenhaPaciente`, `pacienteAtualizarAnamnese`, lock de edição,
    `salvarRascunho`/`lerRascunhos`/`apagarRascunho` (18.10b).
  - **Profissional (profissional do crachá; `siglaPaciente` conferido contra o
    dono):** `profListarPacientes`, `lerDadosPaciente` (devolve também o
    `contato` do cadastro), cadastro (sigla gerada), anamnese (com
    `contato` opcional), convite, senha do paciente, desativar/reativar/
    excluir, locks de edição, `profLerGrade`/`profSalvarGrade`.
  - **Paciente ou profissional:** `lerItensInstrumento`, `lerEditandoAuto`.
  - **Admin:** listar/cadastrar (sem senha)/atualizar/trocar senha/
    desativar/reativar profissionais e `admEnviarConvite`.
  - A lista completa e atual está no próprio `Código.js`.
- Resolução multi-tenant: `resolverProfissionalIdPorSigla` →
  `buscarProfissional` → `abrirControleDoProfissional`;
  `buscarPaciente` descobre o dono via Indice_Siglas — o payload nunca
  carrega `profissional_id`. Desde o 18.10 a Controle abre pelo `controle_id`
  (sem busca no Drive) e cada planilha é aberta uma vez por chamada.
- `montarLinha` é aditiva por nome de coluna (desde o 18.10 as colunas de
  `CAMPOS_DO_SERVIDOR` nunca recebem valor do cliente); campos desconhecidos são
  ignorados — o frontend pode evoluir antes do backend.
- `HEADERS_ANAMNESE/AUTOMONITORAMENTO/ESCALAS`: arrays constantes
  usados ao criar planilha de paciente nova; coluna nova = atualizar o
  array correspondente.
- Conversões obrigatórias em `lerAbaComoObjetos`: TIME →
  `Utilities.formatDate(val, 'America/Sao_Paulo', 'HH:mm')`; datas →
  ISO `yyyy-mm-dd`; timestamps → `toISOString()`. Normalização de
  comparação: `_tsNormalizar_()`.
- Compatibilidade retroativa: assinaturas mudam por parâmetros opcionais
  com default no comportamento antigo; o frontend migra em pacote
  separado — exceção decidida em 29/09: a autenticação virou de uma vez no
  18.1 (sem senha antiga, sem hash v1).

## Frontend — regras estruturais

- Estado global de script usa `var` (const/let não são içados e não
  viram `window.X`).
- Sessão do paciente: `carregarSessao()` (sessionStorage: sigla, e-mail,
  nome e crachá — nunca a senha). Profissional (`PROF_SESSAO`) e admin
  (`ADM_STATE`) só em memória, com o crachá.
- `chamarServidor` acrescenta `token` a todo payload (menos as ações
  públicas) e trata `{codigo:'sessao_expirada'}` voltando ao login com aviso
  na tela; caminho que fala com o servidor fora dele (`iniLerQuieto`) faz o
  mesmo. `payload.sigla` ainda viaja em algumas chamadas e é ignorado pelo
  servidor.
- Rascunhos locais: sessionStorage, presos à sigla da sessão desde o 18.1.2 (`vmcRascunhoDaSessao_`).
- Saída de dados: escapador único `esc` e saída única `sairDoSistema` (18.3, seção "Escape único, saída
  única e camadas").

## Sistema visual (Pacote 16.x — só `index-dev.html`)

- **Tokens:** `docs/design/tokens.css` (cópia da entrega do Design) substitui o
  `:root` antigo. 132 tokens claros + 76 sobrescritos em
  `@media (prefers-color-scheme: dark)` (contagem de 30/09/2026 no
  `index-dev.html`; os 16.5b/16.5e acrescentaram tokens ao arquivo de 17/09),
  mais apelidos (`--c-bg-page`, `--c-surface-2`, `--cal-*`) num terceiro bloco.
  Regra: nenhum hex fixo fora dos três `:root` e `rgba()` não aumenta
  (24 ocorrências toleradas em 30/09; o validador acusa qualquer acréscimo); cor de texto usa a variante `-ink`; vermelho só em `--c-risk*`;
  escalas usam o par por instrumento (`--c-phq9-*` … `--c-srq20-*`);
  registro usa `--c-reg-neg*` / `--c-reg-pos*`. **Fonte única (Pacote 16.4.5,
  decisão 1 das "11 perguntas"):** `--f-title` e `--f-text` são ambos Figtree
  (400, 500, 600, 700 pelo Google Fonts); títulos, escores e horas em 600
  (`--t-display`, `--t-h1`…`--t-h4`, `--t-num`), texto em 400. A Newsreader
  saiu do app e do `tokens.css`; nenhuma serifa em lugar nenhum. Regras
  locais em `--f-title` também usam 600 (`.topbar-titulo`, `.prog-txt`).
  Não existe mais `<link rel="manifest">` (débito 8.16). Sombras
  `--sh-1/2/3/bar`.
- **`vmcTok(nome)`:** lê um token do `:root` para o JS (Chart.js, cores de
  humor) com cache por nome, zerado no `change` de
  `matchMedia('(prefers-color-scheme: dark)')`. Nunca chamar dentro de laço
  de renderização sem o cache.
- **Barra única (`#topbar`, Pacote 16.1):** componente fixo de 52 px fora de
  `.app`, um só para todas as telas. `abrirSecao()` chama
  `topbarAtualizar(id)`, que lê da própria seção `data-barra-titulo`,
  `data-barra-voltar` (o mesmo `onclick` da antiga barra "← Menu") e
  `data-barra-voltar-rotulo`; com atributos → modo `.tela` (voltar + título
  + subtítulo com a data do `[data-auto-badge]`); sem atributos (menu, telas
  do profissional) → modo `.marca`; no login a barra some
  (`body.com-barra` desligado). Título dinâmico: `topbarDefinirTitulo(id,
  texto)`. Ícone e menu unificado da conta vivem na barra (`#userBadge`,
  `#userBadgeBtn` + `#contaMenuPop` desde o `21.11.1`, sem sigla desde o `21.11.2`, substituindo `.btn-logout` e `#pacHamburgerWrap`, preservando `#pacHamburgerAnamnese`). O header institucional
  antigo existe só como marca reduzida no login (`.login-marca`).
- **Cabeçalho cumulativo (`.cab`, Pacote 16.5d-2 → v2 no 16.5d-3):** substituiu o
  `.p11-header` do 16.3 — ver "Registro: interior das 5 etapas". Cartão em
  tinte do tipo com quatro blocos (humor + etapa atual, trilha, linhas por
  etapa, ações), sempre visível (na etapa 1 já com a linha "…"), só leitura de
  `AUTO_STATE.dados`.
- **Título nunca duplicado:** quando o título do card repete o da barra, o
  card fica só com ícone + subtítulo (o asterisco de obrigatório vai para
  `.auto-sec-sub .req`).
- **Progresso único (`#prog`, Pacote 16.3):** `progressoDefinir({ total,
  atual, nome, rotulo, cor, feitos, nomes, irPara })` escreve "Etapa N de T ·
  nome" (`#progTxt`) e o trilho (`#progTrilho`): etapas feitas são
  `<button class="prog-seg feito">` (44 px de altura, largura do segmento) que
  chamam `progressoIr(i)` → `irPara(i)`; `progressoOcultar()` esconde.
  `abrirSecao()` chama `progressoParaTela(id)`, que usa `PROG_REGISTRO_TELAS`
  (5 etapas; checagem, menu e revisão = -1, sem trilho) e esconde nas telas
  sem fluxo; o título "Etapa N de 5 · nome completo" vai para a barra (16.5d-2)
  e, **desde o 16.5d-3, o `#prog` fica escondido em todas as telas do registro**
  (decisão P1: a trilha de ícones do cabeçalho cumulativo é o único indicador
  de progresso das etapas; `soTrilho`, `.prog.neg` e `.prog.pos-reg` saíram). A
  anamnese define o próprio em `renderPasso`/`renderRevisao`
  (`ANAM_PASSOS_NOMES`, 5 = 4 passos + revisão, volta por
  `anamIrParaPasso(k)`); a escala em `escAtualizarProgresso` (item atual =
  próximo não respondido; tocar rola até `#escItemBox-<id>`). Cor `--c-pos`.
  Substituiu pontos da anamnese, pontos do humor, barra gamificada, selo
  "Preenchido", tabs do cabeçalho cumulativo e barra percentual das escalas.
- **Barra de ação (`.barra-acao`, Pacote 16.3):** classe no contêiner dos
  botões de navegação já existentes (`.auto-nav-duplo`, `.anam-nav`,
  `.esc-nav`). Em ≤ 600 px vira fixa no rodapé (`--sh-bar`, 64 px +
  `env(safe-area-inset-bottom)`; "Anterior" em contorno com 38 %, primário à
  direita) e `body:has(.section.active .barra-acao) .app` ganha
  `padding-bottom`; no desktop fica no fim do card. `@keyframes fadeIn` das
  seções é só opacidade (um `transform` na seção deslocaria a barra fixa).
- **"Sair sem enviar?" — FolhaInferior (Pacote 16.3 → 16.5e, AUT-12c, §14):**
  `confirmarSaida(acao)` abre a folha `#sairFolha` (`.folha-scrim` em `--c-scrim`,
  `.folha` com alça de 44 px, `role="dialog" aria-modal="true"`, título "Sair sem
  enviar?", texto "O que você preencheu fica guardado enquanto esta aba estiver
  aberta.", botões `.b56` "Continuar registro" — "Continuar aqui" na anamnese e na
  escala — e "Sair"; fecha pela alça, pelo fundo ou por Esc; a partir de 900 px vira
  cartão centrado) quando `fluxoEmAndamento()` — anamnese com rascunho fora do modo
  consulta, registro com dados ou etapa preenchida, escala com resposta — depois de
  `fluxoGuardarRascunho()`. **É o padrão de confirmação de saída** e o único ponto de
  decisão: voltar da barra quando `destinoForaDoFluxo(codigo, idAtual)` (etapa → menu
  e menu → página não pedem), sair (⏻ → `confirmarSaida(sairDoSistema)`), "Salvar e sair"
  da etapa e do menu (`etapaSalvarESair`/`menuSalvarESair` → `confirmarSaida(→ página)`,
  16.5e), Cancelar da escala (`confirmarSaida(escCancelarAplicacao)`, sem `confirm()`
  nativo). O modal `.p5-modal-*` continua para os demais diálogos (escalas; o p9
  saiu no 18.1.1). O
  botão "voltar" do sistema (histórico do navegador) não é interceptado — o app não
  usa `pushState`; candidato 16.5e.1.
- **Rascunhos no `sessionStorage`:** registro `AUTO_RASCUNHO_KEY`
  (`automon_rascunho_v4`, `autoSalvarRascunho`), anamnese
  `anamnese_rascunho` (gravado a cada passo) e, desde o 16.3, escala
  `ESC_RASCUNHO_KEY` (`esc_rascunho_v1`: código, respostas, início;
  `escSalvarRascunho` a cada resposta, `escCarregarRascunho` em
  `escIniciarAplicacao` da mesma escala, `escLimparRascunho` ao mostrar o
  resultado). **Desde o 18.1.2 os três gravam a `sigla` da sessão** e são lidos por
  `vmcRascunhoDaSessao_` (rascunho sem sigla ou de outra sigla é apagado ao carregar;
  sem sessão nada é devolvido); a anamnese grava sempre por `gravarRascunhoAnamnese_`.
  A saída manual (`sairDoSistema()`, 18.3) esvazia o `sessionStorage` inteiro e zera o registro em memória;
  a sessão expirada os mantém para a mesma sigla.
- **Ícones (Pacote 16.2):** sprite SVG inline no início do `<body>`, 55
  `<symbol id="i-…">` de desenho próprio (grade 24, traço 1,75,
  `currentColor`); uso `<svg class="ico" aria-hidden="true"><use
  href="#i-x"/></svg>` (com texto ao lado) ou `role="img" aria-label` (só
  ícone); em strings JS a forma sem aspas `<svg class=ico aria-hidden=true><use
  href=#i-x></use></svg>`. `.ico-lg` 28 px nos cards do menu; pseudo-elementos
  usam máscara (`--ico-lock/-check/-check-square/-alert`). **Zero emoji
  (Pacote 16.5b):** as 5 faces do humor são `#i-humor-1` … `#i-humor-5`
  (rostinhos da entrega do Design), geradas em JS só por `vmcHumorIcone(nivel)`
  e coloridas por `.ico-humor-N` (`--c-humor-N-ink`); nenhum caractere
  pictográfico existe em `index-dev.html`, e a validação do checklist confere
  isso por varredura Unicode. Mapa emoji → símbolo em `docs/design/icones.md`.
- **Tokens do 16.5 (Pacote 16.5b):** `--c-humor-1..5-bg/-ink` (faixa e tinta
  de cada nível, claro e escuro), `--c-reg-neg-mid`/`--c-reg-pos-mid`
  (segmento atual do trilho), `--t-h2-sm`, `--t-legend`, `--hit-face` (56 px)
  e `--w-likert-col` (70 px) — mesclados a `tokens.css` e ao `:root` de
  `index-dev.html`; os `-bg`, `-mid`, `--t-h2-sm`, `--t-legend`, `--hit-face`
  e `--w-likert-col` ficam sem uso até o 16.5c/16.5d-2.
- **Toque, piso tipográfico e foco (Pacote 16.2):** `--hit-min` (44 px) em
  tudo que se toca, Likert `--hit-likert` (48 px), checkbox tocável pelo
  `label`; nenhum `font-size` fixo abaixo de 13 px (rótulos em caixa alta usam
  `--t-label`); zero `outline:none` — vale o `:focus-visible` do `tokens.css`.
- **`chamarServidor` (Pacotes 16.2.1–16.2.2; limite e repetição revistos no
  16.4.6):** `_chamarUmaVez_` com `AbortController` e um limite só,
  `VMC_TIMEOUT_MS` = 60 s, com o aviso "aguarde até 1 minuto" aos `VMC_AVISO_MS`
  (20 s). Falha = estouro de tempo, rede, HTTP fora de 2xx, corpo não-JSON ou
  resposta `ok:true` sem o campo da ação (`VMC_CAMPO_DA_RESPOSTA` — um POST
  redirecionado pode terminar no `doGet`). Repetição automática uma vez após
  `VMC_RETRY_MS` (2 s) **só** para leitura curta e login — fora de
  `VMC_ACOES_GRAVACAO` (as 23 do `doPost` que gravam, editam, excluem ou travam
  registro; conferir por grep no `Código.js` ao criar ação nova) e de
  `VMC_ACOES_PESADAS` — e **só** em erro que não é estouro de tempo: o pedido
  que o navegador corta continua executando no servidor (lição 95). Pedido
  idêntico de `VMC_ACOES_COMPARTILHADAS` (`lerHistorico`, `lerEscalas`) já em
  andamento é devolvido a quem pedir de novo. Na falha final,
  `_aguardarTentarDeNovo_` mostra a faixa `#vmcErroRede` ("O servidor não
  respondeu…"); **um clique retoma todas as chamadas em espera**, a promessa só
  resolve com a resposta real (contrato de quem chamou preservado) e a faixa
  avisa a página pelo evento `vmc-faixa-rede`. `iniLerQuieto` (Início,
  checagem) segue a mesma regra sem overlay nem faixa; `lerHistoricoComCache`
  serve a verificação de primeira vez e a de "já fez Negativo" pelo cache de
  30 s de `PEV_STATE`. A consulta de CEP (ViaCEP) é o único `fetch` fora do
  wrapper.
- **Início, período do Painel e blocos recolhíveis (Pacote 16.4):** `#sec-menu`
  virou o Início (`data-barra-titulo="Início"`, `data-barra-voltar=""` = tela sem
  volta via `.topbar.sem-voltar`): saudação com o primeiro nome de
  `lerHistorico().anamnese.nome_completo`, ação primária `iniNovoRegistro()` (mesmo
  caminho de `abrirModulo('automonitoramento')` → `p5ClicarCardBloquevel('iniciar')`)
  e bloco de continuidade que lê `lerHistorico` + `lerEscalas` em paralelo por
  `_chamarUmaVez_` (sem overlay), reaproveitando os caches de `PEV_STATE` e
  `ESC_HIST_STATE`; o Painel abre no menor período com dados —
  `pevPeriodoInicial()` em `pevRenderizar`, menor de 7/30/90 com ≥ 3 registros ou
  "tudo", válido só enquanto `PEV_STATE.periodoAuto`, que a escolha manual zera; e
  `blocoRecolhivelToggle(headEl, estado, attrChave)` é o alternador único dos blocos
  recolhíveis (`.aberto` + seta `.esch-bloco-chevron`), com `escHistToggleBloco`
  (`ESC_HIST_STATE.abertos`, `data-esc`) e `histToggleMes` (`HIST_MESES_ABERTOS`,
  `data-mes`) como adaptadores.
- **Gráfico de humor emprestado (Pacote 16.5d-3):** o bloco "Humor ao longo do
  tempo" do Painel virou três funções com o contêiner por parâmetro —
  `pevMontarBlocoHumor(canvasId, {meio, corpo, fim, classe})` (título, legenda,
  rostinhos 5→1 e canvas), `pevDesenharHumor(regs, canvas)` (devolve o Chart;
  o Painel guarda em `PEV_STATE.charts.humor`, a "Checagem enviada" em
  `CHK_ENV.chart`) e `pevBindSeletor(raiz, aoEscolher)` (liga só os
  `.pev-periodo-btn` do contêiner — sem argumentos, `#pevConteudo` e o
  comportamento de sempre; com `aoEscolher`, o chamador decide) +
  `pevMontarSeletor(periodo)`. Padrão "empréstimo" sem segunda implementação;
  o Painel não mudou de comportamento.

## Registro no computador ≥ 900 px (Pacote 16.5f)

Breakpoints 900 e 1280 (AUT-11 da rodada 3 + decisão P do usuário, 28/09;
`02_telas.md` linha 5: nenhuma medida em vw/vh). Abaixo de 900 px nada muda.

- **Grade da etapa:** a seção física ativa que tem cabeçalho v2 renderizado
  (`.section.active:has(> .cab:not([hidden]))`) vira `grid 280px minmax(0,1fr)`
  (320 px a partir de 1280), `column-gap` 32, áreas `"lateral trilha" /
  "lateral conteudo"`; o bloco `.auto-tipo` visível ocupa `conteudo` com
  `max-width: 760px`. Só nessas telas o `.app` e a `.topbar-in` alargam para
  1136/1176 px (`body:has(…)`), padding 28/32.
- **Cabeçalho v2 = mesmo nó, reposicionado.** `cabRenderizar` monta
  `.cab-trilha` + `.cab-corpo` [ `.cab-etapas` + `.cab-anotado` [ `.cab-humor`,
  `.cab-linhas`, `.cab-acoes` ] ]. No celular `.cab` é flex-coluna,
  `.cab-corpo`/`.cab-anotado` são `display:contents` e a ordem humor → trilha
  → linhas → ações vem de `order`; `.cab-etapas`, `.cab-humor-editar` e
  `.cab-itens` ficam ocultos. No computador `.cab` é `display:contents`: a
  trilha vai para a área `trilha` (acima do título, na largura do conteúdo,
  fundo `-tint` do tipo, sem borda) e `.cab-corpo` para a área `lateral`
  (`position: sticky`, `top = --topbar-h + 16`), sem cabeçalho cumulativo
  acima do conteúdo.
- **Cartão "Suas 5 etapas"** (`cabEtapasHtml`): título = `data-barra-titulo`
  do `#sec-auto-menu`; uma linha por `.metapa` do menu do tipo (nome completo
  e ícone lidos do DOM; o nome usa a classe própria `.cab-lat-nome` e quebra
  em duas linhas — 16.5f.1: `.cab-etapa-nome` é do "Preenchendo" do celular,
  com `nowrap`), com estado — feita = círculo cheio na cor do tipo com
  `i-check`, `<button>` → `cabIrEtapa` (o mesmo caminho da trilha); atual =
  número com borda, fundo `-tint`, `aria-current="step"`; a fazer = número
  cinza. O menu (AUT-03c) continua sem estado. Não é atualizado ao vivo (como
  a trilha): renderiza ao abrir a etapa.
- **Modo detalhe** (`cabItensHtml`, só ≥ 900 por CSS): nas linhas de
  Emoções, Reações físicas e Pensamentos a lateral mostra os itens marcados
  com barra (largura = nota/5) + nota — `revisarItens` + `revisarLinhasHtml`,
  as mesmas funções da tela "Revisar e Enviar" (classes `.rvs-lin*`
  reusadas, item longo cortado com "…"); Situação e Comportamentos continuam
  com os grupos. `cabAtualizarAtual` refaz o `.cab-itens` da etapa atual no
  mesmo caminho do rodapé. A linha HUMOR ganha "editar" (`chkEditar`, o
  mesmo do menu) no lugar de "PREENCHENDO".
- **Item marcado em duas colunas:** `.auto-option.marked` vira `grid
  minmax(0,1fr) var(--w-slider-desktop)` com áreas `"lbl sl" / "rot leg" /
  "avs avs"`; o `label.auto-option-lbl` vira grade `28px 1fr` (check | nome /
  nota) e o `.auto-item-likert` é `display:contents` — rótulo ("ACREDITO:") na
  coluna esquerda sob a nota, `.auto-slider` e legenda na coluna direita de
  400 px. As variáveis (`--v`) e as classes (`.sem-valor`, `.erro`) continuam
  no `.auto-item-likert` e herdam normalmente; `autoLegendaAjustarVisiveis`
  passou a medir a visibilidade pela legenda (o `offsetParent` de um
  `display:contents` é nulo).
- **Grupos fechados** mostram a descrição (`.auto-group-body` visível, só a
  `.auto-lista` recolhida). **Rodapé inline:** `.auto-rodape` vira grade
  `56px 1fr auto` (‹ · contagem à esquerda · próxima etapa).
- **Telas de leitura** (`#sec-auto-passo1`, `#sec-auto-checagem-enviada`,
  `#sec-auto-menu`, `#sec-auto-revisar`, `#sec-auto-enviado`): coluna única
  centrada, `max-width: 720px`. Folha "Sair sem enviar?": centrada, 480 px.

## Esteira de teste dos pacotes de frontend (Pacote 16.5-esteira, 28/09/2026)

Quatro peças versionadas em `scripts/` substituem o que cada pacote reescrevia
(diagnóstico em `..\VMC-offline\ESTEIRA_16_5_DUPLICACOES_E_ADEQUACOES.md`):

- **`scripts/vmc_playwright_base.js`** — módulo dos roteiros Playwright.
  `abrirNavegador()` (Chrome instalado, aba visível), `viewportsDe("390,1280")`,
  `abrir(browser, url, vp, {modo, rotulo, dirCap})` → objeto `S` com a página,
  a coleta (`S.R`: `pageerror`, `dialogos`, `consoleErros`, `requests`,
  `payloads` sem `sigla`, `edicoes`, `capturas`) e os helpers: `ir`, `login`
  (sigla inexistente), `simularSessao`, `iniciarRegistro(tipo, nivel)`,
  `preencherEtapas(tipo, {comOutro})`, `enviar`, `esperarSecao`,
  `esperarPayload`, `foto(nome)` (nome fixo `<rotulo>_<tela>_<largura>.png`),
  `escrever`/`abrirGrupo`/`marcar`/`nota`/`outro`/`nextBtn`/`clicarAcao`,
  medidores `medirTopbar`, `medirCab`, `medirRevisao`, `medirEnviado`,
  `medirFolha`. Rota do Apps Script com modos `fingir` (gravação e edição
  interceptadas, nada gravado) e `real`; `S.bloquearEnvio = n` simula n falhas
  de rede. O roteiro de cada pacote (`..\PACOTE_<N>_fluxo.js`, 60–100 linhas)
  só descreve o fluxo; exemplo completo: `..\PACOTE_16_5e_fluxo_base.js`.
  **Desde o 18.1:** `S.login` usa e-mail; a sessão simulada leva um crachá
  fictício e, em modo `fingir`, `lerHistorico`/`lerEscalas`/`lerItensInstrumento`
  respondem localmente (o servidor real recusaria); `S.servidor = (acao, corpo)
  => resposta` simula qualquer ação do servidor (exemplo completo, com
  conferência de `token` em toda ação: `..\PACOTE_18_1_fluxo.js`);
  `S.R.chavesPorAcao` guarda as chaves de cada payload (prova de que nenhuma
  senha viaja).
- **`scripts/vmc_fumaca.js`** — fumaça no publicado (uma janela, um viewport):
  espera o Pages servir o marcador (`--marcador`), login inválido até a
  mensagem do servidor, envio fingido até "Registro enviado", chaves do
  payload × `--baseline`, `pageerror`/`dialog` 0; JSON e captura em
  `..\VMC-offline\fumaca\`; código de saída 1 em qualquer falha.
- **`scripts/validar_index_dev.py`** — validação estática do checklist:
  `node --check` por bloco, tags fora de `<script>` por profundidade,
  `var()` sem declaração (reconhece `setProperty`), hex fora dos `:root`
  (falha) e `rgba()` (não pode aumentar), classes sem uso (só as novas
  falham), `font-size` < 13 px, emoji, marcadores, `fetch(` ≤ 3 (chamarServidor, ViaCEP e a conferência de versão da página, 17.1.3), texto
  proibido fora de comentários, função nova sem chamador e função removida
  ainda referenciada; tabela antes × depois contra `HEAD` (`--ref`) ou contra
  a linha de base gravada por `--antes` e lida por `--depois`.
- **`scripts/conferir_entrega_16_5.py --so-gabarito`** — md5 do gabarito
  clínico sem regenerar `CONFERENCIA_*.md` (que só muda com rodada nova do
  Design).

Duas passagens de navegador por pacote: local em modo fingir (completa, antes
do commit) e fumaça no publicado. Envio real só quando o contrato, `Código.js`
ou a planilha mudarem, ou no fechamento de fase. Modelo de prompt com as
regras: `docs/prompts/MODELO_PROMPT.md`.

**Portões automáticos (18.8):** `.github/workflows/portoes.yml` roda a cada push na
`main` e nos branches `pacote-*` e em pull request: `node --check` (`Código.js` e
scripts), `scripts/testes/teste_escores.js` (gabarito dos escores por ponto de
corte, servidor e frontend), `scripts/testes/backend_*.js` (o backend real sobre
planilhas simuladas), validador, gabarito md5 (o portão `index.html` = `index-dev.html` saiu em 07/10/2026),
CSP presente sem `'unsafe-eval'`, zero `new Function`, e gitleaks no histórico
inteiro (exceções conferidas à mão em `.gitleaksignore`, sem citar o trecho).
O branch do pacote fica verde antes do merge. A fumaça (`vmc_fumaca.js`) tem
limite por passo e falha com violação de CSP; `vmc_playwright_base.js` coleta
as violações em `R.csp`. Playwright e comparação de capturas seguem no PC.

## Acesso por e-mail e crachá de sessão (Pacote 18.1 — implementado e publicado em 01/10/2026, @27)

Detalhes da implementação que o desenho abaixo não fixava: o token do link
de convite vai no campo `ativar` (o `token` do payload é o crachá);
`definirSenha` sem senha só confere o link (a tela "Crie sua senha" mostra o
e-mail antes); o cadastro do paciente já devolve um link (canal `link`) e o
botão WhatsApp usa o último link gerado na tela (no 18.1.2 passou a gerar o link sob
demanda — ver "Endurecimento"); o e-mail cumprimenta pelo
primeiro nome; a Anamnese espelha o cadastro mas mantém o valor que já tinha
quando o cadastro está vazio; o Início usa a barra em modo marca
(COGNIATIVO + frase); `ITER_SENHA` = 5000 no 18.1, calibrado em 300 no 18.1.2.

### Endurecimento (Pacote 18.1.2 — publicado em 02/10/2026, @28)

Correções da revisão de segurança pós-publicação do 18.1 (detalhes e cenários
só fora do repositório). O que muda no desenho abaixo:

- **Links presos ao e-mail de destino:** a aba `Tokens` ganhou `email_destino`
  (normalizado); `definirSenha` só aceita o link quando ele é igual ao e-mail
  atual da conta (link sem `email_destino` não vale). `_invalidarLinks_(tipo,
  sigla)` marca como `substituido` os links pendentes da conta quando a senha é
  gravada por qualquer caminho, quando o e-mail muda de fato e quando a conta é
  desativada ou excluída.
- **Links coexistem:** criar um link não derruba os anteriores (e-mail e
  WhatsApp valem juntos); usar um invalida os outros. Teto de 3 pendentes por
  conta (o 4º substitui o mais antigo); ao criar, saem da aba as linhas vencidas
  há mais de 7 dias.
- **Crachá preso à credencial:** 5 campos (`tipo|sigla|profissional_id|expira|impressao`),
  `impressao` = 16 hex de `SHA-256('cracha|' + senha_hash)`; `_validarToken_`
  recalcula com o registro que já lê. Senha trocada ou conta recriada com a
  mesma sigla derruba os crachás antigos; `alterarSenhaPaciente` devolve um
  crachá novo, que o cliente grava na sessão.
- **Ações públicas:** senha acima de `SENHA_MAXIMA` (128) recusada antes de
  qualquer hash (e `maxlength="128"` nas telas); "Esqueci a senha" com limite
  por (perfil, e-mail) antes de ler planilha, cota própria
  (`REDEFINICOES_DIA_MAX`) separada da dos convites (`EMAILS_DIA_MAX`), cota
  reservada sob `LockService` antes de criar o link, link anulado se o e-mail
  não sai, resposta neutra sempre; piso de tempo nas falhas de login e nas
  respostas da redefinição (`PISO_LOGIN_MS`, `PISO_REDEF_MS`; calibração no
  débito 8.77); a tranca de 5
  falhas grava a tentativa antes de conferir a senha.
- **`ativo`:** critério único `_estaAtivo_` (o booleano `true` ou os textos
  `sim`, `s` e `true`, sem diferença de caixa e de espaços = ativo; o resto,
  inclusive vazio = inativo); o cliente recebe sempre `Sim`/`Nao`.
- **Cliente — geração da sessão:** `VMC_GERACAO_SESSAO` sobe no login feito,
  nos logouts e na sessão expirada; `chamarServidor` e `iniLerQuieto` descartam
  a resposta de um pedido feito numa geração anterior (a promessa não
  resolve), e o Início só mescla o nome na sessão se o crachá for o mesmo.
- **Cliente — sessão expirada:** remove só a sessão (rascunhos ficam, presos à
  sigla), fecha todas as sobreposições e esvazia as quatro que mostram conteúdo
  já renderizado — histórico, detalhe de escala, respostas, lista do Painel
  (`vmcFecharSobreposicoes_`); os modais de formulário limpam os campos ao
  abrir; o envio da anamnese não mostra `alert()` nesse caso.
- **Cliente — pedido compartilhado:** a chave de `_chamarUmaVez_` ordena as
  chaves do payload (`_chaveDoPedido_`), e `iniLerQuieto` monta o payload na
  mesma ordem do `chamarServidor`.
- **Cliente — WhatsApp:** habilitado com telefone válido, sem depender do
  envio por e-mail (o e-mail da conta continua obrigatório: o link é preso a
  ele); sem link em memória, o clique abre a aba na hora, pede
  `profEnviarConvite`/`admEnviarConvite` com `canal: 'link'` e navega a aba
  para o `wa.me`; com o link do cadastro ou do último convite na tela,
  reaproveita esse. O link fica guardado por sigla (`PROF_LINK_POR_SIGLA`, até
  47 h; no admin, `ADM_STATE.convites` por profissional) até o logout ou a
  sessão expirada, e é esquecido quando a própria página troca a senha, o
  e-mail ou desativa/exclui a conta — mudança feita em outra página não chega
  a ele (o servidor recusa o link velho com "Link inválido").

Decisão do usuário (29/09): virada única, sem compatibilidade com a senha
antiga e sem migração de hash; pacientes reconvidados aos poucos. A sigla
continua sendo a chave interna de tudo (planilhas, pastas, `Indice_Siglas`,
contratos de dados); o e-mail é só o identificador de login.

- **Identidade:** unicidade de conta = (perfil, e-mail), porque a mesma pessoa
  pode ser admin, profissional e paciente com o mesmo e-mail. A tela de login
  mantém a escolha do perfil. `Indice_Siglas` ganha a coluna `email`
  (aditiva) para resolver e-mail → sigla → profissional dono numa leitura;
  Controle, Profissionais e Admins ganham `email` para exibição e convite. O
  índice passa a ser gravado por nome de cabeçalho.
- **Crachá de sessão (`token`):** emitido por `autenticar(tipo, email, senha)`;
  assinado por HMAC-SHA256 com segredo em `PropertiesService` (script), carrega
  `tipo|sigla|profissional_id|expira` (6 h; desde o 18.1.2 com o 5º campo
  `impressao`); validar = recomputar a assinatura
  e conferir a validade; `ativo` conferido a cada chamada. Sem armazenamento
  de sessão (o `CacheService` pode expirar antes das 6 h). Toda ação exige o
  crachá, menos `ping`, `autenticar`, `pedirRedefinicao` e `definirSenha`;
  sigla e profissional saem do crachá, nunca do payload. Rotacionar o segredo
  derruba todas as sessões. Profissional e admin deixam de reenviar a senha.
- **Convite e redefinição:** `profEnviarConvite(sigla, canal, contato)`,
  `admEnviarConvite(profissional_id, canal)` e `pedirRedefinicao(tipo, email)`
  (resposta idêntica exista ou não o e-mail) geram um token aleatório de uso
  único, válido por 48 h, guardado só como SHA-256 na aba `Tokens` da
  `Sistema_VMC` (colunas `token_hash`, `tipo`, `sigla`, `expira`, `usado`; no
  18.1.2 também `email_destino` — ver "Endurecimento", que muda o que segue);
  `canal` = `email` (envia) ou `link` (só gera); ambos devolvem o link, que o
  botão WhatsApp da área do profissional abre em `wa.me/55<dígitos>` com a
  mensagem aprovada (nenhum envio automático). O e-mail sai por `MailApp` com
  remetente "COGNIATIVO", em HTML com texto puro de reserva. O texto puro tem a linha
  de destaque (nome + subtítulo) no topo, um único link `index-dev.html?ativar=<token>`
  e a assinatura do profissional no fim. **Desde o Pacote 16.11 o HTML segue o layout
  aprovado no Design** (entrega `marca_email` de 10/10/2026, em
  `Meu Drive\clinica-vmc\design_cogniativo\entrega\`): `_layoutEmail_` monta tabelas com
  estilo inline (600 px no máximo, bom a 375 px), logo embutido como `cid:logo`
  (`_enviarEmail_` passa `inlineImages` com o PNG de `EMAIL_LOGO_PNG_B64`, gerado de
  `docs/design/marca/logo-email.png`; sem a imagem o e-mail sai assim mesmo), título,
  pílula lavanda "Acompanhamento com:" (só quando há), saudação, parágrafo, botão
  (`EMAIL_HTML`: "Criar minha senha" / "Criar senha nova"), o endereço em texto
  (`EMAIL_LINK_RESERVA`), aviso, assinatura e, fora do cartão, o subtítulo e
  `EMAIL_RODAPE`; todo texto passa por `_escHtml_`, o único escapador de HTML do
  backend. Textos de corpo, saudação, aviso e assunto são os mesmos do texto puro;
  `enviarEmailsDeExemplo()` (fora do `doPost`, via `clasp run`) manda um convite e uma
  redefinição de exemplo só ao dono do script; a tela "Crie sua senha" chama
  `definirSenha(token, senha)`, que grava o hash e marca o token como usado;
  o cliente apaga o token da URL com `history.replaceState`.
- **Contato do paciente (decisão de 30/09):** o cadastro (Controle: `email`,
  `telefone`, só dígitos) é a única fonte; as colunas `email` e `telefone` da
  aba Anamnese permanecem (dados reais) e são espelhadas pelo servidor a cada
  gravação da anamnese, ignorando o que o cliente mandar nessas chaves; o
  formulário de anamnese não pergunta; o editor do profissional pré-carrega
  os campos de cadastro com os valores da anamnese quando a Controle está
  vazia, e `_atualizarContatoPaciente_` grava a Controle por nome de cabeçalho.
- **Marca (COGNIATIVO; logo desde o Pacote 16.10):** símbolo "C de terminais
  redondos + ponto" (entrega do Design de 10/10/2026, originais limpos em
  `docs/design/marca/`; ícones da aba e de atalho em `marca/`, ligados no
  `<head>` das três páginas). Duas tintas: o C em `--c-action` (no quadrado
  lavanda, `--c-marca-quadro`) e o ponto sempre um tom mais claro
  (`--c-marca-ponto`); no `index-dev.html` é o símbolo `#i-marca` do sprite.
  Na marca gráfica o nome vai em minúsculas, "cogniativo" (Figtree 600); os
  textos de tela e títulos seguem "COGNIATIVO". Barra: símbolo 17 px sem
  quadrado + nome 18 px, **sem a frase**; login empilhado (prancha 6B):
  quadrado lavanda 56 px, nome 26 px e a frase "pensar, registrar,
  transformar" (13 px) embaixo — a frase só aparece no login e no e-mail
  (decisão do usuário de 10/10); privacidade: símbolo 20 px + nome; admin:
  símbolo 24 px ao lado do título, cores fixas da marca. Subtítulo oficial "Psicoterapia para além das sessões, com intervenções cognitivo-comportamentais no dia a dia." em letra miúda (piso de 13 px) no rodapé do login e nos
  e-mails; admin e documentos só com o subtítulo. Títulos internos mudam no
  pacote de renomeação.
- **Senha:** (desde o 18.2.1 o formato é o v3 com pimenta — ver a subseção própria abaixo; o v2 só é conferido) hash `v2$<sal_hex>$<iter>$<hmac_sha256_hex>` com sal por usuário
  e iterações calibradas para 200–400 ms no Apps Script; mínimo de 8
  caracteres; comparação em tempo constante; 5 falhas por (perfil, e-mail)
  → 15 min de bloqueio (`CacheService`, chave `falha:<tipo>:<email>`);
  mensagem única "E-mail ou senha incorretos", inclusive para conta inativa.
- **Cadastro:** `profCadastrarPaciente` recebe nome, e-mail e telefone; o servidor gera a
  sigla (iniciais + desambiguação, dentro de `^[A-Z0-9_]{2,10}$`) e envia o
  convite. A função de arranque de uso único do 18.1 (gravava o segredo do crachá
  e os e-mails das contas admin e profissional) foi usada em 01/10 e **removida no
  18.2**. **Recuperação, se um dia for preciso** (não há função no código para isso):
  (1) *segredo do crachá perdido* — o login responde "Servidor sem segredo de sessão.":
  no editor do Apps Script, Configurações do projeto → Propriedades do script, criar
  `SEGREDO_SESSAO` com um valor longo e aleatório (dois UUID colados servem); nunca em
  código nem em documento; todas as sessões abertas caem e cada pessoa entra de novo;
  (2) *conta de admin ou profissional sem e-mail ou sem senha* — conferir o e-mail na
  aba `Admins`/`Profissionais` **e** na `Indice_Siglas` (mesma sigla e tipo) e usar
  "Esqueci a senha" no perfil certo: o link de 48 h chega ao e-mail cadastrado.
- **Fora do código:** as funções de teste (`testarSetup`,
  `testarAdmin13_1_1`) e os utilitários mortos (`criarAbaEscalas`,
  `atualizarSchemaSistemaVMC`) saem no 18.1; `doGet` devolve `ok:false`.
- **Cliente:** `sessionStorage.paciente` guarda sigla, e-mail e crachá; as
  sessões de profissional e admin ficam em memória com o crachá; `chamarServidor`
  acrescenta `token` a todo payload; `{ok:false, codigo:"sessao_expirada"}`
  leva ao login com aviso na tela (nunca `alert()`).

### E-mail único por profissional (Pacote 18.1.3 — publicado em 02/10/2026, @29)

A unicidade do e-mail de **paciente** vale dentro de cada `profissional_id`
(a recusa global "já está em uso" revelava a um profissional que a pessoa já
era paciente de outro consultório — sigilo); e-mail de **profissional** e de
**admin** segue único global. A sigla continua única global.

- **Cadastro e troca de e-mail:** `cadastrarPaciente` e `_gravarEmailIndice_`
  comparam o e-mail só entre pacientes do mesmo profissional.
- **Login (a senha decide):** `autenticar` confere a senha em todas as contas
  ativas do e-mail (`_contasPorEmail_`). Nenhuma confere → falha de sempre
  (mesma mensagem e piso; hash de descarte com zero contas). Uma confere →
  entra como antes. Mais de uma → `{ok:false, codigo:'escolher', opcoes:[{id,
  profissional}]}` **sem crachá**; o `id` é opaco (HMAC com o segredo de
  sessão, `_idEscolha_`), sem sigla nem `profissional_id`. A 2ª chamada
  (`escolha` no payload) reconfere a senha e só então emite o crachá; escolha
  inválida conta na tranca 5 falhas → 15 min.
- **Redefinição:** um link e um e-mail por conta ativa; com mais de uma, cada
  e-mail leva "Acompanhamento com: <profissional>" (`montarEmail` com 4º
  parâmetro). Cota reservada tudo-ou-nada (`_reservarEmail_(cota, quantos)`).
  Os links já são por conta (tipo + sigla) desde o 18.1.2: usar um derruba só
  os da mesma conta.
- **Cliente:** resposta `escolher` abre a tela "Com qual profissional deseja
  entrar?" (`#loginEscolher`, botões `.login-escolha-btn` via `textContent`);
  e-mail e senha ficam só em memória (`LOGIN_ESCOLHA`) até a 2ª chamada e são
  apagados ao entrar, voltar ou falhar; a conclusão do login é única
  (`loginConcluir_`), comum aos dois caminhos.

### Política de Privacidade e aceite (Pacotes 18.1.5 e 18.1.6 — publicados em 03/10/2026, @30)

- **Página:** `privacidade.html` na raiz — pública, sem login e sem JavaScript de
  sistema; tokens de `docs/design/tokens.css`; versão no topo = `POLITICA_VERSAO`
  do `Código.js` (**mudou o texto → sobe a versão nos dois**). Link discreto no
  rodapé do login.
- **Aceite na ativação:** o probe do `definirSenha` devolve `exige_aceite` (paciente
  sem aceite da versão atual) e `politica_versao`; a tela "Crie sua senha" mostra a
  caixa obrigatória e o cliente devolve `{aceite:true, versao_politica}`; o servidor
  recusa sem eles (`aceite_obrigatorio`) e, ao gravar a senha, grava
  `aceite_politica_em` (America/Sao_Paulo) e `aceite_politica_versao` na linha do
  paciente na **Controle** (onde vivem `senha_hash` e `ativo`; colunas por cabeçalho).
- **Aceite de quem já tinha senha:** `autenticar` devolve o booleano
  `aceite_pendente` no perfil (só do próprio paciente); o cliente mostra a tela única
  "Política de Privacidade" com "Continuar" e só entra depois de `aceitarPolitica`
  (ação autenticada pelo crachá — `chamarServidor` aceita token do chamador antes
  da sessão existir). Na escolha de profissional (18.1.3), o aceite é da conta
  escolhida. Redefinição de conta que já aceitou não pede de novo; profissional e
  admin não têm aceite.

### Execução de funções pelo Code (Pacote 18.1.4 — 03/10/2026)

`clasp --user run run-function <funcao>` executa qualquer função pública do
`Código.js` no servidor real, direto do Code — prova de pacote, backup sob
demanda (`rodarBackupAgora`), monitor (`rodarMonitorAgora`). Credencial nomeada
`run` (projeto GCP `cogniativo-clinica-vmc` desde 15/12/2026, no lugar do
`cogniativo-clasp`; configurações na seção 1 do status; `client_secret_clasp_run.json`
na pasta `Meu Drive\.credenciais-google\cogniativo-clinica-vmc\`, fora do repositório), separada da credencial
padrão de `push`/`deploy`. Roda o HEAD; a implantação fixa do app web não muda.
Limites: função com `_` final é interna (a API recusa); o projeto próprio só
enxerga as APIs ativadas nele (hoje: Apps Script, Drive, Sheets, Calendar, Gmail e Gemini API).
`versaoDoServidor` é a função de verificação. O editor do Apps Script deixou de
ser necessário para executar função. O aceite do 18.1.6 grava com apóstrofo
(texto literal; o Sheets retipava `'2026-10'` para data — achado da prova real,
deploy @31).

### Células seguras (Pacote 18.2 — publicado em 03/10/2026, @32)

- **Trava única `_celulaSegura_(v)`** — só age em `string`: se começa com `=`, `+`,
  `-`, `@`, tab, retorno de carro ou apóstrofo, grava `"'" + v`. O Sheets guarda o
  texto como digitado (o apóstrofo some na leitura) e nunca o trata como fórmula.
  Número, booleano, `Date`, `null` e vazio passam intactos.
- **`_celulaTexto_(col, v)`** é o que as gravações chamam: em coluna de **texto livre**
  (`_colunaTextoLivre_`) ou de **identificação** (`_colunaTexto_`), toda string não
  vazia ganha o apóstrofo — o que foi digitado não é retipado (`10/10`, `1-2`, `13:00`,
  `0123`, `2026-10`); nas demais colunas vale só a `_celulaSegura_`.
  - Texto livre: todas as colunas da Anamnese menos `timestamp`, `versao_formulario`
    e `data_nascimento`; `humor_observacoes` e os `*_o_que` do registro;
    `observacoes` e `item_funcional_texto` das escalas; `nome`, `nome_completo`,
    `observacoes` e `crp` dos cadastros.
  - Identificação: `sigla`, `profissional_id`, `email`, `telefone`, `cep`, `zip_code`,
    `cpf`, `rg`, `email_destino`, `aceite_politica_em`, `aceite_politica_versao` e
    `*_email`/`*_telefone`.
  - **Fora, de propósito** (alguma leitura trata como data, hora ou número, ou são
    estruturadas): `data_*`, `hora_registro`, `timestamp`, `humor_nivel`, subgrupos
    do registro, `*_preenchido`, itens e escores das escalas, `faixa`, `instrumento`,
    alertas, lock e auditoria, `expira`/`criado_em`/`usado` dos tokens, `senha_hash`.
- **Onde:** `montarLinha` (anamnese, registro, escala — desde o 18.6 a ficha da anamnese
  só é montada em `salvarAnamnese`), `_atualizarCamposLinha_`, `_historicoDaAnamnese_`, `_anexarPorCabecalho_`,
  `_atualizarLinhaPorChave_`, `_gravarEmailIndice_`, `cadastrarProfissional`,
  `atualizarProfissional`; `salvarGradeAtendimento` e o log do backup usam a
  `_celulaSegura_`. Valor só do servidor (cabeçalho, hash, status, carimbo de hora)
  não passa pela trava. Valor do servidor que **já traz o próprio apóstrofo** (aceite
  da política) vai no 5º parâmetro `camposServidor` de `_atualizarLinhaPorChave_` —
  pela trava ganharia um segundo, que ficaria gravado.
- **Formato texto (`@`)** nas colunas de identificação: aplicado uma vez nas abas que
  já existiam e, daí em diante, só onde aba ou coluna **nasce** (`_garantirColunas_`,
  `_formatarColunasTexto_` em `cadastrarPaciente` e `cadastrarProfissional`) — nenhuma
  gravação paga por isso. **O formato não basta sozinho:** `appendRow` ignora o `@` da
  coluna e ainda o desfaz na linha nova (medido em 03/10); quem protege a linha nova é
  o apóstrofo. O formato segura `setValue` nas linhas que já existiam.
- **Gravação nova se prova lendo a célula de volta no servidor real** (lições 105 e
  106): o mock do Node só imita o que já foi medido.

### Pimenta no hash de senha (Pacote 18.2.1 — publicado em 03/10/2026, @33)

- **Formato v3:** `v3$<sal_hex>$<iter>$<hmac_sha256_hex>`. É o mesmo HMAC-SHA256 iterado
  do v2, mas a chave deixa de ser a senha crua e passa a ser
  `HMAC-SHA256(PIMENTA_SENHA, senha)`. Sal por usuário e `ITER_SENHA` (300) como antes.
- **Pimenta:** propriedade do script `PIMENTA_SENHA` (32 bytes aleatórios em hex),
  criada uma única vez em 03/10/2026 por função temporária. Mora **só** nas
  propriedades do script: não está nas planilhas, nos backups, no código, no
  repositório nem em log, e nenhuma função a devolve. É separada de `SEGREDO_SESSAO`
  (trocar o segredo de sessão derruba as sessões, não as senhas). Efeito: uma cópia
  das planilhas ou de um backup, sozinha, não serve para testar senhas.
- **Sem pimenta o servidor recusa** gravar e conferir senha (inclusive v2), com a
  resposta genérica de sempre para quem chama e `console.error` no servidor — nunca
  cai para v2 em silêncio.
- **Toda gravação emite v3** (`gerarHashSenha`): ativação e redefinição
  (`definirSenha`), `alterarSenhaPaciente`, `profAlterarSenhaPaciente`,
  `trocarSenhaProfissional`. `conferirSenha` aceita v3 e v2. O hash de descarte
  (conta inexistente, sem senha ou com hash inválido) passa pelo caminho v3.
- **Regravação no login:** quando `autenticar` confere uma senha ainda guardada em v2
  (300 ou 5000 iterações), regrava **só aquela conta** em v3 na mesma chamada
  (`_gravarHashDaConta_`). Não é troca de senha: não chama `_invalidarLinks_`. O
  crachá sai depois, com a impressão do hash que ficou gravado; as sessões abertas
  dessa conta em outros aparelhos caem uma vez (a impressão mudou). No login com
  escolha de profissional (18.1.3) a primeira chamada não regrava nada; a segunda
  regrava só a conta escolhida.
- **Se a propriedade `PIMENTA_SENHA` for perdida ou trocada:** nenhuma senha v3
  confere mais e não há como recuperar. Criar uma pimenta nova (Configurações do
  projeto → Propriedades do script, valor longo e aleatório) e **todas as contas
  voltam por "Esqueci a senha"** (admin e profissional) e por convite ou "Esqueci a
  senha" (pacientes). O mesmo vale para o rollback: a @32 não confere v3 — voltar
  para ela obriga "Esqueci a senha" nas contas já regravadas.
- **Pisos de tempo (8.77), medidos em 03/10/2026 no servidor real**, 20 execuções por
  caminho com o piso zerado, conta de paciente descartável. Regra: piso = maior p95
  medido, arredondado para cima em 250 ms.

  | Caminho | p50 | p95 | máx. |
  |---|---|---|---|
  | `autenticar` — sucesso v3 | 1359 ms | 2007 ms | 3081 ms |
  | `autenticar` — falha de senha | 1295 | **3328** | 4515 |
  | `autenticar` — conta inexistente | 456 | 1015 | 1484 |
  | `autenticar` — sucesso com regravação v2→v3 (uma vez por conta) | 2578 | 3083 | 3810 |
  | `pedirRedefinicao` — conta existente, sem o envio | 2374 | 3330 | 3406 |
  | envio real de um e-mail (3 medições) | — | — | 219 |
  | `pedirRedefinicao` — conta inexistente | 318 | 490 | 1447 |
  | `pedirRedefinicao` — pedido repetido em 15 min | 33 | 42 | 44 |

  (**remedidos no 18.10: 2750 e 3250 — seção do 18.10**) `PISO_LOGIN_MS` = **3500** (3328 → 3500; a regravação não passou dos demais e
  entrou na conta) e `PISO_REDEF_MS` = **3750** (3330 + 219 = 3549 → 3750). Eram 2500
  sem calibração. O hash v3 isolado custa ~180–250 ms; o resto do tempo é leitura de
  planilha — refazer a medição quando o 18.10 reduzir as leituras por login.
- **Retenção:** `pastasExcedentes` reconhece `AAAA-MM-DD` e `AAAA-MM-DD_<sufixo>`
  (cópia extra feita antes de um pacote); conta **datas**, e as pastas com sufixo saem
  junto com a do mesmo dia. Nenhuma pasta de backup é apagada à mão.
- `medirHashSenha` mede o caminho v3 e devolve só números
  (`clasp --user run run-function medirHashSenha`).

### Escape único, saída única e camadas (Pacote 18.3 — publicado em 03/10/2026, só frontend)

- **Escapador único `esc(s)`** (`index-dev.html` e `admin.html`): converte `& < > " '` (o `&`
  primeiro); `null`/`undefined` → `''`; número → texto. `escapeHtml`, `escapeAttr`, `profEscHtml_` e
  `escapeHtmlAuto` são atalhos que chamam `esc`; não existe outro `.replace(/&/g…)`. Regra: todo dado do
  usuário ou do servidor que entra em `innerHTML`, template string ou atributo (`value="…"`,
  `aria-label`, `data-*`) passa por `esc`. Dado que vai para JS de `onclick` não é interpolado: vai
  num `data-*` escapado e o `onclick` lê `this.dataset.*` (sigla do paciente no painel do
  profissional, código da opção da escala). **Exceções (HTML interno, não escapado):** sprite e ícones
  (`vmcHumorIcone`, `cabIco`, `<svg><use href=#i-…>`), catálogo `ESC_ESCALAS` (`emoji`, `subtitulo`,
  textos educativos com `<strong>`), constantes de formulário (`ESCOLARIDADES`, `ESTADOS_BR`…) e HTML
  montado por funções que já escapam por dentro. Seletor CSS montado com dado (`querySelector('[value="…"]')`)
  não é HTML: fica para o 18.3.1 (`CSS.escape`).
- **Saída única `sairDoSistema(opcoes)`:** ⏻ da barra (`confirmarSaida(sairDoSistema)`, nos dois
  perfis), "Sair" do painel do profissional, sessão sem crachá e sessão expirada
  (`vmcSessaoExpirada_` → `sairDoSistema({ manterRascunhos: true })`). Sobe `VMC_GERACAO_SESSAO`, fecha
  as sobreposições, `sessionStorage.clear()` (na sessão expirada só os três rascunhos voltam, presos à
  sigla), zera `VMC_EM_ANDAMENTO`, solta `VMC_ESPERANDO_FAIXA` e esconde faixa e loading, e devolve ao
  valor inicial: `PROF_SESSAO`, `PROF_PACIENTE_SEL`, `PROF_LINK_POR_SIGLA`, `PROF_CONVITE`, `graEstado`,
  `CAL_*`, `AUTO_STATE` (fica na sessão expirada) e `VMC_ULTIMA_SIGLA_PACIENTE`, caches
  (`descartarCachesPaciente_`), `P5_STATE`, `P8_STATE`, `ESC_STATE`, `ESC_TEXTOS`, `ESC_LIBERADOS`,
  `RR_RESPOSTAS_CACHE`, `ANAM_STATE`, `INI_STATE`, `P136_ESTADO`, `HIST_*`, `CHK_ENV.periodo`, `LOGIN_*`
  (`resetarTelaLogin_`), crachá e menu da barra; esvazia os contêineres com dado lido do servidor
  (`profDashboardConteudo`, `profPacienteConteudo`, `autoHistLista`, `pevConteudo`, `eschConteudo`,
  `anamConteudo`, `iniContinuidade`, `graDias`). Estado global novo por sessão = entrar nessa função.
  O paciente não tem variável `SESSAO`: a sessão dele é a chave `paciente` do `sessionStorage`.
- **Escala de camadas (`z-index`):**

| Camada | z-index |
|---|---|
| `.cal-col-head` (cabeçalho fixo da agenda) · `.p11-mhead` | 5 · 10 |
| `.pac-hamburger-dropdown` · `.barra-acao` (celular) · `.topbar` · `.p11-mov` | 90 · 95 · 100 · 100 |
| `.modal-overlay` (genérico) | 2000 |
| `.pev-modal-overlay` · aviso flutuante do profissional (inline) | 9999 |
| `.p5-modal-overlay` · `.folha-scrim` ("Sair sem enviar?") | 10000 |
| `.hist-modal-overlay` | 10001 |
| `.rr-submodal-overlay` ("Minhas respostas") | 10100 |
| **`.loading-overlay`** (18.3: era 1000) | **10200** |
| **`.erro-rede`** — faixa "Tentar de novo" (18.3: era 1001) | **10300** |

  Regra: loading e faixa de erro ficam acima de qualquer modal ou folha; modal novo usa até 10199.
- **SRI:** `chart.js@4.4.1/dist/chart.umd.min.js` (jsDelivr) com `integrity="sha384-…"` calculado do
  arquivo baixado (`openssl dgst -sha384 -binary | openssl base64 -A`, conferido em dois downloads) e
  `crossorigin="anonymous"`. Trocar a versão = recalcular o hash.
- **CSP (18.8):** `<meta http-equiv="Content-Security-Policy">` logo depois do `charset` em
  `index-dev.html`, `admin.html` e `privacidade.html` (o `index.html`, só redirecionamento desde 07/10/2026, tem a sua: nada além do script com hash); cada página lista só as origens que usa
  (`script.google.com` e `script.googleusercontent.com`, `viacep.com.br`, `cdn.jsdelivr.net`,
  `fonts.googleapis.com`, `fonts.gstatic.com`; `img-src 'self' data:` por causa dos ícones em `data:` do CSS).
  `'unsafe-inline'` fica (manipuladores inline); `'unsafe-eval'` não entra. **Origem nova de script, fonte,
  imagem ou `fetch` só funciona depois de entrar na CSP da página.** Links de navegação (`wa.me`, Correios)
  não dependem dela.
- **Barra sem código montado de texto (18.8):** `vmcAcaoDaBarra_(codigo)` executa `data-barra-voltar` e
  `data-barra-acao-onclick` por uma lista fechada de funções (formatos `nome()` e `nome('texto')`); função
  nova usada nesses atributos entra na lista.
- **Zoom:** viewport `width=device-width, initial-scale=1.0` (sem `maximum-scale` nem `user-scalable=no`).
- **Confirmação na tela:** `vmcAvisoOkNaTela(msg)` — o `autoAvisoEl` com `.auto-aviso-ok` (cor
  `--c-pos-ink`, ícone `i-check`, `role="status"`) no topo da tela ativa; `abrirSecao` remove. Usado na
  troca de senha do paciente (era `alert()`) e, desde o 18.4, na troca feita pelo profissional.

### Regressões visuais (Pacote 18.4 — publicado em 03/10/2026, só frontend)

- **Ícone fora do escape (8.48):** HTML do sprite nunca passa por `esc()`; só o dado passa. Chip de alerta
  da lista do profissional = `<svg #i-alert>` + `Alerta: <instrumento> · item <N> · <dd/mm/aaaa>`, em que só
  `a.instrumento`, o número do item e `a.data` passam por `esc()`. O número sai de `a.item` por uma regra
  única, `vmcNumeroDoItem_` (`PHQ9_item9` → 9, `DASS21_item21` → 21, `9` → 9; sem número, o trecho
  " · item N" some; sem data, " · data" some). DASS-21: o ícone de cada subescala (`subescalasMeta.icone`,
  constante do catálogo) entra cru em `.rr-sub-icone`.
- **Humor ausente (8.50):** `vmcHumorNivel_(v)` devolve 1–5 ou 0 — nunca 3. Com 0: cartão (Meus Registros e
  ficha do profissional) sem rosto e com a pílula "Sem registro de humor" (`vmcHumorPill_`); modal de leitura
  sem rosto, "Sem registro de humor"; edição sem rosto marcado, rótulo `.p136-humor-vazio` e
  `#p136HumorNivel` vazio — salvar sem escolher **não envia** `humor_nivel` (o servidor só grava as chaves
  recebidas). O gráfico do Painel ainda desenha humor ausente como 3 (fora do escopo; candidato).
  `humor_observacoes` aparece escapada abaixo do humor no modal de leitura (`.hist-modal-head-obs`), no
  cartão da checagem sem lupa (`.histc-obs`) e no campo "Observações" da edição.
- **Regra dos avisos (8.31):** erro vai para a própria tela com `vmcAvisoNaTela(msg, ancora?)` — o
  `autoAvisoEl` (`role=alert`) com `data-aviso-tela`, no topo da tela ativa ou logo antes de `ancora`
  (nas escalas, a barra `.esc-nav`); um por tela; `abrirSecao` remove; "Responda todas as questões" sai
  quando o botão destrava. "Sessão expirada" que já saía continua saindo: `sairDoSistema()` e depois
  `vmcAvisoNoLogin_(msg)` no `#loginError` (o envio da escala sem sessão, que não saía, mostra o aviso na
  tela). Mesmo texto do `alert()` antigo. Restam 10 `alert()`: anamnese 6 (18.6) e profissional 4 (18.5).
- **Seletor com valor do servidor (8.83):** valor interpolado em `querySelector` passa por `CSS.escape`
  (restauração da anamnese, antecedência da grade).

### Desempenho e integridade do backend (Pacote 18.10 — publicado em 03/10/2026, @34 = 18.10a e @35 = 18.10)

- **Memória por chamada (8.34).** `_MEMO_` (variável do módulo, zerada no início do `doPost` por
  `_memoZerar_(true)`): toda planilha é aberta por `_abrirPlanilha_(id)` — uma vez por chamada
  (Sistema_VMC, Controle, planilha do paciente); a Controle fica em `_MEMO_.controles`; o
  `Indice_Siglas` é lido uma vez (`_indiceValores_`, só dentro do `doPost`) e quem grava no índice
  chama `_memoEsquecerIndice_()`. Não existe mais `SpreadsheetApp.openById` fora de `_abrirPlanilha_`.
- **`genero` e `pedido_alteracao` (18.8.1).** Duas colunas aditivas na aba `Profissionais`, criadas pelo cabeçalho no
  primeiro uso. `genero`: `M`, `F` ou vazio (vazio = textos no masculino); só o próprio profissional grava, em
  "Meus dados" (`profSalvarMeusDados`); decide "Psicólogo/Psicóloga — CRP" (`_assinaturaDe_`), "Aqui é o/a" e
  "Área do Psicólogo/da Psicóloga". `pedido_alteracao`: JSON `{ campos: { nomeCompleto, email, telefone, crp }, em }`
  com o que o profissional pediu para mudar — o cadastro só muda quando o admin aprova (`admAprovarPedido`, que
  aplica por `atualizarProfissional`) e o pedido sai na aprovação ou na recusa (`admRecusarPedido`). Um pedido por
  vez. `listarProfissionais` devolve o pedido já lido (`pedido`), nunca a célula crua. A aba `Admins` não tem CRP
  nem gênero: o admin é o controlador do sistema.
- **Carimbo pelo cadastro (18.8.1).** O nome exibido em "Alterado por…", "Última alteração por…" e "Registrado
  por…" é o do cadastro na hora da leitura: `_nomesDoCarimbo_(sigla, profissionalId)` + `_carimbosDoCadastro_` em
  `lerHistorico`, `lerEscalas`, `lerDadosPaciente` e nas respostas de edição. O nome gravado em `autoria_campos` e
  em `criado_por_nome` é só reserva (cadastro ilegível); nada é regravado. Leitura nova que devolva carimbo passa
  pelas mesmas funções.
- **`controle_id` (8.34).** Coluna `controle_id` na aba `Profissionais` (criada pelo cabeçalho, texto).
  `abrirControleDoProfissional` abre por id; a busca por nome na pasta do Drive só roda com a coluna
  vazia ou com id que não abre, e grava o id encontrado (`_gravarControleId_`). Profissional novo já
  nasce com o id.
- **Indicadores do paciente na Controle (8.62).** Colunas na aba `Pacientes` da Controle, pelo
  cabeçalho (`COLUNAS_INDICADORES`): `ind_total_auto`, `ind_ultimo_auto` (JSON `{data, humor}`),
  `ind_total_escalas`, `ind_ultima_escala` (JSON `{nome, faixa, data}`), `ind_alertas_json` (JSON do
  alerta crítico mais recente; vazio = nenhum), `ind_nome` (nome da Anamnese, que a lista mostrava;
  vazio = nome do cadastro) e `ind_atualizado_em` (texto `aaaa-MM-dd HH:mm:ss`). Datas dentro do JSON
  já em `DD/MM/AAAA`. `_calcularIndicadores_(planilha)` usa as mesmas regras da lista do 13.2.3;
  `_indicadoresAposGravar_` roda em toda gravação do paciente (`salvarAnamnese`,
  `salvarAutomonitoramento`, `salvarEscala`, `pacienteAtualizarAnamnese`,
  `pacienteEditarAutomonitoramento`) e em toda edição pelo profissional (`profSalvarAnamnese`,
  `profEditarAutomonitoramento`), na mesma chamada e na mesma trava; se a atualização falhar,
  `ind_atualizado_em` é esvaziado. `listarPacientesDoProfissional` lê **só a Controle**; abre a
  planilha de um paciente apenas quando `ind_atualizado_em` está vazio (recálculo preguiçoso, uma vez).
  O contrato da resposta não mudou (ganhou `ind_total_escalas`). **Edição direta na planilha do
  paciente (fora do sistema) não atualiza os indicadores:** esvaziar `ind_atualizado_em` da linha
  força o recálculo na próxima lista. O mesmo vale depois de um rollback para versão anterior à @34.
- **Trava de gravação (8.45).** `_comTrava_(fn)`: `LockService.getScriptLock()` com `waitLock(10000)`,
  reentrante na mesma execução. O `doPost` roda dentro dela toda ação de `ACOES_COM_TRAVA` (todas as
  que gravam); `autenticar` (regravação v2 → v3) e `pedirRedefinicao` (cota e links) pegam a trava só
  no trecho que grava, por causa do piso de tempo; gravação acessória dentro de leitura
  (`controle_id`, recálculo preguiçoso) usa `_comTravaSeDer_` (sem a trava, só registra e segue).
  Sem a trava em 10 s: nada é gravado, resposta `{ok: false, codigo: 'ocupado', erro: MSG_OCUPADO}`
  ("Não foi possível gravar agora. Tente de novo.") e `console.error` no servidor. A trava de presença
  do registro (`editando_quem`/`editando_desde`) **não mudou** — será substituída no 18.5.
- **Identificador único do envio (8.14).** O cliente gera `id_envio` (UUID, `vmcNovoIdEnvio_`) a cada
  clique em "Enviar" (registro, escala, anamnese) e o manda dentro de `dados`; o "Tentar de novo" da
  faixa repete a mesma chamada, com o mesmo id. O servidor guarda `id_envio` na linha (coluna pelo
  cabeçalho, texto) e, se o id já existe na aba (`_linhaDoEnvio_`, lê só a coluna), responde
  `{ok: true, duplicado: true, registro}` sem gravar. Id fora do formato (letras, números e hífen, 8 a
  64) é descartado; cliente sem `id_envio` grava como antes.
- **Autoria pelo servidor (8.46).** `CAMPOS_DO_SERVIDOR` (`timestamp`, `versao_formulario`, `sigla`,
  `profissional_id`, `editado`, `editado_por`, `editado_em`, `editando_quem`, `editando_desde`): o
  que vier do cliente com esses nomes é descartado em todo caminho que grava (`_dadosDoCliente_` +
  `montarLinha`); `editado_por` sai do crachá. `versao_formulario` vem de uma constante por formulário:
  `VERSAO_FORM_ANAMNESE`, `VERSAO_FORM_AUTO`, `VERSAO_FORM_ESCALAS` (as três em `v1` em 03/10/2026;
  sobe a do formulário que mudar).
- **Assinatura dos e-mails.** `EMAIL_ASSINATURA` fixa saiu. Convite e redefinição do **paciente**:
  nome e CRP do profissional dono (`_assinaturaDoProfissional_`, colunas `nome_completo` e `crp` da aba
  `Profissionais`; sem CRP, só o nome). Convite de profissional: o admin que enviou. Redefinição de
  profissional e de admin: o primeiro admin ativo (`_assinaturaDoSistema_`). As linhas de formação
  (`EMAIL_FORMACAO`) saíram no 18.8.1: a assinatura é só o nome e, havendo CRP, "Psicólogo/Psicóloga — CRP". No WhatsApp, "Aqui é o <primeiro nome>" de quem está logado.
- **Rascunho no servidor (G2, 8.57 — 18.10b).** Aba `Rascunho` na planilha do paciente (cabeçalhos
  `tipo`, `atualizado_em`, `dados_json`), uma linha por tipo: `auto_negativo`, `auto_positivo`,
  `escala_<codigo>` (o código como o cliente usa, ex. `escala_PHQ-9`) e `anamnese`. Nasce no primeiro
  uso. Ações pelo crachá do paciente: `salvarRascunho {tipo, dados}` (regrava a linha do tipo; limite
  de 45 mil caracteres), `lerRascunhos` e `apagarRascunho {tipo}`. Toda gravação definitiva apaga o
  rascunho do tipo na mesma chamada (`_rascunhoEnviado_`). A aba fica **fora** de indicadores,
  histórico, varreduras e comparação de restauração (nenhum deles a lê); a cópia de backup leva o
  arquivo inteiro. **Rollback para a @33 não lê a aba: o dado fica nela, sem perda.**
  Cliente: `RASC_SERVIDOR`; todo "Sair" da folha "Sair sem enviar?" chama `rascSalvarNoServidor_`
  (a cópia do `sessionStorage` continua); o Início lê `lerRascunhos` em segundo plano e mostra
  `#iniRascunho` ("Você tem um registro começado em <dd/mm> às <hh:mm>. Continuar ou descartar?",
  botões "Continuar" e "Descartar") para o rascunho mais recente; "Continuar" grava o rascunho no
  aparelho e reabre o fluxo pelo caminho de cada módulo. Registro sem tipo escolhido e anamnese em
  edição de uma já enviada continuam só no aparelho.
- **Pisos de tempo remedidos** (mesmo método do 18.2.1, 20 execuções por caminho): `PISO_LOGIN_MS`
  3500 → **2750** e `PISO_REDEF_MS` 3750 → **3250** (tabela no comentário do código).

## Backup e monitoramento (Pacote E3 — ativado em 30/09/2026, ajustado em 01/10)

`backupSobDemanda_()` (invólucro público `rodarBackupAgora`) copia a
`Sistema_VMC`, cada Controle e cada planilha de paciente (profissionais
ativos ou não) para `Backups/AAAA-MM-DD/` (`DriveApp.makeCopy`), confere o
resultado contra uma expectativa derivada da Controle e registra uma linha
na aba `Backups` da `Sistema_VMC`. **Roda sob demanda, quando o Code
indica** (mudança com risco de perda) — nunca por gatilho. Guarda **as
últimas 5 cópias** (`pastasExcedentes`; a limpeza só roda com o dia fechado
limpo). Backup que falha nunca parece saudável: falha total lança exceção e
falha parcial manda e-mail ao dono (remetente e assunto "COGNIATIVO - …", texto com acentos desde o 16.11; continua em texto puro).

`monitorarPing_()` (invólucro `rodarMonitorAgora`) chama o `ping` da
implantação de produção **1× ao dia** (gatilho criado por
`instalarGatilhos()`, entre 7 h e 8 h, America/Sao_Paulo) e envia e-mail
**só em falha** (máximo 1 por hora; texto `"O monitor diário"` corrigido no `21.12.0`). O `ping` devolve `url`
(`ScriptApp.getService().getUrl()`) e `hora_servidor`, prova necessária
para um staging por implantação (candidato E2-lite no status). **Desde o `Pacote 21.12.0` (`OS Motor 3 — Guardião Interno`, 29/12/2026):** `instalarGatilhos()` gerencia `4` gatilhos idempotentes (`monitorarPing_` diário `7 h`, `enviarLembretes_` `5 min`, `executarFaxinaColegasDiaria_` diário `04h15` em lixeira de 30 dias desacoplado do `monitorarPing_` e `executarBackupSemanal_` domingo `03h30` em `America/Sao_Paulo`), além de `rodarBackupAgora` como pré-voo antes de pacotes Nível 2/3 e `4` heartbeats Zero-PII na aba `Saúde_Robôs` (`motor3_lembretes_5min`, `motor3_faxina_colegas`, `motor3_ping_interno`, `motor3_backup_planilhas`).

Manifesto (`appsscript.json`): os `oauthScopes` são **explícitos** — a
declaração substitui a inferência automática, então serviço novo no
`Código.js` exige acrescentar o escopo correspondente no mesmo pacote,
senão falha em execução. `executionApi: { access: "MYSELF" }` limita a API
de execução ao dono e **não** toca `webapp.access: ANYONE_ANONYMOUS`; é
seguro carregar para a produção no deploy do 18.1.

## Registro e edição pelo profissional (Pacote 18.5 — publicado em 03/10/2026, @36)

O profissional cria e edita registros de automonitoramento, escalas e anamnese de
qualquer paciente seu; o paciente continua editando os seus. Autorrelato e anotação
do terapeuta nunca se confundem: cada campo alterado carrega quem alterou e quando.

**Edição conjunta por campo (substitui a trava de presença, débito 8.47).** Toda
edição — paciente ou profissional; registro, escala, anamnese — manda ao servidor só
os campos alterados (`campos: {coluna: valor}`) e um `id_envio`. O servidor grava só
essas colunas (`_editarCampos_` → `_atualizarCamposLinha_`), nunca a linha inteira:
dois editores ao mesmo tempo não se bloqueiam; em campos diferentes os dois valores
ficam, no mesmo campo vale a última gravação. O servidor também compara cada valor
com o que já está na célula (`_mesmoValor_`, que conhece data, hora e número retipados
pelo Sheets): valor igual não é gravado nem carimbado — por isso um cliente antigo,
que ainda manda a linha toda em `dados`, grava só o que mudou de fato. O reenvio da
mesma edição ("Tentar de novo", mesmo `id_envio`) responde `duplicado: true` sem
gravar (`CacheService`, chave `edicao:<id>`, 6 h). `editando_quem` virou aviso na tela;
as funções `*MarcarEditandoAuto`, `*LimparEditandoAuto` e `lerEditandoAuto` não mudaram
e as colunas `editando_*` ficam (contrato vivo).

**Carimbo por campo.** Coluna `autoria_campos` nas abas Automonitoramento, Escalas e
Anamnese (criada pelo cabeçalho no primeiro uso; planilha nova já nasce com ela):
`{ "<coluna>": { "por": "paciente|profissional", "em": "aaaa-MM-dd HH:mm:ss" } }`,
atualizada só nas chaves alteradas; `por` sai do crachá, nunca do cliente
(`autoria_campos` e `criado_por` entraram em `CAMPOS_DO_SERVIDOR`). `editado_por` e
`editado_em` continuam dizendo quem mexeu por último na linha (as duas colunas passaram
a existir também em Escalas e Anamnese). Acima de 40.000 caracteres ficam os 200
campos alterados mais recentemente, com registro no log. Na tela, `vmcCarimboHtml_`
mostra o carimbo junto do campo, na leitura e na edição, só onde há carimbo — textos
aprovados em 03/10: para o paciente, "alterado pelo seu psicólogo em dd/mm às hh:mm"
e "alterado por você em …"; para o profissional, "alterado pelo paciente em …" e
"alterado por você em …". Limite conhecido: no formulário de 4 passos da anamnese do
paciente o carimbo aparece nos campos simples (`f_<coluna>`); nos grupos de marcação
ele aparece só na leitura.

**Criação pelo profissional.** `profCriarAutomonitoramento` e `profCriarEscala` recebem
o mesmo payload do paciente (`id_envio` obrigatório; reenvio = `duplicado`) e gravam
`criado_por = profissional` (coluna nova, pelo cabeçalho), `editado_por` e
`editado_em`; o rascunho do paciente não é tocado e os indicadores da lista são
atualizados na mesma chamada. Registro enviado pelo paciente fica com `criado_por`
vazio. O paciente vê no cartão "registrado pelo seu psicólogo em dd/mm"
(`vmcFaixaCriadoHtml_`); não há botão de apagar. No frontend não existe cópia de
formulário: "Novo registro" e "Nova escala" abrem as telas do paciente com
`PROF_FLUXO = { sigla }` — `carregarSessao()` devolve o paciente selecionado (o crachá
continua o do profissional), `profFluxoAdaptar_` troca o envio pela ação do profissional
e responde `lerHistorico`/`lerEscalas` com o que `profLerDadosPaciente` já trouxe, os
cadeados de primeira vez não valem, e `abrirSecao` devolve à tela do paciente qualquer
destino fora do fluxo (`profFluxoEncerrar_`). O rascunho no servidor continua só do
paciente.

**Escore das escalas no servidor.** `ESCALAS_CALCULO` (itens, valor máximo, itens
invertidos, subescalas, itens críticos, faixas — sem nenhum texto de item) foi gerada
do catálogo do frontend (`ESC_ESCALAS`) e `_escoresDaEscala_` repete as contas de
`escCalcularEscoreEAlerta`; a paridade é provada em Node com 400 respostas por
instrumento (os 7). Em `profCriarEscala` e `profEditarEscala` o escore, a faixa e o
alerta são sempre os do servidor (o que o cliente mandar nessas colunas é descartado);
na edição só os itens alterados levam carimbo e a linha resultante é validada antes de
gravar (resposta faltando ou fora da faixa recusa sem gravar). **Mudou o catálogo de
uma escala no frontend → regenerar a tabela e rodar o Node.** `salvarEscala` (paciente)
continua gravando o escore calculado no cliente, como antes.

**Leituras do paciente por colunas e paginadas (8.87).** `lerHistorico` e `lerEscalas`
devolvem os 60 registros mais recentes (`PAGINA_LEITURA`; teto 200), em ordem
cronológica, só com as colunas de `COLUNAS_LEITURA_AUTO` / `COLUNAS_LEITURA_ESCALAS`
(o que o cartão, a lupa, a edição e o Painel leem; ficam de fora `versao_formulario`,
`id_envio` e `editando_desde`). `antes` = quantos o cliente já tem: "Carregar mais"
(Meus Registros e histórico de escalas) pede a página anterior. A resposta traz
`total_registros`/`total`, `tem_mais` e, no histórico, `tem_negativo` (a regra de
primeira vez não pode depender do que coube na página); a anamnese vem só na primeira
página. O Painel e o gráfico da checagem buscam as páginas anteriores sozinhos quando
o período pedido vai além do que está carregado (`pevCompletar_`), e a ordinal da
escala ("esta é sua Nª aplicação") carrega todas antes de contar. Nessas duas ações o
`doPost` guarda em `_MEMO_.linhas` a linha do paciente e a do profissional dono — o
portão do crachá e a ação liam a mesma linha, cada um a sua leitura. A leitura do
profissional (`profLerDadosPaciente`) continua trazendo tudo.

**Lista do profissional.** `aceite_em` (DD/MM/AAAA, de `aceite_politica_em`; vazio quando
não há) aparece no cartão do paciente como "Aceite: …".

Conceituação cognitiva fica para o Módulo 3.

## Anamnese (Pacote 18.6 — publicado em 03/10/2026, @37)

**Montador único.** A linha da ficha (linha 2 da aba `Anamnese`) é montada num lugar só:
`salvarAnamnese`, no primeiro envio. Com a ficha já existente, o mesmo `salvarAnamnese`
vira edição por campo (`_editarAnamnesePorCampos_`: compara com a célula, grava só o que
mudou, carimba) — nunca cria segunda linha, e campo ausente do envio não apaga célula.
`id_envio` continua valendo para o reenvio (o do primeiro envio pela coluna; o dos
seguintes pelo `CacheService`). `pacienteAtualizarAnamnese(sigla, campos, idEnvio)` e
`profSalvarAnamnese(s, siglaPaciente, contato, campos, idEnvio)` só aceitam `campos`:
o caminho que regravava a linha inteira a partir de `dados` saiu, e payload sem `campos`
recebe "Dados da anamnese ausentes". Edição sem ficha enviada continua recusada.

**Histórico.** Aba `Anamnese_Historico` na planilha do paciente (`campo`, `valor_anterior`,
`por`, `em`), criada no primeiro uso por `_historicoDaAnamnese_`, chamada só por
`_editarAnamnesePorCampos_`, dentro da trava da ação. Uma linha por campo efetivamente
alterado; o valor anterior é o da célula lido antes de gravar (`_editarCampos_` devolve
`anteriores` e `em`), passa por `_celulaTexto_` (coluna `valor_anterior` é texto livre:
`0123`, `10/10` e `=1+1` ficam como estavam; data retipada pelo Sheets vira `aaaa-mm-dd`);
`por` sai do crachá e `em` é o mesmo instante do carimbo de `autoria_campos`, gravado como
texto. Nada mudou → nenhuma linha. Sem tela e sem ação de leitura; entra no backup por ser
aba da planilha do paciente.

**CEP.** Depois da busca no ViaCEP só fica travado o campo que a busca preencheu
(`anamCepTravar_`); o que veio vazio (CEP único de município: rua e bairro) fica aberto para
digitação, e a validação cobra a rua com o "Campo obrigatório" do próprio campo. A frase
"Não foi possível buscar o endereço. Tente outro CEP." ficou só para a falha real da busca
(campo ainda travado e vazio). Alterar o CEP (`onCepInput`) reabre os quatro campos e limpa
o que tinha vindo da busca anterior (travado = veio da busca); `ANAM_STATE.cepBuscado` e
`cepAbertos` guardam o CEP buscado e os campos que o paciente digita, para seguirem abertos
ao voltar ao passo. **Exterior:** a tela do paciente lê e envia na chave do cabeçalho,
`zip_code` (o id do campo no DOM continua `f_cep_exterior`); `cep_exterior` não existe em
nenhuma planilha (conferido nas 20 em 03/10) e deixou de existir no código.

**Avisos e carimbos.** Os 6 `alert()` da anamnese viraram aviso na tela
(`vmcAvisoNaTela` junto do bloco que falta; "Sessão expirada" no login, por
`vmcAvisoNoLogin_`) — não resta `alert()` real no `index-dev.html`. Na edição pelo paciente o
carimbo aparece também nos campos compostos (medicação, categorias de transtornos, sinais
de risco, condições clínicas), nas pessoas de confiança e nas perguntas de sim/não
(`anamCarimbosAplicar_`). `vmcFaixaCriadoHtml_` mostra "registrado por você em dd/mm" na
tela do profissional (lista de registros e histórico de escalas) e "registrado pelo seu
psicólogo em dd/mm" na do paciente.

**18.6.1 (@38) — carimbo com nome.** O carimbo de `autoria_campos` passou a ser
`{por, em, nome}`: `nome` é gravado pelo servidor (`_nomeDeQuemAltera_`: profissional =
`nome_completo` do cadastro; paciente = `ind_nome` — o nome da anamnese — ou o `nome` do
cadastro), nunca vem do cliente e guarda o nome da hora da alteração. A tela mostra
"Alterado por <Nome> em dd/mm/aaaa às hh:mm" (`vmcCarimboTexto_`), o mesmo texto para
paciente e profissional; carimbo sem nome mostra só a data. Visual: `--t-carimbo` (12 px,
peso 400) e `--c-ink-carimbo` (5,0:1), decisão do usuário ("menor e mais claro, para não
poluir"); o seletor `.review-row span.vmc-carimbo` existe para vencer `.review-row span`,
que dava ao carimbo a cor do valor. A leitura da anamnese não tem mais os textos
"fale diretamente com seu terapeuta" e "Visualização somente leitura".

**18.6.2 (@39) — "Registrado por" e última alteração.** Registro e escala criados pelo
profissional guardam `criado_por_nome` (coluna nova em Automonitoramento e Escalas, gravada
por `_autoriaDeCriacao_(profissionalId)`; em `CAMPOS_DO_SERVIDOR` e nas `COLUNAS_LEITURA_*`);
`vmcFaixaCriadoHtml_` mostra "Registrado por <Nome> em dd/mm/aaaa às hh:mm" (data e hora do
`timestamp` da linha), igual nas duas telas; sem nome, só a data. A faixa do topo da leitura
da anamnese mostra "Última alteração por <Nome> em …" (`vmcUltimaAlteracaoTexto_`: o carimbo
mais recente de `autoria_campos`; vazio quando não há carimbo).

## Velocidade do profissional (Pacote 18.11 — publicado em 04/10/2026, @40)

Medição que guiou o pacote (conta real do profissional, só leitura, uma execução por amostra):
toda ida ao Apps Script custa **1,1–1,8 s só de caminho** (`ping`, que não faz nada no servidor),
e por cima disso vinha o trabalho do servidor — portão do crachá 0,5 s, lista 1,3 s, abrir paciente
2,2 s. O conserto ataca os dois lados: menos trabalho por chamada e menos chamadas.

**Portão do crachá em cache (`_validarToken_`).** A ordem não mudou: assinatura e validade do crachá
primeiro (`lerToken`), sempre. Depois, em vez de abrir a `Sistema_VMC` em toda chamada, o portão lê
do cache do script (`CacheService`) a chave `portao:<perfil>:<SIGLA>:<dono>`, que guarda a impressão
da credencial (`impressaoCracha`, a mesma que já vai dentro do crachá — nunca o hash), o nome e o
e-mail da conta. Só passa pelo cache o crachá cuja impressão é igual à guardada; qualquer outro vai
à planilha, como antes. Só entra no cache conta que a planilha acabou de aprovar (ativa, e com o
profissional dono ativo, no caso do paciente); recusa nunca é guardada. Validade: `PORTAO_CACHE_SEG`
= 300 s, sem renovação — a cada 5 min uma chamada confere na planilha de novo.

**Invalidação imediata (`_portaoEsquecer_`).** Toda ação do sistema que muda senha, e-mail, nome,
`ativo` ou exclui uma conta solta a chave depois de gravar (com `SpreadsheetApp.flush()` antes):
`_gravarHashDaConta_` (ativação, redefinição, troca pelo próprio paciente, regravação v2→v3),
`profAlterarSenhaPaciente`, `trocarSenhaProfissional`, `_gravarEmailIndice_`,
`_atualizarContatoPaciente_`, `atualizarProfissional`, `_alterarStatusPacienteControle_`,
`_alterarStatusProfissional` (o profissional **e todos os pacientes dele**,
`_portaoEsquecerProfissional_`), `profExcluirPaciente` (portão, dono e planilha) e `_anexarIndice_`
(conta nova). O atraso de até 5 min só existe para edição feita direto na planilha. **Regra para
pacote futuro: ação nova que mude senha, e-mail, `ativo` ou exclua conta chama `_portaoEsquecer_`.**

**O que mais mora no cache (fatos que não mudam, nunca estado de acesso):** `dono:<SIGLA>` (o
profissional dono do paciente, lido do `Indice_Siglas`; 5 min; `resolverProfissionalIdPorSigla`),
`controle:<profissional_id>` (id da Controle; 6 h; `abrirControleDoProfissional` confere que o id
abre e tem a aba `Pacientes`) e `planilha:<SIGLA>` (id da planilha do paciente; 6 h;
`_obterPlanilhaIdPaciente_`). O cache nunca é a fonte: sem a chave, ou com o `CacheService` fora do
ar, a planilha é lida como antes (`_cacheLer_`, `_cacheLerVarias_`, `_cacheGuardar_`,
`_cacheEsquecer_`; uma leitura de cada chave por chamada, em `_MEMO_.cache`). O isolamento entre
profissionais continua igual: o dono vem do Índice e é comparado com o profissional do crachá em
cada função. O segredo do crachá e a pimenta **não** vão para o cache.

**Login.** `autenticar` lê o Índice por `_indiceValores_` (sem conferir colunas), deixa o portão em
cache ao emitir o crachá e, para o profissional, devolve `pacientes` (a mesma lista de
`profListarPacientes`) na própria resposta — a tela não faz a segunda chamada. Pisos de tempo,
iterações do hash e validade do crachá não mudaram; a falha continua igual e não traz lista.

**Leituras.** `ACOES_SO_LEITURA` liga a memória de linhas (`_MEMO_.linhas`) nas leituras do
profissional e do admin (a linha do profissional era lida duas vezes por chamada); `lerEditandoAuto`
virou uma leitura só da aba, sem `_garantirColunasAutomonitoramento_`. `profLerDadosPaciente`
**não** foi paginada: 74 registros + 61 escalas custam ~0,25 s por aba — o peso era abrir planilhas.

**Tela do profissional.** `PROF_PACIENTES_MEM[sigla]` guarda a resposta de `profLerDadosPaciente`
por sessão: voltar a um paciente já aberto desenha a tela na hora (`profRenderPaciente_`) e confere
o servidor sem overlay (`profConferirPaciente_`); se algo mudou, a tela é refeita mantendo os
módulos abertos — menos com modal, fluxo ou editor de anamnese abertos (a memória fica com o dado
novo para a próxima abertura). Toda gravação do profissional esvazia a memória do paciente
(`chamarServidor`), e a saída esvazia tudo. `profLerGrade_` pede a grade uma vez por sessão para a
Agenda e a Grade de Atendimento; salvar a grade pede de novo.

**Admin (`admin.html`).** `admChamarServidor` com limite de 60 s e a faixa "O servidor não
respondeu…" + "Tentar de novo" (mesma chamada, só no clique; sair desiste); botões da tabela por
`data-adm-acao` com um ouvinte só; data de início normalizada para o campo e enviada só quando
mexida; a saída limpa a tabela, o cabeçalho e os modais.

## Início do profissional como dashboard e tela Pacientes (Pacote 19.2 — publicado em 22/11/2026, só frontend)

Primeiro pacote da Fase 19 — Área do profissional. Nenhuma ação nova no servidor e nenhuma chamada
nova: tudo sai da lista de pacientes que já vem na resposta do login (indicadores `ind_*` da
Controle, 18.10/18.11).

**Duas telas, uma lista em memória.** `profCarregarDashboard` continua carregando (lista do login
ou `profListarPacientes`, erro com "Tentar novamente", pré-carregamento do 18.11.1) e guarda a
lista em `PROF_LISTA` (só memória; `sairDoSistema` zera). Dela saem:

- **Início (`#profDashboardConteudo`)** — nesta ordem: `.prof-atalhos` (quatro `.prof-atalho`:
  Novo Paciente, Agenda, Pacientes, Escalas e Inventários — este `disabled`, com `#i-lock` e o selo
  "Em breve", até o 19.3); `#profBlocoAlertas` (`profRenderAlertas_`: o alerta crítico mais recente
  de cada paciente ativo, `ind_alertas[0]`; não expira); `#profBlocoAtualizacoes`
  (`profRenderAtualizacoes_`: último registro e última escala de cada paciente ativo, só os dos
  últimos `PROF_ATUALIZACOES_DIAS` = 7 dias). Sem paciente nenhum: atalhos + "Nenhum paciente
  cadastrado".
- **Pacientes (`#sec-prof-pacientes`, `#profPacientesConteudo`)** — `profRenderPacientes_`: os
  cartões e a seção de desativados do 13.2.2/13.5, sem mudança (o roteiro prova HTML igual, cartão
  a cartão), mais a busca (`.esc-busca*`, `profFiltrarPacientes_`).

**Regras.** Os blocos do Início mostram só pacientes ativos. A lista traz datas `DD/MM/AAAA` sem
hora: a ordem é data mais nova primeiro e, no mesmo dia, nome (`localeCompare` pt-BR), com registro
antes de escala. Dias contados por data civil — `profDiasDesdeBR_` só converte para o formato de
`iniDiasDesde`, e o texto é o de `iniTextoDias` ("hoje", "há N dias"). A lista não distingue
registro completo de checagem de humor: o item diz "Automonitoramento". Cada item
(`profEvHtml_`, `.prof-ev`) leva `data-sigla` e chama `profAbrirPaciente(this.dataset.sigla)`;
nome, sigla, instrumento e faixa passam pelo escapador único.

**Busca DOM-first.** `profFiltrarPacientes_` lê nome e sigla dos cartões que estão na tela
(`.prof-pac-nome` + `data-sigla`), normaliza com `profNormalizar_` (o da busca das escalas) e
alterna `.hidden`; resultado entre os desativados abre a seção deles (`p135ToggleInativos`).

**Voltar com origem.** `profAbrirPaciente` anota em `PROF_ORIGEM_PACIENTE` a tela de onde o
paciente foi aberto (Início ou Pacientes) e `profVoltarDashboard` devolve para ela. Excluir
paciente e login continuam caindo no Início.

**Teste.** O servidor dos roteiros da Fase 19 é o `Código.js` real em Node
(`..\FASE_19_servidor_simulado.js`, sobre o arnês de `scripts/testes/backend_18_10a.js`), com
relógio fixo igual ao da página (`page.clock.setFixedTime`); a página é servida do disco por
`page.route`. Regras e provas da fase: `..\prompts_19\PROVAS_FASE_19.md`.

## Regras vigentes — Plano de lembretes

Transferido do `CLAUDE.md` do repositório em 08/12/2026 (Frente 1), com o texto literal do item dos Princípios. Os caminhos `..\` são relativos a `repo-github\`, como no `CLAUDE.md`. Regra nova deste módulo entra aqui (seção 2 da skill `fechar-pacote`).

- **Plano de lembretes (19.2.1 a 19.2.3):** aba `Lembretes` na Controle, uma linha por item; **toda célula é texto literal** (`_lemCelula_`) lida por `getDisplayValues`, e a regra de datas (`_lembreteOcorre_`, `_lembreteSituacao_`, `_lembreteEmailVence_`) trabalha só com `AAAA-MM-DD` e `HH:mm` e recebe o "agora" por parâmetro — nada de `Date` de célula. Gatilho `enviarLembretes_` **a cada 5 minutos** desde o 19.2.3 (à mão: `clasp --user run run-function rodarLembretesAgora`): a marca do envio é gravada antes de enviar, dentro da trava; **rollback de pacote de lembretes começa por `removerGatilhoLembretes`**. Na mensagem vai a **sigla** da escala (nunca o nome por extenso) e o texto do "Outro" (decisão do usuário de 22/11/2026); assunto, título e prévia do e-mail ficam genéricos. **WhatsApp e E-mail de um lembrete ficam dentro do Editar** ("Enviar agora"; decisão do usuário de 22/11/2026) — a linha do lembrete tem só Editar e Encerrar; o E-mail usa `profLembrarAgora` com `dados.enviar_id` (nenhuma ação nova). Os blocos do Início vêm na lista do login e o plano em `profLerDadosPaciente` — nenhuma chamada nova do profissional. Prova no servidor real: antes de rodar o gatilho, contar os itens de TODAS as contas (só os da descartável podem existir). **19.2.4:** o link do lembrete leva o destino (`?ir=auto` ou `?ir=escala.<SIGLA>`, só o destino, nunca dado do paciente; `_lembreteDestino_`/`_lembreteLink_` no servidor, `vmcDestinoLer_`/`vmcDestinoAbrir_` no cliente) e os itens do combinado da semana, no Início do paciente, são botões para o mesmo destino. **21.6 (17/12/2026):** `tipo: 'metas'` entra no Plano de lembretes (`EMAIL_LEMBRETE.metas`, destino `?ir=metas` autenticado, zero link público sem senha); `salvarRespostaGas` e `profRegistrarRespostaGas` cumprem automaticamente os lembretes ativos de `metas` (`_lembretesCumprir_(..., 'metas', '')`), e concluir/arquivar/excluir o último plano ativo do paciente encerra os lembretes de `metas` daquele paciente (`_gasEncerrarLembretesSeSemAtivo_`). **21.7 (17/12/2026):** `tipo: 'quadros'` entra no Plano de lembretes (`EMAIL_LEMBRETE.quadros`, destino `?ir=quadros` autenticado); `salvarMeuQuadro` cumpre automaticamente os lembretes ativos de `quadros` (`_lembretesCumprir_(..., 'quadros', '')`), e arquivar, excluir ou tirar de `acesso_paciente === 'preencher'` o último quadro aberto para preenchimento encerra os lembretes de `quadros` do paciente (`_qdrEncerrarLembretesSeSemAberto_`). **21.7.4 (OS-2, 19/12/2026):** o atalho `"Configurar lembrete de metas"` no detalhe GAS abre o lembrete ativo de `metas` existente ou pré-preenche um novo item `tipo: 'metas'` suportando recorrência multi-dia `periodicidade: 'dias_semana'` (`OBS-28`). **21.13.0 (29/12/2026):** `profSalvarLembrete` e `profLembrarAgora` aceitam opcionalmente `dados.itens` (`1..15` recursos `{ id, tipo, instrumento, texto }` sob a mesma agenda) validados atomicamente por `_lembreteValidarLote_` e gravados sob `1` único `_comTrava_` (abrindo todas as escalas selecionadas e respeitando `_reservarEmail_('lembretes')` / `_estornarEmail_` item a item), enquanto `#profLemForm` na criação (`!PROF_LEM.editando`) exibe seleção múltipla acessível (`>= 44px`) com busca rápida de escalas e resumo vivo explícito do dia da semana em `Toda semana` (`profLemResumoSemanalTexto_`). **21.21.0 (31/12/2026):** `_lembreteSituacao_` passa a calcular `s.email_hoje` independentemente de `s.hoje` (cobrindo lembretes semanais/avulsos atrasados já cobrados no dia); `profArquivarAlertaCaixa` passa a aceitar `tipo === 'lem_atraso'`; e a nova `153ª` ação `profLembrarAtrasadosLote` (`ACOES_COM_TRAVA`, `ACOES_DA_AGENDA` e `VMC_ACOES_GRAVACAO`, `1..50` itens `{ sigla, id, atrasado }`, `modo: 'enviar_email' | 'dispensar'`) valida titularidade na `Controle` e ciclo `sit.atrasado === rec.atrasado`, pré-grava em lote único `setValues` `escalas_liberadas` (com `_garantirColunas_`), `ultimo_email_em` e `<SIGLA>|lem_atraso|<id>|<data_atraso>` em `Alertas_Caixa_Vistos` **antes** do laço `_enviarEmail_` (`VAC-034`, estornando cota `_estornarEmail_` e restaurando `ultimo_email_em` + `Alertas_Caixa_Vistos` seletivamente apenas nos itens com falha de envio), enquanto `#profBlocoAtrasados` remove o botão `[WhatsApp]`, separa itens notificados/tratados em `<details class="prof-atraso-notificados">` (com opção `"Restaurar"` para dispensados) e opera `100%` com `{ silencioso: true }` (`0` `#loadingOverlay`). **21.24.0 (01/01/2027):** `_lembretesAba_(controle, criar)` delega a `_ageAba_(controle, ABA_LEMBRETES, COLUNAS_LEMBRETES, !!criar)` (com invalidação via `_ageEsquecer_(aba)` nas escritas e leitura via `_ageLer_`), consumindo `100%` do `Values.batchGet` em `_loteCom_` (`0` chamadas redundantes a `getDisplayValues()`); `enviarLembretes_` agrupa itens vencidos por `_siglaChave_(sigla) + '|' + _lemHora_(hora)` (`K === 1` mantém `montarEmailLembrete` unitário; `K >= 2` envia `1` único e-mail consolidado `montarEmailLembreteConsolidado_` com assunto neutro `'Seus combinados de hoje no COGNIATIVO'`, `1` unidade de cota `_reservarEmail_('lembretes')`, pré-gravação de `ultimo_email_em` + abertura de escalas sob `_comTrava_` e rollback atômico completo restaurando `ultimo_email_em`, `escalas_liberadas` e cota se `_enviarEmail_` falhar); `profLembrarAgora` aceita `dados.enviar_ids` (`1..15` IDs ativos do mesmo paciente) via `_lembreteEnviarAgoraLote_` com rollback atômico idêntico e proteção idempotente `motivo: 'ja_enviado_hoje'` quando `dados.forcar !== true`; e o bloco `Lembretes de hoje` (`IM 1`) agrupa por `sigla|hora`, remove `100%` dos botões `[WhatsApp]`, exibe pílula `#profLemHojeBadge`, conta em `nLemHoje` apenas exceções manuais reais (`!tem_email`, `!profEmailOk_()` ou atraso `> 15 min` com `[Enviar e-mail agora]` silencioso via `enviar_ids`) e recolhe os grupos programados/enviados/respondidos em `<details class="prof-lem-hoje-auto">`.

## Plano de lembretes (Pacote 19.2.1 — publicado em 22/11/2026)

Segundo pacote da Fase 19. Absorve o cartão G1 e os débitos 8.5, 8.23 e 8.93. Backend + frontend,
um deploy.

**Aba `Lembretes` (Controle do profissional).** Uma linha por item do plano de um paciente; nasce
no primeiro item gravado, só pelo cabeçalho (`COLUNAS_LEMBRETES`, 18 colunas: `id`, `sigla`,
`tipo` (`auto` | `escala` | `outro`), `instrumento`, `texto`, `recorrencia` (`agora` | `uma_vez` |
`recorrente`), `periodicidade` (`diaria` | `semanal` | `quinzenal` | `mensal` | `dias_semana`),
`dias_semana`, `data_inicio`, `data_termino`, `hora`, `ativo`, `encerrado_em`, `criado_em`,
`criado_por`, `atualizado_em`, `ultimo_email_em`, `ultimo_cumprido_em`). **Toda célula é texto
literal** (`_lemCelula_` põe o apóstrofo) e a leitura é por `getDisplayValues` (`_lembretesLer_`):
o Sheets não retipa data nem hora (lição 105, conferido no servidor real) e a regra trabalha só
com `AAAA-MM-DD` e `HH:mm`. Não há coluna de canal: WhatsApp e e-mail valem sempre. Leitura nunca
cria a aba. Excluir o paciente apaga os itens dele (`_lembretesApagarDoPaciente_`), porque a sigla
pode voltar a ser usada.

**Regra de datas — funções puras, o "agora" entra por parâmetro.** `_lembreteOcorre_(item, iso)`
(início, término inclusive e periodicidade; mensal em mês mais curto = último dia do mês),
`_lembreteUltimaAntes_`, `_lembreteSituacao_(item, hojeIso)` → `{ hoje, atrasado, respondido_hoje,
email_hoje }`, `_lembreteEmailVence_(item, hojeIso, horaAgora)`. **Vence hoje:** o item ativo
ocorre hoje. **Atrasado:** a última data prevista antes de hoje ficou sem resposta
(`ultimo_cumprido_em` anterior a ela); "Outro" nunca fica atrasado; item de data única ou já
terminado sai depois de `LEMBRETE_ATRASO_DIAS` (7). **E-mail vence:** ocorre hoje, a hora do item
já passou, ainda não foi enviado hoje e o paciente ainda não respondeu hoje. Só `_lemAgora_` lê o
relógio (fuso do consultório) — o teste passa datas fixas.

**Respondido.** `salvarAutomonitoramento` e `profCriarAutomonitoramento` (só registro completo —
`_registroCompleto_`: `neg_preenchido` ou `pos_preenchido` = `sim`; a checagem de humor sozinha não
conta) e `salvarEscala`/`profCriarEscala` (mesmo `instrumento`) chamam `_lembretesCumprir_`, que
grava `ultimo_cumprido_em` = hoje nos itens ativos daquele instrumento, na mesma trava. Erro ali
nunca derruba a gravação do paciente.

**Ações (crachá; as três primeiras em `ACOES_COM_TRAVA` e `VMC_ACOES_GRAVACAO`).**
`profSalvarLembrete(siglaPaciente, dados)` — cria ou edita (o `id` vem da tela: o mesmo `id` de
novo regrava as colunas do plano, nunca duplica; item encerrado não se edita);
`profEncerrarLembrete(siglaPaciente, id)`; `profLembrarAgora(siglaPaciente, dados)` — grava o item
(`recorrencia: agora`) e manda o e-mail na hora (`email_enviado`, `motivo`); `lerMeusLembretes`
(paciente, só leitura, em `ACOES_SO_LEITURA`) — uma linha por item ativo com a próxima data nos 7
dias seguintes; item respondido hoje passa para a data seguinte. As três que gravam devolvem
`lembretes` (o plano do paciente, itens vigentes) e `inicio` (os itens de hoje e atrasados dele +
`telefone` e `tem_email`) — a tela atualiza o Início sem nova chamada. Lembrete de escala abre a
escala para o paciente (`_abrirEscalaParaPaciente_`; `escala_aberta`). São 53 ações no `doPost`.

**Leituras sem chamada nova para o profissional.** `listarPacientesDoProfissional` (e, por ela, o
login) devolve em cada paciente `lembretes` — os itens de hoje e atrasados (`_lembretesDoInicio_`)
— e, só quando há itens e o paciente está ativo, `telefone` e `tem_email`. `lerDadosPaciente`
devolve `lembretes` (o plano, `_lembretesDoPaciente_`). O paciente ganha uma leitura em segundo
plano no Início (`lerMeusLembretes`).

**E-mail.** `montarEmailLembrete(tipo, nome, assinatura, detalhe)` usa `_layoutEmail_` (o dos
convites) com a linha opcional `sobBotao`; textos em `EMAIL_LEMBRETE` (um conjunto por tipo),
aprovados em 22/11/2026. **Desde o 19.2.2 (decisão do usuário, 22/11/2026) a sigla da escala e o
texto do "Outro" aparecem na mensagem:** `_lembreteDetalhe_(item)` devolve a sigla (a chave de
`ESCALAS_MENU`, só se for do catálogo — PHQ-9, URICA-A; nunca o nome por extenso) ou o texto
digitado, e `EMAIL_LEMBRETE_COM_DETALHE` monta o parágrafo ("Há uma escala aberta para você:
<sigla>. Quando puder, responda." / "Combinado de hoje: <texto>"). No HTML o parágrafo inteiro
passa pelo escapador único; no texto puro vai como foi digitado. Sem sigla ou sem texto vale o
parágrafo genérico. Assunto, título e prévia não levam o detalhe (o assunto aparece na tela
bloqueada). No WhatsApp, `lemDetalhe_(l)` e `lemLinkWhats_(telefone, tipo, nome, detalhe)` fazem o
mesmo, com o texto por `encodeURIComponent`. O Automonitoramento não mudou. Cota própria: `_reservarEmail_('lembretes')`, `LEMBRETES_DIA_MAX` =
60 por dia (convites 20 e redefinições 10 ficam à parte).

**Gatilho.** `enviarLembretes_` roda **a cada 5 minutos desde o 19.2.3** (`instalarGatilhos` cria os dois
gatilhos: `monitorarPing_` diário e `enviarLembretes_` com `everyMinutes(5)`; até o 19.2.2 era de hora em
hora e o e-mail chegava até uma hora depois do horário escolhido — o usuário criou um lembrete para dali a
dois minutos e não recebeu). Percorre a aba `Lembretes` de cada
profissional ativo; para cada item com e-mail vencendo, **grava `ultimo_email_em` antes de enviar,
dentro da trava e relendo a célula** — duas rodadas no mesmo dia nunca mandam o mesmo item duas
vezes; se o envio falha, a marca volta ao valor anterior e a rodada seguinte tenta de novo.
Devolve só contagens. À mão: `clasp --user run run-function rodarLembretesAgora`. Rollback do
pacote: `removerGatilhoLembretes` antes do `git revert` (gatilho apontando para função que não
existe dá erro toda hora).

**Enviar agora um item que já existe (19.2.3).** `profLembrarAgora` aceita `dados.enviar_id`: manda na hora
o e-mail de um item ativo do plano (`_lembreteEnviarAgora_`), sem criar linha, e grava `ultimo_email_em` —
o gatilho não repete o item no mesmo dia. Nenhuma ação nova (continuam 53); `_lembreteMandarEmail_` é o
envio comum ao "Lembrar agora" e a este caminho (motivos `inativo`, `sem_email`, `cota`, `falha`). Na
tela, as duas formas de enviar ficam **dentro do Editar** de cada lembrete (decisão do usuário de
22/11/2026: a linha do lembrete tem só Editar e Encerrar): bloco `#profLemEnviar` "Enviar agora" com o
botão WhatsApp (`lemBotaoWhats_`, o item como está gravado) e o botão E-mail (`profLemEnviarEmail_`); o
erro do servidor aparece no próprio formulário.

**8.23.** `_calcularIndicadores_` conta em `ind_total_auto` só os registros completos; o "último"
(`ind_ultimo_auto`) continua sendo a última linha, checagem ou não.

**Frontend.** Início do profissional: `profRenderInicio_` (refaz o Início a partir de `PROF_LISTA`,
também depois de gravar um lembrete) com `#profBlocoLembretesHoje` e `#profBlocoAtrasados` entre os
alertas e as atualizações; cada linha (`.prof-lem-linha`) é o item clicável do bloco (`profEvHtml_`)
mais o botão WhatsApp (`lemBotaoWhats_`, `wa.me` com o telefone do cadastro e a mensagem aprovada)
ou "Sem telefone no cadastro". Paciente aberto: módulo `#profMod-lem` "Plano de lembretes"
(`profLemCorpoHtml_`, formulário `profLemFormHtml_` com os valores postos por `.value`, obrigatórios
avisados na tela, confirmação de encerrar em `.p5-modal-*`); depois de gravar, `profLemAplicar_`
atualiza o plano, os cadeados das escalas (`profAtualizarCadeados_`) e o Início. Início do
paciente: faixa `#iniLembretes` "Combinado para esta semana" (`iniLemCarregar_`/`iniLemRender_`),
só leitura, some quando não há nada.

**Teste.** `scripts/testes/backend_19_2_1.js` (94 provas; relógio fixo por `Date` injetado; passa no
fuso local e em UTC). O arnês de `backend_18_10a.js` passou a retipar data sem hora como
meia-noite **local** (era UTC — débito 8.93). Roteiro `..\PACOTE_19_2_1_fluxo.js` (59 provas por
viewport) e prova real `..\PACOTE_19_2_1_real.js`; funções temporárias da prova no servidor em
`..\PACOTE_19_2_1_temp.js`.

## Painel das Escalas (Pacote 19.0 — publicado em 22/11/2026, só frontend)

Gráfico de cada escala respondida, no molde do automonitoramento (histórico de um lado, painel do
outro). **Uma tela (`#sec-escalas-painel`, contêiner `#escpConteudo`) e uma função
(`escPainelRenderizar`) para os dois perfis**; nenhuma ação nova no servidor.

**Entradas.** Paciente: cartão `#escCardPainel` no hub `#sec-escalas`, logo depois de "Meu Histórico
de Escalas" → `escAbrirPainel()`. Profissional: botão "Painel das Escalas" ao lado de "Nova escala"
no módulo `#profMod-esc` do paciente aberto → `profAbrirPainelEscalas()`. A barra (`data-barra-voltar`)
chama `escPainelVoltar()` — está na lista de `vmcAcaoDaBarra_` —, que devolve para
`ESCP_STATE.origem` (`sec-escalas` ou `sec-prof-paciente`).

**Dados.** Os registros são os de `ESC_HIST_STATE.registros`. Paciente: `escHistObter_(aoCarregar)` —
a carga com o cache de 30 s que o histórico já tinha, agora numa função só, usada por
`escRenderHistorico` e pelo painel (devolve `{ lista }` ou `{ erro: 'sessao' | 'servidor' |
'conexao' }`); com mais de 60 aplicações, `escHistCarregarTudo_()` traz as páginas anteriores em
silêncio e o painel se redesenha. Profissional: o que veio em `profLerDadosPaciente` (todas as
aplicações), já na memória — abrir o painel não chama o servidor. Quem abre marca
`ESC_HIST_STATE.visaoProfissional`; com ela falsa, a escala `escoreOculto` (BSS) fica fora, e o
estado vazio do paciente não a cita.

**O que se desenha, só pelas propriedades do catálogo** (`escPainelGraficos_`; o motor não cita
escala pelo nome):

| Catálogo | Gráfico |
|---|---|
| `escore_total` com `faixas` | "Escore total" com as faixas como bandas; eixo da menor à maior faixa (teto em `escoreMax`) |
| `escore_total` sem `faixas` | "Escore total", só a linha, de zero a `escoreMax` |
| `composto` | um gráfico com `composto.nome`, lendo `escore_<composto.chave>` |
| subescala com `faixasSubescalas[chave]` | um gráfico para ela, com as bandas dela (hoje só a DASS-21) |
| demais subescalas (`subescalasMeta`) | um gráfico "Subescalas", uma linha por subescala (régua própria, separada da do total) |

Das 40 escalas, 18 têm `faixas` no total; as que não têm faixa com fonte aparecem só com a linha.
Um cartão `.escp-cartao` por escala com aplicação no período, na ordem de `ESC_HIST_ORDEM`:
título e tradução, "N aplicações · última em dd/mm/aaaa", os gráficos (`.escp-graf`, canvas em
`.escp-canvas`), a legenda (`.escp-legenda`: amostra `.escp-amostra.<cor>` por faixa; traço
`.escp-traco` por subescala) e a nota.

**Tempo.** `escPainelDia_(r)` devolve o dia civil de `data_aplicacao` como número (dias, pelo
calendário local), com a hora do `timestamp` como fração quando é do mesmo dia — nunca
`new Date('AAAA-MM-DD')`. O eixo X é linear nesses dias (distância proporcional ao tempo, sem
adaptador de datas); as datas mostradas são as das aplicações (primeira e última sempre, as do meio
quando cabem — `afterBuildTicks`). O filtro é o do Painel de Evolução (`pevMontarSeletor`,
`pevBindSeletor(raiz, aoEscolher)`, `pevFiltrarPorPeriodo(registros, periodo, campo)` — o terceiro
parâmetro, novo, diz a coluna da data; padrão `data_registro`), abre em "Tudo" e vale para a tela
inteira (`ESCP_STATE.periodo`).

**Cores.** Lidas dos tokens ao desenhar (`vmcTok`): a linha do total usa a tinta da escala
(`escPainelTokEscala_`: `--c-<prefixo>-ink`, com o mapa `ESCP_TOK_ESCALA` para os cinco prefixos
antigos); cada subescala tem cor (`ESCP_TOK_SERIES`), traço (`ESCP_TRACOS`) e marcador
(`ESCP_PONTOS`) próprios. As bandas saem de um plugin do próprio gráfico (`beforeDatasetsDraw`,
nenhuma biblioteca nova): `ESCP_TOK_FAIXA` dá o fundo de cada cor de faixa e, para laranja e
vermelho, uma tinta por cima com opacidade (`globalAlpha`) — nenhuma cor fixa no código. A borda do
cartão e a cor dos traços da legenda vão pelo estilo do elemento (`var(--token)`), sem regra de CSS
por escala. Trocar o tema zera o cache de tokens e chama `escPainelRenderizar()` quando a tela ativa
é o painel.

**Estado e sigilo.** `ESCP_STATE = { periodo, origem, charts }`; os `Chart` são destruídos a cada
desenho, no Voltar e em `descartarCachesPaciente_()` (os dois logouts), que também esvazia
`#escpConteudo`. No profissional, cada abertura parte do paciente aberto e do período "Tudo".

**Teste.** `..\PACOTE_19_0_fluxo.js` (65 provas por viewport, servidor = `Código.js` real em Node,
relógio fixo): confere o que cada gráfico desenha lendo o `Chart` vivo de cada canvas e a cor do
pixel das bandas contra o token, nos dois temas. A troca de tema é esperada por condição, não por
tempo: numa janela que não está pintando quadros, o evento de `prefers-color-scheme` só chega no
quadro seguinte.

## Resultado das escalas: estágio, "Seu resultado", tom e nomes (Pacote 19.0.1 — publicado em 22/11/2026, só frontend)

O montador único do resultado (`escRenderizarConteudoResultado`, tela imediata e janela de detalhes) ganhou o
passo **3b**, entre o cabeçalho com o escore e "O que isso significa": `escRrBlocoEstagio(def, reg, contexto)` e
`escRrBlocoSeuResultado(cod, def, reg, contexto)`. Cada um devolve `''` quando a escala não é dele; o motor não
cita escala pelo nome.

**Estágio de mudança (escala com `estagios` no catálogo — hoje as quatro URICA).** `def.estagios` guarda só a
regra e os números, dentro de `ESC_ESCALAS` (o bloco continua autocontido: os scripts o extraem sozinho):

| `metodo` | Dados | Regra | Versão e fonte |
|---|---|---|---|
| `escoreT` | `normas[subescala] = [[soma mín., soma máx., T], …]`, `prontidaoSomaMedia` opcional | o estágio é o da subescala com o T mais alto (empate: os dois) | drogas ilícitas (Szupszynski & Oliveira, 2008, Tabela 5) e tabaco (Oliveira et al., 2014, Tabela 3) |
| `prontidao` | `cortes = [{ ate, estagio }, …, { estagio, rotulo? }]` | prontidão exata pelas somas (médias de C + A + M − média de PC), arredondada a duas casas e comparada com `ate` | hábitos alimentares (Bittencourt, 2009: 8 e 10,33) e álcool (DiClemente, Schlundt & Gemmell, 2004: 8 e 11) |

`escEstagioDe_(def, reg)` calcula; o bloco mostra o estágio, a regra aplicada (com os T ou com os cortes por
extenso), a comparação com a aplicação anterior, o quadro dos quatro estágios (`ESC_QUADRO_ESTAGIOS`: `voce` =
frase ao paciente, `descricao` = linha do quadro, `propor` = coluna só do profissional, por
`ESC_HIST_STATE.visaoProfissional`) e a linha da fonte (`estagios.fonte`). As caixas das subescalas mostram
"escore T n" quando há norma. A regra oficial de correção (maior escore T = estágio) é a da folha do GAAPCC/PUCRS;
os arquivos-fonte ficam em `..\VMC-offline\fontes_escalas\URICA\` (índice `FONTES_URICA.md`) e o bloco `estagios`
entrou em `docs/escalas/fontes.json` com arquivo e página (`scripts/fontes_estrutura.js`,
`scripts/gerar_fontes_json.js`; status do corte `regra_de_estagio`).

**"Seu resultado nesta aplicação" (escala sem `faixas`, sem `faixasSubescalas`, sem `estagios`, não oculta).**
Só o que os números dizem: escore único → régua de `itens × valorMin` a `escoreMax` (`.rr-regua`); três ou mais
subescalas → mais alta e mais baixa (pelo valor quando a régua é a mesma — `subMedia` ou mesmo número de itens —,
pela média por item quando os números de itens diferem); diferença para a aplicação anterior (total, composto ou
cada subescala). A aplicação anterior vem em `contexto.anterior`, campo novo de
`escCalcularContextoLongitudinal`.

**Tom das faixas.** Nenhuma faixa do catálogo usa "o quanto antes", "o mais breve possível" ou "atenção
imediata": a sugestão das faixas altas é "Traga este resultado para sua próxima sessão. Seu terapeuta verá este
resultado antes dela…". A orientação de crise continua no bloco de risco (`escRrBlocoAlerta`, CVV 188 e SAMU 192),
que é acionado pelo item crítico e não mudou.

**Nome da escala.** `escNomeHtml_(def, cod)` devolve um bloco `.esc-nome` com `.esc-nome-orig` em cima e
`.esc-nome-trad` embaixo; substituiu `escNomeTraducaoHtml_` em todos os cabeçalhos (aplicação, resultado, janela
de detalhes, ficha, histórico, Painel das Escalas, cartão do profissional). Em cabeçalho cheio (`.rr-header`,
`.p11-mhead`) a tradução usa `--c-action-tint`.

**Profissional.** Cartão da escala: `Ficha · Aplicar · cadeado` (`profAplicarHtmlBotao_` →
`profAplicarEscala_` → `profEscalaIniciar_`, o mesmo fluxo de "Nova escala"; escala de texto protegido só quando
o servidor já liberou o texto). Fim da aplicação: `profFluxoEncerrar_(msg, { cod, idEnvio })` reabre o paciente e
`profAbrirResultadoRecente_` abre a janela de detalhes da aplicação com aquele `id_envio` — nunca "a mais
recente". Nenhuma chamada nova ao servidor.

**Teste.** `..\PACOTE_19_0_1_fluxo.js` (53 provas por viewport; `VMC_REPO` escolhe a pasta do `index-dev.html`).

## Regras vigentes — Agenda

Transferido do `CLAUDE.md` do repositório em 08/12/2026 (Frente 1), com o texto literal do item dos Princípios. Os caminhos `..\` são relativos a `repo-github\`, como no `CLAUDE.md`. Regra nova deste módulo entra aqui (seção 2 da skill `fechar-pacote`).

Frases de regra geral deste item também estão no CLAUDE.md; se houver diferença, vale o CLAUDE.md.

- **Agenda (14.3):** abas `Sessoes`, `Series`, `Bloqueios` e `Pedidos_Agenda` na Controle, no molde dos lembretes — **toda célula é texto literal** (`_lemCelula_`), lida por `getDisplayValues`, e a regra de datas (`_ageSerie_`, `_ageNoPrazo_`, `_ageCobrada_`) é pura e recebe o "agora" por parâmetro. **Horário ocupado ou bloqueado nunca recebe sessão** (`_ageOcupado_`, conferido dentro da trava; na série a data é pulada e listada); reposição nunca gera cobrança; paciente só cancela e pede remarcação com `antecedencia_min_horas` ou mais. Toda gravação do profissional devolve a agenda do período na resposta (`_ageResposta_` → `ageAplicar_`), e os pedidos pendentes vêm na lista do login — nenhuma releitura. **Avisos de sessão só saem com `avisos_sessao = Sim` na `Config_Agenda` e a caixa da sessão marcada**; o lembrete sai por `enviarAvisosSessao_`, chamada no fim de `enviarLembretes_`. Prova no servidor real: antes de rodar o gatilho, contar as sessões de TODAS as contas e conferir que nenhuma outra tem os avisos ligados. **14.4:** `confirmarSessaoPorLink` era a única ação pública da agenda até o 14.34 (que trouxe `cancelarSessaoPorLink` e `reagendarSessaoPorLink`) — token assinado, só confirma, só devolve dia e hora; qualquer coisa a mais que um link sem senha passe a fazer exige prova própria. **14.5.1:** esse link devolve também onde é a sessão (endereço que vale na data + mapa, ou o Meet) — nada de nome, sigla ou telefone — e a mensagem de WhatsApp da sessão leva só esse link. Dois lembretes (48 h e 24 h; desde o 14.30 o segundo é de 36 h por padrão e desde o 14.33 há o do dia, 3 h antes), cada um com a sua caixa e a sua marca; `profAvisarSessao` é o único envio que ignora a chave geral (decisão do usuário: o clique é dele, sessão por sessão). Eventos da agenda saem das colunas existentes (`_ageEventos_`), sem aba nova. **Confirmação de presença (14.5.4, decisão do usuário, 23/11/2026): o paciente sempre confirma depois** — nenhuma ação da agenda deixa a sessão confirmada sozinha; agendada, remarcada (pelo profissional ou por pedido aprovado, em qualquer horário) ou reposta, ela fica a confirmar e o e-mail leva o botão "Confirmar presença". **Regra de produto que veio escrita por outro chat se confere com o usuário em uma frase com exemplo antes de construir** (o 14.5.2 confirmava sozinho o pedido aprovado no horário pedido; foi desfeito). **14.6:** a sessão cancelada e **cobrada** continua na leitura do profissional (`_ageCanceladaCobrada_`) sem ocupar o horário — quem decide ocupação é sempre `_ageAtiva_`; "esta e as seguintes" leva o dia (`_ageSeguintesPlano_`, com simulação antes de gravar); valor por paciente é a coluna `valor_sessao` do cadastro (`profSalvarCadastroFinanceiro`; a ação própria do 14.6 saiu no 21.3.1). **14.7 (decisão do usuário, 23/11/2026): o agendamento do paciente passa pela aprovação** — `pacienteAgendarSessao` grava um pedido `agendar` em `Pedidos_Agenda` e nenhuma sessão nasce; todo pedido pendente com horário **reserva** o horário (`_ageReservas_` o tira de `_ageLivres_`; a reserva não entra em `_ageOcupado_`); `profDecidirPedido` aprova (a sessão nasce a confirmar, `origem = pedido`, com o valor do cadastro), aprova em outro horário (`quando`) ou recusa; o limite de agendamentos do 14.6 saiu. **Antes de explicar uma regra nova, conferir se o usuário sabe como a parte anterior funciona** (o limite foi construído sobre "o paciente agenda sozinho", que ele não sabia que existia). **Com mais de uma conversa no repositório, vale `..\ORQUESTRA_SESSOES.md`** (territórios, pontos de encosto, fila de publicação com `PUBLICANDO.md`). **Roteiro de tela começa pelo caminho mais curto do usuário, com a página recém-carregada** (14.5.3: decidir pedido pelo Início sem abrir a Agenda quebrava e nenhum roteiro local via). **14.5:** o Google Calendar é espelho de **mão única** e nunca bloqueia a agenda — a gravação marca `gcal_sinc = pendente` e `_calSincronizar_` faz o resto (na ação e no gatilho); vale com `google_calendar = Sim` para quem conectou a própria conta e, sem conectar, só para o dono do script; **14.8 (decisões do usuário, 23/11/2026): cada profissional conecta a própria conta** (`profAgendaConectar` → tela do Google em outra aba → **volta pela página `conectar.html` do site, que entrega `state` + `code` à ação pública `concluirConexaoAgenda`** — 14.8.1: o `/exec` do Apps Script não abre quando há mais de uma conta do Google no navegador (`authuser=N`); o endereço da `conectar.html` está cadastrado na chave do botão no Google Cloud, não renomear; **integração com serviço de fora só está provada com o serviço de verdade**); a permissão dele fica no cofre do script (`PropertiesService`, `gcal:<profissional>`) — **nunca em planilha, resposta ou log** — e a chave do botão são duas propriedades que só o usuário preenche; permissão pedida = a menor (`calendar.app.created`); **o Google só recebe as sessões: os compromissos pessoais só fecham horários com a opção `agenda_ocupado` ligada pelo profissional**; `ScriptApp.getOAuthToken()` continua num lugar só (`_calToken_`). **14.10 (decisões do usuário, 23/11/2026): os e-mails aos pacientes saem da conta do Google que o profissional conectou** (ele não quer e-mail de outro profissional saindo do Gmail dele nem voltando para ele) — `_enviarEmail_(para, email, profId)`: com o profissional, sai pela conta conectada (`_gmailEnviar_`, permissão `gmail.send`, só envia) ou, para o dono do script, pelo `MailApp`; **sem a permissão não sai e-mail a paciente** (`_emailPermitido_`; frase única `MSG_EMAIL_CONECTE` / `VMC_MSG_EMAIL_CONECTE`, só WhatsApp); o nome de quem envia é o do cadastro do profissional; convite e senha do próprio profissional e os alertas ao dono seguem pela conta do sistema ("COGNIATIVO"); **e-mail novo a paciente passa sempre o profissional a `_enviarEmail_`** (a suíte `backend_14_10.js` confere); a tela do Google mostra caixas — a volta confere o que foi permitido (agenda, e-mails, os dois ou nenhum) e o quadro "Sua conta do Google" mostra linha a linha; nas suítes derivadas do arnês `backend_18_10a.js` a profissional de prova é a dona do script. **14.11 (25/11/2026): a confirmação do paciente vai ao evento do Google e o evento apagado lá volta** — confirmar só marca `gcal_sinc = 'pendente'` (o toque do paciente nunca fala com o Google); `_calRecolocar_` roda no gatilho antes de `_calSincronizar_`, só lê o Google e só grava a marca da fila (**nunca cancela sessão, nunca envia e-mail**; sem resposta do Google, não mexe em nada); o evento volta pelo `patch` com `status: 'confirmed'` e a sala do Meet do paciente nunca muda; prova como dono do script sem o editor = gatilho de uma vez armado pelo `clasp run`, com agenda de teste de nome próprio. O convite de agenda para o paciente foi para o pacote dos avisos (decisão dele de 24/11/2026). **14.12 (25/11/2026): cada coisa é lida uma vez por ação** — a memória da chamada (`_MEMO_.age`) guarda as abas da Agenda (`_ageLer_`), a `Config_Agenda`, a lista de pacientes, os cabeçalhos e o cadastro do profissional; **gravação nova em aba da Agenda passa por `_ageGravar_`, que mantém a memória igual à planilha; quem apaga linha ou grava direto na célula chama `_ageEsquecer_(aba)`**; quem grava na aba Pacientes por fora de `_anexarPorCabecalho_` e `_atualizarLinhaPorChave_` chama `_memoEsquecerPacientes_()`; a suíte `backend_14_12.js` compara, depois de cada gravação, a agenda devolvida com a planilha lida de novo. Lentidão se mede por passo antes de se propor conserto (a suspeita do e-mail e do Calendar não se confirmou). **14.13 (25/11/2026): o e-mail de criar, mudar, cancelar e responder pedido só sai com o clique** — as gravações devolvem `aviso: 'clique'` e não enviam nada; quem envia é `profAvisarSessao` (`tipo: 'serie'` para as recorrentes, `dados.pedido` para a resposta a um pedido); **gravação nova da Agenda nunca chama `_ageAvisarPaciente_` por conta própria**; os lembretes do gatilho continuam automáticos; `AGE_EMAIL_AUTOMATICO` é chave só das suítes antigas (sempre `false` em produção; sai na etapa 4); releitura automática de tela usa `iniLerQuieto` e descarta o resultado se uma janela abriu no meio. **14.14 (25/11/2026): visual da Agenda** — on-line azul e presencial laranja (`--cal-ev-online`, `--cal-ev-presencial`; decisão do usuário, substitui a de 22/11), barra do cartão só depois do status, "Ocupado" listrado, legenda em grupos, "Sessões recorrentes" no lugar de "Série", linha da hora (`calAgoraDesenhar_`), grade que se estende (`calFaixaHoras_` recalcula `CAL_HORA_INI`/`CAL_HORA_FIM` a cada `calRender`) e ícones nos botões de aviso (o texto troca por `ageBtnRotulo_`, que preserva o ícone). **14.15 (25/11/2026): janela da consulta** — paciente pela busca **só pelo nome** (decisão do usuário: nem sigla nem e-mail na busca e na janela); "Alterar" abaixo de Data e Hora; **nada grava antes do Salvar** (o status vai em `dados.situacao` de `profSalvarSessao`, regra única em `_ageStatusCampos_`; campo novo do painel entra em `ageFoto_`; a opção do quadro da conta tem Salvar próprio); a faixa diz o quê e para quem e some sozinha (`ageFaixa_`; erro e faixa com botão ficam); `profEditarSerie` **não refaz a sessão que continua na regra** (guarda confirmação e pedido), fecha como `sem_efeito` o pedido da que sai e aceita `desfazer: true`; depois de mudar as recorrentes o painel continua aberto (`agePainelDe_`). **14.16 (25/11/2026): "Nova consulta" e "Bloquear datas" no topo da Agenda** — a tela dos bloqueios lê `bloqueios_futuros` (todos de hoje em diante; a grade continua com `bloqueios`, só do período); formulário aberto pela lista leva `p.soBloqueio` (sem abas, volta para a lista); as mensagens dizem qual bloqueio (`ageBloqQuando_`). **14.17 (25/11/2026): "Iniciar sessão on-line" e "Sessões de hoje" — a etapa 2 está concluída** — o nome do botão é o mesmo para o profissional e para o paciente (tela e e-mail); `ageSalaBotoes_` desenha "Iniciar sessão on-line" e "Copiar link para o paciente" (Início e janela); no cartão da Agenda a câmera (`.cal-ev-cam`) abre a sala e o resto do cartão abre a janela; o bloco "Sessões de hoje" lê `sessoes_hoje` da leitura que o Início já faz (`_finInicio_` → `_hojeVisao_`), e os botões da sala só existem em sessão on-line ainda agendada. **14.18 (25/11/2026): os nomes do status** — "Status da sessão", "Agendada", "Realizada" e "Falta" em todo lugar (só texto de tela; os valores gravados continuam vazio, `realizada`, `falta`). **Etapa 3, decisão do usuário (25/11/2026): o pedido de reagendar do paciente cancela a sessão na hora** (Cancelada + "reagendamento pedido"; recusado, continua Cancelada); plano e demonstração em `..\prompts_14\DEMONSTRACAO_ETAPA_3.html`. **14.19 (25/11/2026): cancelar pelo campo "Status da sessão"** — "Cancelada" é opção do campo; as três linhas e a mensagem vêm do servidor, sem gravar (`profCancelarSessao` com `simular: true`, pedido por `iniLerQuieto`); o prazo conta de quando o paciente avisou (`avisou_em`, nunca no futuro); `cobrar` é o clique do profissional sobre a regra (só a sessão aberta, só cancelamento do paciente; na falta, por `_ageStatusCampos_`); **a sessão cancelada por alguém continua na leitura do profissional, cobrada ou não, sem ocupar o horário** (`_ageCanceladaVisivel_`; quem decide ocupação continua sendo `_ageAtiva_`); o motivo (`cancel_motivo`) nunca vai para a tela do paciente; o texto do e-mail de cancelamento mora em `_ageTextoCancelamento_`. **14.19.1 (25/11/2026): cores e sinais da Agenda (decisões do usuário)** — presencial em verde-água (`--cal-ev-presencial`; o laranja saiu) e on-line em azul; barra lateral é só do status (verde na realizada, vermelha na falta); as canceladas têm contorno tracejado e nome riscado, a cobrada em amarelado com a carteira (`#i-wallet`) e a não cobrada em cinza com a carteira riscada (`#i-wallet-off`); **todo estado novo na grade entra com marca própria e com entrada na legenda, e toda mudança de tela vai a ele explicada em palavras, com o caminho completo da pasta das capturas**. **14.20 (25/11/2026): política de cobrança, regras de agendamento e cancelamento pré-preenchido** — tudo de configuração é editável e definido por cada profissional (decisão do usuário), na `Config_Agenda`, com padrão igual ao comportamento anterior: `prazo_cancelar_horas` (o prazo de cancelar é separado da antecedência para agendar), `cobrar_falta`, `cobrar_cancel_fora`, `cobrar_cancel_dentro`, `agendar_primeiro` e `agendar_ultimo` (padrão de uma semana; `_ageAgendarLimites_`, só o paciente é limitado); **quem decide cobrança é sempre `_ageCobrada_(evento, noPrazo, ehReposicao, cfg)` — chamador novo passa a configuração**; no cancelamento, "Quem cancelou", "Antecedência" e "Cobrança" vêm preenchidos e os três se trocam (`no_prazo` e `cobrar` em `profCancelarSessao`; coluna `cancel_no_prazo`); **a palavra é "sessão", nunca "consulta", em tela e e-mail**. **14.21 (26/11/2026): "consulta" saiu de todo texto visível** (as chaves internas `aba: 'consulta'`, `.p8-consulta` e `modoConsulta` ficam); as frases da antecedência do cancelamento ficam como estão, por palavra dele (lista com as horas; sessão cancelada com "dentro do prazo" / "fora do prazo"). **14.22 (26/11/2026): status "Reagendada"** — a sessão reagendada continua `estado = cancelada` e ganha `reagendada_para` (id da nova, `rg-<id>`); quem cria a nova é sempre `_ageReagendar_` (reposição sem cobrança se a original foi cobrada; sessão comum se não); `profCancelarSessao` aceita `opcoes.reagendar {data, hora}`; **o pedido de reagendar do paciente cancela a sessão na hora** e fora do prazo ele também cancela e pede, com a cobrança pela política (`_ageCancelarPeloPaciente_`); **texto ao paciente sobre prazo e cobrança se monta pela `Config_Agenda` do profissional, nunca com número fixo, e começa pela empatia**. **14.23 (26/11/2026): botão "Cancelar sessão" no topo da janela da sessão agendada** — só escolhe "Cancelada" no campo do status e leva até as perguntas; quem grava continua sendo o Salvar (o botão virou a barra de ícones do 14.24, `ageStatusAbrir_`). **Fila da Frente A refeita por pedido dele (26/11/2026):** ~~14.24~~, ~~14.25~~ e ~~14.26~~ feitos; 14.27 balão e histórico de eventos; 14.28 crédito e pedido que vence; lentidão no fim de tudo; capturas com os dados reais da agenda dele. **14.24 (26/11/2026): canceladas e reagendadas fora da grade** — a grade não desenha sessão cancelada; a lista "Canceladas e reagendadas" (`calCancRender_`) mostra as do período que está na tela; **"Apagar sessão" (`profApagarSessao`) não destrói a linha: grava `cancelada_por = 'engano'` e toda leitura a esconde por `_ageSemRegistro_` — leitura nova de sessões passa por esse filtro**; o pagamento lançado se confere só na hora de apagar; no topo da janela da sessão agendada, barra de ícones Reagendar · Cancelar · Apagar (`ageBarraBtn_`, `ageStatusAbrir_`); **toda suíte termina com `process.exit(falhas ? 1 : 0)`** (duas ficaram meses falhando sem o portão ver). **14.25 (26/11/2026): a janela da sessão em seções que recolhem** (`ageSecao_`, `ageSecAlternar_`, `ageSecResumos_`) — **recolher só esconde: campo novo da janela entra dentro de uma seção e continua lido por `ageLer_`**; a memória do que ficou recolhido é da página (`AGE_SEC_FECHADAS`), nunca do aparelho; comando que leva a um campo abre a seção dele antes; o lápis do Paciente chama o `pacEdAbrir` do 19.6 e o nome novo volta por `ageNomeMudou_`. **14.26 (26/11/2026): lembrete do profissional na Agenda** — aba `Lembretes_Agenda` na Controle (**não é a aba `Lembretes` da Fase 19**; texto literal, nasce no primeiro lembrete; `_lemAgLer_`, `_lemAgSaida_`, `_lemAgEntre_`), ações `profSalvarLembreteAgenda` e `profApagarLembreteAgenda`; **o lembrete não ocupa horário (nenhuma regra de ocupação o lê), nunca vai ao paciente e não gera e-mail**; a leitura da Agenda devolve `lembretes` e a do Início `lembretes_hoje`; na tela, terceira aba "Lembrete" (`ageRenderLembrete_`), faixa `.cal-lem` na grade e linhas `.hoje-lem` no bloco "Sessões de hoje"; pendências da Frente A em `..\PENDENCIAS_FRENTE_A.md`. **14.26.1 (26/11/2026): "Confirmar presença" só perto da sessão (decisão do usuário)** — a confirmação abre `confirmar_abre_horas` antes da sessão (`Config_Agenda`, padrão 48, campo "Confirmação de presença abre" na Grade); **quem decide é sempre `_ageConfirmaAberta_` — porta nova de confirmação passa por ela** (hoje: `_ageMinhas_`, `pacienteConfirmarSessao`, `confirmarSessaoPorLink` com `codigo: 'cedo'`, e o link no e-mail em `_ageAvisarPaciente_`); sessão já confirmada continua confirmada; as suítes antigas da Agenda rodam com `CONFIRMAR_ABRE_PADRAO` gigante e a janela é provada em `backend_14_26_1.js`. **14.27 (26/11/2026): balão, histórico de eventos e menu "Mais"** — aba `Eventos_Sessoes` na Controle (nasce no primeiro evento; **precisa da coluna `id`** para `_ageLer_`); **o registro mora em `_ageGravar_`: gravação de sessão que passa por ele já entra no histórico (`_ageLogMudanca_`), e nada vai à planilha antes de `_ageLogGravar_`, chamado no fim do `doPost` e do gatilho — entrada nova que grave sessão fora desses dois chama `_ageLogGravar_` no fim**; quem age vem do crachá (`_AGE_ATOR_`); e-mail ao paciente é anotado em `_ageAvisoLog_` e, se saiu, vira `aviso_ultimo` na sessão; o histórico (`profLerHistoricoSessao`) nunca devolve nome, e-mail ou telefone; na tela, `calBalaoMostrar_` (só com mouse), `ageMaisHtml_`, vista `historico`, `ageProximaAbrir_`, `ageRLivresRender_` e `sesTresHtml_`. **14.28 (27/11/2026): crédito, pedido que vence e dia e hora preferidos** — **o pedido vencido é calculado na leitura (`_agePedidosVencer_` em `_ageCtx_`; quem ler `Pedidos_Agenda` por fora passa a lista por ele) e nunca é gravado**; vence no horário pedido ou `PEDIDO_SEM_DATA_DIAS` depois de feito; `profDecidirPedido` recusa com `codigo: 'vencido'`; o vencimento aparece só no sino (evento `venceu`), sem e-mail; **o crédito sai de `_finCtx_`: alocação em sessão cancelada sem cobrança não conta (`c.devolvidas`) — nada é apagado**; `pacientePedirAgenda` aceita `preferido: true` (dia e hora fora dos livres; o texto é opcional); **no pedido de reagendar o paciente não lê nada sobre cobrança** (palavra dele; a regra de cobrança do reagendamento fora do prazo está em estudo por ele e o cálculo não mudou). **14.29 (27/11/2026): sugestões ao reagendar e "Frequência das sessões" — a etapa 3 está construída** — a janela do reagendamento só sugere ao paciente (nunca bloqueia, nunca avisa o profissional; palavra dele); **quem define a janela é a coluna `frequencia` do cadastro do paciente (`AGE_FREQUENCIAS`), escolhida pelo profissional em "Editar paciente"; sem escolha, vale a das sessões recorrentes (`_ageJanelaReagendar_`)**; `lerHorariosLivres` recebe `sessao` e devolve `sugeridos` e `janela_dias`, sempre dentro do período aberto ao paciente na Grade; a leitura do profissional (`profLerHorariosLivres`) não tem sugestões. **14.30 (27/11/2026): tela "Mensagens" (primeiro pacote da etapa 4)** — aba `Mensagens` na Controle (só o que o profissional mudou; o padrão mora em `MSG_PADRAO`), ações `profLerMensagens` e `profSalvarMensagem`; **texto, título e assunto de e-mail de sessão saem de `_msgLer_` — e-mail novo de sessão entra em `MSG_PADRAO` e `MSG_ORDEM`, nunca com texto fixo em `montarEmailSessao`**; os marcadores são `{paciente}`, `{profissional}`, `{dia}`, `{quando}`, `{antes}`, `{depois}`, `{quantas}`, `{pedido}`, `{onde}`, `{prazo}`; **quem decide a hora de um e-mail automático é `_msgEnvia_` (nenhum sai entre 22h e 6h59: vai para as 20h)**; segundo lembrete em 36 horas por padrão (as suítes antigas fixam 24 com `av('MSG_PADRAO.lembrete.horas = 24')`); as caixas da sessão seguem a tela (`ageAvisoMsg_`). **14.30.1 (27/11/2026): Início do profissional no celular** — botões dos blocos dentro do cartão (grade em `.stp-acoes`), item e botões do lembrete no mesmo cartão (`.prof-lem-linha`), ícone `#i-copy`; **roteiro de tela mede em 390 px se cada botão está dentro do cartão e da tela e usa cada botão, não só abre a tela**. **14.30.2 (27/11/2026): varredura das telas do celular** — `..\PACOTE_14_30_2_varredura.js` (montado por `..\PACOTE_14_30_2_monta_varredura.py`; `VMC_PASTA=<pasta do pacote>`) abre 47 telas em 390 e 1280 e mede layout; **pacote que mexe em tela roda a varredura e olha as capturas em folhas de contato antes de mostrar**; tela nova entra na lista da varredura. **14.31 (27/11/2026): lembrete na Google Agenda e apagar reposição** — o lembrete do profissional é espelhado por `_calSincLembretes_` (colunas `gcal_evento`/`gcal_sinc` em `Lembretes_Agenda`; `''` nunca foi, `pendente`, `ok`); **o evento do lembrete nunca leva convidado nem sala e o lembrete continua sem ocupar horário e sem ir ao paciente**; evento apagado direto no Google só volta quando o lembrete é salvo de novo (o `_calRecolocar_` é só das sessões); a reposição ainda agendada pode ser apagada (`_agePodeApagar_`) e a original volta a poder ser reposta. A varredura do paciente é `..\PACOTE_14_31_varredura_paciente.js`. **14.32 (30/11/2026): barra da Agenda e Configurações** — **as Configurações gerais entram pelo menu do Início (`cfgAbrirTela('inicio')`); dentro da Agenda a engrenagem abre só as da Agenda (`cfgAbrirTela('agenda', 'agenda')`: Grade e conta) — entrada nova de configuração vira um `.cfg-item` em `#cfgLista` (com `data-cfg-agenda` se for da Agenda), nunca um botão novo na barra**; a tela `sec-prof-mensagens` chama-se "Configurações de e-mail" (**o nome "Mensagens" e a carta ficam guardados para o chat com o paciente**); o Voltar da Grade e dos e-mails é `cfgVoltarDe_`; a barra da Agenda tem "Novo" (`calNovoEscolher_`), sino, "Conectar agenda" e engrenagem; menu e notificações são janelinhas presas ao botão (`calPopAbrir_`/`calPopFechar_`; fecham com Esc, clique fora e rolagem); reposição é a letra "R" (`.cal-ev-repo`); status pendente é um campo único (`stpEscolher_`); "Abrir na Agenda" não abre janela (`hojeAbrirAgenda_`). **14.33 (30/11/2026): e-mails, parte 2** — **todo e-mail de sessão liga e desliga em "Configurações de e-mail"; desligado, o e-mail não é enviado nem com o clique (`_ageAvisarPaciente_` devolve `desligado_msg` antes da cota e do histórico) e o botão de enviar não aparece na tela (`ageMsgLigada_`)**; "Lembrete do dia" (`lembrete_dia`, 3 horas antes, coluna `lembrete_dia_em`); **a coluna `avisos` da sessão se lê sempre por `_ageAvisosDaSessao_`** (sessão antiga herda o lembrete do dia da caixa do segundo lembrete; a marca `sem_dia` guarda o desmarcado); o botão "Confirmar presença" de cada e-mail segue a caixa da tela (`confirmar` em `Mensagens`; `MSG_PADRAO.<tipo>.confirma` diz quem pode levá-lo); o prazo de reagendar e cancelar vai por extenso no e-mail, sem a palavra cobrança. **A ordem de execução é o bloco "Fila para fechar" do roteiro; pedido novo do usuário vai para a "Lista de espera" dele.** **14.34 (30/11/2026): reagendar e cancelar pelo e-mail** — duas ações públicas novas, `cancelarSessaoPorLink` e `reagendarSessaoPorLink`; **o token leva a ação assinada (`_ageTokenLink_`: `conf`, `canc`, `reag`) e vale só para aquela sessão; quem acha o alvo é sempre `_ageLinkAlvo_` (profissional e paciente ativos, sessão agendada que não começou, limite de tentativas) e a resposta leva só o que a tela usa (`_ageLinkSessao_`: dia, hora, modalidade e prazo — nunca nome, e-mail, telefone ou endereço)**; as duas chamam o caminho do paciente (`pacienteCancelarSessao`, `pacientePedirAgenda`, `lerHorariosLivres`) — **regra de cancelar ou de pedir não se copia para o link**; cancelar tem dois toques (sem `confirmar: true` nada é gravado); os botões do e-mail seguem as caixas `reagendar` e `cancelar` de cada e-mail (`MSG_PADRAO.<tipo>.acoes`); na tela, as páginas `?cancelar=` e `?reagendar=` são as telas do paciente em modo de link (`SES_LINK`, `lnk*`) e **só o código `vencido` fecha a página — falha passageira mantém a tela**. **14.35 (01/12/2026): convite de agenda** — o e-mail de sessão vira convite (iCalendar `REQUEST`/`CANCEL`) **só quando o remetente manda convite (`_emailRemetente_(...).convite`: conta conectada com `gmail.send`, ou o dono com a permissão só de envio); quem não manda continua com o anexo `sessao.ics`, e toda falha do convite volta para esse caminho — o paciente nunca fica sem o e-mail por causa do convite**; todo e-mail de uma sessão leva o convite daquela sessão, com a mesma identificação (`UID` = id da sessão; **a sessão reagendada usa `id_convite`, o id da sessão de origem**); nas recorrentes, só a primeira data; organizador = a conta que envia, único convidado = o paciente, `RSVP=FALSE`, título neutro — **nada é lido de volta**; **a permissão só de envio do dono mora na propriedade `envio:<profissional>` (`_envio*`), nunca em planilha, resposta ou log, e nada do espelho da agenda a lê** (pedida e retirada por `profAgendaConectar` com `dados.envio`); `_gcalRetorno_` pode devolver `envio` e a `conectar.html` tem a frase própria; na tela, `ageContaConviteHtml_`/`ageContaConvite_` e a linha do cartão de aviso; a releitura quieta de `ageCarregar_` vale com o quadro da conta aberto. **O usuário deu a permissão em 01/12/2026 e o convite está ligado na conta dele; falta ver o evento entrar, mudar e sair na conta de teste de paciente dele (fica para o Fecho; teste de uma conta para ela mesma não serve: o Google não cria o evento).** **14.36 (02/12/2026): os e-mails do profissional** — "Adicionar e-mail" na tela "Configurações de e-mail": modelos livres na aba `Emails_Proprios` e um registro por envio na aba `Envios_Email` (texto literal; estados `marcado`, `enviando`, `enviado`, `cancelado`, `falhou`); ações `profSalvarEmailProprio`, `profEnviarEmailProprio` e `profCancelarEnvioEmail`; `profLerMensagens` devolve `meus`. **Nada sai sozinho: só com o clique e a confirmação na tela, ou no dia e hora que o profissional marcou** (`enviarEmailsMarcados_`, no fim de `enviarLembretes_`). **`profEnviarEmailProprio` fica fora de `ACOES_COM_TRAVA` de propósito: marca e fecha o envio dentro da trava e manda os e-mails fora dela; todo envio leva `id_envio` (pedido repetido não envia de novo); acima de `MEU_AGORA_MAX` pacientes o "Enviar agora" vai para a fila do gatilho.** **Quem confere um envio dentro da trava chama `_ageEsquecer_(aba)` antes de `_ageLer_`** (o gatilho roda com a memória da chamada ligada); o envio marcado não sai entre 22h e 6h59; todo `enviando` fecha em `try/finally` e o que ficar preso vira `falhou` (`interrompido`). Cada paciente recebe sozinho, sem botão, sem link e sem convite; destinatários só ativos com e-mail, e a leitura devolve só sigla e nome; o texto nunca vai para log; cota `proprios` por profissional (`_reservarEmail_(cota, quantos, dono)`). "Lembrar de agendar" é o décimo e-mail de `MSG_ORDEM` (`agendar`: sai com o clique no menu "Mais" da sessão, botão "Agendar sessão" → `?ir=sessoes`). Na tela, o estado mora em `MEU` e **estado novo de tela do profissional entra na saída do sistema no mesmo pacote** (`meuZerar_`). **Provado com o Gmail de verdade em 05/12/2026 (e o envio marcado em 06/12/2026).** **14.36.1 (02/12/2026): WhatsApp nas mensagens da sessão e aviso "ainda não agendou"** — no menu "Mais", "Abrir no WhatsApp" ao lado de "Enviar e-mail" (`ageMsgWhats_`, `ageMsgWhatsTexto_`): **o sistema só abre o WhatsApp do profissional com o texto pronto e registra o toque em `Envios_Email` (coluna `canal`); `profEnviarEmailProprio` com `dados.canal = 'whatsapp'` nunca envia nada**; o lembrete de agendar por e-mail também é registrado (`modo: 'agendar'`, `_meuRegistrarUm_`, com `id_envio`); **o aviso ao profissional é calculado na leitura por `_ageNaoAgendou_` e nunca gravado** (evento `nao_agendou` em `_ageEventos_`, no sino e no Início): prazo em `avisar_dias` da aba `Mensagens` (opções em `MSG_AVISAR_DIAS`; padrão 7, 0 = não avisar; campo `#msgAvisar` em "Lembrar de agendar"), contado do último lembrete por e-mail ou WhatsApp; **não avisa quem tem sessão não cancelada em data e hora posteriores ao lembrete nem quem tem pedido pendente ainda não vencido — regra nova de "o paciente não fez" compara com o momento do lembrete, nunca só com o futuro**; leitura nova no Início leva pré-filtro antes de abrir outra aba; serviço de fora abre por botão com `window.open`, nunca por link com `href="#"`; `_agendaApagarDoPaciente_` apaga também os envios feitos só para o paciente. **Provado com o WhatsApp de verdade em 06/12/2026 (texto pronto e cartão do link).** **Fecho, partes 2 a 5, e 14.36.2 (03/12/2026):** o lembrete do profissional foi provado na Google Agenda de verdade (gatilho de uma vez armado pelo `clasp run`; funções em `..\arquivo_pacotes\FECHO_temp.js`); **`..\FECHO_varredura.js` (`VMC_PASTA=<pasta>`) varre as telas que as outras duas varreduras não abrem — anamnese passo a passo e revisão, "Meus registros" com dados, escala até o resultado, área administrativa por dentro — com o `Código.js` real; pacote que mexe nessas telas roda as três**; a varredura abre a tela pela função de entrada (`abrirModulo('anamnese')`, `autoAbrirHistorico`, `escAbrirHistorico`, `escAbrirPainel`), nunca só por `abrirSecao`; o 14.36.2 (só tela) pôs alvo de toque de 44 px na anamnese e no `admin.html`; **lentidão medida por passo (2 s fixos do Google por pedido; leitura da Agenda 3,5 s no servidor: montar as sessões, estado da conta do Google e conferência do espelho sem fila somam mais da metade) — proposta com ele, nada alterado; tempo medido fora do `doPost` só vale com `_memoZerar_(true)`**; texto da skill da agenda atualizado em `..\prompts_14\SKILL_agenda-cogniativo.md`. **Parte 1 do Fecho e 14.41 (05/12/2026):** o convite de agenda foi provado no Google de verdade e os e-mails do profissional no Gmail de verdade, na conta de teste de paciente do usuário (o envio marcado para dia e hora e o cartão do link dentro do WhatsApp foram provados em 06/12/2026: o marcado saiu sozinho pelo gatilho de produção, só para o cadastro de teste); **o 14.41 guarda na memória do pedido (`_MEMO_.segredo`, `_MEMO_.dono`, `_MEMO_.gcalCliente`) o que `_segredoSessao_`, `_calDoDono_` e `_gcalCliente_` reliam — valor de propriedade do script ou do cadastro usado em laço ou por várias camadas entra em `_MEMO_`, nunca em variável global solta, e nada de `_MEMO_` vai a resposta, planilha ou log**; a leitura da Agenda caiu de 3,7 para 2,6 s no servidor (mediana de 36 leituras de cada lado); **ganho de tempo só se afirma com dezenas de amostras alternando antigo e novo, e código novo só vai ao HEAD depois do "Publicar" (os gatilhos rodam o HEAD)**; com duas contas do Google no mesmo Chrome, conferir no título da aba qual é antes de ler. **A linha 8 da fila (Fecho) está feita.** **14.42 (05/12/2026): só textos e dois botões** — "reagendar" no lugar de "remarcar" em todo texto (assunto "Sessão reagendada — COGNIATIVO", avisos ao profissional, aviso do bloqueio, sino, Grade); **texto padrão que muda e que o profissional pode ter gravado leva o valor antigo em `MSG_ASSUNTO_ANTIGO`, para `_msgLer_` tratá-lo como o padrão novo**; no WhatsApp do "Lembrar de agendar" a frase é a do e-mail com "link" no lugar de "botão" (`ageMsgWhatsTexto_`); "← Corrigir" na revisão da anamnese; os botões do painel de mensagem da sessão são "Enviar no e-mail" (`#i-mail`) e "Enviar no WhatsApp" (`#i-whats`). **14.43 (05/12/2026): sessão agendada em cima da hora e link do Google Maps do local** — **quem diz se a sessão não começou, está em andamento ou terminou é `_ageFase_` (servidor, pura, pela duração) e `ageFase_` (tela)**; a sessão em andamento oferece o cartão "Avisar o paciente" (`aviso: 'clique'`) e o e-mail é o do agendamento, sem link de confirmar, reagendar ou cancelar; **sessão que já terminou não abre o cartão e não recebe e-mail de sessão** (`motivo: 'terminou'`); `confirmarSessaoPorLink` responde `codigo: 'andamento'` durante a sessão — **mostra a sala ou o endereço e não grava nada** (palavra dele: o status ele atualiza depois); os links de cancelar e reagendar e `_ageConfirmaAberta_` não mudaram; coluna `mapa_link` na aba `Locais` (o link do botão Compartilhar do Maps, colado pelo profissional no campo "Link do Google Maps" do local presencial): **o mapa de uma sessão sai sempre de `_ageMapaDe_` (o link do local ou, sem ele, a busca pelo endereço) e todo link colado passa por `_mapaLinkLimpo_` na gravação e na leitura** (só endereço https do Google Maps, sem `..` nem `/url`); **mensagem de WhatsApp fala "Sua sessão", nunca "Nossa sessão"** (palavra dele: a sessão é do paciente), e a da sessão em andamento vai em linhas com o link direto (sala do Meet ou Maps), porque o WhatsApp monta o cartão do link sozinho. **14.44 (06/12/2026, só tela):** a mensagem de WhatsApp da presencial em andamento leva, um por linha, o nome do local (se não for deduzido), o link do Maps e o endereço — **exemplo de texto que o usuário escreveu é o texto; recado curto depois não o desfaz**; o mapa do endereço é desenhado na página do link da sessão presencial (`ageMapaHtml_`; `frame-src https://www.google.com` na CSP); **o que o Code pode fazer na conta dele não se devolve como tarefa** (o link do Maps e o nome do local dele foram gravados pelo Code, com backup e leitura de volta; a aba `Locais` dele já existe). **Provado em 06/12/2026:** o cartão do link se forma sozinho dentro do WhatsApp de verdade. **14.45 (06/12/2026, só servidor): leitura em lote** — as abas de uma leitura vêm num pedido só (`_loteCom_(controle, nomes, fn)` → Sheets API `batchGet`; `_lembretesLer_` e `_ageConfigLer_` tomam os valores uma vez por `_loteTomar_`); Agenda de 3,3 para 1,4 s, Início de 3,1 para 1,2 s, financeiro do mês de 1,9 para 0,8 s, com respostas idênticas. **Regras do lote: só nos pedidos do site (o gatilho marca `semLote`); vive só dentro da função que o pediu; toda gravação o joga fora — quem gravar em aba da Controle por fora de `_ageGravar_`, `_ageEsquecer_`, `_ageConfigGravar_` e `_garantirColunas_`, dentro de um `_loteCom_`, chama `_loteLimpar_()`; leitor novo que queira o lote pega a aba por `_ageAba_` (a chave é o objeto da aba) e lê por `_lembretesLer_`; aba nova de uma leitura entra na lista (`_loteAgenda_`, `_loteFin_`, `_loteProntuario_` — esta desde o 21.4.2, 09/12/2026: abrir "Registros de Sessões" lê as seis abas do Prontuário num pedido só, de ~2,2–2,5 s para ~0,7–0,8 s no servidor).** A chave `LOTE_LIGADO` desliga tudo. Sobra de lentidão: a lista de pacientes (`lerAbaComoObjetos`, fora do lote) e os 2 s fixos do Google. Próximo da Frente A: a palavra dele; feito: o terceiro pacote da etapa 3 (a tela da política de cobrança); a Frente B ficou com o resto da etapa 1 e com a etapa 5 (redivisão de 25/11/2026, em `..\ORQUESTRA_SESSOES.md`). Plano de origem: as partes da etapa 2 do plano de correções de 24/11/2026 (`..\prompts_14\PROMPT_CORRECOES_CODE_24_11.md` e `..\prompts_14\PROMPT_PLANO_CORRECOES_24_11.md`); **o 14.9 Conectar Outlook foi adiado por ele para o sistema oficial (23/11/2026)** — registrar aplicativo na Microsoft exige conta do Azure com cartão de crédito, a permissão alcança a agenda inteira e não há sala on-line para conta pessoal (achados no tema da Agenda do status); endereço próprio do sistema e verificação do aplicativo no Google ficam para o sistema oficial. **Proposta de recurso de integração começa pelo que os sistemas do mercado usam; fluxo que sai do site e volta abre em outra aba** (a sessão do profissional mora na memória da página); um Meet por sessão on-line; o evento do paciente vai em anexo (.ics) no nosso e-mail, com título neutro. **O `clasp run` não tem o escopo do Calendar** (token de quem chama): autorização e prova com o Google de verdade rodam pelo editor, e a agenda de teste é própria e apagada no fim. O usuário autorizou o Code a gravar na conta real dele (22/11/2026): o que o Code pode fazer, faz, com backup antes e leitura de volta, sem devolver tarefa. **21.4.5 / 1C.2 (16/12/2026): Google Meet REST API v2 e troca de conta** — `GCAL_ESCOPOS` (e `appsscript.json`) incluem `https://www.googleapis.com/auth/meetings.space.created`; na criação da sessão on-line (`_calSincronizar_`), `_meetCriarSala_` tenta criar o espaço em 3 níveis (`TRUSTED` + autoSmartNotes/Transcription conforme `_consentimentoSim_`, retry com `OFF`, fallback para `conferenceData.createRequest`), gravando `meet_space`, `meet_link`, `meet_auto` e `meet_sinc` em `Sessoes` antes de chamar o Calendar; `_calEvento_` envia sempre `location: x.meet_link` na sessão on-line; em troca de conta Google que conecte outra conta diferente (`_calMarcarFuturas_`), cria nova sala com `meet_troca = 'pendente'` sem disparo automático de e-mail, liberando o envio em 1 toque (`profEnviarLinksNovos` + `MSG_PADRAO.novo_link`). **21.15.0 (30/12/2026, `OS-UX-05` + `OS-UX-06`):** `#ageModal` exibe `"Abrir prontuário"` em 1º plano (`#ageBtnAbrirProntuario` + `#ageMaisProntuario`) para sessões `realizadas` e `agendadas`, integrado a `VMC_NAV_MEM` / `VMC_ROUTER` para retorno em `1` clique; `.cal-lateral` (`225px`) torna-se recolhível em `>= 980px` (`#calBtnLateral`, `aria-expanded`, persistida como booleano `'1'`/`'0'` em `localStorage.vmc_cal_lat_recolhida`, liberando `+239 px` para `#calGridCard`), acompanhada de `#calBtnLegendaPop` / `#calLegendaPop` (`popover="auto"`) e pílulas `#calFiltroLocais` quando houver múltiplos locais ativos ou filtro selecionado; removidas as `3` tarjas `border-left: 6px` (`.cal-mini`, `.cal-legenda`, `.cal-header`), adicionada a cápsula segmentada `Dia | Semana | Mês` (`42` células panorâmicas em `calRenderMes_` com clique abrindo o `Dia`), corrigido o recorte superior de `06:00`, incluídas sublinhas tracejadas de `30 min`, véu contínuo `--cal-hoje-bg` na coluna `Hoje`, toggle sob demanda `"Janelas livres"` (`#calBtnJanelasLivres`) e gaveta local recolhível `"Semana clínica"` (`#calBtnSemanaClinica` / `#calSemanaClinicaBox`, `4` KPIs locais). **21.24.0 (01/01/2027):** `#profHubModulos` opera com `5/5` cards expansíveis (`48 px` em `1` linha desktop, abrindo `Agenda` em `3` sub-cards: `Ir para agenda`, `Agendar nova sessão` e `Conferir agenda da semana` `#profSemanaModal`); `#profSemanaModal` (`max-width: min(920px, calc(100vw - 32px))`) mantém cache isolado `PROF_SEMANA_MEM` invalidado em `ehGravacao`/`AGE.seqMutacao`/`sairDoSistema()` sem sobrescrever `AGE.agenda` posicionada em outro mês, valida cobertura SWR estrita `de <= segIso && ate >= domIso`, exibe estados `"Carregando horários da semana…"` e `"Tentar novamente"` sem listar slots falsos enquanto `!coberto`, e compartilha com `calRenderSemanaClinica_` o motor puro `ageResumoSemana_` em paridade `1:1` com `_ageLivres_` (descontando sessões ativas, pedidos reservados, bloqueios contínuos multi-dia com hora, bloqueios por `b.local`, vigência `desde`, feriados, `AGE.agenda.ocupados` quando `agenda_ocupado` ativo e horários já transcorridos de hoje); `#ageModal` padroniza `.age-card` em `14 px`, `.age-topo-rapido` em grid `2` colunas `gap: 8px` (`.age-topo-n3 > :first-child { grid-column: 1 / -1; }`, botões `44 px / 10 px`), `.age-sec` fechadas em exatos `44 px` externos e `#ageAcoes` em grid `2` colunas `224 × 44 px` com compensação dinâmica `sbW` (`VAC-033`); e `listarPacientesDoProfissional` agrega `ind_primeira_sessao_data`, `ind_proxima_sessao`, `ind_ultima_sessao`, `ind_evo_pendentes`, `escalas_liberadas`, `ind_lembretes_ativos` e `tem_telefone` em `1` único `Values.batchGet` na `Controle` tanto em `enxuta` quanto em `!enxuta` (`0` aberturas de planilhas individuais). Prompt e decisões: `..\prompts_14\`; skill da agenda: `..\prompts_14\SKILL_agenda-cogniativo.md`.

## Agenda completa (Pacote 14.3 — 22/11/2026)

**O que é.** A Agenda do profissional deixa de ser só a grade: clicar num horário abre o painel da
consulta (abas Consulta e Bloqueio), as sessões aparecem na grade com a duração real, e o paciente
tem a tela "Minhas sessões". Decisões do usuário: horário ocupado ou bloqueado nunca recebe sessão
(na série a data é pulada e listada); paciente cancela e pede remarcação só com
`antecedencia_min_horas` ou mais; reposição é sempre decisão do profissional e nunca gera cobrança.

**Dados (Controle do profissional).** Quatro abas, criadas no primeiro uso, tudo texto literal
(`_lemCelula_`) e lido por `getDisplayValues` (`_lembretesLer_`), como os lembretes:
`Sessoes` (21 colunas; `estado` agendada | realizada | falta | cancelada; `cobrada` Sim | Nao | vazio;
`reposicao_de` = id da sessão cobrada que esta repõe; `cancelada_por` paciente | profissional |
edicao_serie), `Series` (a regra; `dias_semana` no padrão da Grade, 1 = segunda), `Bloqueios` e
`Pedidos_Agenda` (remarcar | repor; pendente | aprovado | recusado). `Config_Agenda` ganhou a chave
`avisos_sessao` (nasce `Nao`; `salvarGradeAtendimento` só a grava quando a tela a manda).

**Regra de datas (funções puras, "agora" por parâmetro).** `_ageSerie_(regra, inicio, ocupada)`:
semanal ou mensal (dia do mês ou n-ésimo dia da semana), fim "após N" (N = sessões criadas) ou "em
data" (incluída), pula o que `ocupada(iso)` disser, aponta feriados (`_ageFeriados_`: nacionais +
Carnaval e Corpus Christi pela Páscoa) e recusa acima de 60 sessões ou 12 meses (`codigo: 'teto'`).
`_ageSobrepoe_` (encostar não é conflito), `_ageNoPrazo_` e `_ageCobrada_` (a tabela de cobrança).
Reusa `_lemDia_`, `_lemIso_`, `_lemDiaDaSemana_`, `_lemHora_` e `_lemAgora_`.

**Ações (14; o `doPost` passa a ter 67).** Profissional: `profLerAgenda` (sessões, séries, bloqueios,
feriados, pedidos e config numa chamada), `profSalvarSessao` (cria, edita, remarca, cria série e
reposição; `simular: true` devolve as datas sem gravar), `profEditarSerie`, `profCancelarSessao`,
`profMarcarSituacao`, `profSalvarBloqueio`, `profApagarBloqueio`, `profDecidirPedido`. Paciente:
`lerMinhasSessoes`, `lerHorariosLivres`, `pacienteAgendarSessao`, `pacienteConfirmarSessao`,
`pacienteCancelarSessao`, `pacientePedirAgenda`. As 11 que gravam estão em `ACOES_COM_TRAVA` e em
`VMC_ACOES_GRAVACAO`; o conflito é conferido dentro da trava (`_ageOcupado_`). O `id` vem do cliente:
repetir o pedido edita ou responde `duplicado`. Toda gravação do profissional devolve a agenda do
período pedido em `periodo` (`_ageResposta_`), e a do paciente devolve a lista dele: a tela nunca relê.

**Sem chamada nova no Início.** Os pedidos pendentes vão na lista do login (`pedidos_agenda` por
paciente, `_agePedidosDoInicio_`) e a próxima sessão do paciente vai em `lerMeusLembretes`
(`proxima_sessao`). Excluir paciente apaga sessões, séries e pedidos dele (`_agendaApagarDoPaciente_`).

**Avisos.** `montarEmailSessao` (confirmação, série, lembrete, cancelamento, remarcação, pedido
aprovado ou recusado e aviso ao profissional) no `_layoutEmail_`; cota própria `sessoes` (60 por dia).
Só saem com `avisos_sessao = Sim` e, para confirmação, lembrete e cancelamento, com a caixa da sessão
marcada (`_ageAvisarPaciente_` devolve o motivo quando não envia). O lembrete sai na primeira rodada
do gatilho depois de faltarem 24 horas: `enviarAvisosSessao_` é chamada no fim de `enviarLembretes_`,
dentro de `try/catch`, com a marca `ultimo_aviso_em` gravada antes do envio, na trava. WhatsApp é
botão `wa.me` com o texto pronto (`ageWhatsLink_`).

**Tela.** Namespace `age*` (profissional) e `ses*` (paciente), depois do bloco `cal*`. Um único modal
(`#ageModal`, `.p5-modal-*`) com vistas: painel, repetição, lista de datas, cancelar, apagar bloqueio
e "Sair sem salvar?". `ageDesenharDia_` desenha bloqueios, sessões e o clique no horário em cada
coluna; `CAL_ALT_HORA` passou de 48 para 64 px. `ageAplicar_(resp)` troca a agenda da tela pela que
veio na resposta e atualiza os pedidos do Início. O profissional pode marcar fora da grade, em data
passada e em feriado (com aviso); o paciente só vê horário livre da grade.

**Testes.** `scripts/testes/backend_14_3.js` (130 provas, relógio fixo, passa em qualquer fuso) e
`..\PACOTE_14_3_fluxo.js` (62 provas por largura, `Código.js` real em Node pelo
`FASE_19_servidor_simulado.js` com `VMC_REPO` apontando para a pasta do pacote).

**Rollback.** `git revert` dos commits + `clasp push` + `clasp deploy` na mesma implantação. As
quatro abas ficam na Controle sem uso; nada se perde. O gatilho continua o mesmo (`enviarLembretes_`).

## Agenda: confirmação por link, eventos e avisos na hora (Pacote 14.4 — 22/11/2026)

**Link de confirmação.** `_ageTokenConfirmar_(profId, sessaoId)` = `b64url("conf|profissional|sessao")` + `.` + 32 hex do
HMAC com o segredo da sessão (`_segredoSessao_`). `confirmarSessaoPorLink` é a quinta ação de `ACOES_PUBLICAS` (sem
crachá) e está em `ACOES_COM_TRAVA`: token inválido nem abre planilha; válido, só grava `confirmada_em` e devolve
`{ ok, ja_confirmada, data, hora, modalidade }` — nenhum nome. O token não tem validade própria: vence pelo estado da
sessão (cancelada, com situação marcada ou já iniciada). Remarcar zera `confirmada_em`, e o mesmo link confirma a data
nova. A sessão lida pelo profissional traz `link_confirmar` (`ctx.profId` vem de `_ageResposta_(alvo, …)`); o e-mail
de confirmação e os lembretes usam o link no botão "Confirmar presença" (`montarEmailSessao`, `p.link`; sessão já
confirmada volta ao botão do sistema). Na página, `?confirmar=` é lido no `DOMContentLoaded`, sai do endereço na hora
e abre a tela do login em modo aviso (`ageConfirmarPorLink_`).

**Eventos da agenda.** `_ageEventos_(ctx, pacs, agora)` deriva das colunas que já existiam, sem aba nova: `agendou`
(`origem = paciente`), `confirmou` (`confirmada_em`), `cancelou` (`cancelada_por = paciente`), `remarcar` e `repor`
(`Pedidos_Agenda`; o de remarcação mostra o horário pedido). Janela de `AGENDA_EVENTOS_DIAS` (30). Vão em
`profLerAgenda` (`eventos`, `eventos_vistos_ate`) e na lista do login (`eventos_agenda` por paciente, `_ageInicio_`,
que substituiu `_agePedidosDoInicio_`). `profMarcarEventosVistos` grava `agenda_vistos_ate` na `Config_Agenda`
(`_ageConfigGravar_`); o sino conta os eventos mais novos que essa marca.

**Lembretes.** Dois, pelo mesmo gatilho (`enviarAvisosSessao_`): 48 horas antes (janela de 48 a 24 horas; caixa
`lembrete48`; marca `lembrete48_em`) e 24 horas antes (caixa `lembrete`; marca `ultimo_aviso_em`). Sessão que nasce
ou é remarcada para dentro do prazo de um lembrete recebe a marca `dispensado` (`_ageMarcasLembrete_`,
`_ageNovaSessao_`). As quatro caixas: `confirmacao`, `lembrete48`, `lembrete`, `cancelamento` (mudança ou
cancelamento — é a caixa que governa o e-mail automático de remarcação).

**E-mail na hora.** `profAvisarSessao(s, id, { tipo, anterior })` manda o e-mail da sessão com `forcar: true`
(`_ageAvisarPaciente_` ignora a chave geral e a caixa; continuam valendo paciente ativo, e-mail no cadastro e cota).
Sessão cancelada só recebe o tipo `cancelamento`. Toda gravação do profissional devolve `aviso` ('' = enviado;
`desligado`, `caixa`, `sem_email`, `cota`…), que o cartão "Avisar o paciente" mostra.

**Tela.** Vista nova `avisar` no `#ageModal` (`ageAbrirAviso_`, `ageRenderAvisar_`, `ageEmailAgora_`); sino
`#calSino` + `#calSinoPainel` (`ageSinoRender_`); bloco `profRenderEventosAgenda_` no Início; `ageAtualizarSozinha_`
(`visibilitychange` e `setInterval` de 2 min; no máximo uma leitura por minuto; nunca com o painel aberto);
`.cal-ev-presencial` em lilás e `.cal-ev-online` em verde.

**Testes.** `scripts/testes/backend_14_4.js` (52 provas) e `..\PACOTE_14_4_fluxo.js` (82 por largura).

## Agenda: endereço, Google Calendar, Meet e horários livres (Pacote 14.5 — 22/11/2026)

**Espelho no Google Calendar (mão única).** O manifesto pede o escopo `calendar`; o acesso é pela API REST
(`_calApi_`: `UrlFetchApp` + `ScriptApp.getOAuthToken()`), sem serviço avançado. `_ageGravar_` marca
`gcal_sinc = pendente` em toda gravação de `Sessoes` que mude data, hora, duração, modalidade, crie a linha ou cancele.
`_calSincronizar_(controle, profId, { ids, max, agora })` cria (`POST`), muda (`PATCH`, com queda para `POST` em 404) ou
apaga (`DELETE`) o evento e grava `gcal_evento`, `meet_link` e a marca vazia; nunca lança. É chamada em `_ageResposta_`
(até 3 por ação do profissional), nas gravações do paciente, em `_ageAvisarPaciente_` (para o link do Meet entrar no
e-mail) e em `enviarAvisosSessao_` (até `CAL_SINC_RODADA` por profissional a cada 5 minutos: séries e o que falhou).
Só roda com `google_calendar = Sim` na `Config_Agenda` e para o profissional que é o dono do script (`_calDoDono_`:
o Calendar é o da conta Google que executa o servidor). A agenda (`gcal_nome`, padrão "Cogniativo: Agenda Consultório")
é achada ou criada por `_calAgendaId_` e o id fica em `gcal_id`; agenda apagada no Google → o id é esquecido e ela
renasce. Evento (`_calEvento_`): "Sessão de Psicoterapia — nome", `colorId` 1 (presencial) ou 2 (on-line), endereço da
data em `location`, e, na on-line sem link, `conferenceData.createRequest` — um Meet por sessão. Sessão no passado ou
cancelada sem evento só perde a marca. Ligar a chave marca as sessões futuras (`_calMarcarFuturas_`).

**O `clasp run` não serve para o Calendar:** a função executa com o token de quem chama (credencial `run`), sem o
escopo — a resposta é 403 `insufficientPermissions`. `autorizarGoogleCalendar` e qualquer prova com o Google de verdade
rodam pelo editor (ou pelo gatilho e pelo Web App, que usam a autorização do dono).

**Endereço.** Chaves `endereco`, `endereco_novo`, `endereco_novo_desde` (texto literal). `_ageEndereco_(cfg, data)`
devolve o novo a partir da data; `_ageMapa_` monta o link do Google Maps. Vão na sessão lida (`endereco`, `mapa`), no
e-mail (`linkExtra` do `_layoutEmail_`), no WhatsApp e no evento.

**Evento em anexo.** `_ageIcs_` gera o iCalendar (horários em UTC, `UID` = id da sessão + `@cogniativo`, `SEQUENCE`
crescente, título neutro "Sessão com <profissional>"); `_enviarEmail_` anexa `email.anexo` como `text/calendar`.
Confirmação, série (todas as datas), remarcação e pedido aprovado: `METHOD:PUBLISH`; cancelamento: `METHOD:CANCEL`.

**Horários livres.** `_calOcupados_` lê o `freeBusy` da agenda principal (5 min no cache do script) e `_ageLivres_`
tira esses intervalos (`ctx.externos`), além do que já começou. `profLerHorariosLivres` (leitura, 14 dias, sem o prazo
do paciente) alimenta "Ver horários livres" e "Escolher horário". O profissional pode marcar por cima do compromisso
pessoal: `_ageOcupado_` não consulta o Google.

**Horário ideal.** `pacientePedirAgenda` com `sugestao` e sem data grava o pedido sem horário; `profDecidirPedido`
recebe `quando { data, hora }` (obrigatório nesse caso; opcional no pedido comum) e fecha o pedido com esse horário.

**Tela.** `ageOndeHtml_`, `ageLivresHtml_`, `ageLivresRender_`, `ageLivresAbrir_`, `ageLivreEscolher_`,
`agePedidoLivres_`, `sesIdealHtml_`, `sesIdealAbrir_`, `sesEnviarIdeal_`; cartão "Consultório e Google Calendar" na
Grade (`graCfgEndereco`, `graCfgEnderecoNovo`, `graCfgEnderecoDesde`, `graCfgCalendar`).

**Testes.** `scripts/testes/backend_14_5.js` (67 provas, com um Google Calendar simulado) e `..\PACOTE_14_5_fluxo.js`
(35 por largura).

## Pacotes 14.5.1, 19.2.4 e 13.7 (22/11/2026)

### Link de confirmação diz onde é a sessão (14.5.1)

- `confirmarSessaoPorLink` (ação pública, token assinado) devolve, além de dia, hora e modalidade: `estado`, `endereco` e
  `mapa` (presencial — o endereço que vale na data, `_ageEndereco_`) ou `meet_link` (on-line). Nenhum nome, sigla ou telefone;
  a suíte confere a lista exata de chaves.
- `ageWhatsLink_` deixou de levar o endereço por extenso e o link do mapa: a mensagem tem um link só (o de confirmar) e a
  página dele usa `ageOndeHtml_` ("Abrir no mapa" / "Abrir o Meet").

### Destino do lembrete (19.2.4)

- Servidor: `_lembreteDestino_(item)` → `auto` | `escala.<SIGLA>` | `''`; `_lembreteLink_(destino)` só monta `SITE_URL?ir=…`
  quando o destino passa na expressão regular; `montarEmailLembrete(tipo, nome, assinatura, detalhe, destino)`.
- Cliente: `?ir=` é lido no `DOMContentLoaded`, sai da URL (`history.replaceState`) e vira `VMC_DESTINO` (só em memória);
  `vmcDestinoLer_` aceita `auto` ou escala do catálogo; `vmcDestinoAbrir_` roda com a sessão aberta ou no fim do
  `loginConcluir_` do paciente (o do profissional descarta). Registro → `iniNovoRegistro()`; escala → `escAbrirMenu()` e, se
  liberada, `escClicarCardEscala()` (o mesmo caminho do cartão); não liberada → aviso na tela do menu.
- Início do paciente: `iniLemRender_` desenha os itens de registro e de escala como `button.ini-lem-item` com `data-ir`.
- `lemLinkWhats_` leva o mesmo `?ir=`.

### Edição do registro pelo fluxo (13.7)

- Estado único `REG_EDICAO = { idx, timestamp, quem, lados, soChecagem, original, guardado }`. `p136IniciarEdicao` (o botão
  "Editar" da janela) fecha a janela, marca a presença e chama `regEdicaoAbrir_`: zera o formulário, monta `AUTO_STATE.dados`
  com as colunas que o formulário conhece (`regEdicaoChaves_`, lidas do DOM), hidrata e guarda `original` = o que a tela
  devolve depois de hidratada (`regEdicaoColetar_`).
- Abre a revisão (`revisarAbrir`; `regEdicaoAjustarRevisar_` troca título, botão e, com os dois lados, mostra os 10 blocos) ou,
  em registro só com checagem, a checagem (`chkEditar`; `regEdicaoAjustarChecagem_`).
- Ganchos enquanto `REG_EDICAO` existe: `autoSalvarRascunho` e `rascDoFluxoAtivo_` não gravam; `abrirSecao` para fora de
  `regEdicaoTelas_()` encerra (`regEdicaoLimpar_`); `topbarAtualizar` tira a ação e redireciona o voltar (`regEdicaoBarra_`);
  `cabEditar` e `chkIniciarNovoRegistro` devolvem à revisão; `confirmarSaida` só pergunta se algo mudou, com o texto da
  edição; `autoEnviarRegistro` vira `regEdicaoSalvar_`.
- `regEdicaoSalvar_`: `vmcCamposAlterados_(original, agora)`; etapa cujo prefixo (`neg_emo_`…) mudou passa por
  `autoValidarSecao`; grava por `pacienteEditarAutomonitoramento` / `profEditarAutomonitoramento` (`campos` + `id_envio`);
  atualiza `_HIST_REGS`, invalida Painel e Início e volta (`regEdicaoVoltar_`): janela do registro reaberta (paciente) ou
  `profFluxoEncerrar_` (profissional).
- `autoHidratarFormulario` repõe também as caixas de texto de Pensamentos (uma por pensamento, `" | "`) e Comportamentos.
- Saíram: o formulário `p136Render*`, `p136ColetarDados_`, `p136SalvarEdicao`, `P136_ESTADO` e as classes `.p136-form-wrap`,
  `.p136-humor-*`, `.p136-btn-salvar/-cancelar`, `.auto-sec-header/-icon/-title`.

## Fechamento da Agenda — 14.5.2 e 14.5.3 (22/11/2026)

> **14.5.4 (23/11/2026) desfez o primeiro item abaixo:** não existe mais `noPedido`, `confirmou_sessao` nem `porAprovacao`. Regra em vigor: o paciente sempre confirma depois — `profDecidirPedido` grava `confirmada_em = ''` na remarcação e não confirma a reposição nova; o e-mail `pedido_aprovado` sempre pede a confirmação. Os demais itens (e-mails no grupo `confirma`, WhatsApp de sessão já confirmada, 14.5.3) continuam.

- **Confirmação conforme quem mudou o horário (14.5.2):** `profDecidirPedido` calcula `noPedido` (o horário aprovado é o
  que o paciente pediu: sem `quando`, ou `quando` igual; pedido só com `sugestao` nunca é). Com `noPedido`, grava
  `confirmada_em` na sessão (remarcada ou reposição nova) e `confirmou_sessao = Sim` no pedido (`COLUNAS_PEDIDOS_AGENDA`);
  sem, `confirmada_em = ''`. `profSalvarSessao` ao mudar data ou hora continua zerando a confirmação.
- **E-mails:** `remarcacao` e `pedido_aprovado` passaram a ser do grupo `confirma` de `montarEmailSessao` (botão
  "Confirmar presença" + link + linha da antecedência); com `p.confirmada`, a regra de sempre troca por "Sua presença já
  está confirmada." e "Ver minhas sessões".
- **Sino:** `_ageEventos_` monta `porAprovacao` (sessão + `decidido_em` dos pedidos aprovados com `confirmou_sessao = Sim`) e
  não emite `confirmou` para essas confirmações. A marca é própria porque o carimbo tem precisão de minuto.
- **WhatsApp:** `ageWhatsLink_` com `s.confirmada` troca o pedido de confirmação por "Sua presença já está confirmada." +
  o link para ver o endereço ou abrir a sessão on-line.
- **14.5.3:** `ageAplicar_` só chama `calRender()` com `calDataRef` e `calMiniMes` iniciados (Agenda já aberta nesta página).
- **Prova no publicado do lado do paciente:** `..\PACOTE_14_5_2_real.js` (conta descartável; crachás por `sessoes14_5_2`,
  temporária de `..\PACOTE_14_5_2_temp.js`; `zerar14_5_2` recomeça a agenda de teste; `limpar14_3` apaga a conta).

## Pacote 14.6 — Agenda: quatro ajustes (23/11/2026)

- **Cancelada e cobrada na grade:** `_ageCanceladaCobrada_(x)` (cancelada, `cobrada = Sim`, não de `edicao_serie`) entra em
  `_ageLeitura_` ao lado das ativas; `_ageOcupado_` continua olhando só `_ageAtiva_` (ela não ocupa o horário). No cliente o
  bloco usa `.cal-ev-cancelada` (e `.cal-ev-lado` quando há sessão ativa no mesmo intervalo); `ageAbrirSessao_` abre a vista
  `cancelada` (só leitura) e "Agendar reposição" chama `ageRepor_()`.
- **"Esta e as seguintes" com o dia:** em `profSalvarSessao` (sessão existente), `delta` = dias entre a data nova e a antiga;
  `_ageSeguintesPlano_(ctx, seguintes, delta, hora, dur, idAberta)` decide, na ordem que evita colisão (da última para a
  primeira quando anda para a frente), quem move e quem fica; quem move já assume o lugar novo no `ctx`. Movida com dia ou
  hora diferente perde a confirmação e ganha as marcas de lembrete da data nova. Série semanal: `dias_semana` é deslocado
  pelo mesmo `delta`. `simular` devolve `datas`, `puladas`, `conflito`, `seguintes`. No cliente, `ageSalvar_` chama a
  simulação quando o escopo é `seguintes` e a data mudou, e mostra a vista `listaSeg`; `ageSalvarSeg_` confirma (`AGE.segOk`).
- **Limite de agendamentos:** existiu só no 14.6; **saiu no 14.7** (todo agendamento do paciente passa pela aprovação).
- **Valor por paciente:** coluna `valor_sessao` da aba Pacientes da Controle, texto literal, gravada por
  `profSalvarCadastroFinanceiro` (o valor chega em centavos e vira reais; `_lemCelula_` + `_atualizarLinhaPorChave_`);
  `listarPacientesDoProfissional` devolve `valor_sessao`; a tela atualiza a lista no retorno do cadastro financeiro, e
  `ageEscolher_` preenche o valor da nova sessão quando ele está vazio. A ação própria do 14.6 (`profSalvarValorSessao`)
  saiu no 21.3.1 (débito 8.100).

## Pacote 14.7 — Agenda: agendamento do paciente com aprovação (23/11/2026)

Decisão do usuário: o paciente vê os horários livres, escolhe um e aguarda a aprovação ou a sugestão de outro horário.

- **Pedido de agendamento:** `pacienteAgendarSessao(sigla, dados)` (nome mantido) grava uma linha em `Pedidos_Agenda` com
  `tipo = agendar`, `sessao_id` vazio, `data`, `hora` e a coluna nova `modalidade`; avisa o profissional
  (`_ageAvisarProfissional_`). Nenhuma sessão nasce. Reenvio do mesmo `id`: `duplicado`.
- **Reserva:** `_ageReservas_(ctx, agora, menosId)` lista os pedidos **pendentes com horário que ainda não passou** (qualquer
  tipo; na remarcação, pela duração da sessão). `_ageLivres_` tira esses horários da lista — a do paciente
  (`lerHorariosLivres`, `_ageSlotLivre_`) e a do profissional (`profLerHorariosLivres`). `ctx.semReservaDe` (parâmetro
  `pedido` de `profLerHorariosLivres`) deixa o horário do próprio pedido na lista quando o profissional está escolhendo o
  horário dele. A reserva **não** entra em `_ageOcupado_`: o profissional pode marcar ali.
- **Decisão:** `profDecidirPedido(s, id, aprovar, periodo, quando)`. Pedido `agendar` aprovado: confere o horário
  (`codigo: 'passou'` se já passou; `'ocupado'` se há sessão ou bloqueio), cria a sessão (`id = 'ag-' + id do pedido`,
  `origem = pedido`, `estado = agendada`, `confirmada_em` vazio, duração do slot, todos os avisos, `valor` = `valor_sessao`
  do cadastro, modalidade pedida ou a que a Grade oferece naquele horário), liga o pedido à sessão (`sessao_id`) e manda
  `pedido_aprovado`. `quando { data, hora }` aprova em outro horário. Recusa: `pedido_recusado`.
- **Leituras:** `_agePedidosPendentes_` devolve `modalidade` nos pedidos `agendar`; `_ageMinhas_` devolve
  `pedidos_agendar` (pendentes e recusados há até 7 dias, só de horário que não passou) e deixou de devolver `limite`;
  `_ageEventos_` tem o tipo `agendar` (o pedido) — a sessão aprovada não vira `agendou`.
- **Cliente:** `sesEnviar_` manda o pedido e mostra "Pedido enviado…"; `sesLinhaPedido_` desenha o pedido entre as próximas;
  `agePedidoTexto_` e `agePedidosHtml_` (três botões em todo pedido com horário; `data-tipo` na linha);
  `agePedidoLivres_` passa `pedido` ao servidor; `ageEventoTexto_` com o tipo `agendar`. Saíram `graCfgLimite` e a frase do
  limite.
- **Trabalho em paralelo:** o pacote nasceu em `repo-14-7` (worktree). Com três conversas no repositório, a regra é
  `..\ORQUESTRA_SESSOES.md` (territórios, pontos de encosto e fila de publicação com `PUBLICANDO.md`).

## Painel de Evolução na tela do profissional (Pacote 19.1 — 23/11/2026, só frontend)

- **Uma tela, dois perfis:** `#sec-auto-painel` e `pevRenderizar` servem ao paciente e ao profissional. O modo é uma
  variável de estado: `PEV_STATE.visaoProfissional` e `PEV_STATE.origem` (tela para onde o Voltar devolve), no molde de
  `ESC_HIST_STATE.visaoProfissional` + `ESCP_STATE.origem` do Painel das Escalas (19.0).
- **Entrada do profissional:** botão "Painel de Evolução" no módulo `auto` de `profRenderPaciente_`, ao lado de "Novo
  registro" → `profAbrirPainelEvolucao()`: zera o estado, põe em `PEV_STATE` (por `pevGuardar_`) os registros que
  `profLerDadosPaciente` já trouxe (`PROF_PACIENTE_SEL.automonitoramento` — a aba inteira, por isso `tem_mais: false` e
  `pevCompletar_` nunca chama o servidor), marca o modo e abre a seção. `pevAbrir`, em modo profissional, só desenha: não lê
  sessão nem chama `lerHistorico`. **Nenhuma chamada ao servidor.**
- **O que muda na tela do profissional:** o nome do paciente no topo (`.escp-paciente`, a mesma classe do Painel das
  Escalas) e os dois avisos de vazio ("O paciente ainda não enviou registros." e "Nenhum registro nesse período" + "Tente um
  período mais longo.", por `escPainelVazioHtml_`). O HTML do paciente é o mesmo de antes, byte a byte. O período de abertura
  é o automático do paciente (`pevPeriodoInicial`).
- **Subtítulos que falam com o paciente (19.1.1, decisão do usuário de 23/11/2026):** três blocos de `PEV_SECOES`
  (`neg_sit_tipo_`, `neg_emo_`, `pos_emo_`) têm `subProf` — a frase falando *do* paciente ("…os registros do
  paciente"; a do bloco Emoções Agradáveis foi escolhida pelo usuário: "Quais grupos de emoções agradáveis aparecem mais
  nos registros do paciente"); `pevMontarBlocoBarras` usa `subProf` só em modo profissional. Frase nova que
  fale com o paciente num bloco ganha a sua `subProf`; as demais não precisam.
- **Voltar:** `data-barra-voltar="pevVoltar()"` (na lista de `vmcAcaoDaBarra_`). Paciente: `sec-automonitoramento`, como
  antes. Profissional: zera e volta a `sec-prof-paciente`.
- **Zeragem num lugar só — `pevZerar_()`:** destrói os gráficos, esvazia registros, total, marcas de página, validade do
  cache e período automático, repõe modo e origem, fecha a pizza e limpa `#pevConteudo`. É chamada em `profAbrirPaciente`
  (antes de qualquer coisa do paciente novo), em `profVoltarDashboard`, em `pevVoltar` (modo profissional), em
  `profAbrirPainelEvolucao` e em `descartarCachesPaciente_` (as duas saídas e o fim do fluxo aberto pelo profissional). Efeito
  colateral desejado: depois de sair, o HTML do último painel desenhado não fica mais no DOM (antes só os gráficos eram
  destruídos).
- **Roteiros com relógio fixo:** `page.clock.setFixedTime` congela o `Date.now()` que o Chart.js usa para animar — os
  gráficos ficam no primeiro quadro (barras com largura zero) e o toque numa barra não acerta nada. Antes de fotografar ou
  tocar, o roteiro leva os gráficos ao estado final com `chart.update('none')` (`assentarGraficos` em
  `PACOTE_19_1_fluxo.js`).

## Regras vigentes — Fluxo de caixa

Transferido do `CLAUDE.md` do repositório em 08/12/2026 (Frente 1), com o texto literal do item dos Princípios. Os caminhos `..\` são relativos a `repo-github\`, como no `CLAUDE.md`. Regra nova deste módulo entra aqui (seção 2 da skill `fechar-pacote`).

Frases de regra geral deste item também estão no CLAUDE.md; se houver diferença, vale o CLAUDE.md.

- **Fluxo de caixa (20.0 e 20.1, Fase 20 — construída inteira em 23/11/2026):** o financeiro **lê a Agenda** — o item a receber é a própria linha de `Sessoes` (`_finCobravel_`: `cobrada = Sim` entra, reposição nunca; a que já ocorreu sem situação entra como proposta; a futura só para quem paga o mês e só no mês corrente); nenhuma sessão é copiada. Abas `Fin_*` e `Config_Financeiro` na Controle, no molde dos lembretes (**texto literal**, `getDisplayValues`, regras puras com o "agora" por parâmetro); **valores em centavos inteiros** (`_finCent_` converte o `valor` da sessão, que continua em reais); o valor do paciente é o `valor_sessao` do cadastro (um dono só). **Situação nunca se grava:** pago por sessão, crédito e situação da cobrança saem das alocações dos pagamentos **confirmados** (`_finEstado_`). **Nada é gerado nem enviado sozinho** (decisão do usuário: o sistema sugere ou deixa em branco, ele confirma): não há gatilho no bloco; a única saída de e-mail é `profEnviarCobranca`. O pagamento abate as sessões que o profissional confirmar (sugestão: as mais antigas) e **o mês do pagamento é o das sessões quitadas** — não se pergunta; tirar uma sessão da cobrança **não** é deixar de cobrar (`profNaoCobrarSessao` é outro gesto). Comprovante do paciente fica `aguardando` até `profDecidirComprovante`; arquivo na pasta `Comprovantes` do profissional, entregue só com crachá (`lerArquivoFinanceiro`). Toda ação que salva devolve a leitura do período (`_finResposta_`). CPF e CNPJ: `_finDocumento_`, só dígitos, nunca em log, relatório, status ou repositório; na leitura em lista só o nome de quem paga. **Listas de configuração são uma por linha** (vírgula faz parte do nome). **Recibos e livro caixa (20.1):** camada opcional (`fiscal = Sim` na `Config_Financeiro`, com o CPF de quem emite e os códigos — nunca no código); aba `Fin_Recibos`, um recibo por paciente e por mês de sessões, proposto na leitura (`novo:<sigla>:<AAAA-MM>`) com a **data do recibo em branco** — ela nunca é sugerida; **o sistema prepara o arquivo e não fala com o site do governo**; a prévia literal (`_finLote_`, janela "Conferir o lote") vem antes do arquivo, e `profGerarLote` marca o que entrou (recibo `no_lote`, despesa com o nome do lote) para nunca repetir linha; **o formato do lote está preso ao gerador do usuário pelo gabarito `scripts/testes/fixtures_lote_20_1.json` (igualdade byte a byte na suíte)** — mexeu em `_finLote*_`, roda `backend_20.js`; prova contra os lotes reais só no PC e só com contagens (`..\FASE_20_lotes_reais.js`); recibo cancelado guarda o número. **Começar em dezembro, inserir pacientes e importar 2026 não estão combinados** (palavra do usuário, 23/11/2026: o Doctoralia continua): ninguém propõe data, corte ou importação. Prompt, plano e mapa: `..\prompts_fluxo_caixa\PROMPT_FASE_20.md` e o tema E do status. **21.8.1 (OS-4, 20/12/2026):** `#finRecBtnPdf` (`finRecExportarPdfModal_` / `finRecExportarPdfEditorial_`) exporta o Recibo Clínico Mensal pelo motor editorial `vmcImprimirDocumentoEditorial_` sem jamais sugerir nem preencher `#finRecData` automaticamente (mantendo `finLoteGerar_`, `finExportar_` CSV, `#finRecArquivo` e `profSalvarRecibo` byte a byte intocados), e `#finResumoBtnPdf` (`finResumoExportarPdf_`) substitui o último `window.print()` sobre DOM vivo (removido o último `@media print` legado). **21.8.1.1 (Hotfix Pós-QA OS-4, 20/12/2026):** `finRecExportarPdfEditorial_` separa `01 Declaração de Recebimento` (parágrafo legal + `.kpi-strip`) de `02 Demonstrativo de Sessões Realizadas` (`.editorial-table`) em `.editorial-block` independentes e `vmcFatiarBlocoAltoPdf_` preserva `100%` dos irmãos pré/pós-tabela (`VAC-017`). **21.17.0 (30/12/2026, `VAC-029`):** `_finInicio_` retorna diretamente `caixa_vistos` (`_caixaVistosMapa_` lido da aba append-only `Alertas_Caixa_Vistos` na `Controle`, `6` colunas, gravada pela `152ª` ação `profArquivarAlertaCaixa` com prefixo `<SIGLA>|` validado e escrita em lote `setValues`) e `eventos_vistos_ate` (`agenda_vistos_ate` de `Config_Agenda`), alimentando a pasta `Pendências financeiras` (`Comprovantes para conferir`, `Pedidos de recibo` e `Contas a vencer` nos próximos `7` dias) do `Clinical Inbox` `#profInboxWrap`; na Ficha do Paciente, `Em aberto`, `Crédito` e os valores do extrato em `finPacCorpoHtml_` / `finPacModuloHtml_` também são integralmente mascarados por `prtSensivel_()` sob `PRT.ocultarDados === true`. **21.19.0 (30/12/2026, `OS-UX-12` · `Débitos 8.97 [item 5] e 8.98`):** `finAbrirTela(abaAlvo, origemSecao)` + `finVoltar_()` integram-se a `VMC_NAV_MEM.origemFinanceiro` (guardando seção, `scrollY` e `PROF_INBOX_PASTA`) e abrem `#sec-prof-financeiro` direto na aba alvo (`receitas`, `recibos`, `despesas`) a partir dos 3 blocos de `Pendências financeiras` do `Clinical Inbox`, retornando em `1` clique à pasta de origem; em `Recibos`, `"Completar CPF"` (`finAbrirCadastroCpfPaciente_`) abre a Ficha do Paciente exclusivamente no cartão vertical `Dados Cadastrais` (`profAbrirAbaPaciente_('info')` -> `'dados'`, mantendo os outros `9` cartões fechados `1`-por-vez do `21.17.0`) e `profVoltarDashboard()` devolve em `1` clique à aba `recibos` (oculto e bloqueado sob `PRT.ocultarDados === true`); `finRecModal_` atualiza `#finRecDesc` em tempo real via `finRecDescricaoOficial_` (`1:1` byte a byte com `_finLoteDescricao_`) **mantendo `#finRecData` `100%` vazio/manual**; `#finSwDados` e `#finModalSwDados` sincronizam `PRT.ocultarDados` preservando rascunhos digitados (`FIN_RASCUNHO_PRIV_`, incluindo `setTimeout` de `Configuração` e nós DOM `input[type=file]` `#finRecArquivo`/`#finDespArquivo`) e acionam trava fiscal bloqueando `finLoteGerar_` (Carnê-Leão oficial `fixtures_lote_20_1.json` intocado), `finRecSalvar_`, `finConfigSalvar_` e `finExportar_` sob máscara (`0` asteriscos em lote oficial); `_finEstornados_` expõe `financeiro.estornados` para histórico/filtro na aba `Receitas` com chip `.fin-tag-estornado` estritamente fora dos somatórios (**`Débito 8.97` item 5 FECHADO**); `"Exportar visão filtrada (CSV)"` (`finExportarVisaoFiltradaCsv_`) declara os filtros ativos e sanitiza células textuais contra CSV Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixados com `'`, **`Débito 8.98`**); e `finRecExportarPdfEditorial_` / `finSvgSerieResumoEditorial_` / `finResumoExportarPdfEditorial_` usam classes editoriais puras (`0` `style=` inline).

## Fase 20 — Fluxo de caixa (Pacote 20.0 — 23/11/2026)

Prompt e decisões: `..\prompts_fluxo_caixa\PROMPT_FASE_20.md`; plano aprovado e mapa de execução citados no relatório
`..\VMC-offline\PACOTE_20_0_RELATORIO.md`. Produto geral (não é réplica das planilhas do usuário).

- **O financeiro lê a Agenda.** O item a receber é a própria linha de `Sessoes`; nenhuma sessão é copiada nem digitada.
  `_finCobravel_(x, cad, agora)`: `cobrada = Sim` entra, `Nao` não entra, reposição nunca; sem situação marcada, a que já
  ocorreu entra como proposta (estado `ocorrida` na leitura) e a futura só entra para quem paga o mês (mensal adiantado ou
  por faixa) e só no mês corrente. Valor da sessão (`_finValor_`): o da sessão; sem ele, o `valor_sessao` do cadastro do
  paciente (14.6); sem ele, o `valor_padrao` do profissional. O `valor` da sessão continua em reais, texto; **o financeiro
  trabalha em centavos inteiros** (`_finCent_` converte; `_finInt_` confere o que vem da tela).
- **Abas novas na Controle** (nascem no primeiro uso; toda célula texto literal por `_lemCelula_`, lidas por
  `getDisplayValues`; colunas em `COLUNAS_FIN`): `Fin_Cadastro` (`id` = sigla; modo, n, quando, pagador, recibo, titular,
  canal, encaminhamento, recibo_pedido_em), `Fin_Pessoas` (pagadores e titular do recibo, com CPF ou CNPJ conferido por
  `_finDocumento_`), `Fin_Pagamentos` (origem `profissional` ou `comprovante`; situação `confirmado`, `aguardando`,
  `recusado`, `estornado`), `Fin_Alocacoes` (pagamento → sessão, valor), `Fin_Cobrancas`, `Fin_Despesas_Fixas`,
  `Fin_Despesas` e `Config_Financeiro` (chave → valor). O valor da sessão do paciente **não** tem coluna nova: é o
  `valor_sessao` do cadastro (um dono só).
- **Tudo é calculado, nada é digitado como situação.** `_finEstado_` soma as alocações dos pagamentos **confirmados** e dá
  o pago de cada sessão e o crédito de cada paciente (pagamentos confirmados menos alocações). Situação da cobrança
  (`_finCobranca_`): a enviar, enviada, parcial, atrasada (vencida com saldo) ou paga. "Recebido" tem duas leituras: pelo mês
  das sessões (padrão; sai das alocações) e pela data do pagamento (`resumo.recebido_entrada`).
- **Pagamento** (`profSalvarPagamento`): `dados.sessoes` é a escolha do profissional (a tela sugere as mais antigas,
  `_finSugerir_` / `finPagSugerir_`); o que não for alocado é crédito; `credito: true` aloca o crédito que já existe;
  `simular: true` devolve o antes e o depois sem gravar; `id` do cliente → reenvio responde `duplicado`. O mês do pagamento
  é o das sessões que ele quita (não se pergunta). `profEstornarPagamento` deixa a linha com `estornado`.
- **Cobrança só por ação do profissional; não há gatilho.** `_finPropostas_` propõe por paciente e por mês, pelo modo de
  pagamento (`_finElegivel_`: por sessão e a cada N só o que ocorreu; mensal desde o dia 1, 11 ou 21; mês seguinte só depois
  que o mês fecha; mês fechado em aberto sempre). `profGerarCobrancas` grava "a enviar"; `profEnviarCobranca` é a única
  porta de saída (`canal: 'email'` manda pelo `_layoutEmail_`, com `linhas` e `semBotao`, a quem paga, cota própria
  `cobrancas` de 60 por dia; `'marcar'` registra o envio por fora, pelo WhatsApp). Sessão desmarcada sai só daquele envio;
  **"Não cobrar esta sessão" é outro gesto** (`profNaoCobrarSessao` grava `cobrada = Nao` em `Sessoes`).
- **Comprovante** (primeiro envio de arquivo do sistema): base64 no `doPost`, JPG, PNG ou PDF até 5 MB, guardado na pasta
  `Comprovantes` da pasta do profissional (`_finGuardarArquivo_`); o pagamento nasce `aguardando` e não conta até
  `profDecidirComprovante`. `lerArquivoFinanceiro` entrega o arquivo só com crachá (profissional dono ou o paciente que
  enviou); a página o oferece como arquivo para abrir (sem origem nova na CSP).
- **Despesas:** a despesa fixa gera a conta do mês **na leitura** (`_finDespesas_`, id `fixa:<id>:<AAAA-MM>`); valor fixo
  sugere o último pago, valor variável vem em branco; pagar grava o lançamento com data e valor reais
  (`profSalvarDespesa`); `profEncerrarDespesaFixa` para de repetir.
- **Leituras:** `profLerFinanceiro` (período da página, `siglaPaciente` para o módulo do paciente aberto — só aí os
  documentos aparecem —, ou `so: 'inicio'` para os blocos do Início) e, do paciente, `lerMeuFinanceiro` (só o próprio, pela
  sigla do crachá). Toda ação que salva devolve a leitura do período (`_finResposta_`): a tela nunca relê.
- **Frontend (`fin*`):** página `sec-prof-financeiro` (abas Resumo, Receitas, Cobranças, Despesas, Configuração; a aba
  Recibos e a parte fiscal da configuração só aparecem quando o servidor as oferecer, na Etapa 9), janela única `finModal`,
  módulo Financeiro no paciente aberto (`finPacModuloHtml_`), tela `sec-financeiro` do paciente e os blocos do Início
  (`finInicioHtml_`, lidos em segundo plano depois do login — uma chamada a mais, que não segura a tela). Estado em `FIN`,
  zerado em `finZerar_` no login e na saída.
- **Excluir paciente:** saem o cadastro financeiro, quem paga e as cobranças; os pagamentos ficam (`_finApagarDoPaciente_`).
- **Provas:** `scripts/testes/backend_20.js` (94 provas, em São Paulo e em UTC) e o roteiro `..\FASE_20_fluxo.js`
  (`Código.js` real em Node, 390 e 1280).

## Fase 20 — Recibos e livro caixa (Pacote 20.1 — 23/11/2026)

Camada fiscal **opcional**, ligada pelo profissional em Configuração (`fiscal = Sim` em `Config_Financeiro`, com o CPF de quem
emite e os códigos do rendimento e da ocupação — nada disso fica no código). Desligada, a aba Recibos não aparece.

- **O sistema prepara, mostra e registra; não fala com o site do governo.** Importar o lote, ler o número real e baixar o PDF é
  trabalho da skill, pelo Chrome do usuário.
- **Aba `Fin_Recibos`** (texto literal): um recibo por paciente e por mês de sessões (`mes`), com `data` (a do recibo, sempre
  informada pelo profissional; decide o mês do lançamento), `datas` das sessões (`DD/MM/AAAA`), `unitario`, `modalidade`,
  `valor` (quantidade × unitário), `descricao` (montada, nunca digitada), `titular_nome` e `titular_documento` (fotografia de
  quem recebe o recibo no momento em que ele é salvo: paciente pela anamnese, quem paga, ou a terceira pessoa do cadastro),
  `situacao` (`a_emitir`, `no_lote`, `emitido`, `cancelado`), `numero`, `lote` e o arquivo do recibo.
- **Proposta na leitura** (`_finRecibos_`): para cada paciente marcado "precisa de recibo" com sessão cobrada no mês e sem
  recibo válido, a leitura traz a proposta (`novo:<sigla>:<AAAA-MM>`) com as datas e a descrição prontas e a **data do recibo em
  branco**. A anamnese só é aberta quando o recibo é salvo (`_finTitular_`), não na listagem.
- **Formato do lote** (`_finLoteDescricao_`, `_finLoteLinhaRecibo_`, `_finLoteLinhaPagamento_`): UTF-8 sem BOM, sem cabeçalho,
  `;`, CRLF; recibo com 16 campos, despesa com 4; descrição em uma linha, até 255 caracteres, com a forma compacta quando a
  longa não cabe. **Prova:** `scripts/testes/fixtures_lote_20_1.json` é o gabarito gerado pelo gerador que o usuário usa hoje
  (`lote.py`, lido da pasta dele, com entradas inventadas e o CPF de quem emite trocado por um fictício) e a suíte exige igualdade
  byte a byte; no PC, `..\FASE_20_lotes_reais.js` confere contra os lotes já aceitos pelo site e imprime só contagens.
- **O portão é da tela** (`_finLote_` → janela "Conferir o lote"): as linhas literais aparecem antes de o arquivo existir, com o
  que ficou de fora e o motivo. `profGerarLote` (`simular` devolve só a prévia) marca o que entrou — recibo vira `no_lote`,
  despesa ganha o nome do lote — para nunca repetir linha.
- **Livro caixa:** despesa paga com `conta` do plano de contas (`P10.…` dedutível, `P11.…` não) e `historico` em uma linha entra
  no lote de despesas; a despesa que repete leva conta e histórico fixos para a conta de cada mês.
- **Registro depois da importação:** `profSalvarRecibo` com `numero` marca `emitido`; `cancelado` guarda o número (ele continua
  consumido); `a_emitir` devolve o recibo ao lote. Com o arquivo anexado, o paciente o baixa (`lerArquivoFinanceiro`, só o dele).
- **Demonstrativo** (`_finDemonstrativo_`): rendimentos = recibos no lote ou emitidos, pela data do recibo; despesas = pagas com
  conta dedutível; resultado = a diferença.
- Ações novas: `profSalvarRecibo` e `profGerarLote` (90 no `doPost`).

## Biblioteca de Escalas e Inventários (Pacote 19.3 — 23/11/2026, só frontend; fecha a Fase 19)

- **Direção escala → paciente.** Atalho `#profAtalhoEscalas` do Início → `profAbrirBiblioteca()` → seção `#sec-prof-biblioteca`
  (molde de `#sec-prof-pacientes`). `bibRender_` desenha o catálogo como ele é (`ESC_HIST_ORDEM` + `ESC_ESCALAS`, nenhuma
  cópia): cartão `.esch-bloco` com a cor da escala, `escNomeHtml_`, `fichaHtmlBotao_` e o botão "Aplicar a um paciente"
  (`.prof-btn-acao.bib-aplicar`). Sem cadeado e sem contagem: esses são do paciente aberto.
- **Busca por contêiner.** `profBuscaHtml_(prefixo)` (padrão `profEsc`, os ids de sempre; a Biblioteca usa `bib`) e
  `profFiltrarEscalas_(origem)`: a busca filtra só os cartões do pai dela (`raiz.parentElement`). A tela do paciente aberto
  continua no DOM enquanto a Biblioteca está na tela — sem isso uma busca esconderia cartões da outra.
- **Ficha sem paciente.** `escCarregarTextos` deixou de exigir sigla quando há `PROF_SESSAO`: para o profissional,
  `lerItensInstrumento` lê pelo crachá (o servidor ignora a sigla).
- **Janela `#bibModal` (`.p11-mov`), estado `BIB = { cod, sigla }`:** `bibAbrir_(cod)` → `bibPasso1_` (pacientes ativos de
  `PROF_LISTA`, busca por nome e sigla com `profNormalizar_`) → `bibEscolher_(sigla)` → `bibPasso2_`.
  - **Liberar:** `bibLiberar_` chama `profLiberarEscala` com `{ siglaPaciente, instrumento, liberar: true }` — o payload do
    cadeado ao abrir. **Pela Biblioteca só se abre; fechar continua no cadeado do paciente.** `chamarServidor` esvazia a
    memória do paciente (18.11), então a tela dele reflete o cadeado na próxima abertura. Quando o paciente está em
    `PROF_PACIENTES_MEM` e a escala já consta em `escalas_liberadas`, o passo 2 avisa e não oferece liberar; fora da memória,
    oferece — liberar de novo não muda nada no servidor.
  - **Preencher agora:** `bibPreencher_` fecha a janela, `await profAbrirPaciente(sigla)`, abre o módulo Escalas e chama o
    mesmo `profAplicarEscala_` do cartão do paciente (`PROF_FLUXO`; escore no servidor; resultado aberto ao terminar, 19.0.1).
  - `profAbrirPaciente` aceita `sec-prof-biblioteca` como origem: o Voltar do paciente devolve à Biblioteca.
- **Saída:** `vmcFecharSobreposicoes_` esvazia `#bibCorpo` e `sairDoSistema` zera `BIB`; Esc fecha a janela.
- **Evolução multi-paciente em `2` sub-abas (`Pacote 21.23.0` — 31/12/2026):** `#sec-prof-biblioteca` passa a trazer `#bibSwDados` sincronizado e `2` sub-abas (`role="tablist"` `>= 44px`, `ArrowLeft`/`ArrowRight`): **`Aba 1 — Aplicações e Resultados`** (padrão em `profAbrirBiblioteca(abaOpt)`, `0` `N+1` sobre `PROF_LISTA` + cache `PROF_PACIENTES_MEM`, `4` KPIs locais, busca in-place, pílulas `>= 44px`, ordenação, datas `DD/MM/AAAA`, `Ver resultados` `1`-clique -> `#sec-escalas-painel` com `← Voltar` `1`-clique e `Aplicar / Liberar` bloqueado sob máscara LGPD) e **`Aba 2 — Catálogo de Instrumentos (40)`** (mantendo `#bibConteudo` sempre montado em `#bibPainelCatalogo` `[hidden]` para compatibilidade total de `bibRender_` e `profFiltrarEscalas_('bib')`).

### Tags da busca recolhidas e sem "Mensuração" (Pacote 19.3.1 — 23/11/2026, só frontend)

- **Decisão do usuário (23/11/2026):** as tags ficam recolhidas e só aparecem quando o botão delas é tocado. `profBuscaHtml_`
  põe o campo e o botão `.esc-busca-abrir` (ícone `#i-tag` + "Tags") numa `.esc-busca-linha`; a lista `.esc-busca-tags` nasce
  com `.hidden`; `profAlternarTags_(btn)` abre e fecha a lista da busca em que o botão está (`aria-expanded`). Com a lista
  recolhida, `profFiltrarEscalas_` mostra no botão quantas tags estão marcadas ("Tags (1)", classe `com-tags`). Vale para as
  duas telas que usam a busca das escalas (paciente aberto e Biblioteca); as buscas de paciente não têm tags.
- **Tag que vale para toda escala não é tag.** "Mensuração" estava em 24 das 40 fichas e saiu do catálogo (`ficha.tags`),
  por decisão do usuário: toda escala mede. Tag descreve o assunto da escala; o que toda escala faz não entra.
- **Limpeza do 19.3.2 (23/11/2026):** saíram as tags que dizem o tipo de uso ou são jargão vago (`Monitoramento`,
  `Diagnóstico`, `Processo`) e as repetidas foram juntadas: `TEPT` → `Trauma`, `Humor` → `Afeto`, `Mudança de
  comportamento` → `Motivação`, `Risco` e `Ideação suicida` → `Risco de suicídio`. O catálogo tem 38 tags; ficaram
  `Rastreamento` e `Transdiagnóstico`. Ficha nova: uma tag por assunto, sem sinônimo de tag que já existe.
- **"Agradáveis", não "positivas" (19.3.2):** os dois textos da tela do paciente que diziam "emoções positivas" (subtítulo
  do bloco Emoções Agradáveis do Painel de Evolução e a lista "Por que registrar momentos bons") dizem "emoções
  agradáveis". "Registro Negativo/Positivo" e os divisores "Aspectos Negativos/Positivos" são nomes dos dois tipos de
  registro e não mudaram.

## Pacote 14.8 — Agenda: cada profissional conecta a própria conta do Google (23/11/2026)

Primeiro de quatro pacotes do plano aprovado pelo usuário (14.8 Google · 14.9 Outlook · 14.10 e-mails pela conta conectada ·
14.11 convite de agenda para o paciente). O espelho do 14.5 deixou de ser só da conta do dono do script.

- **Chave do botão:** cliente OAuth do Google em duas propriedades do script, `GOOGLE_OAUTH_CLIENT_ID` e
  `GOOGLE_OAUTH_CLIENT_SECRET`, que só o usuário preenche (`_gcalCliente_`). Sem elas, `profAgendaConectar` responde
  `codigo: 'indisponivel'`. Endereço de volta = o do próprio Web App (`_e3UrlDoServico_()`, o `/exec` da implantação fixa).
- **Ida:** `profAgendaConectar(s, dados, periodo)` → `_gcalUrl_` monta a tela de permissão (`access_type=offline`,
  `prompt=consent`, `state` = `_gcalEstado_`: `gcal|profissional|validade|ocupado`, assinado com o segredo da sessão, 20 min).
  Escopos: `openid email` + `calendar.app.created` (só as agendas que o sistema criar); `calendar.freebusy` só com a opção.
  Para o dono do script não há ida: liga `google_calendar` na hora.
- **Volta:** `doGet(e)` com `state` → `_gcalRetorno_` confere o estado, troca o código (`oauth2.googleapis.com/token`), guarda
  `{ rt, conta, escopos }` em `PropertiesService` na chave `gcal:<profissional>` (`_gcalGuardar_`), liga `google_calendar`,
  grava `agenda_conta` (só o e-mail) na `Config_Agenda` e põe as sessões futuras na fila (`_calMarcarFuturas_`; com conta
  nova, `refazer` zera `gcal_evento`). `_gcalPagina_` devolve uma página que só diz o resultado — a tela do Google abre em
  **outra aba**, porque a sessão do profissional mora só na memória da página (lição 23).
- **Uso:** `_calToken_(profId)` = token da conta conectada (`_gcalToken_`: renova com o `rt`, 55 min no cache `gcalat:<id>`)
  ou, para o dono sem conexão, o do script — o único `ScriptApp.getOAuthToken()` do código. `_calApi_` ganhou o `profId`;
  `_calConectada_` substituiu `_calDoDono_` nas decisões; `_calAgendaId_` não lista agendas na conta conectada (cria).
  `invalid_grant` na renovação → `_gcalCaiu_` (apaga, desliga, `agenda_aviso = caiu`).
- **Compromissos pessoais:** só com `agenda_ocupado = Sim` (ação `profAgendaOpcao`; ligar sem o escopo devolve `url`).
  `_calOcupados_` tira os horários de `_ageLivres_`; `_calOcupadosTela_` manda à Agenda `ocupados: [{ data, hora_inicio,
  hora_fim }]`. Nunca entram em `_ageOcupado_`.
- **Tela:** a leitura da Agenda devolve `agenda_externa { servico, disponivel, direta, conectada, conta, ocupado, aviso }`.
  Quadro = vista `conta` do `#ageModal` (`ageContaAbrir_`, `ageRenderConta_`, `ageContaConectar_`, `ageContaOpcao_`,
  `ageContaDesconectar_`); a aba nasce no clique (`window.open('about:blank')` antes do `await`) e `ageContaConferir_` relê a
  Agenda quando a página volta a ser vista (`visibilitychange`) ou em "Já permiti". Bloco `.cal-ocup` na grade.
- **Desligar:** `profAgendaDesconectar` e `desativarProfissional` chamam `_gcalDesligar_` (revoga no Google e apaga).
- Saíram: `google_calendar` de `salvarGradeAtendimento`, `calendar_disponivel` de `lerGradeAtendimento`, o campo da Grade.

## Regras vigentes — Status das sessões

Transferido do `CLAUDE.md` do repositório em 08/12/2026 (Frente 1), com o texto literal do item dos Princípios. Os caminhos `..\` são relativos a `repo-github\`, como no `CLAUDE.md`. Regra nova deste módulo entra aqui (seção 2 da skill `fechar-pacote`).

Frases de regra geral deste item também estão no CLAUDE.md; se houver diferença, vale o CLAUDE.md.

- **Status das sessões (20.2):** a palavra é **status** (decisão do usuário, 23/11/2026: "marcar" já quer dizer agendar) — campo "Status" na sessão, "Sem status", "Status pendente"; não escrever "situação" nem "marcação" para isso. Sessão com status pendente = não cancelada, ainda `agendada`, de dia anterior — ou de hoje, **só depois que a última sessão do dia termina** (`_stpPendentes_`, pura, com o "agora" por parâmetro). O bloco "Sessões com status pendente" do Início vem na leitura que o Início já fazia (`profLerFinanceiro { so: 'inicio' }` → `status_pendente`); `profMarcarStatusLote` só toca sessão que está nessa lista e grava o mesmo que a Agenda; voltar para o Início relê os blocos (`finInicioRever_`, em `abrirSecao`). **Dois e-mails só ao profissional** (fim de dia, uma hora depois da última sessão; véspera, no horário escolhido), no gatilho dos lembretes (`enviarEmailsProfissional_`), marca gravada antes do envio, nome completo do paciente só na grade (nunca no assunto nem no título). **Trava do remetente numa função só, `_stpDisponivel_`:** desde o 14.10 ela é `_emailPermitido_` — os dois e-mails existem para o dono do script e para quem conectou a conta do Google com a permissão de envio, e saem da conta do próprio profissional. Prova no servidor real: os e-mails saem por `_stpEnviarDe_` com "agora" fabricado, só para a conta descartável; o gatilho real não é chamado. A regra do "a receber" não mudou. **E-mail com tabela se prova na largura do telefone** (a grade de cinco colunas estourava em 390 px). **20.2.1 e 20.2.2 (23/11/2026):** três textos trocados pelo usuário na revisão e número de sessões e de pedidos por extenso nos dois e-mails ao profissional (até vinte; `_stpExtenso_`). **21.17.0 (30/12/2026):** `profMarcarStatusLote` passa a aceitar também `{ itens: [{ id, situacao: 'realizada' | 'falta' | 'cancelada_sem_cobranca' }] }` heterogêneo até `STP_LISTA_MAX = 60` itens únicos em `1` transação `_comTrava_` (usando `Object.create(null)`, gravando `cobrada: 'Nao'` + `cancelada_por: 'profissional'` + `_agePedidosFechar_` em `cancelada_sem_cobranca` e preservando `100%` de compatibilidade com `{ ids, situacao }`); no `Início`, a pasta `Status pendente` acumula escolhas localmente em `0 ms` (`STP_FILA_LOTE`: pílulas `Realizada`, `Falta`, `Cancelada (isenta)`, menu `Mais…`, `"Todas realizadas"` global e por dia e filtro por paciente) e persiste tudo em `"Salvar N alterações"` com `{ silencioso: true }` (`0` `#loadingOverlay`), reversão atômica em falha e invalidação de cache das siglas afetadas.

## Status das sessões (Pacote 20.2 — 23/11/2026)

Decisões do usuário (23/11/2026): a palavra é **status** (o campo "Situação" da sessão passou a "Status"; "Sem marcação" passou a "Sem status"); a sessão de hoje só vira pendência **depois que a última sessão do dia termina**; dois e-mails, só ao profissional, com nome completo e grade com data e hora. A regra do "a receber" não mudou (`_finCobravel_`).

- **Regra pura** (`_stpPendentes_`, com o "agora" por parâmetro): sessão não cancelada, ainda `agendada`, de dia anterior — ou de hoje, se `agora` já passou do fim da última sessão ativa do dia (`_stpFimDoDia_`: início + duração). Mais antigas primeiro.
- **Bloco "Sessões com status pendente" no Início**: os dados vêm na leitura que o Início já fazia (`profLerFinanceiro { so: 'inicio' }` → `inicio.status_pendente = { total, itens }`, no máximo 60 linhas); nenhuma chamada nova no login. A tela (`stpInicioHtml_`) agrupa por dia; `FIN.inicioLido` faz a leitura ser refeita em segundo plano depois de 2 minutos, quando o Início é redesenhado.
- **Ação nova `profMarcarStatusLote`** (`ids`, `situacao`: `realizada` | `falta`; 91 ações): serve a "Realizada", "Não compareceu" e "Todas realizadas". Só toca sessão que está na lista de pendentes (nunca futura, cancelada ou já marcada), grava o mesmo que `profMarcarSituacao` (`estado`, `cobrada` por `_ageCobrada_`) e devolve o `inicio` atualizado. "Outra" não chama o servidor: abre a sessão na Agenda (`stpOutra_`).
- **Dois e-mails ao profissional**, no gatilho dos lembretes (`enviarEmailsProfissional_`, chamada no fim de `enviarLembretes_`, dentro de `try/catch`):
  - fim de dia (`_stpEmailPendenteVence_`): só em dia com sessão, **uma hora depois** do fim da última (teto 23:55), uma vez por dia, e só se sobrou sessão de hoje com status pendente;
  - véspera (`_stpEmailAmanhaVence_`): a partir do horário escolhido (padrão 20:00), uma vez por dia, e só se amanhã tem sessão agendada.
  - Chaves na `Config_Agenda`: `email_status_pendente`, `email_agenda_amanha` (nascem `Nao`), `email_agenda_hora` (texto literal `HH:mm`) e as marcas `email_status_enviado_em` / `email_agenda_enviado_em` (`AAAA-MM-DD`). A marca é gravada **antes** do envio, dentro da trava e relendo a célula; cota ou falha desfazem a marca.
  - Texto: `montarEmailAgendaProfissional`; a grade usa o parâmetro opcional `tabela` de `_layoutEmail_` (cabeçalho + linhas, toda célula escapada). Assunto e título sem nome de paciente.
  - Envio só por `_reservarEmail_('sessoes')` e `_enviarEmail_`; nenhum `MailApp` direto, nome do remetente e "responder para" intocados.
- **Trava do remetente** (`_stpDisponivel_`, função única): enquanto o profissional não tiver a própria conta conectada, os dois e-mails só existem para a conta do dono do script (hoje a função chama `_calDoDono_`). A Grade recebe `emails_prof_disponivel` e mostra os campos travados com o aviso; salvar "Ligado" numa conta travada grava `Nao`; o gatilho nem abre a Controle de conta travada. Quando a conta conectada chegar, troca-se só essa função.
- Prova: `scripts/testes/backend_20_2.js` (relógio fixo, dois fusos) e o roteiro `..\PACOTE_20_2_fluxo.js` (390 e 1280, com os dois e-mails montados pelo gatilho).

## Pacote 14.8.1 — Agenda: a volta da permissão do Google passa por uma página do site (23/11/2026)

Conserto achado na prova do 14.8 com o Google de verdade. Substitui, na seção do 14.8, tudo o que diz "volta pelo `doGet`".

- **O defeito:** quem permite com uma conta que não é a primeira do navegador é devolvido pelo Google com `authuser=1`; o Apps
  Script manda esse endereço para `script.google.com/accounts?authuser=1&continueUrl=…` e a página não abre ("Não foi possível
  abrir o arquivo"). A permissão era dada, o `doGet` nunca rodava.
- **A volta agora:** `_gcalVolta_()` = `conectar.html`, ao lado do `index-dev.html` (derivada de `SITE_URL`). É o `redirect_uri`
  da ida (`_gcalUrl_`) e da troca do código (`_gcalRetorno_`), e está cadastrado no cliente OAuth do Google Cloud
  ("COGNIATIVO - Conectar agenda", projeto `cogniativo-clinica-vmc` desde 15/12/2026, que tem também o `/exec` da implantação). **Renomear ou mover a página quebra a conexão.**
- **`conectar.html`:** página estática, CSP própria (`connect-src` só o Apps Script), `referrer` desligado. Lê `state`, `code` e
  `error` do endereço, limpa o endereço (`history.replaceState`), faz um POST `{ acao: 'concluirConexaoAgenda', state, code,
  error }` e mostra só o resultado em `#cxMsg` (`data-resultado`: `esperando` → `conectada` | `negada` | `erro`). Sem `state`,
  nem chama o servidor. O POST não leva conta do navegador, por isso não sofre do `authuser`.
- **`concluirConexaoAgenda(dados)`:** ação **pública** (sexta de `ACOES_PUBLICAS`) — a aba da volta não tem a sessão do
  profissional; quem protege é o `state` assinado (`_gcalEstado_`: profissional, validade de 20 min, HMAC com o segredo da
  sessão). Fica **fora de `ACOES_COM_TRAVA`**, como o `autenticar`: a conversa com o Google roda sem a trava e só a gravação a
  pega, dentro de `_gcalRetorno_`. Devolve só `{ ok, resultado }`.
- **Saíram:** o ramo `state` do `doGet` (voltou a só responder "Use POST") e `_gcalPagina_`.
- **Portão:** o passo da CSP do `portoes.yml` confere também `conectar.html`.
- **Provas:** `scripts/testes/backend_14_8.js` (bloco B pela ação nova; B17/B17b/B17c), `..\PACOTE_14_8_1_fluxo.js` (a página de
  verdade, com `authuser=1` no endereço) e a prova real com a segunda conta do Google no navegador do usuário.

## Pacote 14.10 — E-mails aos pacientes pela conta do Google que o profissional conectou (23/11/2026)

Terceiro pacote do plano da conta conectada (o 14.9, Outlook, foi adiado pelo usuário para o sistema oficial). Decisões dele: quem não
permitiu o e-mail não envia e-mail aos pacientes (só WhatsApp); o nome de quem envia é o do cadastro do profissional; senha esquecida por
paciente de quem não permitiu não gera link (o profissional reenvia o acesso pelo WhatsApp).

- **Permissão:** a mesma conexão do 14.8 pede também `https://www.googleapis.com/auth/gmail.send` (`GCAL_ESCOPO_EMAIL`): só envia, não lê
  nem apaga. A tela do Google mostra caixas; `_gcalRetorno_` lê o `scope` devolvido e grava o que foi permitido — agenda
  (`google_calendar = Sim`), e-mails, os dois; nenhum = `negada` e a permissão recebida é devolvida ao Google (`/revoke`).
- **Quem envia:** `_emailRemetente_(profId)` → `{ modo: 'dono' | 'gmail', nome, conta }` ou `null`. `dono` = o cadastro do profissional é a
  conta que roda o script (`_calDoDono_`): segue pelo `MailApp`, agora com `name` = nome do cadastro. `gmail` = há permissão guardada com
  o escopo de envio. `_emailPermitido_(profId)` é o sim/não usado por todos os chamadores; fica na memória da chamada (`_MEMO_.emailDe`).
- **Envio:** `_enviarEmail_(para, email, profId)`. Sem `profId` é e-mail do sistema (convite e senha do próprio profissional, exemplos):
  `MailApp`, nome "COGNIATIVO". Com `profId` e sem permissão devolve `false` — nada sai por outro caminho. No modo `gmail`,
  `_gmailEnviar_` monta a mensagem (`_mimeMontar_`: `multipart/mixed` → `related` → `alternative`; texto, HTML, logo `cid:logo` e o `.ics`,
  tudo em base64, cabeçalhos só ASCII, quebra de linha removida de nome, destinatário e assunto) e chama
  `gmail/v1/users/me/messages/send` com o token de `_gcalToken_`. O e-mail fica nos Enviados do profissional e a resposta volta para ele.
- **Chamadores que passam o profissional:** convite do paciente, redefinição de senha do paciente, lembretes (botão e gatilho), avisos de
  sessão ao paciente, aviso de movimento ao profissional, cobrança e os dois e-mails do 20.2 (`_stpDisponivel_` = `_emailPermitido_`).
  Motivo novo `sem_conexao` (botões) e contador `sem_conexao` nos gatilhos, que não gravam marca para quem não conectou.
- **Tela:** `agenda_externa` ganhou `ligada`, `email`, `email_conta`; a lista do login e `profListarPacientes` levam `email_pacientes`.
  `profEmailOk_()` usa a leitura da Agenda quando existe, senão o sinal do login. Quadro "Sua conta do Google" (`ageRenderConta_`): duas
  linhas e "Permitir e-mails" (`ageContaConectar_('email')`, o mesmo `profAgendaConectar`). Frase única em `VMC_MSG_EMAIL_CONECTE`.
- **Google Cloud:** Gmail API ativada no projeto da chave do botão. A lista de escopos da tela de consentimento não é usada.
- **Provas:** `scripts/testes/backend_14_10.js`; `scripts/testes/_gmail_de_mentira.js` (lê a mensagem entregue ao Gmail e a devolve no
  formato do `MailApp`; não é suíte). No arnês `backend_18_10a.js` a profissional de prova é a dona do script.

## Pacote 14.11 — Agenda: a confirmação no evento do Google e o evento recolocado (25/11/2026)

Só servidor; nenhuma ação nova. O COGNIATIVO continua sendo a fonte e o Google só recebe.

- **Confirmação no evento.** `confirmarSessaoPorLink` e `pacienteConfirmarSessao` gravam `gcal_sinc = 'pendente'` junto de `confirmada_em`; nenhuma das duas fala com o Google (o toque do paciente não espera). `_calEvento_` monta a descrição: "Criado pelo COGNIATIVO." + " Reposição." (se for) + " Presença confirmada pelo paciente." (se `confirmada_em`). A frase chega ao evento na rodada seguinte do gatilho ou na próxima ação do profissional que espelha. Remarcar zera a confirmação (14.5.4) e a frase sai.
- **Evento apagado direto no Google volta.** `_calRecolocar_(controle, profId, agora)`, chamada em `enviarAvisosSessao_` logo antes de `_calSincronizar_`: lê a lista dos eventos da agenda do espelho de hoje em diante (`_calEventosVivos_`: uma chamada, paginada até `CAL_LISTA_PAGINAS`; `{}` se a agenda inteira sumiu, `null` se não deu para saber) e põe de volta na fila a sessão futura e agendada cujo evento não está lá. Sem resposta do Google, ninguém mexe em nada. A função só lê o Google e só grava a marca da fila: nunca cancela sessão, nunca envia e-mail.
- **Como o evento volta.** `_calSincronizar_` manda o `patch` com `status: 'confirmed'` (o próprio evento sai da lixeira do Google, com a sala do Meet que tinha); se o evento não volta (404, 410 ou continua `cancelled`), nasce outro — e, em sessão on-line, o evento novo não pede sala nova: o link que o paciente já recebeu vai escrito no local do evento e `meet_link` não muda.
- **Fora do pacote:** evento mudado de horário direto no Google não é desfeito.
- Suíte: `scripts/testes/backend_14_11.js` (Google de mentira com lixeira). As suítes 14.5, 14.8 e 14.10 ganharam a resposta da lista de eventos no Google de mentira.

## Pacote 14.12 — Lentidão: cada coisa é lida uma vez por ação (25/11/2026)

Só servidor; nenhuma ação nova, nenhuma regra mudou. A medição de 25/11/2026 (`..\VMC-offline\medicao_etapa_1\`) mostrou que criar uma sessão gastava cerca de 7 dos 10 segundos do servidor relendo as mesmas abas (Sessoes, Config_Agenda e Pacientes três vezes; as outras, duas), o cadastro do profissional (sete vezes) e os cabeçalhos (sete vezes). E-mail e Google Calendar pesavam cerca de 1 segundo.

A memória da chamada (`_MEMO_`, 18.10) ganhou a gaveta `_MEMO_.age`, que só existe com a memória ativa (dentro do `doPost` e do gatilho dos lembretes):

- `_ageAba_` devolve a mesma instância da aba durante a chamada; é ela a chave das outras gavetas (`Map` por objeto).
- `_garantirColunas_` lê o cabeçalho de cada aba uma vez.
- `_ageLer_(aba)` é o `_lembretesLer_` com memória, para Sessoes, Series, Bloqueios e Pedidos_Agenda (`_ageCtx_` e `_calSincronizar_`). Quem chama recebe cópias. `_ageGravar_` mantém a memória igual à planilha (linha nova e campo alterado); **quem apaga linha ou grava direto na célula chama `_ageEsquecer_(aba)`**.
- `_ageConfig_` lê a `Config_Agenda` uma vez (`_ageConfigLer_` é a leitura); `_ageConfigGravar_` e a Grade esquecem a guardada.
- `_agePacientes_` lê a aba Pacientes uma vez; `_memoEsquecerPacientes_()` é chamada em `_anexarPorCabecalho_`, `_atualizarLinhaPorChave_` e `_atualizarIndicadores_`.
- `buscarProfissional` guarda o cadastro em `_MEMO_.profs` nas ações de `ACOES_DA_AGENDA` (nenhuma delas muda a aba Profissionais).

Regra para quem mexer na Agenda: **gravação nova em aba da Agenda passa por `_ageGravar_`**; se não passar, chama `_ageEsquecer_`. A suíte `scripts/testes/backend_14_12.js` confere, depois de cada gravação, que a agenda devolvida (montada com a memória) é igual à planilha lida de novo.

## Pacote 14.13 — E-mail de sessão só com o clique e Agenda que se atualiza em silêncio (25/11/2026)

Segunda parte da etapa 1 do plano de correções (decisões do usuário de 24 e 25/11/2026).

- **Servidor.** `profSalvarSessao` (criar, mudar, recorrentes), `profCancelarSessao` e `profDecidirPedido` (aprovar e recusar) deixaram de enviar e-mail: devolvem `aviso: 'clique'` (e `pedido`, na decisão). Quem envia é `profAvisarSessao`, sempre por clique: sessão avulsa, remarcação, cancelamento, `tipo: 'serie'` (um e-mail para as sessões recorrentes, desta em diante) e `dados.pedido` (pedido aprovado ou recusado). Nenhuma ação nova. Os lembretes do gatilho continuam automáticos. A chave `AGE_EMAIL_AUTOMATICO` é sempre `false` em produção; existe só para as suítes 14.3, 14.4, 14.5, 14.7 e 14.10, que conferem o conteúdo dos e-mails pelo caminho de antes — sai quando a etapa 4 (avisos ao paciente) reescrever os e-mails.
- **Tela.** O cartão "Avisar o paciente" mostra "E-mail ainda não enviado." e, depois do clique, "E-mail enviado às HH:mm." com o botão "Reenviar e-mail". A decisão de um pedido (no Início e na Agenda) ganha o mesmo estado e o mesmo botão (`agePedidoAvisoHtml_`, `agePedidoEmail_`). A janela de cancelar perdeu a caixa "Avisar o paciente por e-mail".
- **Atualização automática.** `ageCarregar_(forcar, quieto)` e `sesCarregar_(quieto)` usam `iniLerQuieto` quando a releitura é automática: não cobrem a tela; se uma janela abriu enquanto a leitura andava, o resultado é descartado.
- **Ficou para a etapa 4:** as caixas "confirmação" e "mudança ou cancelamento" de "Quais avisos enviamos?" deixaram de ter efeito (os dois e-mails agora dependem do clique); a etapa 4 decide o que fazer com as caixas e com a chave geral.
- Suíte `scripts/testes/backend_14_13.js`; roteiro de tela `..\PACOTE_14_13_fluxo.js`.

## Pacote 14.14 — Visual da Agenda (etapa 2 do plano de correções, parte 1 — 25/11/2026)

Só `index-dev.html`. Paleta escolhida pelo usuário em 25/11/2026 (a "alternativa 2"); substitui a decisão de 22/11 (presencial lilás, on-line verde).

- **Tokens** (bloco de apelidos do `:root` claro e bloco `data-tema="escuro"`): `--cal-ev-online`, `--cal-ev-presencial`, `--cal-ocup-a`, `--cal-ocup-b`, `--cal-ocup-linha`. Saíram `--cal-ev-verde` e `--cal-ev-lilas`.
- **Cartão:** `.cal-ev-presencial` laranja, `.cal-ev-online` azul, sem barra lateral; a barra de 4 px só entra com o status (`.cal-ev-realizada` verde, `.cal-ev-falta` vermelha). `.cal-ocup` em cinza listrado. `.cal-ev-marca` só com contorno.
- **Legenda** em três grupos (`.cal-leg-grupo`): Tipo de sessão, Marcas, Status. "Série" passou a "Sessões recorrentes" (legenda, título do cartão e marcas do painel). Os nomes "Consulta realizada" e "Não compareceu" ficam até a etapa 3.
- **Linha da hora atual:** `calAgoraDesenhar_()` desenha `.cal-agora` na coluna de hoje (chamada no fim de `calRender` e por um relógio de 1 minuto).
- **Grade que se estende:** `calFaixaHoras_(dias)` recalcula `CAL_HORA_INI` e `CAL_HORA_FIM` a cada `calRender` — 6h às 22h, ou até a sessão que estiver fora disso nos dias mostrados (fecha o débito 8.95-3).
- **Ícones nos botões de aviso:** `#i-mail` em "Enviar e-mail agora" e `#i-whats` em "Avisar pelo WhatsApp" (símbolos criados pela Frente B no 19.4); o texto do botão troca por `ageBtnRotulo_`, que preserva o ícone.
- Roteiro de tela `..\PACOTE_14_14_fluxo.js` (390 e 1280, temas claro e escuro).

## Pacote 14.15 — Janela da sessão (etapa 2 do plano de correções, parte 2 — 25/11/2026)

Tela e servidor; nenhuma ação nova. O nome da época era "janela da consulta" (a palavra virou "sessão" no 14.21).

- **Paciente pela busca, só pelo nome.** Nenhum nome aparece antes de digitar; na busca e na janela aparece só o nome — nem sigla nem e-mail (decisão do usuário).
- **Nada grava antes do Salvar.** O status deixou de gravar ao ser trocado: vai em `dados.situacao` de `profSalvarSessao`, numa chamada só; a regra é uma (`_ageStatusCampos_`), usada também pelo bloco do Início. Campo novo do painel entra em `ageFoto_` (a comparação do "Sair sem salvar?"). No quadro "Sua conta do Google", a opção dos compromissos pessoais tem Salvar próprio.
- **Faixa** (`ageFaixa_`): diz o quê e para quem e some sozinha; a de erro e a que traz botão ficam.
- **Sessões recorrentes.** `profEditarSerie` não refaz a sessão que continua na regra (ela guarda a confirmação do paciente e o pedido pendente), fecha como `sem_efeito` o pedido da sessão que sai e aceita `desfazer: true`. Depois de mudar as recorrentes o painel continua aberto (`agePainelDe_`). "Alterar" fica abaixo de Data e Hora; "Não se repete" numa sessão recorrente abre "Deixar de repetir", com a lista antes de confirmar.

## Pacote 14.16 — "Nova sessão" e "Bloquear datas" no topo da Agenda (etapa 2, parte 3 — 25/11/2026)

Tela e servidor; nenhuma ação nova. Os dois botões foram reunidos no botão "Novo" no 14.32.

- A leitura da Agenda devolve `bloqueios_futuros` (todos os bloqueios de hoje em diante, sem depender da semana mostrada); a grade continua com `bloqueios`, só do período.
- A tela dos bloqueios lista, edita e apaga; o formulário aberto pela lista leva `p.soBloqueio` (sem abas, volta para a lista). "Novo bloqueio" vem com "Dia inteiro" marcado.
- As mensagens dizem qual bloqueio (`ageBloqQuando_`).

## Pacote 14.17 — "Iniciar sessão on-line" e "Sessões de hoje" (etapa 2, parte 4 — 25/11/2026)

Tela e servidor. Com ele a etapa 2 ficou concluída (14.14 a 14.17).

- **Um nome só.** "Iniciar sessão on-line" é o nome do botão para o profissional e para o paciente, na tela e no e-mail.
- `ageSalaBotoes_` desenha "Iniciar sessão on-line" e "Copiar link para o paciente" (Início e janela da sessão). No cartão da Agenda, a câmera (`.cal-ev-cam`) abre a sala e o resto do cartão abre a janela.
- **Bloco "Sessões de hoje" no Início:** lê `sessoes_hoje`, que vem na leitura que o Início já fazia (`_finInicio_` → `_hojeVisao_`) — nenhuma chamada nova. Sessão cancelada não aparece.
- Os botões da sala só existem em sessão on-line ainda agendada.

## Pacote 14.18 — Os nomes do status (etapa 3, parte 1 — 25/11/2026, só frontend)

- "Status da sessão", "Agendada", "Realizada" e "Falta" em todo lugar (janela, cartão e legenda da Agenda, blocos do Início, tela do paciente). Só texto de tela: os valores gravados continuam vazio, `realizada` e `falta`, e nenhuma sessão gravada precisou de conversão.
- Decisão do usuário colhida nesta rodada: o pedido de reagendar do paciente cancela a sessão na hora (construído no 14.22).

## Pacote 14.19 — Cancelar pelo campo "Status da sessão" (etapa 3, parte 2 — 25/11/2026)

Tela e servidor. O botão de cancelar e a tela separada do cancelamento saíram.

- **"Cancelada" é opção do campo.** As três linhas (quem cancelou, antecedência, cobrança) e a mensagem ao paciente vêm do servidor sem gravar: `profCancelarSessao` com `simular: true`, pedido por `iniLerQuieto`.
- **Prazo** conta de quando o paciente avisou (`avisou_em`, nunca no futuro). `cobrar` é o clique do profissional sobre a regra: só a sessão aberta, só cancelamento do paciente; na falta, por `_ageStatusCampos_`. Cancelada pelo profissional nunca é cobrada.
- **A sessão cancelada continua na leitura do profissional**, cobrada ou não, sem ocupar o horário (`_ageCanceladaVisivel_`); quem decide ocupação continua sendo `_ageAtiva_`. Neste pacote ela ficava desenhada na grade — mudado no 14.24 (lista própria abaixo da grade).
- O motivo (`cancel_motivo`) nunca vai para a tela do paciente. O texto do e-mail de cancelamento mora em `_ageTextoCancelamento_`; o e-mail continua saindo só com o clique (14.13).

## Pacote 14.19.1 — Cores e sinais da Agenda (25/11/2026, só frontend)

- Presencial em verde-água (`--cal-ev-presencial`; o laranja do 14.14 saiu) e on-line em azul (`--cal-ev-online`). A barra lateral é só do status: verde na realizada, vermelha na falta.
- Canceladas com contorno tracejado e nome riscado: a cobrada em amarelado com a carteira (`#i-wallet`), a não cobrada em cinza com a carteira riscada (`#i-wallet-off`). As entradas das canceladas na legenda saíram no 14.24 (a grade deixou de desenhá-las); a cor de fundo do cartão passou a ser a do local no 14.38.
- Regra que ficou: todo estado novo na grade entra com marca própria e com entrada na legenda.

## Pacote 14.20 — Política de cobrança, regras de agendamento e cancelamento pré-preenchido (etapa 3, parte 3 — 25/11/2026)

Tela e servidor. Tudo é configuração de cada profissional, na `Config_Agenda`, com padrão igual ao comportamento anterior.

- **Política de cobrança** (cartão na Grade de Atendimento): `prazo_cancelar_horas` (o prazo de cancelar é separado da antecedência para agendar), `cobrar_falta`, `cobrar_cancel_fora`, `cobrar_cancel_dentro`.
- **Agendamento do paciente:** `agendar_primeiro` e `agendar_ultimo` (antecedência mínima e período aberto; padrão de uma semana), lidos por `_ageAgendarLimites_`. Só o paciente é limitado.
- **Quem decide cobrança é sempre `_ageCobrada_(evento, noPrazo, ehReposicao, cfg)`** — chamador novo passa a configuração.
- **Cancelamento na janela:** "Quem cancelou", "Antecedência" e "Cobrança" vêm preenchidos e os três se trocam (`no_prazo` e `cobrar` em `profCancelarSessao`; coluna `cancel_no_prazo`).
- Decisão do usuário registrada aqui: a palavra é "sessão", nunca "consulta", em tela e e-mail (aplicada no 14.21).

## Pacote 14.21 — A palavra é "sessão" (26/11/2026)

- "Consulta" saiu de todo texto visível, na tela e nos textos do servidor ("Nova sessão", "Criar sessão", "Só esta sessão" etc.). As chaves internas ficam: `aba: 'consulta'`, `.p8-consulta` e `modoConsulta`.
- As frases da antecedência do cancelamento ficaram como estavam, por palavra do usuário (lista com as horas; sessão cancelada com "dentro do prazo" / "fora do prazo").

## Pacote 14.22 — Status "Reagendada" (26/11/2026)

Tela e servidor; coluna nova `reagendada_para` em `Sessoes`.

- **A sessão reagendada continua `estado = cancelada`** e ganha `reagendada_para` (o id da nova, `rg-<id>`). Quem cria a nova é sempre `_ageReagendar_`: reposição sem cobrança se a original foi cobrada; sessão comum se não.
- `profCancelarSessao` aceita `opcoes.reagendar {data, hora}`, com prévia no `simular`. Na tela, "Reagendada" é opção do campo "Status da sessão", com nova data e nova hora.
- **O pedido de reagendar do paciente cancela a sessão na hora.** `profDecidirPedido` aprova (nasce a nova, a confirmar) ou recusa (a original continua cancelada). Fora do prazo o paciente também cancela e pede, com a cobrança pela política (`_ageCancelarPeloPaciente_`); sessão que já passou é recusada.
- Texto ao paciente sobre prazo e cobrança se monta pela `Config_Agenda` do profissional, nunca com número fixo, e começa pela empatia. No 14.28 o pedido de reagendar deixou de mostrar ao paciente qualquer coisa sobre cobrança.

## Pacote 14.23 — Botão "Cancelar sessão" no topo da janela (26/11/2026, só frontend)

- Na janela da sessão agendada, um botão que só escolhe "Cancelada" no campo do status e leva até as perguntas do cancelamento. Nenhum caminho novo de gravação: quem grava continua sendo o Salvar, por `profCancelarSessao`.
- O botão foi substituído no 14.24 pela barra de ícones Reagendar · Cancelar · Apagar (`ageStatusAbrir_`).

## Pacote 14.24 — Canceladas fora da grade, "Apagar sessão" e barra de ícones (26/11/2026)

Tela e servidor; ação nova `profApagarSessao`. Substitui a decisão do 14.19 sobre a grade.

- **Grade:** não desenha mais sessão cancelada nem reagendada. A lista "Canceladas e reagendadas" (`calCancRender_`), abaixo da grade, mostra as do período que está na tela.
- **"Apagar sessão" não destrói a linha:** grava `cancelada_por = 'engano'` e toda leitura a esconde por `_ageSemRegistro_` — **leitura nova de sessões passa por esse filtro**. O pagamento lançado se confere só na hora de apagar.
- **Barra de ícones** no topo da janela da sessão agendada: Reagendar · Cancelar · Apagar (`ageBarraBtn_`, `ageStatusAbrir_`).
- Regra de suíte que nasceu aqui: toda suíte termina com `process.exit(falhas ? 1 : 0)`.

## Pacote 14.25 — A janela da sessão em seções que recolhem (26/11/2026, só frontend)

- Cinco blocos com título (Paciente, Data e hora, Status da sessão, Detalhes, Avisos ao paciente): `ageSecao_` desenha, `ageSecAlternar_` recolhe e abre, `ageSecResumos_` escreve o resumo do bloco recolhido.
- **Recolher só esconde:** campo novo da janela entra dentro de uma seção e continua lido por `ageLer_`. A memória do que ficou recolhido é da página (`AGE_SEC_FECHADAS`), nunca do aparelho. Comando que leva a um campo abre a seção dele antes.
- O lápis ao lado do nome chama o `pacEdAbrir` do 19.6 ("Editar paciente"); o nome novo volta à janela por `ageNomeMudou_`.

## Pacote 14.26 — Lembrete do profissional na Agenda (26/11/2026)

Tela e servidor; ações novas `profSalvarLembreteAgenda` e `profApagarLembreteAgenda`.

- **Aba `Lembretes_Agenda` na Controle** — não é a aba `Lembretes` da Fase 19. Texto literal; nasce no primeiro lembrete. Leitura e forma por `_lemAgLer_`, `_lemAgSaida_` e `_lemAgEntre_`.
- **O lembrete não ocupa horário** (nenhuma regra de ocupação o lê), **nunca vai ao paciente e não gera e-mail.**
- A leitura da Agenda devolve `lembretes` e a do Início `lembretes_hoje`.
- Na tela: terceira aba "Lembrete" ao tocar num horário vazio (`ageRenderLembrete_`), faixa `.cal-lem` na grade (com entrada na legenda) e linhas `.hoje-lem` no bloco "Sessões de hoje".
- O espelho na Google Agenda veio no 14.31.

## Pacote 14.26.1 — "Confirmar presença" só perto da sessão (26/11/2026)

Tela e servidor. Decisão do usuário.

- A confirmação abre `confirmar_abre_horas` antes da sessão (`Config_Agenda`, padrão em `CONFIRMAR_ABRE_PADRAO`; campo "Confirmação de presença abre" na Grade).
- **Quem decide é sempre `_ageConfirmaAberta_` — porta nova de confirmação passa por ela.** Passam hoje: `_ageMinhas_` (tela do paciente), `pacienteConfirmarSessao`, `confirmarSessaoPorLink` (antes da hora responde `codigo: 'cedo'`, com o dia e quando a confirmação abre) e o link no e-mail, em `_ageAvisarPaciente_`.
- Sessão já confirmada continua confirmada. As suítes antigas da Agenda rodam com `CONFIRMAR_ABRE_PADRAO` gigante; a janela é provada em `scripts/testes/backend_14_26_1.js`.

## Pacote 14.27 — Balão, histórico de eventos e menu "Mais" (26/11/2026)

Tela e servidor; ação nova `profLerHistoricoSessao`.

- **Aba `Eventos_Sessoes` na Controle** (nasce no primeiro evento; precisa da coluna `id` para `_ageLer_`).
- **O registro mora em `_ageGravar_`:** gravação de sessão que passa por ele já entra no histórico (`_ageLogMudanca_`), e nada vai à planilha antes de `_ageLogGravar_`, chamado no fim do `doPost` e do gatilho. **Entrada nova que grave sessão fora desses dois chama `_ageLogGravar_` no fim.**
- Quem age vem do crachá (`_AGE_ATOR_`). E-mail ao paciente é anotado em `_ageAvisoLog_` e, se saiu, vira `aviso_ultimo` na sessão.
- O histórico nunca devolve nome, e-mail ou telefone.
- Na tela: balão ao parar o mouse no cartão (`calBalaoMostrar_`, só com mouse), botão "Mais" na janela (`ageMaisHtml_`: histórico, próxima sessão, duplicar, mover), vista `historico`, `ageProximaAbrir_`, `ageRLivresRender_` e, na tela do paciente, `sesTresHtml_`.

## Pacote 14.28 — Crédito, pedido que vence e dia e hora preferidos (27/11/2026)

Tela e servidor.

- **Pedido que vence é calculado na leitura e nunca gravado:** `_agePedidosVencer_`, em `_ageCtx_` — quem ler `Pedidos_Agenda` por fora passa a lista por ele. Vence no horário pedido ou `PEDIDO_SEM_DATA_DIAS` depois de feito (pedido só com texto). `profDecidirPedido` recusa com `codigo: 'vencido'`. O vencimento libera o horário e aparece só no sino (evento `venceu`), sem e-mail.
- **Crédito sai de `_finCtx_`:** alocação em sessão cancelada sem cobrança não conta como usada (`c.devolvidas`) e volta a ser crédito do paciente — nada é apagado.
- `pacientePedirAgenda` aceita `preferido: true` (dia e hora fora dos horários livres; o texto é opcional).
- No pedido de reagendar o paciente não lê nada sobre cobrança (palavra do usuário); o cálculo da cobrança não mudou.

## Pacote 14.29 — Sugestões ao reagendar e "Frequência das sessões" (27/11/2026)

Tela e servidor. Último pacote planejado da etapa 3.

- A janela do reagendamento só sugere ao paciente: nunca bloqueia, nunca avisa o profissional.
- **Quem define a janela é a coluna `frequencia` do cadastro do paciente** (`AGE_FREQUENCIAS`), escolhida pelo profissional em "Editar paciente"; sem escolha, vale a das sessões recorrentes (`_ageJanelaReagendar_`).
- `lerHorariosLivres` recebe `sessao` (a que está sendo trocada) e devolve `sugeridos` e `janela_dias`, sempre dentro do período aberto ao paciente na Grade. Na tela do paciente, o bloco "Sugestões para você" vem antes de "Outros horários".
- A leitura do profissional (`profLerHorariosLivres`) não tem sugestões.

## Pacote 14.30 — Tela dos e-mails de sessão (etapa 4, primeiro pacote — 27/11/2026)

Tela e servidor; ações novas `profLerMensagens` e `profSalvarMensagem`. A tela nasceu com o nome "Mensagens" e passou a "Configurações de e-mail" no 14.32.

- **Aba `Mensagens` na Controle:** só o que o profissional mudou (texto literal; nasce no primeiro Salvar). O padrão mora em `MSG_PADRAO`; `restaurar: true` apaga a linha.
- **Texto, título e assunto de e-mail de sessão saem de `_msgLer_`.** E-mail novo de sessão entra em `MSG_PADRAO` e `MSG_ORDEM`, nunca com texto fixo em `montarEmailSessao`.
- **Marcadores:** `{paciente}`, `{profissional}`, `{dia}`, `{quando}`, `{antes}`, `{depois}`, `{quantas}`, `{pedido}`, `{onde}`, `{prazo}`. Marcador que não existe some; o texto é escapado.
- **Hora do e-mail automático:** quem decide é `_msgEnvia_` — nenhum sai entre 22h e 6h59 (vai para as 20h).
- Segundo lembrete em 36 horas por padrão (era 24); as suítes antigas fixam 24 com `av('MSG_PADRAO.lembrete.horas = 24')`. As caixas de aviso da sessão seguem a tela (`ageAvisoMsg_`).

## Pacote 14.30.1 — Início do profissional no celular (27/11/2026, só frontend)

- Os botões dos blocos do Início ficam dentro do cartão (grade em `.stp-acoes`); item e botões do lembrete no mesmo cartão (`.prof-lem-linha`); ícone novo `#i-copy`.
- Regra de roteiro: em 390 px, medir se cada botão está dentro do cartão e da tela e usar cada botão, não só abrir a tela.

## Pacote 14.30.2 — Varredura das telas do celular (27/11/2026, só frontend)

- `..\PACOTE_14_30_2_varredura.js` (montado por `..\PACOTE_14_30_2_monta_varredura.py`; `VMC_PASTA=<pasta do pacote>`) abre as telas do profissional e do paciente em 390 e 1280 e mede: página rolando para o lado, botão fora da tela, filho passando da borda do cartão, texto cortado, clicáveis sobrepostos, botão com menos de 44 px, texto de botão em mais de uma linha. Eram 47 telas neste pacote; os defeitos achados foram consertados.
- Regra que ficou: pacote que mexe em tela roda a varredura e olha as capturas em folhas de contato antes de mostrar; tela nova entra na lista da varredura.

## Pacote 14.31 — Lembrete na Google Agenda e apagar reposição (27/11/2026)

Tela e servidor.

- **Espelho do lembrete:** `_calSincLembretes_`, com as colunas `gcal_evento` e `gcal_sinc` em `Lembretes_Agenda` (`''` nunca foi, `pendente`, `ok`). Roda na resposta das gravações da Agenda (`_ageResposta_`) e no gatilho; mão única; nunca bloqueia; o que falha fica na fila.
- **O evento do lembrete** (`_calLembreteEvento_`) nunca leva convidado nem sala; o lembrete continua sem ocupar horário e sem ir ao paciente. `profApagarLembreteAgenda` tira o evento do Google antes de apagar a linha (`_calLembreteApagar_`).
- Evento de lembrete apagado direto no Google só volta quando o lembrete é salvo de novo (o `_calRecolocar_` é só das sessões).
- **Reposição:** a que ainda está agendada pode ser apagada (`_agePodeApagar_`), e a original volta a poder ser reposta.
- A varredura das telas do paciente é `..\PACOTE_14_31_varredura_paciente.js`.

## Pacote 14.32 — Barra da Agenda e Configurações (30/11/2026, só frontend)

- **Configurações gerais** entram pelo menu do Início (`cfgAbrirTela('inicio')`; tela `sec-prof-config`); dentro da Agenda a engrenagem abre só as da Agenda (`cfgAbrirTela('agenda', 'agenda')`: Grade e conta). **Entrada nova de configuração vira um `.cfg-item` em `#cfgLista`** (com `data-cfg-agenda` se for da Agenda), nunca um botão novo na barra. O Voltar da Grade e dos e-mails é `cfgVoltarDe_`.
- A tela `sec-prof-mensagens` chama-se "Configurações de e-mail"; o nome "Mensagens" fica guardado para o chat com o paciente.
- **Barra da Agenda:** "Novo" (`calNovoEscolher_`: sessão, bloqueio, lembrete), sino, "Conectar agenda" e engrenagem. Menu e notificações são janelinhas presas ao botão (`calPopAbrir_`/`calPopFechar_`; fecham com Esc, clique fora e rolagem).
- Reposição é a letra "R" no cartão (`.cal-ev-repo`); o status pendente do Início é um campo único (`stpEscolher_`); "Abrir na Agenda" não abre janela (`hojeAbrirAgenda_`).

## Pacote 14.33 — E-mails, parte 2 (30/11/2026)

Tela e servidor.

- **Todo e-mail de sessão liga e desliga em "Configurações de e-mail".** Desligado, não é enviado nem com o clique: `_ageAvisarPaciente_` devolve `desligado_msg` antes da cota e do histórico, e o botão de enviar não aparece na tela (`ageMsgLigada_`).
- **"Lembrete do dia"** (`lembrete_dia`): automático, 3 horas antes por padrão, com a marca na coluna `lembrete_dia_em` de `Sessoes`.
- **A coluna `avisos` da sessão se lê sempre por `_ageAvisosDaSessao_`:** sessão antiga herda o lembrete do dia da caixa do segundo lembrete; a marca `sem_dia` guarda o desmarcado.
- **Botão "Confirmar presença" por e-mail:** segue a caixa da tela (`confirmar` na aba `Mensagens`); `MSG_PADRAO.<tipo>.confirma` diz quem pode levá-lo.
- O prazo de reagendar e cancelar vai por extenso no e-mail, sem a palavra cobrança.

## Pacote 14.34 — Reagendar e cancelar pelo e-mail (30/11/2026)

Tela e servidor; duas ações públicas novas, `cancelarSessaoPorLink` e `reagendarSessaoPorLink` (até aqui `confirmarSessaoPorLink` era a única ação pública da Agenda).

- **Token com a ação assinada** (`_ageTokenLink_`: `conf`, `canc`, `reag`), válido só para aquela sessão.
- **Quem acha o alvo é sempre `_ageLinkAlvo_`:** profissional e paciente ativos, sessão agendada que não começou, limite de tentativas. A resposta leva só o que a tela usa (`_ageLinkSessao_`: dia, hora, modalidade e prazo) — nunca nome, e-mail, telefone ou endereço.
- **Regra de cancelar ou de pedir não se copia para o link:** as duas ações chamam o caminho do paciente (`pacienteCancelarSessao`, `pacientePedirAgenda`, `lerHorariosLivres`).
- **Cancelar tem dois toques:** sem `confirmar: true` nada é gravado.
- Os botões "Reagendar" e "Cancelar" do e-mail seguem as caixas `reagendar` e `cancelar` de cada e-mail (`MSG_PADRAO.<tipo>.acoes`).
- **Na tela**, as páginas `?cancelar=` e `?reagendar=` são as telas do paciente em modo de link (`SES_LINK`, funções `lnk*`). Só o código `vencido` fecha a página; falha passageira mantém a tela.

## Pacote 14.35 — Convite de agenda (01/12/2026)

Tela e servidor.

- **O e-mail de sessão vira convite** (iCalendar `REQUEST`/`CANCEL`) só quando o remetente manda convite (`_emailRemetente_(...).convite`: conta conectada com `gmail.send`, ou o dono com a permissão só de envio). Quem não manda continua com o anexo `sessao.ics`, e toda falha do convite volta para esse caminho — o paciente nunca fica sem o e-mail por causa do convite.
- **Identificação:** todo e-mail de uma sessão leva o convite daquela sessão, com o mesmo `UID` (o id da sessão); a sessão reagendada usa `id_convite`, o id da sessão de origem. Nas recorrentes, só a primeira data.
- **Evento:** organizador = a conta que envia; único convidado = o paciente; `RSVP=FALSE`; título neutro. Nada é lido de volta.
- **Permissão só de envio do dono:** mora na propriedade `envio:<profissional>` (funções `_envio*`), nunca em planilha, resposta ou log, e nada do espelho da agenda a lê. É pedida e retirada por `profAgendaConectar` com `dados.envio`; `_gcalRetorno_` pode devolver `envio` e a `conectar.html` tem a frase própria.
- **Na tela:** `ageContaConviteHtml_`/`ageContaConvite_` no quadro da conta e a linha do cartão de aviso; a releitura quieta de `ageCarregar_` vale com o quadro da conta aberto.
- Provado no Google de verdade em 05/12/2026 (parte 1 do Fecho, seção do 14.41). Teste de uma conta para ela mesma não serve: o Google não cria o evento.

## Pacote 14.36 — Os e-mails do profissional (02/12/2026)

Tela e servidor; ações novas `profSalvarEmailProprio`, `profEnviarEmailProprio` e `profCancelarEnvioEmail`; `profLerMensagens` devolve `meus`.

- **Dados:** modelos livres na aba `Emails_Proprios` e um registro por envio na aba `Envios_Email` (texto literal; estados `marcado`, `enviando`, `enviado`, `cancelado`, `falhou`).
- **Nada sai sozinho:** só com o clique e a confirmação na tela, ou no dia e hora que o profissional marcou (`enviarEmailsMarcados_`, no fim de `enviarLembretes_`). O envio marcado não sai entre 22h e 6h59.
- **Trava:** `profEnviarEmailProprio` fica fora de `ACOES_COM_TRAVA` de propósito — marca e fecha o envio dentro da trava e manda os e-mails fora dela. Todo envio leva `id_envio` (pedido repetido não envia de novo); acima de `MEU_AGORA_MAX` pacientes o "Enviar agora" vai para a fila do gatilho. Quem confere um envio dentro da trava chama `_ageEsquecer_(aba)` antes de `_ageLer_`. Todo `enviando` fecha em `try/finally`; o que ficar preso vira `falhou` (`interrompido`).
- **Sigilo:** cada paciente recebe sozinho, sem botão, sem link e sem convite; destinatários só ativos com e-mail; a leitura devolve só sigla e nome; o texto nunca vai para log. Cota `proprios` por profissional (`_reservarEmail_(cota, quantos, dono)`).
- **"Lembrar de agendar"** é o décimo e-mail de `MSG_ORDEM` (`agendar`): sai com o clique no menu "Mais" da sessão e leva o botão "Agendar sessão" (`?ir=sessoes`).
- **Na tela**, o estado mora em `MEU`; estado novo de tela do profissional entra na saída do sistema no mesmo pacote (`meuZerar_`).
- Provado no Gmail de verdade em 05/12/2026 (parte 1 do Fecho); o envio marcado para dia e hora não foi provado de verdade.

## Pacote 14.36.1 — WhatsApp nas mensagens da sessão e aviso "ainda não agendou" (02/12/2026)

Tela e servidor; nenhuma ação nova.

- **WhatsApp:** no menu "Mais" da sessão, o botão ao lado do de e-mail (`ageMsgWhats_`, `ageMsgWhatsTexto_`). O sistema só abre o WhatsApp do profissional com o texto pronto e registra o toque em `Envios_Email` (coluna `canal`); `profEnviarEmailProprio` com `dados.canal = 'whatsapp'` nunca envia nada. Serviço de fora abre por botão com `window.open`, nunca por link com `href="#"`.
- O lembrete de agendar por e-mail também é registrado (`modo: 'agendar'`, `_meuRegistrarUm_`, com `id_envio`).
- **Aviso ao profissional calculado na leitura, nunca gravado:** `_ageNaoAgendou_` (evento `nao_agendou` em `_ageEventos_`, no sino e no Início). Prazo em `avisar_dias` da aba `Mensagens` (opções em `MSG_AVISAR_DIAS`; 0 = não avisar; campo `#msgAvisar` em "Lembrar de agendar"), contado do último lembrete por e-mail ou WhatsApp.
- **Não avisa** quem tem sessão não cancelada em data e hora posteriores ao lembrete nem quem tem pedido pendente ainda não vencido. Regra nova de "o paciente não fez" compara com o momento do lembrete, nunca só com o futuro.
- Leitura nova no Início leva pré-filtro antes de abrir outra aba. `_agendaApagarDoPaciente_` apaga também os envios feitos só para o paciente.
- Não provado com o WhatsApp de verdade. Os rótulos dos dois botões mudaram no 14.42.

## Pacote 14.36.2 — Alvos de toque na anamnese e na área administrativa (03/12/2026, só frontend)

- Alvo de toque de 44 px na anamnese (`index-dev.html`) e no `admin.html`. Achado pela varredura do Fecho.
- **`..\FECHO_varredura.js`** (`VMC_PASTA=<pasta>`) varre as telas que as outras duas varreduras não abrem — anamnese passo a passo e revisão, "Meus registros" com dados, escala até o resultado, área administrativa por dentro — com o `Código.js` real. Pacote que mexe nessas telas roda as três. A varredura abre a tela pela função de entrada (`abrirModulo('anamnese')`, `autoAbrirHistorico`, `escAbrirHistorico`, `escAbrirPainel`), nunca só por `abrirSecao`.
- No mesmo fechamento (partes 2 a 5 do Fecho), sem mudança de código: o lembrete do profissional foi provado na Google Agenda de verdade e a lentidão foi medida por passo (os consertos vieram no 14.41 e no 14.45). Tempo medido fora do `doPost` só vale com `_memoZerar_(true)`.

## Pacote 14.37 — Arrastar a sessão na grade (27/11/2026, só frontend; Frente B)

Etapa 8. Publicado antes do 14.32, sobre o servidor do 14.31.

- **Arrastar a sessão agendada** para outro dia ou horário, com o mouse e por toque (segurar o cartão por cerca de meio segundo: `ARR_TOQUE_MS`). O toque rápido continua abrindo a sessão; deslizar continua rolando a tela.
- **Hora livre:** o cartão anda de 5 em 5 minutos (`ARR_PASSO_MIN`), sem encaixe de 30 em 30. O horário anterior fica livre enquanto arrasta e enquanto a confirmação está aberta.
- **Nada vai ao servidor antes do "Mover"** (`arrConfirmar_`). Quem grava é `profSalvarSessao`, a mesma ação do Salvar da janela, com `simular` para a lista das seguintes nas recorrentes ("Só esta sessão" ou "Esta e as seguintes"). Horário bloqueado ou ocupado: o servidor recusa e o cartão não sai do lugar.
- O cartão que anda é uma cópia flutuante, para a grade poder ser redesenhada (troca de dia) no meio do arrasto. O bloco é o das funções `arr*` (estado em `ARR`); em `ageDesenharDia_` entraram só duas linhas.
- Sessão realizada, com falta ou cancelada não se arrasta; lembrete e bloqueio também não. Depois de mover, a sessão volta a ficar a confirmar e o cartão "Avisar o paciente" aparece (o e-mail continua só com o clique).

## Pacote 14.38 — Locais de atendimento (30/11/2026; Frente B)

Etapa 9, primeiro pacote. Tela e servidor; ação nova `profSalvarLocal` (com crachá, na trava).

- **Aba `Locais` na Controle** (`COLUNAS_LOCAIS`; só nasce no primeiro Salvar) e coluna `local` no fim de `Sessoes`. O on-line é um local como os outros.
- **Sem cadastrar nada, tudo igual:** os locais são deduzidos da configuração (`_locaisDeduzidos_`); a leitura é `_locaisLer_`, e os locais vão dentro da configuração da Agenda.
- `_ageLocalDe_(cfg, x)` decide o local da sessão; `_ageEndereco_(cfg, data, localId)` devolve o endereço dele — e-mail, mapa e página de confirmação usam o endereço do local da sessão.
- **Travas:** nome repetido, cor fora da paleta, tipo de local com sessão não muda, sempre sobra um local ativo de cada tipo. Editar sessão sem mandar o local mantém o gravado.
- **Tela:** "Locais de atendimento" nas Configurações da agenda (`locAbrirTela`, funções `loc*`); o fundo do cartão da Agenda é a cor do local e a legenda troca "Tipo de sessão" por "Locais" (a barra lateral continua só do status); na janela da sessão, o campo "Local" no lugar de "Modalidade". Os campos de endereço saíram da Grade de Atendimento.
- As cores do evento na Google Agenda continuam por modalidade. A coluna `mapa_link` do local veio no 14.43.

## Pacote 14.39 — Horários por local e o paciente vê o local (30/11/2026; Frente B)

Etapa 9, segundo pacote. Tela e servidor; nenhuma ação nova.

- **Colunas novas:** `locais` em `Grade_Horarios` e `local` no fim de `Pedidos_Agenda`.
- `_ageJanelaLocais_(cfg, j, data)` decide os locais de um período numa data; `_ageLivres_` devolve `locais` em cada horário (id, nome, tipo, endereço — nunca valor nem cor).
- `pacienteAgendarSessao` e `pacientePedirAgenda` aceitam `dados.local` (opcional: página antiga continua funcionando). Local inexistente ou desativado na Grade é recusado (`sem_local`); período cujo local não vale na data não oferece horário.
- **Períodos que já existiam** continuam seguindo a regra antiga até alguém mexer neles.
- **Aprovação do pedido:** a sessão nasce no local do pedido; aprovada em outro horário, nasce onde a Grade atende ali.
- **Link público de reagendar (14.34):** continua devolvendo só dia, hora e modalidades, sem a lista de locais; a sessão reagendada por ele mantém o local da original.

## Pacote 14.40 — Filtro da Agenda e bloqueio por local (30/11/2026; Frente B)

Etapa 9, terceiro e último pacote. Tela e servidor; nenhuma ação nova.

- **Filtro por local:** cada local da legenda é um botão que mostra ou esconde as sessões dele na grade (`calFiltroAlternar_`, `calFiltroLimpar_`, `calFiltroAviso_`). O estado é só da página (`CAL_FILTRO`): ao recarregar, volta tudo. No celular os botões ficam no topo da grade. A lista "Canceladas e reagendadas" não é filtrada.
- **Bloqueio por local:** coluna `local` no fim de `Bloqueios` (vazio = todos os locais); o formulário ganhou "Vale para".
- **`_ageOcupado_` ganhou o parâmetro `localId`:** o bloqueio de um local só conta para sessão daquele local; quem agenda passa o local (`_ageLocalId_`). Os outros locais continuam abertos no mesmo horário.
- Nos horários livres o local bloqueado sai do horário; a aprovação de pedido recusa o local bloqueado; trocar só o local de uma sessão para um local bloqueado também é recusado. Nas recorrentes, a data em que o local está bloqueado é pulada.

## Pacote 14.41 — Leitura mais rápida e a parte 1 do Fecho (05/12/2026, só backend)

- **Memória do pedido:** `_MEMO_.segredo`, `_MEMO_.dono` e `_MEMO_.gcalCliente` guardam o que `_segredoSessao_`, `_calDoDono_` e `_gcalCliente_` reliam a cada uso. Segredo ausente e falha ao perguntar quem executa não são guardados.
- **Regra:** valor de propriedade do script ou do cadastro usado em laço ou por várias camadas entra em `_MEMO_`, nunca em variável global solta; nada de `_MEMO_` vai a resposta, planilha ou log.
- **Resultado:** a leitura da Agenda caiu de 3,7 para 2,6 s no servidor (mediana de 36 leituras de cada lado). Ganho de tempo só se afirma com dezenas de amostras alternando antigo e novo; código novo só vai ao HEAD depois do "Publicar" (os gatilhos rodam o HEAD).
- **Parte 1 do Fecho (sem código):** o convite de agenda (14.35) foi provado no Google de verdade e os e-mails do profissional (14.36) no Gmail de verdade, na conta de teste de paciente do usuário. Não provados: o envio marcado para dia e hora e a mensagem dentro do WhatsApp.

## Pacote 14.42 — Textos: "reagendar" e os dois botões de envio (05/12/2026)

Tela e servidor; nenhuma regra, ação ou coluna nova.

- "Reagendar" no lugar de "remarcar" em todo texto (assunto do e-mail de reagendamento, avisos ao profissional, aviso do bloqueio, sino, Grade).
- **Texto padrão que muda e que o profissional pode ter gravado** leva o valor antigo em `MSG_ASSUNTO_ANTIGO`, para `_msgLer_` tratá-lo como o padrão novo.
- No WhatsApp do "Lembrar de agendar", a frase é a do e-mail com "link" no lugar de "botão" (`ageMsgWhatsTexto_`); "← Corrigir" na revisão da anamnese; os botões do painel de mensagem da sessão são "Enviar no e-mail" (`#i-mail`) e "Enviar no WhatsApp" (`#i-whats`).

## Pacote 14.43 — Sessão agendada em cima da hora e link do Google Maps do local (05/12/2026)

- **Fase da sessão.** `_ageFase_(dataIso, hora, dur, agora)` no servidor (pura) e `ageFase_(s)` na tela: `antes`, `durante` (começou e não terminou, pela duração) ou `depois`. É a única regra que diz se a sessão está em andamento.
- **Em andamento.** `profSalvarSessao` devolve `aviso: 'clique'` também para a sessão em andamento; `profAvisarSessao` troca o lembrete pelo e-mail do agendamento; o e-mail não leva link de confirmar, reagendar ou cancelar. `confirmarSessaoPorLink` responde `codigo: 'andamento'` com dia, hora, modalidade, endereço, mapa e sala — **não grava nada**. Os links de cancelar e reagendar e `_ageConfirmaAberta_` continuam fechando no início da sessão.
- **Terminada.** `profAvisarSessao` responde `motivo: 'terminou'` (menos para cancelamento e recorrentes); na tela, `ageAbrirAviso_` não abre o cartão.
- **Link do Maps.** Coluna `mapa_link` no fim de `COLUNAS_LOCAIS`. `_mapaLinkLimpo_` (pura) só aceita endereço https do Google Maps, sem `..` nem `/url`; vale na gravação (`profSalvarLocal`, que não apaga o link quando o campo não vem) e na leitura (`_locaisLer_`). `_ageMapaDe_(cfg, dataIso, localId)` devolve o link do local da sessão ou, sem ele, `_ageMapa_` (busca pelo endereço); é o único caminho do campo `mapa` das leituras e do botão do e-mail.
- **WhatsApp** (`ageWhatsLink_`). "Sua sessão" em todas as mensagens. Na sessão em andamento, a mensagem vai em linhas com o link direto: a sala do Meet ou `s.mapa`.

## Pacote 14.44 — Nome e endereço na mensagem presencial e mapa na página do link (06/12/2026, só frontend)

- Em `ageWhatsLink_`, a presencial em andamento leva, um por linha, o nome do local (se não for deduzido), `s.mapa` e o endereço.
- `ageMapaHtml_(s)` desenha o mapa do endereço (quadro do Google, classe `.age-mapa`) na página do link da sessão presencial, depois de `ageOndeHtml_`. A CSP do `index-dev.html` ganhou `frame-src https://www.google.com`.

## Pacote 14.45 — Lentidão: leitura em lote (06/12/2026, só backend)

- **Medição.** Cada aba lida sozinha custa cerca de 0,3 s (`getLastRow` 0,09 + `getDataRange().getDisplayValues()` 0,19); `getSheetByName` e `getName` custam 1 a 2 ms. Dez abas, uma a uma, 4,0 s; as dez num `batchGet`, 0,18 s.
- **Motor.** `_loteCom_(controle, nomes, fn)` pede de uma vez as abas que `fn` vai ler (`Sheets.Spreadsheets.Values.batchGet`, `FORMATTED_VALUE` — os mesmos textos de `getDisplayValues`, com as células vazias do fim da linha cortadas) e guarda os valores em `_MEMO_.age.lote`, um Map cuja chave é o objeto da aba (a instância de `_ageAba_`). `_loteTomar_(aba)` entrega os valores uma vez; `_lembretesLer_` e `_ageConfigLer_` usam-no e, sem lote, leem como sempre.
- **Onde.** `_ageCtx_` (`_loteAgenda_()`), `profLerAgenda` (mais `Lembretes_Agenda`, `Mensagens`, `Envios_Email`), `_finCtx_` (`_loteFin_()`) e `profLerFinanceiro`; desde o 21.4.2, `profLerAgenda { siglaPaciente }` (`_loteProntuario_()`, em volta de `_ageHistorico_`). As listas são funções porque algumas constantes de nome de aba são declaradas mais abaixo no arquivo.
- **Regras de segurança.** (1) Só nos pedidos do site: o gatilho `enviarLembretes_` marca `_MEMO_.age.semLote`, e função chamada à mão não tem memória da chamada. (2) O lote vive só dentro do `_loteCom_` mais externo; o que sobra é jogado fora na saída, inclusive com exceção. (3) `_ageGravar_`, `_ageEsquecer_`, `_ageConfigGravar_` e `_garantirColunas_` (ao criar coluna) chamam `_loteLimpar_()`. (4) `SpreadsheetApp.flush()` antes do pedido. (5) Qualquer falha da Sheets API = leitura de sempre, sem log e sem erro. (6) Aba que não existe, que já foi pedida ou que já está em `_MEMO_.age.linhas` não entra no pedido; com menos de duas abas não há pedido.
- **Como estender.** Leitor novo que queira o lote pega a aba por `_ageAba_` e lê por `_lembretesLer_`; a aba entra na lista do contexto. Quem gravar em aba da Controle por fora dos quatro pontos acima, dentro de um `_loteCom_`, chama `_loteLimpar_()`. A chave `LOTE_LIGADO` desliga tudo.
- **Fora do lote.** `lerAbaComoObjetos` (aba Pacientes, com `getValues` e datas) e as leituras por `controle.getSheetByName` direto.
- **Resultado (conta do dono, tempo no servidor, 16 rodadas alternadas, respostas idênticas).** Agenda da semana 3,3 → 1,4 s; Início 3,1 → 1,2 s; financeiro do mês 1,9 → 0,8 s.

## Regras vigentes — Prontuário

Transferido do `CLAUDE.md` do repositório em 08/12/2026 (Frente 1), com o texto literal do item dos Princípios. Os caminhos `..\` são relativos a `repo-github\`, como no `CLAUDE.md`. Regra nova deste módulo entra aqui (seção 2 da skill `fechar-pacote`).

Frases de regra geral deste item também estão no CLAUDE.md; se houver diferença, vale o CLAUDE.md.

- **Prontuário (Fase 21, desde 06/12/2026):** o módulo "Prontuário" é o segundo do paciente aberto, logo após os Dados Cadastrais (decisão do usuário); **21.0 (só tela):** "Registros de Sessões" = só as sessões com status Realizada, numeradas a partir da primeira realizada na Agenda, e a página da sessão com "Escalas e Inventários" (no dia da sessão ou na semana anterior, depois da sessão realizada anterior) — **nenhuma leitura nova: sessões de `HIS` (`profLerAgenda { siglaPaciente }`), escalas de `PROF_PACIENTE_SEL.escalas`; estado `PRT` zerado por `prtZerar_`** (troca de paciente, Voltar e saída). Parte nova da sessão entra em `prtSessaoHtml_` e só aparece quando funciona. **21.1 (07/12/2026): Evolução Profissional da sessão** — o registro de atendimento da Resolução CFP 001/2009; aba `Evolucoes` na Controle (texto literal; o paciente nunca lê), ação `profSalvarEvolucao`; **cada salvamento é uma linha nova que aponta para a anterior (`substitui`), nada se regrava por cima; a ativa sai de `_evoAtivas_`; quem salva com `base` velha recebe `codigo: 'conflito'` e nada é gravado**; a leitura vem em `profLerAgenda { siglaPaciente }` (`evolucoes`), nenhuma ação do paciente a devolve; **na exclusão do paciente as evoluções ficam (decisão dele, 07/12/2026) e entram em `fica_algo`, para a sigla não ser reaproveitada — registro clínico com guarda legal nunca sai junto com o paciente sem a palavra dele**; na tela, abas da sessão (`prtAba_`), editor com campos por `.value`, texto não salvo em `PRT.rascunhos` (zerado em `prtZerar_`), Exportar = impressão só do `#prtEvoDoc`; faltas e cancelamentos passados entram na lista marcados e sem número. **21.2 (07/12/2026): Notas da sessão** — terceira aba; aba `Notas_Sessao` na Controle, ação `profSalvarNotas`, versões pela função genérica `_versoesAtivas_` (a mesma das evoluções); **o texto das notas só guarda b, ul, li, p, br e mark (o risco): o servidor limpa em `_notasHtml_` e a tela monta nó a nó em `prtNotaMontar_` — HTML vindo do servidor nunca entra por innerHTML**; sete modelos em `PRT_NOTAS_MODELOS` (chaves da HumanTrack; a TCC é o padrão, decisão dele), troca de modelo leva o texto pela chave; salvar só com botão (palavra dele); as notas ficam na exclusão do paciente; **texto mudado depois de um envio sem resposta vai com `id_envio` novo (`fotoEnvio`), nas notas e na evolução — senão o servidor responde `duplicado` com a versão velha e a mudança some**. **21.2.1 (07/12/2026): "Montar o meu modelo"** — aba `Modelos_Notas` na Controle, ações `profSalvarModeloNotas` e `profApagarModeloNotas`; apagar só marca `apagado_em`; **toda lista de modelos que sai do servidor (leitura e gravação) leva os apagados marcados — a tela troca a lista inteira, e sem eles as notas de um modelo apagado viravam TCC**; editar um apagado responde `codigo: 'sumiu'` com a lista, e a tela fecha o formulário; na tela, `prtNotasMontar_` e `PRT.notasModelos.montar`. **21.3 (07/12/2026, só tela): Preparação** — a sessão abre na aba "Preparação" (`prtPrepHtml_`): desde a sessão anterior (escalas e registros entre as datas; combinados ativos do Plano de lembretes) e, das notas da anterior, Síntese, Tarefa e Temas (chaves `summary`, `nextSteps`, `nextSessionThemes`; modelo próprio = todos os não privados); **bloco privado nunca entra em leitura que outra tela mostre**; texto das notas sempre por `prtNotaMontar_`; **estado de "voltar para onde estava" mora no fluxo que o usa (`PROF_FLUXO.edicaoEscala.volta`) e leva o texto não salvo** (débito 8.104 fechado). **Decisão do usuário não vira fixa sem ele dizer**: o plano (`..\registros_sessoes\PLANO_DE_CONSTRUCAO_2026-12-06.md`) separa o que é dele, o que é proposta e o que espera a palavra dele, com um caso por item; a demonstração com comentários dele é https://claude.ai/artifact/Jre28hgurnR6eyPu7q4wX2. **21.4 (08/12/2026): consentimento de gravação e Envio da sessão** — **o consentimento é do paciente, não da sessão** (palavra dele: "Marco uma unica vez e já fica registrado para todas sessões"): campo no alto de "Registros de Sessões", aba `Consentimento_Gravacao` na Controle, **uma linha por resposta, nada se regrava; a atual é a última; Sim → Não é a retirada** (o histórico mostra "Retirado em"); o sistema só registra o que o profissional marca (o pedido enviado pelo sistema fica para um pacote seguinte). **Áudio só se envia com a resposta atual Sim; TXT, Word e PDF sem ela**; depois da retirada, os áudios já guardados ficam, com a data do consentimento que valia (`consentimento_de`). Aba "Envio da sessão" entre Notas e Evolução; aba `Envios_Sessao` na Controle e arquivo no Drive do profissional (`Envios_Sessao/<sigla>`); **o arquivo vai em partes de até 8 MiB pelo envio retomável do Drive (um pedido ao `doPost` não passa de ~50 MiB, medido em 08/12/2026); o endereço do envio fica só no cache do script e nunca vai a resposta, log ou planilha (`_envioLogSeguro_`)**; áudio até 120 MB, texto até 10 MB (decisão dele, pela medição com os áudios reais); **remover só marca `removido_em`: o arquivo fica no Drive**; envios e consentimento ficam na exclusão do paciente e contam em `fica_algo`; a sigla não aparece na tela (o nome do arquivo no Drive a leva; a linha da aba guarda o nome original); o texto do TXT entra por `textContent`. **21.4.1 (09/12/2026): o texto do Word e do PDF** — decisão D4 dele e frase de 07/12 (o texto "entra direto como o texto da sessão"): a extração sai sozinha logo depois do envio (`profExtrairEnvio`) e o arquivo passa a "Texto da sessão" (estado `texto`, com Ver texto e Abrir); **o texto vira um `.txt` ao lado do original no Drive do profissional (`texto_id`), nunca vai para a planilha; a cópia Google Docs temporária da conversão é apagada de vez na mesma hora, e a que sobrar de uma execução cortada sai na extração seguinte (`_envioLimparTemporarios_`, mais de 10 min)**; a conversão roda fora da trava e só a ligação entra nela; **no PDF o Google tira o texto só das 80 primeiras páginas (medido em 09/12/2026): a tela avisa com "Este PDF tem N páginas: o texto foi tirado das 80 primeiras." (texto aprovado por ele)**; falhou, o arquivo continua anexado, com "Tirar o texto". **21.4.2 (09/12/2026, débito 8.106): abrir "Registros de Sessões" lê as seis abas do Prontuário num pedido só** (`_loteProntuario_`: `Sessoes`, `Evolucoes`, `Notas_Sessao`, `Modelos_Notas`, `Consentimento_Gravacao`, `Envios_Sessao`) — **aba nova que o Prontuário leia por `_ageAba_` + `_ageLer_` entra nessa lista**; `Pacientes` (`lerAbaComoObjetos`) e `Excluidos` (`getSheetByName`) ficam fora; a resposta é a mesma, e o filtro por paciente continua depois da leitura. **21.4.3 (1C.1, 16/12/2026): rascunhos de Notas (sempre Detalhado) e Evolução CFP com IA (`gemini-3.5-flash-lite`)** — ações `profGerarNotasIA` e `profGerarEvolucaoIA` (120 no `doPost`; em `ACOES_SO_LEITURA` e `VMC_ACOES_PESADAS`; **fora** de `ACOES_COM_TRAVA` porque `UrlFetchApp` leva segundos e nunca pode segurar a trava de gravação); chave `GEMINI_API_KEY` vai exclusivamente no cabeçalho `x-goog-api-key` (`thinkingLevel: 'MINIMAL'`, JSON estruturado `responseJsonSchema`); cache duplo `ia:env:` e `ia:hash:` (1800 s) no `CacheService` evita cobrança dupla; Notas preserva todo bloco manual e todo bloco marcado como `Privada` (nunca sobrescreve, só grava ao salvar) e Evolução exclui estritamente todo bloco `b.p === true` antes do prompt; logs de erro HTTP passam por `_envioLogSeguro_` sem texto clínico nem URL. **21.4.5 (1C.2, 16/12/2026): Meet + IA em segundo plano (-50%)** — `profSalvarConsentimento` fica **fora** de `ACOES_COM_TRAVA` (grava dentro de `_comTrava_` e depois chama `_meetSincConsentimentoPaciente_` em `spaces/...` futuras via PATCH `config.artifactConfig`, gravando `meet_sinc: 'pendente_sim' | 'pendente_nao'` quando offline ou em falha — exibindo `#prtConsAlertaMeet` obrigatório na transição `Sim → Não`); `profBuscarMeetSessao` exporta Google Docs de Smart Notes/transcrição em `text/markdown` (`MEET_EXPORT_FULL`, fallback `event.attachments` e `transcriptEntries`) salvando `.txt` em `Envios_Sessao/<sigla>`; `Fila_IA` entra em `_loteProntuario_` (7 abas) e em `_excluirPlano_` (`fica_algo`); seletor `agora` vs `segundo_plano` (-50% via Gemini `:batchGenerateContent`) com recolhimento por `profConsultarBatchIA` (sob demanda) e `_iaRecolherBatches_` (no gatilho `enviarLembretes_`). **21.6 (Onda 2A, 17/12/2026): Metas Terapêuticas (GAS)** — abas `Planos_GAS` (`15` colunas) e `Respostas_GAS` (`12` colunas) na Controle entram em `_loteProntuario_()` (`11` abas) e em `_excluirPlano_` (`ficam.metas_gas` → `fica_algo`); 3ª aba `Metas` na sessão (`6` abas em linha única) e delta em `Preparação`; motor Kiresuk & Sherman (`ρ = 0.3`, pesos iguais, `nivel_inicial ∈ {-2, -1, 0}` travado após resposta, sempre `T inicial → T atual (ΔT)` e carry-forward explícito sem ponto falso no gráfico por meta); `lerMinhasMetas` remove `analise_json`, `observacao_prof`, T-Scores e notas `-2..+2` (expondo `objetivos` e `problemas` colaborativos a partir do `21.7.4 / OS-2`); `profAnalisarGasIa` (`alvo: 'gas_analise'`) recebe T-Scores pré-calculados e tem proibição ética CFP expressa contra prescrição/ajuste medicamentoso. **21.7 (Onda 2B, 17/12/2026): Quadros e Materiais Terapêuticos Colaborativos** — aba leve `Quadros_Clinicos` (`19` colunas literais) na Controle entra em `_loteProntuario_()` (`12` abas) e em `_excluirPlano_` (`ficam.quadros_clinicos` → `fica_algo`), enquanto o JSON completo e `snapshot_antes_paciente` vivem em `Quadros_Clinicos/<sigla>` no Drive (sem nunca expor `arquivo_json_id` ao cliente), com controle otimista `revisao_base` + `id_envio`; 6ª aba `Quadro` na sessão (`7` abas em linha única), resumo em `Preparação` e ponte CFP aditiva `qdrRegistrarProcedimentoEvo_` em `Procedimentos` da Evolução; 3 modos de acesso (`privado` / `consultar` / `preencher`) com blindagem de autoria `_qdrMesclarEnvioPaciente_` no servidor; `profGerarQuadroIa` (`agora` / Batch `-50%` `alvo: 'quadro_ia'`) nasce sempre em `privado` + `revisao_ia: 'pendente'`, bloqueado para compartilhamento até revisão do psicólogo e sem nunca ler blocos `Privada` das Notas. **21.7.1 (17/12/2026): calibração clínica das Notas (`1c1-v2`), troca de modelo/regeração IA, Evolução CFP com medidas objetivas e higienização final do Meet 3 guias** — `IA_VERSAO_PROMPT = '1c1-v2'`, `_iaGuiaModeloNotas_` + `_iaGuiaBlocosNotas_` + `_iaSanitizarPlaceholdersNotas_` e bypass de `cacheEnvio` em `d.forcar === true`; `prtNotasModeloUsar_()` nunca empilha rascunhos puros de IA como `livre: true`, limpa chaves comuns IA ao trocar abordagem e oferece `"Usar modelo e gerar com IA"` / `"Só aplicar estrutura"`, enquanto `prtNotasGerarIA_` / `prtAplicarNotasIA_` suportam `"Regerar com IA"`; `profGerarEvolucaoIA` enriquece `registro` (2–4 frases) e inclui `objectiveMeasures` (escalas + GAS da janela sem `observacao_prof` nem blocos `Privada`), com `.prt-rt-evo` ocultando `.prt-nota-ferr` fora de foco sem perder `44px`; `_meetLimparInterjeicao_` remove cirílico/tailandês inline e isolado, `_iaNormalizarDiarizacao_` higieniza retroativamente `resumo_meet`, `prtTextoFormatadoMontar_` mascara o nome do paciente com `****` quando `#prtSwDados` está desligado e `profBuscarMeetSessao` preserva o Markdown bruto em `arquivo_id` devolvendo o envio pronto para abertura imediata. **21.7.4 / 21.7.4.1 (OS-2 + Hotfix Pós-QA, 19–20/12/2026): Gênero/Tratamento (`OBS-31`), arquitetura IA 2-tier `D3` (`gemini-4-hydrogen` + `1c1-v5`), `Automonitoramento` e `alerta_risco_flag` por timestamp local (`VAC-003`), `<mark>` estrito em 2 níveis (`VAC-010`) e GAS colaborativo (`OBS-32`/`OBS-33`/`ERR-18`/`OBS-28`)** — coluna aditiva `genero` (`''`|`'M'`|`'F'`|`'N'`) em `ABA_PACIENTES` + `_iaTratamentoPaciente_` nas `4` sínteses clínicas em 3ª pessoa (`profGerarNotasIA`, `profGerarEvolucaoIA`, `profAnalisarGasIa`, `profGerarQuadroIa`, enquanto `profSugerirMetasGas` redige descritores em 1ª pessoa sem nome do paciente), com seletor no cadastro e no modal `Editar paciente` e linha de leitura `Gênero / Tratamento` em `Dados Cadastrais` (editada via `pacEdAbrir`); camada 2-tier `D3`: `IA_MODELO_CLINICO = 'gemini-4-hydrogen'`, `_iaModeloClinicoAtivo_()` com `IA_MODELO_CLINICO_OVERRIDE` (rejeitando `gemini-2.5-flash*`), `thinkingLevel: 'MINIMAL'` restrito exclusivamente a `'flash-lite'`, fallback automático `404`/`410` para `IA_MODELO_PADRAO` (`gemini-3.5-flash-lite`) em `_iaChamarGemini_` e `_iaEnviarBatchGemini_` (protegendo também `IA_MODELO_SANITIZACAO`) e `IA_VERSAO_PROMPT = '1c1-v5'`; `_iaMedidasObjetivasSessao_` particiona `(fim(antSessao), fim(sessao)]` em horário local (`_iaTsLocalInfo_`, `VAC-003`) agregando `ABA_AUTOMONITORAMENTO` (`35` grupos mapeados nas etapas 1, 2, 4 e 5 + texto livre, zero blocos `Privada`) e `alerta_risco_flag`; `_limparRicoHtml_` (`pilhaMark`), `prtRicoMontar_` e `prtRicoSerializar_` aceitam `<mark class="prt-mark-risco|prt-mark-atencao">` (e grifos manuais `Atenção`/`Risco` em `PRT_RT_GRIFOS`), desembrulhando atributos externos/desconhecidos e estilizando `<mark>` puro legado em amarelo suave neutro (`--c-warn-tint` / `--c-warn-ink`, reservando vermelho exclusivamente a `prt-mark-risco` e `data-grifo="risco"`); `lerMinhasMetas` expõe `objetivos` e `problemas` colaborativos mantendo blindagem server-side de `observacao_prof`, `analise_json`, T-Scores e notas `-2..+2`, enquanto o detalhe GAS adota barra limpa (`.prof-lem-btn.gas-acao-btn`) com `"Avaliar em sessão"` + `"Editar"` (ou `"Reabrir plano"`) e popover nativo `Ações` acessível (`>= 44x44px`, 100% SVG, incluindo `"Gerar análise IA"`, com reposicionamento passivo em `scroll`/`resize` no fallback JS), histórico tabular responsivo e rótulo `"Meta 50 · Alvo ..."` após a curva no quadrante livre quando `data_inicio === data_alvo`. **21.8.0 (OS-3, 20/12/2026): Motor Editorial de PDFs do Sistema (`AGENTS.md` §6), Emissor Multi-Profissional com `CRP` e Famílias PDF 1 a 4** — `_registroDaConta_('profissional', ...)` inclui `crp` no login e `_dadosEmissorProfissional_(profissionalId)` anexa `profissional: { nome, titulo, crp, genero }` em `lerEscalas`, `lerMinhasMetas`, `lerMeusQuadros`, `lerMeuQuadro` e `_finMeu_` (`lerMeuFinanceiro`, mantendo `meu.profissional` string + `meu.profissional_emissor`); CSP `frame-src 'self' https://www.google.com;`, `33` tokens `--pdf-*` em `:root` (`VAC-006`), SVGs em `marca/logo-horizontal.svg` e `marca/simbolo-mono.svg` e remoção do `@media print` legado de `body.prt-imprimir` (mantendo o de `finResumoHtml_` até a `OS-4 / 21.8.1`); `vmcImprimirDocumentoEditorial_(cfg)` mede blocos em `174mm`, pagina em `<section class="sheet">` (`264mm`, máx. `1` caixa `#F6F6FB`/pág., `logo-horizontal.svg` na Pág. 1 vs `simbolo-mono.svg` `18×18px` nas Págs. `2..N`, rodapé com `CRP` e `Página X de N`) sob `<html lang="pt-BR" data-tema="claro">` e imprime via `<iframe hidden srcdoc>`; Família 1 (`Evolução CFP`) libera `#prtEvoCopiar`/`#prtEvoExportar` sem `data_nascimento` (`ERR-12`/`OBS-07`/`D4`, registrando `"Não informado / Recusa registrada"` + `.completeness-note`, mantendo trava `PRT.evoRevisar` `KEEP-09`) e inclui nome + CRP em `prtEvoTexto_`; Família 2 (`Prontuário Consolidado`, `OBS-23`) abre `#prtConsolModal` (`#prtBtnConsolidado`/`#prtListaBtnConsolidado`, `VAC-011`), gera código de integridade SHA-256 (`8` chars hex uppercase) e exclui `100%` de notas brutas e blocos/anotações `Privada`; Família 3 (`Plano de Metas GAS`, `OBS-24`) exporta PDF clínico do profissional (`#gasMenuBtnPdf`) e PDF colaborativo do paciente (`#gasPacBtnPdf`, blindado por `KEEP-11` sem `T-Score`, `-2..+2`, `observacao_prof` ou `analise_json`); Família 4 (`Quadros Colaborativos`) reescreve `qdrImprimirProf_` e adiciona `#qdrPacBtnPdf` sem nenhum controle de formulário, diagrama SVG `174mm` sem `"IA"` (`OBS-10`) e nota ética `CVV 188` / `SAMU 192` no paciente. **21.8.0.1 (Hotfix Pós-QA OS-3, 20/12/2026):** `vmcExpandirAtomosPdf_` + `vmcFatiarBlocoAltoPdf_` fatiam recursivamente `<p>`, `<ul>`/`<ol>` e `<blockquote>` sem corte por `overflow: hidden` nem `.evo-subhead` órfão (`VAC-013`), `prtMascararNomePacienteTexto_` escopa a máscara LGPD por `sigla` com reset de `VMC_EMISSOR_PAC` em `sairDoSistema()`/`loginConcluir_` (`VAC-014`), `:root[data-tema="escuro"]` adota `color-scheme: dark` nativo e `gasLegendaTScoreSpaHtml_`/`gasLegendaTScorePdfHtml_` usam mini-SVGs reais sem `"carry-forward"` (`VAC-015`). **21.8.1 (OS-4, 20/12/2026): Famílias PDF `5A`–`6A`, Compartilhamento Opt-In de Arquivos Complementares (`OBS-35`, `146` ações) e Janela Temporal Dual (`OBS-36` / `VAC-016`)** — `lerHistorico` anexa `profissional: _dadosEmissorProfissional_`; `COLUNAS_ARQUIVOS_COMP` ganha `13ª` coluna aditiva `compartilhado_paciente` (default estrito `'Nao'`, legado vazio `=== 'Nao'`, `0` `arquivo_id` exposto ao cliente; `Anotacoes_Comp` permanece `100%` privada do profissional), mais `profAlternarCompartArqComp` (`ACOES_COM_TRAVA` + `VMC_ACOES_GRAVACAO`), `lerMeusArquivosComp` (`ACOES_SO_LEITURA`), `lerMeuArqComp` (`ACOES_SO_LEITURA` + `VMC_ACOES_PESADAS`, bloqueando antes do Drive qualquer item privado/revogado/removido/de outro paciente), `_arqCompResumoInicioPaciente_` em `lerMeusLembretes`, opt-in `#prtArqCompartilhar` (desmarcado por padrão e resetado após envio) e `2` sub-abas acessíveis `Atividades e Mapas` \| `Guias e Arquivos` (`Ler`/`Baixar` com `URL.revokeObjectURL`) em `#sec-quadros-pac`; `_iaMedidasObjetivasSessao_` calcula `fimSessaoMs` sobre `hora_inicio` + `duracao_min` (`+30 min`, limitado a `1 ms` antes da próxima sessão realizada do mesmo dia, nunca lendo `hora_fim`) e une `dentroJanelaTs(infoEp) || dentroJanelaTs(infoCr)`, enquanto `prtPrepAutoInfo_` une `dentro(dtEp) || dentro(dtCr)` em `[início(ant), início(s)]` com chips `Em sessão`, `Episódio: DD/MM/AAAA` e `Registrado em DD/MM/AAAA`; Famílias PDF `5A` (Escalas prof + pac blindado sem `BSS`/`escoreOculto`), `5B` (Automonitoramento `Painel de Evolução` + registro individual com `#i-humor-1..5` em `--pdf-*`), `5C` (Anamnese prof + pac em `6` seções com `.pdf-mark-risco` restrito a risco real `VAC-010`) e `6A` (Recibo Mensal `#finRecBtnPdf` + Resumo `#finResumoBtnPdf`) eliminam `100%` dos `window.print()` sobre DOM vivo. **21.8.1.1 (Hotfix Pós-QA OS-4, 20/12/2026):** `vmcFatiarBlocoAltoPdf_` preserva `100%` dos irmãos pré/pós-tabela e `finRecExportarPdfEditorial_` separa declaração + `.kpi-strip` da tabela multi-sessão (`ACHADO-01` / `VAC-017`), `5A`/`5B`/`5C` resolvem `sigla` na precedência estrita `opts.sigla -> registro/dados -> estado do painel/modal -> PROF_PACIENTE_SEL.sigla -> PRT.sigla` com `nomesExtras` sem vazamento sob `PROF_PACIENTE_SEL = null` ou `'OUTRO'` (`ACHADO-02` / `VAC-017`), e `#profModAnamBody` (`#anamSwDados`) + `#histModalOverlay` (`#histSwDados`, visível só para profissional) expõem switches acessíveis sincronizados por `vmcSincronizarSwitchesPrivacidade_()` (`ACHADO-03`). **21.8.2 / 21.8.2.1 (OS-4B + Hotfix Pós-QA, 20–21/12/2026): Camada 2 Aditiva Condicional nas `Metas GAS` (`OBS-37` / `KEEP-10` / `KEEP-11`), `Grade Semanal Reativa (Seg–Dom)` com Blindagem Integral de Autoria Multi-Operação (`ERR-20` / `VAC-020`) e Cabeçalho Editorial Limpo da Ficha (`OBS-38` Opção A)** — `_gasNormalizarSubrelatoMeta_`, `_gasHigienizarDetalheNota_` e `_gasResumoDetalheNota_` persistem `subrelato_condicional` e `detalhe_condicional` sem alterar `_gasTScore_` (`w = 1`, `ρ = 0.3`), limpando em `+2`/opção `4`, sem herança em carry-forward e sem expor `-2..+2`/`T-Score`/`observacao_prof` em `lerMinhasMetas`, com assistente `gasAplicarGrade7Dias_`; `QDR_CATALOGO_MODELOS.grade_semanal` (`21` modelos estruturados + `quadro_livre`) calcula `qdrGradeCalcularSemana_` (`'?'` vs `'0'`, `0–10` 1:1 à GAS e antecedentes isolados por item), valida `2020..2099` em `_qdrGradeIsoValido_` + `_qdrValidarDatasGradePayload_`, valida todos os verbos do paciente antes de `_qdrGravarDocDrive_` via `_qdrExtrairOpGradePaciente_` + `_qdrValidarOperacaoGradePaciente_` em `salvarMeuQuadro` (`operacao_invalida`, `semana_nao_encontrada`, `autoria_profissional`, `limite_historico`) e blinda `_qdrMesclarGradePaciente_` sem `.push()` em `editar_historico`, com sufixo `_pac_<n>` em colisão de `id_semana` e evicção restrita a `autoria !== 'profissional'` em `fechar_semana` (`VAC-020`), exibindo `<span class="gas-selo">Registrada em sessão</span>` sem botão em `qdrGradeHistoricoHtml_` e bloqueando `qdrGradeAbrirDrawerHist_`/`qdrGradeSalvarDrawerHist_` para semanas do profissional na visão do paciente; `profBuildHeader_` adota `.prof-pv-topo` + `.prof-pv-card` em `var(--c-surface)` com `Editar` + menu Top Layer `#pacMenuGerenciarPop[popover="auto"]` sem vermelho decorativo. **21.9.0 (OS-5, 24/12/2026): Redesenho Integral de `Mapas Terapêuticos` (`OBS-13`, `OBS-15`, `D1`, `KEEP-01`..`KEEP-05`)** — mantidas `146` ações no `doPost` e `12` abas em `_loteProntuario_()`; `QDR_CATALOGO_MODELOS.quadro_livre.nome = 'Mapa Livre Colaborativo'`; `_qdrResolverColisoesBlocos_` / `qdrResolverColisoesBlocos_` garante `gap >= 28px` e `x,y >= 28px` de `1` a `15` blocos; `_qdrCalcularLayoutDeterministico_` / `qdrCalcularLayoutDeterministico_` gera `5` topologias distintas (`mapa_clinico` elipse central + anéis radiais, `temas_sessao` colunas alinhadas + síntese, `ciclo_manutencao` anel circular fechado horário `KEEP-04` sem `OBS-20`/`OBS-09` nem `automonitoramento` em `profGerarQuadroIa` e `_qdrNormalizarSaidaIa_` por `Apontamento #1`, `cinco_ps` `Formulação dos 5 Ps` com `Problema atual` cercado pelos `4` quadrantes e `abc` horizontal `A -> B -> C` + `Função` abaixo `KEEP-05`), preservando `grade_semanal` (`VAC-020`) e os `6` modelos `tabular` 100% intocados; na SPA (`qdrEhModoMapaCanvas_`), o profissional vê Preview compacto (`qdrPreviewAlternarVista_`) com botão `Abrir Studio` (`qdrAbrirStudio_` -> `#qdrStudioOverlay`), Canvas SVG interativo com Pan/Zoom `50%–200%` (`qdrCanvasMudarZoom_`, `qdrCanvasWheel_`), `Ajustar à tela` (`qdrAjustarTela_`), `Organizar` (`qdrOrganizarCanvasStudio_`), arrasto direto (`qdrCanvasPointerDown_` / `qdrCanvasPointerMove_` / `qdrCanvasPointerUp_` + setas `qdrNoKeyDown_`), arestas borda-a-borda (`qdrBordaNo_`, `qdrGeometriaArestas_`, `qdrSvgElementosMapa_`), Drawer lateral `Detalhes do ponto` (`#qdrDrawerPonto`, `qdrStudioRenderDrawer_`, `Esc` em camadas), switch `#qdrStudioSwDados` sincronizado por `vmcSincronizarSwitchesPrivacidade_()` nas `9` superfícies LGPD (`VAC-014`/`VAC-017`), visão do paciente responsiva (`390` `Guiado` vs `1280` `Mapa visual` com `#qdrPacPontoBox`, `qdrPacSelecionarPontoMapa_`) e PDF Editorial Família 4 (`qdrSvgDiagramaEditorialHtml_`, `qdrExportarPdfEditorial_` com `.hero-tag` `'MAPA TERAPÊUTICO COLABORATIVO'`). **21.9.0.1 / 21.9.0.2 (Hotfixes Pós-QA OS-5, 24–27/12/2026):** blindagem Flex `flex-shrink: 0` no Studio + contenção responsiva `max-height: min(60dvh, 100%)` de `#qdrDrawerPonto` e `max-height: 22dvh` via `:has()` em `#qdrStudioInfoBox` (`VAC-021`), arcos externos + camada `.qdr-edge-label` acima dos nós e translação simétrica `3600`. **21.10.0 (OS-6 / Onda 3A, 27/12/2026): Fluidez Camada 1 Cache SWR Volátil (`HIS_MEM` / `QDR_DOC_MEM` / `FIN_PAC_MEM`), Dashboard `Sessões` (`#sec-prof-sessoes` / `#sesProfSwDados`) + Engrenagem (`#profHeaderBtnConfig`), Limpeza Mobile da Lista de Pacientes, `Modo Focado` Real em Tela Cheia e Higiene A11y (`ERR-07`, `OBS-18`, `OBS-01`, `OBS-03`, `OBS-04`, `OBS-05`, `D2`, `D5`)** — mantidas `146` ações no `doPost` e `12` abas em `_loteProntuario_()`; `HIS_MEM` (`HIS_SWR_TTL_MS = 90000`), `QDR_DOC_MEM` e `FIN_PAC_MEM` operam exclusivamente em memória volátil da aba (`0` bytes clínicos em Web Storage) com contadores monotônicos (`HIS_MEM_VER`, `QDR_MEM_VER`), revalidação silenciosa pós-gravação (`profPreBuscar_` + `hisCarregar_`), proteção de rascunhos/Studio abertos (`hisPrtTemRascunhoOuFocoVivo_`, `!qdrMudouProf_()`) e limpeza integral em `hisZerar_()`, `qdrZerar_()`, `finZerar_()`, `descartarCachesPaciente_()`, `loginConcluir_()` e `sairDoSistema()`; `prtArqCompAlternarCompart_` e `qdrMudarAcessoPreview_` / `qdrMudarAcessoSelect_` aplicam UI otimista com `aria-busy="true"` sem `#loadingOverlay` e reversão automática em `{ ok: false }`; `#profHeaderBtnConfig` (`>= 44×44 px`, `cfgAbrirTela('inicio')`, retorno `14.32`) substitui `#profAtalhoConfig`, abrindo vaga no grid `4×2`/`2×4` para `#profAtalhoSessoes` -> `#sec-prof-sessoes` (`sesProfAbrirVisaoGeral`, `sesProfRender_`, `10ª` superfície LGPD `#sesProfSwDados` em `vmcSincronizarSwitchesPrivacidade_()`); `profRenderPacientes_()` omite o selo redundante `"Ativo"` nos ativos e neutraliza `.prof-pac-acao.perigo` em repouso (`var(--c-ink-3)`); sob `html[data-prt-foco="1"]` em `#sec-prof-prontuario.active`, `#topbar`, `.prt-sessao-topo .gra-voltar` e `.prt-nav` colapsam (`display: none !important`), `.app` expande para `min(1320px, 100%)` e `#prtBtnSairFoco` (`Escape` na camada mais externa via `_VMC_ESC_CAMADA_ACIMA`) restaura o layout devolvendo foco a `#prtSwFoco`. **21.10.0.1 (Hotfix Pós-QA OS-6, 27/12/2026):** `vmcQualCamadaAbertaAcimaFoco_`, `vmcSincronizarEdicaoVivaPrt_` e `vmcFecharCamadaInternaEscape_` garantem simetria `1:1` de `Escape` com `vmcTemCamadaAbertaAcimaFoco_` em todas as camadas internas da sessão e modais sem perda de texto em edição (`ACHADO-01` / `VAC-022`), `.prt-btn-sair-foco` oculta-se também sob `.p11-mov.show`, `.rr-submodal-overlay.show`, `.folha-scrim.show` e `.age-fundo:not(.hidden)` (`ACHADO-02`), e `#loginAtivar`, `#formP137Senha` (`#p137SenhaModal`) e `#formPacSenha` (`#pacSenhaModal`) adotam `<form novalidate>` com campos ocultos `autocomplete="username"` (`#loginAtivarUserAuto`, `#p137SenhaUserAuto`, `#pacSenhaUserAuto`) e `type="submit"` sem `onclick` duplicado (`ACHADO-03`). **21.11.0 (OS-7 — Onda 3B, 28/12/2026 — fechamento `8/8 = 100%` da Spec Mestre Fase 5):** Copiloto Clínico Longitudinal `"Pergunte ao Prontuário"` (`OBS-29` / `HT-13`) e Análise Longitudinal IA + Referências Científicas DOIs nas Escalas (`OBS-30B` / `HT-14` / `KEEP-12`); **`151` ações** no `doPost` (`+5` exclusivas de profissional via `_lembreteAlvo_`: `profLerCopilotoChats`, `profPerguntarProntuarioIa`, `profLerAnalisesEscalas` e `profAnalisarEscalaIa` em `ACOES_SO_LEITURA` fora de `ACOES_COM_TRAVA`, com gravação curta sob `_comTrava_` e Batch `-50%` em `ABA_FILA_IA` `alvo: 'escala_analise'`; `profGerenciarCopilotoChat` em `ACOES_COM_TRAVA`, `ACOES_DA_AGENDA` e `VMC_ACOES_GRAVACAO`) mantendo **`12` abas** em `_loteProntuario_()` (`ABA_COPILOTO_CHATS` e `ABA_ANALISES_ESCALAS` fora do lote; JSON completo em `Copiloto_Clinico/<sigla>/<chat_id>.json` sem expor `arquivo_json_id`; limpeza integral em `profExcluirPaciente` via `_copilotoApagarDoPaciente_`); `_copMontarContextoBrutoPaciente_` cruza as `9` fontes brutas excluindo `100%` de blocos `b.p === true` em `Notas_Sessao`, jamais lendo `Anotacoes_Comp`, convertendo timestamps UTC `Z` para `dd/MM/yyyy` `BRT` (`VAC-003`) e anonimizando PII direta/nomes civis (`_iaExtrairNomesPiiPaciente_` + `_iaAnonimizarPiiTextoPrompt_`); `Analises_Escalas` exige `n >= 2` (`codigo: 'aplicacoes_insuficientes'`), trava determinística `input_hash` (`reaproveitada: true`) e é `100%` invisível ao paciente (`lerEscalas`/`lerHistorico` intactos e `BSS` `escoreOculto` preservada); na SPA, entradas `#prtBtnCopiloto`, `#prtListaBtnCopiloto` e `#escpBtnCopiloto` abrem `#sec-prof-copiloto` (`copAbrirPaciente_`, `copVoltar_`, `COP_MEM`, `ESCP_ANALISE_MEM`, `0` bytes em Web Storage), `#copSwDados` integra a `11ª` superfície LGPD em `vmcSincronizarSwitchesPrivacidade_()`, e `copExportarPdfEditorial_()` entrega a Família PDF `6B` (`'SÍNTESE CLÍNICA • CONFIDENCIAL'`). **21.11.0.1 (Hotfix Pós-QA OS-7, 28/12/2026, `VAC-023`):** `_iaAnonimizarPiiTextoPrompt_` compila `RegExp` com `'gi'`, inclui `y: '[yýÿYÝŸ]'` em `mapaDiac` e divide tokens por `/[\s\-'’]+/` (cobrindo `CAIXA ALTA`, `minúsculas`, `Title Case`, `NFC`/`NFD`, apóstrofos `Sant'Anna`/`D'Ávila` e `historico_conversa`), `_copMontarContextoBrutoPaciente_` endurece o filtro `Privada` para `1`/`'1'`/`'Sim'` legados, `_escHigienizarFichaCatalogo_` e `escpFormatarRefSeguraHtml_`/`escpReferenciasDoisHtml_` usam `/<\/?[a-zA-Z][^>]*>/g` e preservam parênteses balanceados + SICI `<768::AID-JCLP2270510607>` em `115/115` DOIs das `40` escalas (`%3C`/`%3E` no `href`), `#copInputRenomear`/`#copInputPastaInline` bloqueiam abertura e fecham sob `PRT.ocultarDados === true`, `escpFecharConfirmaRegerarIa_(devolverFocoOpt)` fecha `.escp-ia-confirma` por `Escape` (`'escp_iaconfirma'`), e `escpGerarAnaliseIa_`/`escpConferirBatchAnalise_` sincronizam `vmcPacMemPorSigla_(sig).analises_escalas` e limpam `fila_ia` em `HIS`/`HIS_MEM`. **21.11.1 (28/12/2026 — Opção A: Menu Único de Conta na `#topbar`, Remoção dos `2` Botões `Sair` Soltos, Engrenagem Dentada `#i-settings` e Fallback Defensivo de Saudação):** mantidas **`151` ações** no `doPost` e **`12` abas** em `_loteProntuario_()` (`VERSAO_PACOTE = '21.11.1'`, `rgba` fora de `:root` reduzido de `17` para `14`); `#userBadge` passa a conter `#userBadgeBtn` (`>= 44×44 px`, `#userBadgeIco` `#i-user` + `#userBadgeText` visível inclusive em `<= 540px` + `.user-badge-chev`) e `#contaMenuPop` (`CONTA_MENU_ABERTO`, `#contaMenuCab`, `#contaMenuNome`, `#contaMenuSub`, `#contaMenuGrupoProf` [`#contaMenuBtnConfig`, `#contaMenuBtnDados`], `#contaMenuGrupoPac` [`#pacHamburgerAnamnese`, `#contaMenuBtnSenhaPac`], `#contaMenuTemaWrap` [`.conta-tema-op` `Auto | Claro | Escuro` `>= 44×44 px`], `.conta-menu-sep` e `#contaMenuBtnSair` neutro `var(--c-ink)`), removendo `.btn-logout`, `.prof-btn-logout`, `#pacHamburgerWrap`, `#pacHamburgerBtn`, `#pacHamburgerMenu` e `pacToggleHamburger`; `contaMenuSincronizar_()`, `profAtualizarCabecalhoConta_()`, `contaMenuAbrir_()`, `contaMenuFechar_()`, `contaMenuAlternar_()`, `contaMenuIrConfig_()` (com `CFG.origemSecao`, `cfgAbrirTela('secao')` e retorno exato em `cfgVoltar_()`, guarda anti-loop em `sec-prof-config` e `confirmarSaida` em `PROF_FLUXO`), `contaMenuIrMeusDados_()` e `contaMenuSair_()` integram-se à simetria `1:1` de `Escape` (`'conta_menu'` em `vmcQualCamadaAbertaAcimaFoco_` / `vmcFecharCamadaInternaEscape_`, `VAC-022`), ao `Modo Focado` (`prtAplicarFoco_`) e às saídas de sessão; `#profHeaderBtnConfig` ganha `.prof-btn-config-txt` (`>= 640px`), `<symbol id="i-settings">` adota engrenagem dentada clássica de `8` dentes e `#profMeusDadosModal .p5-modal-card` recebe contenção `max-height: calc(100vh - 24px)` (`VAC-021`). **21.13.0 (29/12/2026):** `#prtBtnAnotacoes` (`Anotações Complementares`, `PRT.vista = 'anot'`) permanece `100%` textual, enquanto os arquivos e guias do paciente passam à entrada própria de 1º nível `#prtBtnArquivosComp` (`Arquivos Compartilhados`, ícone `#i-folder`, `PRT.vista = 'arquivos'` / `prtAbrirArquivosComp_`) com atalho irmão `Arquivos Compartilhados (N)` (`#qdrPacModArquivos`) no topo de `#profMod-quadros`; `#gasAvalModal` opera passo a passo (`1` meta por etapa + `N/A` parcial sem nota `0` + selos `Partida`/`Última nota`), `gasProfDetalheHtml_` traz seletor rápido inline de `Partida (-2 | -1 | 0)` enquanto `total_avaliacoes === 0` e interruptor `#gasSwPdfObs` (`GAS_PROF.pdfIncluirObs = false` por padrão), `temas_sessao` usa grade `2 × 2` para `4` temas com resolvedor determinístico anti-colisão de `.qdr-edge-label` em `qdrGeometriaArestas_`, a base editorial PDF e os downloads aplicam `E1..E10` (incluindo nomenclatura `Zero-PII` padronizada `Cogniativoapp_DD-MM-AA_<SIGLADOPROCEDIMENTO>_<SIGLADOPACIENTE>` via `vmcNomeArquivoPadrao_`, trocando a sigla por `ANON` sob máscara LGPD `#prtSwDados`), toda inspeção de sessão histórica `s` aplica corte temporal estrito `<= fimDaSessao(s)` (`VAC-024` / CFP 001/2009 em `prtPrepHtml_`, `prtMetasHtml_` e `prtQuadroHtml_`, exibindo o selo `#prtSeloRecorteHist` `"Recorte histórico até DD/MM/AAAA"` quando `s.data < hojeBRT` e preservando `prtEscalasDa_(s)` intacto), a aba `Evolução Profissional` traz ícone discreto `#i-lock` (`13×13px`) e detector âmbar `#prtEvoDesatualizada` quando notas públicas ou transcrição foram salvas após `s.evo.salvo_em` (mantendo cópia/PDF liberados), `prtPrepHtml_` distingue escalas respondidas no dia da sessão com horário `>= s.hora` como `"Respondida no dia da sessão (HH:MM)"` com atalho para a aba `Escalas`, e `#rrSubmodalTitulo` exibe `"Respostas do instrumento · <SIGLA>"` em 3ª pessoa na visão do profissional. **21.15.0 (30/12/2026, `OS-UX-05`):** `_sessaoAceitaPreparoENotas_` e `_envioSessaoAtiva_` habilitam preparo, notas da sessão (`profSalvarNotas`, `profGerarNotasIA`), transcrição/envio (`profEnvioIniciar`, `profExtrairEnvio`, `profRemoverEnvio`, `profBuscarMeetSessao`, `profTranscreverAudioIA`, `profSalvarTranscricaoEnvio`), metas GAS e mapas colaborativos (`_qdrSessaoDoPaciente_`, `profSalvarQuadro`, `_qdrPersistirBatchIa_`) em sessões `agendadas` (`s.n = null`, cabeçalho `"Sessão agendada · <Dia>, DD/MM/AAAA às HH:MM"`, zero `#null` e fora de `prtConsolSessoesFiltradas_`), mantendo `profSalvarEvolucao`, `profGerarEvolucaoIA` e `_iaConsultarUmBatch_` (`alvo === 'evo'`) exclusivos a `estado === 'realizada'` (`CFP 001/2009`); a aba `Evolução Profissional` da sessão `agendada` exibe `#prtEvoTravaAgendada` e `#prtBtnMarcarRealizada` (`disabled` com `#prtEvoBloqFuturo` quando `s.data > hoje_BRT`, e abrindo `#modalConfirma` -> `profMarcarSituacao` quando `s.data <= hoje_BRT`); sessões `falta`/`cancelada` que possuam registro prévio permanecem abertas em `d.preservadas` em modo estrito somente-leitura (`#prtBannerSomenteLeitura`), e o corte temporal em `prtTetoSessaoBrt_` / `_iaMedidasObjetivasSessao_` usa `max(fimDaSessao(s), agora_BRT)` nas `agendadas` preservando `<= fimDaSessao(s)` nas `realizadas` passadas (`VAC-024`). **21.16.0 (30/12/2026, `OS-UX-07` + `OS-UX-08` Podada + `P2-RES-1`):** a Ficha do Paciente substitui as `10` sanfonas verticais `.prof-pv-mod-head` (`0` órfãs) por cabeçalho persistente (`#pacFichaSwDados` sincronizado com `PRT.ocultarDados`, `#prtBtnRegistros` `"Abrir Prontuário"` e `#prtBtnCopiloto` `"Pergunte ao Prontuário"`) + barra `<div class="pac-tablist" id="pacFichaTablist" role="tablist">` de `10` abas horizontais acessíveis (`info`, `sessoes`, `escalas`, `gas`, `mapas`, `auto`, `lembretes`, `arquivos`, `anotacoes`, `financeiro`, teclado `ArrowLeft`/`ArrowRight`/`Home`/`End`, memória `VMC_NAV_MEM.abaPorSigla` zerada em `sairDoSistema()`, carga preguiçosa via `pacGarantirCargaAba_` e alias retrocompatível `profToggleModulo_` -> `profAbrirAbaPaciente_`); a aba `Informações` exibe `#pacAnelCompletude` (`0` vermelho decorativo, `VAC-010`) e `#pacCardAcessoPortal` alimentado por `tem_senha: !!String(paciente.senha_hash || '').trim()` em `lerDadosPaciente` (`0` exposição de `senha_hash`), habilitando `#pacFichaBtnConviteEmail` (com `#modalConfirma` -> `profEnviarConvite` `canal: 'email'`, `_reservarEmail_('convites')`) e `#pacFichaBtnConviteWhats` (`vmcLinkWhatsApp` / `canal: 'link'`) mesmo quando `anamnese_preenchida === false`; o topo da aba `Sessões` exibe `#pacCardUltimaSessao` e o topo de `prtPrepHtml_` (`s.n >= 2` ou `agendada` após `>= 1` realizada) exibe `#prtPrepContinuidade`, ambos filtrando `100%` dos blocos `Privada` (`b.p === true`, `VAC-003`) e aplicando `prtSensivel_()` sob `PRT.ocultarDados` em todas as `10` abas (`VAC-014`/`VAC-017`); `gasPlanoRecorteAteData_` congela `T-Score` e `ΔT` em `av.data <= fimDaSessao(s)` nas sessões realizadas passadas (`prtMetasHtml_` e `gasItensPreparacao_`), `profPreCarregar_` limita o pré-aquecimento aos `top 12` prioritários (`PROF_PRE_MAX = 12`, `8.92` FECHADO), `profInicioAutoRefresh_` revalida o `Início` a cada `180 s` sob guarda de visibilidade/overlays/voo (`8.94` FECHADO) e `qdrMapaSessaoSomenteLeitura_` lê `dados.historico || dados.sessoes` (`P2-RES-1`). **21.16.0.1 (30/12/2026, `VAC-028`):** `profRepintarPrivacidadeFicha_()` repinta `10/10` abas sem `return;` precoce mesmo com `#profLemForm` ou `#profEdContatoEmail` montados em `role="tabpanel"[hidden]` (preservando rascunho em `PAC_RASCUNHO_FORM_PRIV_` limpo em `prtZerar_()`), `finPacCorpoHtml_` aplica `readonly` + `disabled` em todos os controles financeiros sob `PRT.ocultarDados === true` com guardas `if (PRT.ocultarDados) return` em `finPacLer_`/`finPacAlternar_`/`finPacMaisPagador_`/`finPacSalvar_`/`finPacEstornar_`, `qdrCardResumoProfHtml_` usa `prtSensivel_()` sob máscara + selo `"Somente leitura"` em `soLeitCard`, `chavesPiiDireto` inclui `profissao`/`escolaridade`/`estado_civil` e `prtTetoSessaoBrt_` alinha o fim da sessão realizada (`inicio + duracao_min + 30 min`) com `gasPlanoRecorteAteData_`. **21.17.0 (30/12/2026, `VAC-029`):** reforma sistêmica do Modo Escuro nas `78` regras CSS (`--c-btn-pri-*` + superfícies editoriais contidas nos `5` cabeçalhos estruturais, `0` elementos visíveis com fundo `rgb(168, 165, 224)`), scrollbars finas globais `scrollbar-width: thin` (`WCAG 1.4.11 >= 3.25:1`), `.prof-header` editorial + `#profKpiStrip` (`4` KPIs clicáveis) + `.hoje-linha` com `4` botões alinhados sem órfão, Dashboard `Clinical Inbox` `#profInboxWrap` de `9` pastas reais (`role="tablist"` vertical `<= 1050 px` em desktop `>= 860px` / acordeão exclusivo `1-por-vez` em mobile `< 860px`), arquivamento ético `Alertas_Caixa_Vistos` (`profArquivarAlertaCaixa`, `0` bytes alterados na aba `Escalas`, `_idAlertaDe_` incluindo `carimbo || data` + `valor` e limpeza `_caixaVistosApagarDoPaciente_` em `profExcluirPaciente`) e restauração aperfeiçoada da Ficha do Paciente em `10` cartões sóbrios `<button type="button" class="prof-pv-mod-head" aria-expanded>` todos fechados por padrão com exclusividade mútua `1-por-vez`, badges discretos de pendência (`pacBadgesFicha_`), convite Doctoralia e blindagens LGPD `VAC-028`. **21.17.0.1 (30/12/2026, `VAC-030`):** máscara LGPD `PRT.ocultarDados === true` estendida a `100%` dos sub-renderizadores reaproveitados nas `9/9` pastas do `Clinical Inbox` (`profEvHtml_` mascarando `nome_completo` e omitindo `profHomonimo_`, `agePedidoTexto_` mascarando `nome` e `sugestao`, `lemBotaoWhats_` e `ageWhatsBotao_` convertendo `<a href="https://wa.me/...">` em `<button disabled>` sem PII/telefone em `href`, `profRenderLembretesHoje_`/`profRenderAtrasados_`/`hojeInicioHtml_`/`ageEventoTexto_` mascarando textos livres e `vmcSincronizarSwitchesPrivacidade_()` repintando `#profInboxWrap` imediatamente — `P1-LGPD-INBOX`), elevação do breakpoint `nowrap` de `.stp-linha.hoje-linha` para `1160px` evitando colapso de `.stp-quem` em `920×800` com a sidebar `268px` (`P1-HOJE-920`), `Object.create(null)` em `_caixaVistosMapa_` (`P2-PROTO-DEF`) e `outline: none` apenas em cabeçalhos `h1..h3[tabindex="-1"]` focados programaticamente. **21.18.0 (30/12/2026, Onda 4A · `OS-UX-09`):** parametrização de `opcoes.timeoutMs` em `_chamarUmaVez_` / `chamarServidor` (`270000 ms` para `profTranscreverAudioIA` [`VAC-025`]; `150000 ms` para `profExtrairEnvio` [**`8.108` FECHADO**], `profGerarNotasIA`, `profGerarEvolucaoIA`, `profGerarQuadroIa`/`IA`, `profAnalisarGasIa`/`IA` e `profConsultarBatchIA`; `60000 ms` nas demais, `repeteSozinho = !ehGravacao && !ehPesada && !semReenvioTimeout`, `0` reenvio automático de mutação), enriquecimento aditivo de `codigo: 'em_andamento'` em `profTranscreverAudioIA` (`envio_id`, `sessao_id`, `etapa`, `mensagem`, `erro` + limpeza de `_MEMO_.cache[lockKey]` e `CacheService` no `finally`) e Central Assíncrona `VMC_BG_FILA` em memória volátil (`Object.create(null)`, `0` `localStorage`/`sessionStorage`, desacoplada de `#loadingOverlay` via `{ silencioso: true }`), com banner `.vmc-bg-inline` isolado por `vmcBgEstaNaVistaAlvo_` + `"Continuar em segundo plano"`, chip `#vmcBgChip` + `#vmcBgPop` (`Escape` `1:1`), polling somente-leitura `5s..15s` pausado em `hidden` (`consumir: false` até aplicação em lotes `-50%` de `notas`/`evo` e guarda em `prtAutoRecolherBatch_`), Toast `#vmcToast` `"Ver agora"` sob `prtSensivel_()` (`VAC-014`/`028`/`030`), proteção concorrente `fotoCamposNoDisparo`/`fotoBlocosNoDisparo` (`P0 Guard`) e `beforeunload` + `vmcBgZerar_()` no logout.

## Pacote 21.0 — Prontuário: módulo, Registros de Sessões e página da sessão (06/12/2026, só frontend; Fase 21)

- **Onde entra.** `prtModuloHtml_(sigla)` é o segundo módulo do paciente aberto, logo após os Dados Cadastrais (decisão do usuário). O corpo tem uma entrada, "Registros de Sessões" (`#prtBtnRegistros`), que abre a seção `sec-prof-prontuario`; a tela é montada por `prtRender_` em `#prtConteudo`, com duas vistas no estado `PRT` (`lista` e `sessao`).
- **De onde vêm os dados.** Nenhuma leitura nova: as sessões são as de `HIS.dados.historico` (a leitura `profLerAgenda { siglaPaciente }` que o "Histórico de sessões" já faz; `hisPintar_` chama `prtPintar_`), filtradas por `estado === 'realizada'` e numeradas da mais antiga para a mais nova (`prtDados_`); as escalas são `PROF_PACIENTE_SEL.escalas`. Antes de desenhar a sessão, `prtRender_` aponta `ESC_HIST_STATE.registros` para essa lista, e a lupa (`escHistAbrirDetalhe`) abre pelo índice dela.
- **Janela das escalas.** "No dia da sessão" + "Na semana anterior", que começa em `desde` = 7 dias antes, mas nunca antes do dia seguinte à sessão realizada anterior (`prtDados_`; filtro em `prtEscalasDa_`), para a escala de uma sessão não reaparecer na seguinte. Datas só em `AAAA-MM-DD` (`prtDiasAntes_` com `new Date(a, m, d)` e `ageIso_`).
- **Saídas.** `prtZerar_` (estado e `#prtConteudo` vazios) em `profAbrirPaciente`, `profVoltarDashboard` e `hisZerar_` (saída do sistema). Estado novo de tela do Prontuário entra em `prtZerar_`.
- **Como estender (próximos pacotes).** Parte nova da sessão entra em `prtSessaoHtml_`; com mais de uma parte, as partes viram abas. Componentes reaproveitados: `.his-lista`/`.his-linha` (linhas), `.gra-topo`/`.gra-voltar` (topo e anterior/próxima), `.esch-bloco` + `escHistRenderAplicacao` (cartão da escala; `.prt-esc` leva a lupa a 44 px).

## Pacote 21.1 — Evolução Profissional da sessão (07/12/2026, backend + frontend; Fase 21)

- **O que é.** O registro de atendimento da Resolução CFP 001/2009 de uma sessão realizada (palavra do usuário). Campos: `tipo`, `registro`, `demanda` (se houver), `evolucao`, `procedimentos`, `encaminhamentos` (`EVO_CAMPOS`; 10 mil caracteres cada, `EVO_MAX`).
- **Onde mora.** Aba `Evolucoes` na Controle do profissional (`COLUNAS_EVOLUCOES`), texto literal, nasce na primeira evolução (`_ageAba_(..., true)`) e é gravada por `_ageGravar_`. O paciente nunca lê a Controle.
- **Versões.** Cada salvamento é uma linha nova (`id = 'ev-' + id_envio`) com `substitui` = id da versão anterior; nada é regravado. A ativa de uma sessão é a que nenhuma outra substitui (`_evoAtivas_(controle, sigla)` → `{ sessao_id: {...} }`). `profSalvarEvolucao(s, sigla, { sessao_id, base, id_envio, campos })`: `base` diferente da ativa devolve `codigo: 'conflito'` com `atual` e não grava; `id_envio` repetido devolve `duplicado`; só sessão `realizada` do paciente do profissional, fora de `_ageSemRegistro_`.
- **Leitura.** Nenhuma ação nova de leitura: `_ageHistorico_` (a de `profLerAgenda { siglaPaciente }`, que o Histórico de sessões e o Prontuário já usam) devolve `evolucoes`.
- **Exclusão do paciente.** As evoluções ficam (decisão do usuário, 07/12/2026: guarda do registro pela Resolução CFP 001/2009). `_excluirPlano_` conta `ficam.evolucoes` (sessões com evolução) e o inclui em `fica_algo`, que manda a sigla para `Excluidos` — ninguém herda o registro. `_agendaApagarDoPaciente_` não toca a aba.
- **Tela.** A página da sessão tem abas (`prtAba_`, `.prt-abas` sobre `.fin-abas`): "Escalas e Inventários" e "Evolução Profissional". `prtEvoHtml_` desenha o vazio, o registro (`#prtEvoDoc`, só seções preenchidas, identificação de `prtEvoIdent_`) ou o editor (`prtEvoEditorHtml_`; campos preenchidos por `prtEvoPreencher_` via `.value`). O texto em edição fica em `PRT.rascunhos[sessao]` até salvar ou descartar e sai em `prtZerar_`. Copiar = texto de `prtEvoTexto_`; Exportar = `window.print()` com `body.prt-imprimir`, que no `@media print` deixa visível só o `#prtEvoDoc`. Na lista, `prtLinhaOutraHtml_` mostra faltas, canceladas e reagendadas passadas, sem botão.
- **Como estender.** Parte nova da sessão vira uma aba em `prtSessaoHtml_` (só quando funciona). Ordem das abas desenhada com o usuário: Preparação · Escalas e Inventários · Notas da sessão · Envio da sessão · Evolução Profissional.

## Pacote 21.2 — Notas da sessão (07/12/2026, backend + frontend; Fase 21)

- **O que é.** O registro de trabalho do profissional na sessão, por modelo; não é a evolução ("EVOLUÇÃO É UMA COISA / NOTAS DE SESSÃO É OUTRA") e não entra no prontuário.
- **Onde mora.** Aba `Notas_Sessao` na Controle (`COLUNAS_NOTAS_SESSAO`), texto literal; `blocos` é JSON `[{k, t, h, p}]` (chave, título, texto formatado, privada), até 30 blocos, 10 mil caracteres por bloco e 45 mil no total. Grava por `_ageGravar_`.
- **Versões.** As mesmas da evolução, agora numa função só: `_versoesAtivas_(controle, aba, colunas, sigla, montar)` (a ativa é a que nenhuma outra substitui); `_evoAtivas_` e `_notasAtivas_` a usam. `profSalvarNotas(s, sigla, { sessao_id, base, id_envio, modelo, blocos })`: base velha = `codigo: 'conflito'`; `id_envio` repetido = `duplicado`; só sessão Realizada; modelo em `NOTAS_MODELOS`.
- **Texto formatado.** Só `b`, `ul`, `li`, `p`, `br` e `mark` (o realce de "Marcar risco"), sem atributos. Servidor: `_notasHtml_` (strong vira b, div vira p, ol vira ul; script, iframe, svg e afins saem com o conteúdo; `<` solto vira `&lt;`). Tela: `prtNotaMontar_` lê com `DOMParser` e recria nó a nó (`createElement`/`createTextNode`); `prtNotaTexto_` serializa o bloco editado com o texto escapado. Negrito e lista por `document.execCommand`; "Marcar risco" envolve a seleção em `<mark>`.
- **Modelos.** `PRT_NOTAS_MODELOS` (Padrão, SOAP, TCC, Análise do Comportamento, ACT, DBT, Terapia de Esquemas), chaves e nomes lidos de `benchmark\humantrack\mapa_direto\caso_prontuario\conta\session-notes__models.json`; padrão `PRT_NOTAS_PADRAO = 'TCC'`. `prtNotasModeloUsar_` leva o texto pela chave e guarda no fim (como bloco livre) o que não tem lugar no modelo novo.
- **Tela.** `prtNotasHtml_` (cabeçalho com estado, modelo, "Nova nota", engrenagem; um cartão por bloco com "Privada", barra N · Lista · Marcar risco e o campo editável; "Salvar notas" e "Desfazer alterações"); rascunho em `PRT.notas[sessão]` até salvar ou descartar, zerado em `prtZerar_`. Leitura: `_ageHistorico_` devolve `notas`, `prtDados_` põe em `nt`.
- **Envio sem resposta.** `fotoEnvio` guarda o que foi enviado; se o texto mudar antes do próximo envio, o `id_envio` é novo (o mesmo vale para a evolução, `prtEvoSalvar_`).

## Pacote 21.2.1 — "Montar o meu modelo" de notas (07/12/2026, backend + frontend; Fase 21)

- **Onde mora.** Aba `Modelos_Notas` na Controle (`COLUNAS_MODELOS_NOTAS`: id, nome, blocos, criado_em, atualizado_em, apagado_em), texto literal; `blocos` = JSON `[{k, t}]`. Id `mm-<id_envio>` (o mesmo envio repetido não cria outro). Até `MODELOS_NOTAS_MAX` (20) vivos e `MODELO_BLOCOS_MAX` (15) blocos.
- **Ações.** `profSalvarModeloNotas(s, { id, id_envio, nome, blocos })` cria (`id` vazio) ou edita; `profApagarModeloNotas(s, id)` só marca `apagado_em`. As duas exigem o crachá do profissional (`_ageProf_`), ficam na trava e em `ACOES_DA_AGENDA`.
- **Lista.** `_modelosNotas_(controle, comApagados)`; a leitura (`_ageHistorico_` → `modelos_notas`) e toda resposta de gravação levam os apagados marcados (`apagado: true`) — a tela usa os apagados só para mostrar as notas antigas. Editar um apagado: `codigo: 'sumiu'` com a lista.
- **Notas.** `profSalvarNotas` aceita `modelo` = um dos `NOTAS_MODELOS` ou um modelo próprio (mesmo apagado).
- **Tela.** `prtNotasMeus_(comApagados)` converte para o formato dos modelos prontos; `prtNotasModelo_` procura nos prontos e nos próprios. Na engrenagem (`prtNotasModelosHtml_`), a lista ganha os próprios ("Seu modelo") e o botão `#prtModeloMontar`; o formulário (`prtNotasMontarHtml_`) vive em `PRT.notasModelos.montar` e os campos recebem o texto por `prtNotasPreencher_` (`.value`).

## Pacote 21.3 — Preparação da sessão (07/12/2026, só frontend; Fase 21)

- **Onde.** Primeira aba da página da sessão (`PRT.aba = 'prep'`; `prtAbrirSessao_` sempre abre nela). `prtPrepHtml_(d, s)` usa a sessão realizada anterior (`d.realizadas[i - 1]`); sem ela, "Sem sessão anterior para trazer contexto".
- **Desde a sessão anterior.** Escalas (`PROF_PACIENTE_SEL.escalas`, `data_aplicacao`) e registros de automonitoramento (`PROF_PACIENTE_SEL.automonitoramento`, `data_registro`) com data em (anterior, esta] — **desde o `21.8.1` (`OBS-36`), o Bloco 3 da `Preparação` usa `prtPrepAutoInfo_(ant, s, r)` unindo `dentro(dtEp) || dentro(dtCr)` em `[início(ant), início(s)]` sem duplicar, exibindo chips `Em sessão`, `Episódio: DD/MM/AAAA` e `Registrado em DD/MM/AAAA` quando `dtEp.iso !== dtCr.iso`**; combinados = itens ativos de `PROF_PACIENTE_SEL.lembretes` (`lemOQue_`, `lemRegra_`). A aba Escalas continua com a janela do 21.0 (dia + semana anterior); a Preparação avisa quando listou escala fora dela, e o botão "Ver em Escalas e Inventários" só aparece se houver escala dentro dela.
- **Das notas da anterior.** `prtPrepBlocos_(nt)`: blocos com `p` (Privada) nunca entram; modelo pronto = chaves `summary`, `nextSteps`, `nextSessionThemes` (títulos "Síntese da sessão anterior", "O que ficou para esta sessão", "Temas para retomar"); modelo próprio = todos os não privados com texto. O HTML vai a `PRT_PREP_TEXTOS` e entra nó a nó por `prtPrepPreencher_` → `prtNotaMontar_`; `prtZerar_` limpa.
- **Volta do "Editar" da escala (8.104).** `profEditarEscalaAbrir` põe em `edicaoEscala.volta` a sessão, a aba e o texto não salvo (`PRT.notas`, `PRT.rascunhos`); `profFluxoEncerrar_` lê a volta do fluxo e, depois de `profAbrirPaciente`, `prtVoltarASessao_` reabre a sessão com o texto. A volta morre com o fluxo.

## Pacote 21.4 — Envio da sessão e consentimento de gravação (08/12/2026, backend + frontend; Fase 21)

- **Consentimento.** Aba `Consentimento_Gravacao` (`COLUNAS_CONSENTIMENTO`: id, sigla, resposta `sim`/`nao`, data `AAAA-MM-DD` até hoje, salvo_em, salvo_por). `profSalvarConsentimento(s, sigla, { resposta, data, base, id_envio })`: `base` diferente da atual = `codigo: 'conflito'`; a mesma resposta e data = `sem_mudanca`, sem linha nova; id repetido = `duplicado`. `_consentimento_(controle, sig)` → `{ atual, historico }` (histórico do mais recente; `retirada` quando Não vem depois de Sim). Tela: `prtConsHtml_` no alto de `prtListaHtml_`; campos por `.value`/`.checked` em `prtConsPreencher_`; estado em `PRT.cons`.
- **Envio.** Aba `Envios_Sessao` (`COLUNAS_ENVIOS_SESSAO`). `profEnvioIniciar` confere sessão Realizada, tipo pelo final do nome (`ENVIO_TIPOS`; o tipo que o navegador diz não vale), limite e consentimento; abre o envio retomável (`UrlFetchApp` com `_tokenDoScript_()`, o único `getOAuthToken()` do código) e guarda `{u, total, rec, ...}` no cache por 6 h (`env:<prof>:<id_envio>`). `profEnvioParte` manda ao Drive só a parte que começa em `rec` (parte repetida responde `recebido` sem reenviar; parte do meio precisa ser múltipla de 256 KiB); 308 = continua; 200/201 = arquivo pronto, e a linha é gravada por `_comTrava_` dentro da função (as duas ações ficam fora de `ACOES_COM_TRAVA`: cada parte leva segundos). Falha de rede devolve `codigo: 'falhou'` com `recebido`; envio esquecido pelo cache devolve `expirou`. `profLerEnvio` devolve o texto do TXT ou o arquivo Word/PDF em base64; áudio não. `profRemoverEnvio` marca `removido_em`. Estado da linha: `aguardando_transcricao` (áudio), `texto` (TXT), `anexo` (Word e PDF) — o selo da tela sai dele (`PRT_ENVIO_SELO`).
- **Tela.** `prtEnvioHtml_` (aviso do consentimento, "Escolher arquivo", formatos, lista); `prtEnvioMandar_` lê o arquivo em fatias (`FileReader`) e mostra o progresso na tela de espera (`VMC_MSG_CARGA`, lido por `mostrarLoading`); depois de falha, "Continuar o envio" usa o mesmo arquivo (`PRT.envio.pend`); `prtEnvioZerar_` em `prtZerar_`, `prtAbrirSessao_` e `prtVoltarLista_`.
- **Leitura.** `_ageHistorico_` devolve `envios` (por sessão, sem os removidos) e `consentimento`; essa leitura não usava o lote (como as evoluções e as notas); desde o 21.4.2 usa (`_loteProntuario_`).
- **Exclusão.** `_excluirPlano_` conta `ficam.envios` (sessões com arquivo) e `ficam.consentimento`, que entram em `fica_algo`.
- **Medição (08/12/2026).** Um pedido ao `doPost` publicado aceitou 51.380.246 bytes e não respondeu com 53.477.398 (o Google não recusa: o pedido fica parado e cai); os 7 áudios reais dele (128 kbps, 960.000 bytes por minuto, média de 52,3 MB e 54 min) não cabem num pedido e passaram todos em partes de 8 MiB; 5 deles foram montados no Drive com md5 igual ao original.

## Pacote 21.4.1 — Texto do Word e do PDF (09/12/2026, backend + frontend; Fase 21)

- **Ação.** `profExtrairEnvio(s, sigla, id)` (118 no `doPost`; crachá; fora de `ACOES_COM_TRAVA`, no molde do `profEnvioParte`; em `VMC_ACOES_GRAVACAO`): só Word e PDF do paciente, não removidos; arquivo que já tem `texto_id` responde a lista sem converter. Fora da trava: `_envioLimparTemporarios_(pasta)`, contagem de páginas do PDF (`_envioPdfPaginas_`, padrão `/Type /Page` nos bytes, melhor esforço) e `_envioExtrairTexto_` (`files.copy` com `mimeType` Google Docs e `ocrLanguage=pt` na mesma pasta → `export text/plain` → `DELETE` no `finally`; recusado o `DELETE`, `setTrashed`); o texto vira `<nome do original>_texto.txt` na mesma pasta. Dentro de `_comTrava_`: `_ageAba_(…, true)` (as colunas nascem), `_ageEsquecer_`, releitura e `_ageGravar_` de `estado: 'texto'`, `texto_id` e `texto_paginas`; removido ou já ligado no meio = o `.txt` novo vai para a lixeira. Sem texto (falha da API ou só espaços): `codigo: 'sem_texto'`, nada gravado.
- **Pedidos ao Drive.** `_envioDriveApi_(metodo, url, corpo)` (token por `_tokenDoScript_`); o log só recebe `_envioLogSeguro_` com o código HTTP. `ENVIO_TEMP_NOME = 'temporario_extracao'`, `ENVIO_TEMP_SOBRA_MS` = 10 min, `ENVIO_PDF_PAGINAS_TEXTO = 80`.
- **Leitura.** `profLerEnvio(s, sigla, id, modo)`: `modo: 'texto'` devolve o texto do TXT ou o `.txt` tirado (`codigo: 'sem_texto'` sem ele); sem `modo`, como no 21.4. `_enviosSessao_` acrescenta `com_texto`, `paginas` e `parcial` (PDF com texto e mais de 80 páginas); `texto_id` e `arquivo_id` não saem.
- **Tela.** `prtEnvioItemHtml_`: Ver texto quando `com_texto`; Word/PDF sem texto mostram a linha e o botão "Tirar o texto" (`prtEnvioExtrair_`); `parcial` mostra a linha das 80 páginas. `prtEnvioMandar_` chama `prtEnvioExtrair_` depois do envio concluído de Word ou PDF (espera "Tirando o texto do arquivo…" por `VMC_MSG_CARGA`); "Arquivo enviado." só depois da extração; falha deixa a mensagem do servidor.
- **Medição (09/12/2026, `..\VMC-offline\medida_21_4_1\MEDIDA.md`).** Word .docx e .doc inteiros até 200 páginas (2,5–3,3 s); PDF com texto de 30 páginas 3 s; PDF escaneado de 30 páginas 17,5–18,6 s com OCR certo; **PDF de 90 (escaneado) e de 150 páginas (com texto): só P01 a P80**. Prova no HEAD com o Google de verdade (conta Z143): os cinco arquivos com o texto esperado, 150 páginas = `parcial`, nenhum temporário na pasta; extração do escaneado de 30 páginas 29 s pelo `doPost`.

## Pacote 21.4.2 — Leituras do Prontuário em lote (09/12/2026, só backend; Fase 21; débito 8.106)

- **Origem.** Pedido do Manus `..\MANUS\PEDIDO_DEBITO_8_106_LOTE_PRONTUARIO_2026-12-08.md` (medir antes; construir só se valer), "execute até o fim" do usuário.
- **Mudança.** `profLerAgenda(s, de, ate, siglaPaciente)`: com `siglaPaciente`, `_loteCom_(alvo.controle, _loteProntuario_(), function () { return _ageHistorico_(...); })`. Nenhum motor novo, nenhuma ação nova (118), nenhuma gravação dentro desse lote. As seis abas chegam por `_ageAba_` → `_ageLer_` → `_lembretesLer_` → `_loteTomar_`; com menos de duas abas existindo, não há pedido. `LOTE_LIGADO = false` volta ao aba por aba; falha da Sheets API cai na leitura de sempre.
- **Medida (conta descartável, `doPost` de `profLerAgenda { siglaPaciente }`, 24 sessões, 12 evoluções, 12 notas, 2 modelos, consentimento, 3 envios).** Antes do código, embrulhando `_ageHistorico_` na hora (2 × 30 + 30, alternado): mediana 2.172 e 2.515 ms → 814 e 721 ms. No código publicado (30 + 30, `LOTE_LIGADO` desligado × ligado): 1.829 → 727 ms. Respostas iguais (fora a hora) 90/90. No navegador, a leitura inteira levou 2,2–2,6 s (com os ~2 s fixos do Google).
- **Testes.** `scripts/testes/backend_21_4_2.js` (17 provas; cria `SpreadsheetApp.flush`, que o arnês base não tem — sem ele o lote cai em silêncio). Prova real `..\PACOTE_21_4_2_real.js` (8/8 em 390 e 1280).

## Pacote 21.4.3 (1C.1) — Rascunhos de Notas (Detalhado) e Evolução CFP com IA (16/12/2026, backend + frontend; Fase 21)

- **Ações.** `profGerarNotasIA` e `profGerarEvolucaoIA` (120 no `doPost`; crachá obrigatório; em `ACOES_SO_LEITURA` e `VMC_ACOES_PESADAS`; fora de `ACOES_COM_TRAVA` e `ACOES_PUBLICAS`). Nenhuma gravação automática em planilha: o retorno é rascunho em memória até o profissional revisar e clicar em Salvar.
- **Motor IA (`_iaChamarGemini_`).** Chama `gemini-3.5-flash-lite` com `GEMINI_API_KEY` no cabeçalho `x-goog-api-key`, `thinkingLevel: 'MINIMAL'`, `responseMimeType: 'application/json'` e `responseJsonSchema`. Bloqueia execução se `_TRAVA_ATIVA_` estiver ligada; log de erro HTTP via `_envioLogSeguro_`. `_iaDetectarFonte_` distingue `MEET_EXPORT_FULL` (citações restritas ao bloco final com timestamps `HH:MM:SS`) de `SESSION_TEXT`. Cache duplo (`ia:env:` e `ia:hash:`, 1800 s) com idempotência por `id_envio`.
- **Regras clínicas e de sigilo.** Notas gera sempre no nível `DETALHADO` (sem seletor Conciso/Equilibrado) apenas para blocos públicos vazios (`_iaTextoParaNotasHtml_` escapa `& < >` antes de `<b>`/`<ul><li>` e passa por `_notasHtml_`); blocos já preenchidos ou marcados como `Privada` ficam intocados. Evolução (`CFP 001/2009`, 3ª pessoa impessoal) filtra rigorosamente `b.p === true` antes de serializar `publicNotes`.
- **Tela.** `Envio da sessão` exibe `#prtEnvioIA` ("Texto da sessão pronto para gerar rascunhos com IA:") quando há envio `texto`; `Notas da sessão` tem o botão `#prtNotasGerarIA` ("Gerar notas com IA") e o selo `.prt-ia-selo` ("Rascunho IA", preservado em `prtNotasModeloUsar_`); `Evolução Profissional` tem `#prtEvoGerarIA`, o aviso `#prtEvoAvisoIA`, rolagem para o topo do aviso (`#prtEvoAvisoIA`) e confirmação inline `#prtEvoConfirmaIA` antes de sobrescrever rascunho não salvo.
- **Testes.** `scripts/testes/backend_21_4_3.js` (22 provas; contagem `120` atualizada em 23 suítes e `leitura` em `backend_18_10a.js` T7); `..\PACOTE_1C_1_fluxo.js` (`12/12` em `390` e `1280`); prova no HEAD (`provar21_4_3`) e no publicado (`..\PACOTE_21_4_3_real.js`: `390` 8/8 e `1280` 5/5 com Gemini real).

## Pacote 21.4.4 (1B) — Barra Rich-Text nas Notas e Evolução, privacidade, modo focado e trava CFP (16/12/2026, backend + frontend; Fase 21)

- **Sanitização no servidor (`Código.js`).** Mantidas as 120 ações no `doPost`. Adicionados `NOTAS_CORES`, `NOTAS_GRIFOS`, `_notasUrlSegura_` (`https://`, `http://`, `mailto:` sem caracteres de controle/aspas/`<`/`>`) e `_limparRicoHtml_(v, modoNotas)` com pilhas booleanas (`pilhaSpan`, `pilhaA`) para nunca deixar tag órfã. `_notasHtml_` aceita as 11 ferramentas (inclui `<u>`, `<s>`, `<ol>`, `<blockquote>`, `<a href>`, `<span data-cor>` e `<mark data-grifo>`); `_evoHtml_` aceita apenas os 8 controles formais CFP (exclui `span` e `mark`). `profSalvarEvolucao` aplica `_evoHtml_` somente quando o campo contém `<`, preservando texto puro e prefixos `=` literais intactos; `_iaHtmlParaTextoPlano_` quebra linha em `</blockquote>`.
- **Cabeçalho da sessão e switches (`index-dev.html`).** Acima das abas, `prtSessaoHtml_` traz os interruptores `#prtSwDados` ("Dados do paciente", ligado por padrão; quando desligado substitui nome/identificadores no DOM por `************************`, zero `filter: blur()`) e `#prtSwFoco` ("Modo focado", `data-prt-foco="1"` no `<html>`, `opacity: 0; pointer-events: none` em `#topbar`, `← Voltar` e `.prt-nav` sem layout shift; desliga ao sair da sessão).
- **Motor Rich-Text compartilhado e cabeçalho acoplado.** `prtBarraRicaHtml_(alvoId, modo)` + `prtRicoMontar_` (`DOMParser` + nós DOM seguros) / `prtRicoSerializar_` servem às duas abas: 11 controles (`3` grupos `6 | 3 | 2`, com popovers de Cor, Grifo, Link e Marcador clínico usando 11 símbolos SVG `#i-rt-*`) em Notas; cabeçalho acoplado discreto (`.prt-rt-evo`, 8 controles em linha única também a `390px`, sem cores/grifos) em Evolução, com serialização limpa em `prtEvoTexto_` e leitura segura nó a nó em `prtEvoDocPreencher_`.
- **Trava ética CFP 001/2009.** `prtEvoPendenciasCfp_()` exige nome completo e `anamnese.data_nascimento`; quando pendente ou quando `PRT.evoRevisar[s.id]` estiver pendente após `Gerar evolução com IA`, exibe `#prtEvoAlertaCfp` / `#prtEvoAlertaRevisao` + `#prtEvoSeloRevisar` ("A revisar pelo profissional"), desabilita `#prtEvoCopiar` e `#prtEvoExportar` e oferece `#prtEvoIrDados` ("Completar dados do paciente") / `#prtEvoConfirmarRevisao` ("Confirmar revisão"), sem bloquear `Salvar evolução`.
- **Testes.** `scripts/testes/backend_21_4_4.js` (`9/9` provas) e `61/61` suítes Node aprovadas (`backend_16_11.js`, `backend_21_2.js` D2, `backend_21_2_1.js`, `backend_21_4_3.js` ajustadas); `validar_index_dev.py` OK (`hex: 0`, `rgba: 24`, `emoji: 0`, `funções sem chamada: 0`)

## Pacote 21.4.5 (1C.2) — Google Meet REST API v2, consentimento nas salas futuras, troca de conta em 1 toque e IA em segundo plano (-50%) (16/12/2026, backend + frontend; Fase 21)

- **Google Meet REST API v2 e Agenda (`Código.js`).** `123` ações no `doPost` (`profEnviarLinksNovos`, `profBuscarMeetSessao`, `profConsultarBatchIA`; `profSalvarConsentimento` fora de `ACOES_COM_TRAVA`). `appsscript.json` e `GCAL_ESCOPOS` incluem `https://www.googleapis.com/auth/meetings.space.created`; `autorizarGoogleMeet` libera o escopo do dono em 1 clique no editor. `_meetCriarSala_` cria salas em 3 níveis (`auto` conforme `_consentimentoSim_` → retry `OFF` → fallback `conferenceData.createRequest`), gravando `meet_space`, `meet_link`, `meet_auto` e `meet_sinc` em `Sessoes` antes do evento; `_calEvento_` envia sempre `location = meet_link`.
- **Consentimento nas salas futuras e troca de conta (`Código.js` + `index-dev.html`).** Alterar consentimento sincroniza sessões on-line futuras via PATCH (`_meetSincConsentimentoPaciente_`); falha ou conta desconectada grava `meet_sinc` (`pendente_sim` / `pendente_nao`), reprocessado em `enviarAvisosSessao_` (`_meetSincPendentes_`), e mostra alerta obrigatório `#prtConsAlertaMeet` ao mudar `Sim → Não`. Troca de conta Google gera salas novas mantendo `meet_troca = 'pendente'` sem e-mail automático, exibindo `#calAvisoLinksNovos` + `#ageContaBtnLinksNovos` para envio em 1 toque (`profEnviarLinksNovos` + `MSG_PADRAO.novo_link`, máx. 15 na chamada e resto no gatilho).
- **Importação do Meet e IA Batch -50%.** `profBuscarMeetSessao` (`#prtEnvioBuscarMeet`) lê `smartNotes` / `transcripts` (export `text/markdown` preservando timestamps `HH:MM:SS`, fallback `event.attachments` e `transcriptEntries`) e salva `.txt` em `Envios_Sessao/<sigla>`. `#graCfgIaModo` define padrão (`agora` vs `segundo_plano`); seletores `#prtNotasModoAgora`/`#prtNotasModoBatch` e `#prtEvoModoAgora`/`#prtEvoModoBatch` submetem à Gemini Batch API (`:batchGenerateContent`), gravam na aba `Fila_IA` (14 colunas, em `_loteProntuario_` [7 abas] e `_excluirPlano_` [`fica_algo`]) e recolhem sob demanda (`profConsultarBatchIA`) ou no gatilho (`_iaRecolherBatches_`), preservando blocos manuais e `Privada`.
- **Testes.** `61/61` suítes Node (`backend_21_4_5.js` `26/26`), `validar_index_dev.py` OK, Playwright `..\PACOTE_1C_2_fluxo.js` (`390` e `1280`), 3 varreduras sem falhas, Portões verdes (`912ed2e`), prova no HEAD (`provar21_4_5`: `ok: true`) e no publicado (`..\PACOTE_21_4_5_real.js` contra `@120`: `390` `10/10` e `1280` `5/5`).

## Pacote 21.4.6 (1A) — Motor Psicométrico v2, `item_27..item_36`, ASRS-18 e débito `8.89` (16/12/2026, backend + frontend; Fase 21)

- **Backend autoritativo e extensão de colunas (`Código.js`).** Mantidas as `123` ações no `doPost`. `HEADERS_ESCALAS` e `COLUNAS_LEITURA_ESCALAS` passam a incluir `item_27..item_36` (DERS 36 itens completa no armazenamento, leitura e edição); `profCriarEscala` passa a chamar `_garantirColunas_(aba, HEADERS_ESCALAS)`. Em `salvarEscala`, o servidor passa a recalcular `_escoresDaEscala_(dados, itens)` antes de gravar (`_escalasCamposComuns_` + `escores: calc.campos` na resposta), eliminando divergência entre cálculo do navegador e do servidor (débito `8.89`).
- **Motor Psicométrico v2 e direção do escore (`index-dev.html`).** As 40 escalas em `ESC_ESCALAS` recebem `tipoInstrumento: 'escala_padronizada'` e `direcaoEscore` (`maior_pior`, `maior_melhor`, `neutro`), além de direção explícita em `PANAS.subescalasMeta`. O motor puro determinístico (`escSeriesPsicometricas_`, `escClassificarDelta_`, `escMudancaDeFaixa_`, `escCalcularIndicadoresSerie_`, `escIndicadoresDaAplicacao_`, `escDeltaSinal_`, `escChipsPsicoHtml_`) computa baseline (1ª aplicação), delta vs aplicação anterior e vs 1ª, mudança de faixa e sequência de melhora/piora. Os chips `.esch-psico-chips` / `.escp-psico-resumo` / `.prt-prep-psico` são renderizados estritamente quando `ESC_HIST_STATE.visaoProfissional === true` (zero exposição na visão do paciente). `escEnviarEscala` e `escMostrarResultado` sincronizam os valores com `resp.escores`.
- **Correção da `ASRS-18` e `fontes.json`.** `ESC_ESCALAS['ASRS-18']` ganha `triagemSintomas` (6 ou mais sintomas frequentes por domínio conforme Mattos et al. 2006) e ficha/referências atualizadas com corte brasileiro 21 (Leite 2011) com ressalva; `escRrBlocoTriagemSintomas_` renderiza `.rr-card` / `.rr-triagem-fonte` na tela de resultado; `docs/escalas/fontes.json` anotado com `exige_pagina: true` e conferido no PDF (`42` registros, `0` falhas).
- **Testes.** `60/60` suítes Node (`backend_21_4_6.js` `18/18`), `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`, `conferir_fontes_pdf.py` `42/0`, `conferir_tamanho_claude_md.py` (`48021` <= `50000`), `validar_index_dev.py` OK, Playwright `..\PACOTE_1A_fluxo.js` (`13/13` em `390` e `1280`), Portões e Pages verdes em `main` (`8872536`, tag `v21.4.6`), `provar21_4_6` no HEAD (`ok: true`), `vmc_fumaca.js` OK (`57` chaves) e prova real `..\PACOTE_21_4_6_real.js` contra `@121` (`390` `12/12` e `1280` `12/12`, conta `Z143` limpa via `limpar14_3`).


## Pacote 21.4.7 (1C.3) — Captura universal Opus 24 kbps, transcrição diarizada, visualizador interativo, cabeçalho acoplado nas Notas e expurgo de 7 dias para colegas (16/12/2026, backend + frontend; fecho da Onda 1)

- **Backend de transcrição de áudio (`Código.js`).** `125` ações no `doPost` (`profTranscreverAudioIA`, `profSalvarTranscricaoEnvio`; ambas com crachá, fora de `ACOES_COM_TRAVA`, em `VMC_ACOES_GRAVACAO`; `profTranscreverAudioIA` em `VMC_ACOES_PESADAS`). `COLUNAS_ENVIOS_SESSAO` (`17` colunas: + `diarizacao_id`, `transcrito_em`, `audio_expurgado_em`) e `COLUNAS_FILA_IA` (`16` colunas: + `envio_id`, `gemini_file_name`). `_iaUploadDriveParaFilesApi_` lê o áudio do Drive via `Range` de `8 MiB` (`_tokenDoScript_()`) e envia por upload resumível à `Files API` do Gemini (`_iaAguardarFilesApi_`), executando `gemini-3.5-flash-lite` com `responseJsonSchema` (`_iaSchemaTranscricaoAudio_`) no modo `agora` ou `segundo_plano` (Batch `-50%`). `_iaConsultarUmBatch_` e `_iaRecolherBatches_` reenviam automaticamente áudio pendente após `IA_BATCH_REENVIO_HORAS = 36` (`_iaHorasDesde_` aceita `HH:mm` e `HH:mm:ss`) antes da expiração de `48h` da `Files API`, ou revertem `Envios_Sessao.estado` para `aguardando_transcricao` se falhar. `_iaPersistirTranscricaoDrive_` grava `<base>_texto.txt` e `<base>_diarizacao.json`, enviando versões anteriores para a lixeira em edições/inversões (`profSalvarTranscricaoEnvio`). `profLerEnvio(..., 'texto')` devolve `texto` e `diarizacao` mantendo o bloqueio do binário do áudio sem `modo`.
- **Higiene automática de áudio (`_envioLimparAudiosColegas_`).** Executada em `monitorarPing_()` (`ENVIO_EXPURGO_DIAS = 7`): remove via Drive v3 o áudio bruto de colegas transcrito há `>= 7` dias corridos SOMENTE após confirmar `texto_id` não vazio, gravando `audio_expurgado_em` e preservando texto e diarização; **nunca** remove áudios do dono (`_calDoDono_(pid) || sigProf === 'VMC' || pid === 'PROF_VMC'`).
- **Captura local, `IndexedDB`, visualizador `.prt-diar` e cabeçalho acoplado nas Notas (`index-dev.html`).** Captura `Opus mono 24 kbps` (`MediaRecorder`, `timeslice: 5000`) com 4 entradas (`Capturar sessão on-line` via `getDisplayMedia` + `getUserMedia` em `AudioContext`, `Capturar sessão presencial`, `Ditado pós-sessão`, `Escolher arquivo` / `Buscar transcrição do Meet`), persistência offline em `IndexedDB` (`vmc_captura_audio_v1`, store `capturas`), banner de recuperação pós-queda `#prtCapRecup` e nota D39 Zoom/WhatsApp. Visualizador `#prtDiar` traz estatísticas `Paciente % · Profissional % · Silêncio %`, filtro `#prtDiarBusca`, `#prtDiarInverter`, alternância de falante por turno, edição inline + `#prtDiarSalvar`, Copiar e Exportar TXT. CSS unificado `.prt-rt-wrap,.prt-rt-evo` acopla os `11` controles do editor Rich-Text sobre cada caixa de **Notas da sessão** em linha única (inclusive a `390px`), igual ao padrão da Evolução (`8` controles).
- **Testes.** `61/61` suítes Node (`backend_21_4_7.js` `18/18`), `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`, `validar_index_dev.py` OK, `PACOTE_1B_fluxo.js` (`14/14` em `390` e `1280`), `PACOTE_1C_3_fluxo.js` (`24/24` em `390`, `26/26` em `1280`), Portões verdes (`aed3c3a`), `@HEAD` `provar21_4_7` (`ok: true`, incluindo `expurgo_ok`), `@122` `ping` `21.4.7`, `vmc_fumaca.js` OK (`57` chaves) e `PACOTE_21_4_7_real.js` (`390` `5/5`, `1280` `8/8`, conta `Z143` limpa via `limpar14_3`).

## Pacote 21.5 — Anotações Complementares e Arquivos do Paciente (16/12/2026, backend + frontend; Fase 21)

- **Ações e contratos (`Código.js`).** `VERSAO_PACOTE = '21.5'`; `131` ações no `doPost` (`+6`: `profSalvarAnotacaoComp`, `profExcluirAnotacaoComp`, `profRemoverArqComp` em `ACOES_COM_TRAVA`; `profArqCompIniciar`, `profArqCompParte`, `profLerArqComp` fora da trava — `profLerArqComp` também em `VMC_ACOES_PESADAS`, retorno binário seguro sem expor `arquivo_id` nas listagens). Abas novas na Controle: `Anotacoes_Comp` (`11` colunas, versionamento `substitui`, flag `privada`, exclusão lógica `apagado_em`, conflito retornando `atual_id` na ponta da cadeia) e `Arquivos_Comp` (`12` colunas, upload retomável `8 MiB` até `25 MB` em `Arquivos_Paciente/<sigla>` no Drive para `.pdf/.doc/.docx/.txt/.jpg/.jpeg/.png/.webp`, `5` categorias `receita|teste|escala|informativo|outro`, sem exigir consentimento de gravação).
- **Lote e retenção CFP.** `_loteProntuario_()` passa a ler `9` abas (incluindo `Anotacoes_Comp` e `Arquivos_Comp`; `12` abas desde o `21.7`); `_ageHistorico_` devolve `anotacoes_comp` e `arquivos_comp` ativos; `_excluirPlano_` retém pacientes com anotações ou arquivos complementares (`fica_algo = true`). Zero vazamento nos endpoints do paciente no `21.5` (**desde o `21.8.1 / OBS-35`, `Anotacoes_Comp` continua `100%` privada do profissional e `Arquivos_Comp` ganha `13ª` coluna opt-in `compartilhado_paciente` com default estrito `'Nao'`, liberando ao paciente autenticado via `lerMeusArquivosComp`/`lerMeuArqComp` somente arquivos marcados `'Sim'` e não removidos, sem jamais expor `arquivo_id`**).
- **Tela (`index-dev.html`).** Cartão Prontuário recebe segunda entrada `#prtBtnAnotacoes` ("Anotações Complementares") abrindo `PRT.vista === 'anot'` com `#prtSwDados` (`****`), editor Rich-Text acoplado (`prtBarraRicaHtml_('prtAnotTxt', 'notas')`, `11` controles), selo `Privada — fora do prontuário`, resolução de conflito via `atual_id`, envio retomável em `5` categorias + `Abrir` + `Remover da lista`.
- **Testes.** Suítes Node completas (`backend_21_5.js` `29/29`, `backend_21_4_2.js` `17/17`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` (`RESULTADO: OK`), `PACOTE_21_5_fluxo.js` (`22/22` em `390` e `1280`), `FECHO_varredura.js` OK, `@HEAD` `provar21_5` (`ok: true`, `lote_abas: 9`), `@123` `ping` `21.5`, Portões e Pages verdes (`56d31ba`, tag `v21.5`), `vmc_fumaca.js` OK (`57` chaves) e `PACOTE_21_5_real.js` (`390` `9/9`, `1280` `9/9`, `Z143` limpa com `sobras: 0`).


## Pacote 21.5.1 — Transcrição do Meet limpa em turnos e telas da sessão no padrão HumanTrack (16/12/2026, backend + frontend; Fase 21)

- **Parser do Google Meet e reparo de legados (`Código.js`).** `VERSAO_PACOTE = '21.5.1'`; mantidas `131` ações no `doPost` (`0` novas) e `0` colunas novas nas planilhas. `_meetParseMarkdown_(md, nomeProfissional)` descarta notas rápidas/completas, pesquisas Qualtrics, boilerplates do Gemini e âncoras `{#HH:MM:SS}` / `([HH:MM:SS](#...))` de exports de 3 ou 2 abas e entradas inline `[HH:MM:SS]`, separando turnos (`origem: 'meet'`, `silencio_pct: 0`, `"Silêncio —"`) pelo nome completo cadastrado do profissional (`_profNomeCompleto_`). `profBuscarMeetSessao` já salva o texto limpo e persiste `diarizacao_id` + `texto_id`; `profLerEnvio`, `profSalvarTranscricaoEnvio` e `_iaLerTextoSessao_` detectam importações legadas (`_meetEhImportacao_`) e aplicam reparo on-the-fly (`reparo_meet: true`) sem alterar planilhas em leituras.
- **Metadados de blocos em Notas.** `profSalvarNotas` aceita e higieniza `o` (`'ia' | 'manual' | 'editado'`, ou `''` omitido ao gravar) e `tg` (lista única até `8` tags de até `30` caracteres cada, sem `<`/`>`), trafegando dentro do JSON já existente de `blocos`.
- **Tela da sessão no padrão HumanTrack (`index-dev.html`).** Ordem das abas com sublinha inferior: `Preparação · Escalas e Inventários · Transcrição · Notas da sessão · Evolução Profissional`. Cabeçalho `.prt-sessao-topo` une `← Voltar` + `#prtSwFoco`, título `Sessão online/presencial · dd/mm HH:MM` com selo de modalidade e `#prtSwDados`. Aba `Transcrição` (`key = 'envio'`) traz selo `#prtTrSelo`, auto-abertura da transcrição mais recente, captura recolhida atrás de `#prtTrNovaCaptura`, timestamps curtos `M:SS`, textareas sem borda com auto-altura, `Silêncio —` + `#prtDiarSilNota`, `#prtTrExcluir`, texto não diarizado formatado em DOM (`prtTextoFormatadoMontar_`, zero `<pre>`, sem `max-height` fixo `360px`/`460px`) e zero Notas do Meet. Botão unificado `"Gerar com IA ▾"` / `"Transcrever áudio ▾"` (`prtBotaoMenuIAHtml_`) oferece `Gerar agora` e `Em segundo plano (-50%)`. Notas trazem `"Geradas com o modelo ... · Trocar modelo"`, selos `Gerado por IA` / `Editado` / `Manual`, switch `Privada` + `#i-info`, menu `⋯` (`Renomear`, `Subir`, `Descer`, `Excluir`) e `+ Adicionar tag`. Editor da Evolução exibe `<dl class="prt-evo-ident">` e `"Gerar com IA ▾"`.
- **Testes.** Suítes Node completas (`backend_21_5_1.js` `10/10`, `backend_21_4_5.js` `26/26`, `teste_escores.js` e `teste_fontes.js` OK), `validar_index_dev.py --depois` OK, `PACOTE_21_5_1_fluxo.js` (`17/17` em `390` e `1280`), `FECHO_varredura.js` exit `0`, prova no `@HEAD` `provar21_5_1` (`ok: true`), deploy `@124` (`ping` `21.5.1`), Portões e Pages verdes (`b9b71b1`, tag `v21.5.1`), `vmc_fumaca.js` OK e `PACOTE_21_5_1_real.js` (`390` `7/7`, `1280` `7/7`, `Z143` limpa com `sobras: 0`).

## Pacote 21.5.2 — Correção das Abas da Sessão, Layout HumanTrack da Transcrição e Higienização Completa do Google Meet (16/12/2026, backend + frontend; Fase 21)

- **Barra das 5 abas da sessão (`index-dev.html`).** `.prt-abas.fin-abas` e `.prt-abas.fin-abas .fin-aba` sobrepõem `.fin-abas`/`.fin-aba` (linhas ~4615 e ~5002) com `display: flex; flex-wrap: nowrap; overflow-x: auto`, `border-top/right/left: 0`, sublinha inferior de `2px` (`var(--c-action)`, `font-weight: 600`) na aba ativa e remoção do ícone `#i-lock` isolado da 5ª aba (`Evolução Profissional`), mantendo as 5 abas uniformes (`>= 44px`) em linha única. `#sec-prof-prontuario` passa a `max-width: 1040px` no desktop.
- **Layout HumanTrack da aba `Transcrição` (`index-dev.html`).** Transcrição diarizada ativa renderiza `#prtDiar` diretamente sem cartão `.prt-envio-item` externo duplicado (outros anexos da sessão ficam em `.prt-envio-outros`). Card superior `<dl class="prt-diar-dl">` exibe 3 colunas (`Você` / nome do paciente mascarável por `prtSensivel_` / `Silêncio`, com `—` + `#prtDiarSilNota` no Meet) e rodapé fino à direita com `#prtDiarInverter`. Barra enxuta em linha única reúne `Captura de dd/mm/aaaa HH:MM` (`#prtDiarQuando`), `#prtDiarBusca`, toggle visual `#prtDiarOcultarCurtas` (`Ocultar escutas curtas (Uhum/Hm)`, sem sujar dados), `#prtDiarSalvar` (visível só quando `diarSuja`), `#prtDiarCopiar`, `#prtDiarExportar` e `#prtTrExcluir`. Turnos `.prt-diar-turno` sem moldura (`gap: 18px`) trazem `M:SS`, pílula `Você ▾` / `<Nome curto> ▾`, lápis discreto e corpo `.prt-diar-fala` em modo leitura limpo abrindo `<textarea class="prt-diar-txt">` autoajustável apenas no turno em edição (`PRT.envio.editTurnoIdx`). `prtTextoFormatadoMontar_` formata linhas isoladas de horário (`HH:MM` / `HH:MM:SS`) em textos não diarizados (PDF/Noa) como marcadores `.prt-tr-ts`.
- **Higienização completa e preservação das 3 guias do Google Meet (`Código.js`).** `VERSAO_PACOTE = '21.5.2'`; mantidas `131` ações no `doPost` (`0` novas) e `0` colunas novas. `_meetDesescaparMd_` remove escapes Markdown do Google Docs (`\$`, `\.`, `\[`, `\]`, `\(`, `\)`, `\!`, `\+`, `\-`, `\_`, `\*`, `\#`); `_meetLimparInterjeicao_` converte turnos curtos transcritos em cirílico pelo Meet (`Угу.` → `Uhum.`, `М.`/`M.` → `Hm.`, `Так.` → `Tá.`, `А.`/`A.` → `Ah.`, `У.` → `Hum.`) tanto em `_meetParseMarkdown_` quanto em `_iaNormalizarDiarizacao_` / `profLerEnvio` (corrigindo sessões já importadas); `_meetExtrairResumoNotas_` extrai e higieniza `Notas rápidas` e `Notas completas` (ou `Observações` em docs de 2 guias, sem banners Qualtrics/Gemini/Anexos) em `resumo_meet`, devolvido em `profLerEnvio` (`modo: 'texto'`), preservado em `profSalvarTranscricaoEnvio`, renderizado via DOM seguro em `<details class="prt-meet-notas">` e excluído do prompt da IA (`_iaLerTextoSessao_`).
- **Testes.** `67/67` suítes Node (`backend_21_5_2.js` `10/10`, `0` falhas), `validar_index_dev.py --depois` OK (`32372` linhas, `hex: 0`, `rgba: 24`, `emoji: 0`, `funções sem chamada: 0`), `PACOTE_21_5_2_fluxo.js` (`12/12` em `390` e `1280`), `FECHO_varredura.js` exit `0`, prova no `@HEAD` `provar21_5_2` (`ok: true`), deploy `@125` (`ping` `21.5.2`), Portões e Pages verdes (`39f50d4`, tag `v21.5.2`), `vmc_fumaca.js` OK (`57` chaves) e `PACOTE_21_5_2_real.js` (`390` `6/6`, `1280` `6/6`, `Z143` limpa com `sobras: 0`).

## Pacote 21.6 (Onda 2A) — Metas Terapêuticas (GAS — Goal Attainment Scaling) (17/12/2026, backend + frontend; Fase 21)

- **Ações, abas e lote (`Código.js`).** `VERSAO_PACOTE = '21.6'`; `137` ações no `doPost` (`+6`: `profSalvarPlanoGas`, `profRegistrarRespostaGas`, `salvarRespostaGas` em `ACOES_COM_TRAVA` e `VMC_ACOES_GRAVACAO`; `lerMinhasMetas` em `ACOES_SO_LEITURA`; `profSugerirMetasGas`, `profAnalisarGasIa` fora de `ACOES_COM_TRAVA`, em `VMC_ACOES_PESADAS` e `VMC_ACOES_GRAVACAO`). Duas abas novas na `Controle` (texto literal `@`, criadas sob demanda na 1ª gravação): `Planos_GAS` (`15` colunas: `id, sigla, titulo, status, data_inicio, data_alvo, objetivos, problemas, metas_json, analise_json, criado_em, atualizado_em, concluido_em, apagado_em`, mais versionamento em `metas_json[].versoes`) e `Respostas_GAS` (`12` colunas: `id, plano_id, sigla, data, respondido_em, origem, sessao_id, notas_json, observacao_prof, apagado_em, apagado_por`). Ambas entram em `_loteProntuario_()` (agora `11` abas), `_ageHistorico_` (`planos_gas`), `lerDadosPaciente` (`planos_gas`), `listarPacientesDoProfissional` / `profLerFinanceiro` (`metas_gas` enxuto via `_gasDoInicio_`) e `_excluirPlano_` (`ficam.metas_gas` → `fica_algo = true`, retenção documental CFP).
- **Motor psicométrico Kiresuk & Sherman (1968) / Turner-Stokes (2009) (`_gasTScore_`, `_gasCalcularSerie_`).** Escore padronizado `T = Math.round(50 + (10 * Σx_i) / Math.sqrt((1 - ρ)*n + ρ*n²))` com `ρ = 0.3` e pesos iguais `w_i = 1` (`1..5` metas ativas). Linha de base `nivel_inicial ∈ {-2, -1, 0}` (`0` = manutenção/prevenção de recaída, travado após a 1ª resposta na meta), exibindo sempre `T inicial → T atual (ΔT)` para refletir o ganho real desde a partida. Envios parciais aplicam carry-forward explícito da última medição válida (`repetida_anterior: true`, `parcial: true`) apenas nas metas ativas, sem inventar pontos falsos nos gráficos individuais por meta. Comparação de evolução (`Avançou` / `Manteve` / `Regrediu`) estritamente numérica (`nota > base`).
- **Blindagens LGPD/CFP e integração com Plano de lembretes (`?ir=metas`).** Zero link público não autenticado: acesso do paciente exige login (`token`), seja pelo cartão `#cardMetas` (`#sec-menu`) ou pelo destino `?ir=metas` do Plano de lembretes (`ABA_LEMBRETES`, `EMAIL_LEMBRETE.metas`, gatilho 5 min + WhatsApp em `Editar`, cumprimento automático em `_lembretesCumprir_` e encerramento automático em `_gasEncerrarLembretesSeSemAtivo_` quando não resta plano ativo). `lerMinhasMetas` remove no servidor `objetivos`, `problemas`, `analise_json`, `observacao_prof` e todos os números de T-Score; `salvarRespostaGas` mapeia `opcao 0..4 → -2..+2` no servidor e bloqueia planos `status !== 'ativo'`.
- **Assistentes Gemini (`gemini-3.5-flash-lite` + `responseJsonSchema`).** `profSugerirMetasGas` gera rascunhos SMART em 1ª pessoa variando uma única dimensão observável por meta (Bard-Pondarré et al., 2023, Table II), nunca salvando sem revisão humana. `profAnalisarGasIa` opera em modo síncrono (`agora`) ou Batch `-50%` (`segundo_plano` via `ABA_FILA_IA`, `alvo === 'gas_analise'`), recebendo números pré-calculados pelo servidor, proibido de recalcular T-Scores, inventar sexo/idade, tratar meta em carry-forward como recém-respondida ou sugerir prescrição/ajuste medicamentoso (fronteira ética CFP).
- **Superfícies de interface (`index-dev.html`).** Visão global `#profAtalhoMetas` (`#sec-prof-gas`), módulo `#profMod-gas` na ficha do paciente, 3ª aba `Metas` na sessão (`6` abas em linha única: `Preparação · Escalas e Inventários · Metas · Transcrição · Notas da sessão · Evolução Profissional`), delta de metas em `Preparação`, modal `Avaliar em sessão` (`#gasAvalModal`), gráficos SVG nativos acessíveis com tokens `:root` (zero `Chart.js`), interruptor de privacidade `****` (zero `filter: blur`) e fluxo passo a passo do paciente (`#sec-gas-pac`) com 5 frases descritivas sem números `-2..+2`, pulo confirmado e gráficos por degraus (`Partida / Combinado / Além`).
- **Testes.** `68/68` suítes Node (`backend_21_6.js` `35/35` cobrindo os 13 vetores matemáticos e as 15 blindagens), `validar_index_dev.py --depois` OK (`hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`) e Playwright `..\PACOTE_2A_fluxo.js` (`13/13` em `390` e `13/13` em `1280`).
- **Polimento 21.6.1 (17/12/2026, só frontend, tag `v21.6.1`):** `gasSvgTScoreDetalhe_` projeta coluna temporal futura `Alvo dd/mm` proporcionalmente à janela `[data_inicio .. data_alvo]` para preservar a inclinação real da rampa pontilhada até `T = 50`; `.gas-novo-linha` alinha seletor de paciente e botão `+ Novo plano` na mesma linha base em `gasProfGeralHtml_`; `gasSubstituirMetaForm_` permite substituir em 1 clique qualquer meta já avaliada arquivando-a logicamente na gravação e abrindo nova meta destravada na mesma posição (`14/14` em `390` e `1280` no `PACOTE_2A_fluxo.js`).
- **Polimento 21.6.2 (17/12/2026, só frontend, tag `v21.6.2`):** `gasLarguraSvg_` ajusta `viewBox` `1:1` em pixels CSS ao contêiner real (com listener de `resize` e `vector-effect="non-scaling-stroke"`), eliminando ampliação grossa no desktop; `gasCurvaMonotona_` desenha curvas cúbicas monótonas Fritsch-Carlson suaves sem overshoot, com faixas sutis `±1 DP`, losango de `Partida`, legenda `.gas-leg-metas` e datas com ano (`gasDataEixoSvg_`: `DD/MM/AAAA` no desktop e `DD/MM/AA` em virada de ano no mobile).

## Pacote 21.7 (Onda 2B) — Quadros e Materiais Terapêuticos Colaborativos (17/12/2026, backend + frontend; Fase 21)

- **Ações, aba leve e JSON no Drive (`Código.js`).** `VERSAO_PACOTE = '21.7'`; `143` ações no `doPost` (`+6`: `profLerQuadro`, `lerMeusQuadros`, `lerMeuQuadro` em `ACOES_SO_LEITURA`; `profSalvarQuadro`, `salvarMeuQuadro` em `VMC_ACOES_GRAVACAO` e `profGerarQuadroIa` em `VMC_ACOES_PESADAS` + `VMC_ACOES_GRAVACAO`, todas fora de `ACOES_COM_TRAVA` para fazer I/O de Drive ou Gemini fora da trava e confirmar atomicamente em `_comTrava_` com releitura de `revisao_base` + `id_envio`). Aba `Quadros_Clinicos` (`19` colunas leves em texto literal `@`, criada sob demanda na 1ª gravação) entra em `_loteProntuario_()` (`12` abas), `_ageHistorico_`, `lerDadosPaciente`, `listarPacientesDoProfissional` / `profLerFinanceiro` (`_qdrDoInicio_`), `lerMeusLembretes` (`quadros_terapeuticos`) e `_excluirPlano_` (`ficam.quadros_clinicos` → `fica_algo = true`). O JSON completo e `snapshot_antes_paciente` ficam em `Quadros_Clinicos/<sigla>` no Drive (com `CacheService` até `90 KB`, evitando o teto de `50.000` caracteres do Sheets e sem expor `arquivo_json_id`).
- **20 modelos clínicos autorais + Quadro livre, tabelas responsivas e SVG `1:1`.** Catálogo `QDR_CATALOGO_MODELOS` / `QDR_MODELOS` (`20` modelos estruturados com referência primária — Kuyken et al., 2009; Weed, 1968; Clark, 1986; Beck, 2021; Weerasekera, 1996; Ellis, 1991; Ramnero & Torneke, 2008; Martell et al., 2010; Miller & Rollnick, 2013; Wolpe, 1969; D'Zurilla & Nezu, 2007; Spielman et al., 1987; Hayes et al., 2012; Linehan, 2015; Young et al., 2003; Sluzki, 1996 — mais `quadro_livre`, zero cópia da HumanTrack). Suporta modelos tabulares com réguas `0–10` e `0–100` renderizadas em cartões empilhados no `390px` e diagrama SVG `1:1` (`qdrSvgDiagramaHtml_`).
- **Blindagem de autoria, trava `"A revisar"` na IA, múltiplos quadros e ponte CFP.** Três modos de acesso (`privado`, `consultar`, `preencher`): em `preencher`, `_qdrMesclarEnvioPaciente_` carimba `autoria: 'paciente'` no servidor, preserva `100%` dos textos/blocos/arestas/colunas do psicólogo e grava `snapshot_antes_paciente` antes da 1ª resposta. `profGerarQuadroIa` (`agora` ou Batch `-50%` `alvo: 'quadro_ia'`) exclui blocos `Privada` (`b.p === true`), proíbe fechar CID/DSM ou sugerir medicação e cria novo quadro sempre em `privado` + `revisao_ia: 'pendente'` (`codigo: 'revisao_pendente'` bloqueia liberar ao paciente antes da revisão). Múltiplos quadros por sessão/paciente com `Duplicar` e `Arquivar` (arquivar ou sair de `preencher` bloqueia envios com `codigo: 'quadro_fechado'` e encerra lembretes `quadros`). `qdrRegistrarProcedimentoEvo_` acrescenta (append sem duplicar) ao campo `Procedimentos` da Evolução CFP `001/2009`, e `#qdrPacRodapeEtico` exibe o aviso ético + CVV `188` ao paciente.
- **Testes.** `69/69` suítes Node (`backend_21_7.js` `20/20`), `validar_index_dev.py --depois` OK (`36544` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), Playwright `..\PACOTE_2B_fluxo.js` (`16/16` em `390` e `16/16` em `1280`), prova `Z143` `provar21_7` (`ok: true`, `sobras: 0`), deploy `@127` (`ping` `21.7`) e `vmc_fumaca.js` OK.

## Pacote 21.7.1 — Notas com Lente por Abordagem (`1c1-v2`), Troca de Modelo e Regeração IA, Evolução CFP com Escalas/GAS e Higienização Final do Google Meet 3 Guias (17/12/2026, backend + frontend; Fase 21)

- **Prompt de `Notas da sessão` (`Código.js`).** `VERSAO_PACOTE = '21.7.1'`; mantidas `143` ações no `doPost` e `12` abas em `_loteProntuario_()`. `IA_VERSAO_PROMPT` sobe de `'1c1-v1'` para `'1c1-v2'` (invalidando hashes antigos). `profGerarNotasIA` e `profGerarEvolucaoIA` passam a consultar `cacheEnvio` (`ia:env:...`) somente quando `d.forcar !== true`. `_iaGuiaModeloNotas_` injeta a lente teórica de cada abordagem (`TCC`, `ACT`, `ANALISE_COMPORTAMENTO`, `DBT`, `ESQUEMAS`, `SOAP`, `PADRAO` e modelos próprios `21.2.1`) e `_iaGuiaBlocosNotas_` / `_iaPapelBlocoNota_` especificam o papel clínico por chave `k` (`summary`, relato/experiências, conceitualização, intervenções, `nextSteps` em `- **Paciente:** ...` / `- **Profissional:** ...`, e `nextSessionThemes` derivando 3–5 fios em aberto), com proibição literal de placeholders genéricos e sanitização determinística em `_iaSanitizarPlaceholdersNotas_`.
- **Troca de modelo e regeração com IA (`index-dev.html`).** `prtNotasModeloUsar_(gerarIA)` diferencia blocos autorais/protegidos (`Privada`, `Manual`, `Editado` e `+ Nova nota`) de rascunhos puros de IA não editados (`prtNotasEhRascunhoPuroIA_`), descartando rascunhos IA do modelo antigo (sem empilhá-los como `livre: true`) e limpando rascunhos IA nas chaves compartilhadas ao trocar abordagem. Quando há texto na aba `Transcrição`, `prtNotasModelosHtml_` exibe `"Usar modelo e gerar com IA"` (`#prtNotasUsarGerar`, `forcar: true`) e `"Só aplicar estrutura"` (`#prtNotasUsar`). `prtNotasHtml_`, `prtNotasGerarIA_` e `prtAplicarNotasIA_` aceitam sobrescrever blocos `!b.p && (vazio || o === 'ia')` (tanto em `Gerar agora` quanto ao recolher Batch `-50%` em `prtBatchConferir_`), exibindo `"Regerar com IA"` + confirmação inline `#prtNotasConfirmaIA` quando todos os blocos elegíveis já têm rascunho IA.
- **`Evolução Profissional` CFP (`Código.js` + `index-dev.html`).** `profGerarEvolucaoIA` expande a regra de `"registro"` para 1 parágrafo clínico formal (2–4 frases em 3ª pessoa integrando enquadre + apresentação geral e engajamento observados, com fallback de 2 frases em `_iaEvoFormatar_`) e injeta `_iaMedidasObjetivasSessao_` (`objectiveMeasures`: escalas padronizadas e avaliações GAS da janela da sessão, sem `observacao_prof`, `problemas`, `analise` nem blocos `Privada`) no `payloadEvo` e no `inputHash`. Na tela, `.prt-rt-evo:not(:focus-within):not(.prt-rt-pop-aberto) .prt-nota-ferr` recolhe as 5 barras Rich-Text fora de foco mantendo `min-height: var(--hit-min)` (`44px`) em foco e com popover aberto (`prtRtPopAbrir_`/`prtRtPopFechar_`), com `min-height: 84px` em `registro` e `140px` em `evolucao`.
- **`Transcrição` e Google Meet 3 guias (`Código.js` + `index-dev.html`).** `_meetLimparInterjeicao_` limpa alucinações fonéticas em cirílico (`\u0400-\u04FF`) e tailandês (`\u0E00-\u0E7F`) isoladas e inline no meio de frases em `pt-BR`, descartando turnos vazios sem colar o nome do falante no turno anterior (`_meetParseMarkdown_`). `_meetLimparLinhaNota_`, `_meetHigienizarBlocoResumo_` (também aplicado retroativamente em `_iaNormalizarDiarizacao_`), `_meetExtrairResumoNotas_` e `prtTextoFormatadoMontar_` removem `##` vazios, `Sessão de Psicoterapia - ...`, datas `"dez. 16, 2026"`, rodapés `Anexos [...]` / `Registros da reunião [...]`, URLs de links `[texto](https://...)`, checkboxes `- [ ]` e `***avalie a nova guia...`, aplicando máscara `****` (`prtMascararNomePacienteTexto_`) ao nome do paciente nas notas do Meet quando `#prtSwDados` está desligado. `profBuscarMeetSessao` preserva o Markdown bruto em `arquivo_id`, grava o texto limpo em `texto_id`/`diarizacao_id` e devolve `{ envio_id, texto, diarizacao, resumo_meet }` para abertura imediata em `prtEnvioBuscarMeet_`.
- **Testes.** `67/67` suítes `backend_*.js` (`backend_21_7_1.js` `12/12`, `0` falhas), `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`, `conferir_entrega_16_5.py --so-gabarito` OK, `validar_index_dev.py --depois` OK (`36663` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` OK, Playwright `..\PACOTE_21_7_1_fluxo.js` (`12/12` em `390` e `12/12` em `1280`, claro e escuro), deploy `@128` (`ping` `21.7.1`) e `vmc_fumaca.js` OK.

## Pacote 21.7.2 — Ingestão Nativa de Transcrições Externas (`.md` Noa Notes, HumanTrack e Google Meet Presencial), Sanitização/Diarização IA Paralela e Máscara Completa (18/12/2026, backend + frontend; Fase 21)

- **Ingestão `.md` e parsers determinísticos (`Código.js`).** `VERSAO_PACOTE = '21.7.2'`; mantidas `143` ações no `doPost`, `12` abas em `_loteProntuario_()` e `0` colunas/abas novas. `ENVIO_TIPOS.md = ['txt', 'text/markdown']` habilita upload direto de `.md` sem OCR em Google Doc. `_envioPadTsExt_` normaliza `MM >= 60` (`65:10` → `01:05:10`) e `_envioParseTextoExterno_` reconhece: (1) HumanTrack (`## MM:SS · Voz A/B` e `**Voz A:**`) com conversão imediata em `diarizacao` (0 IA, `Silêncio —`); (2) Noa legado (`[Doctor]/[Patient]/[Unknown Speaker]`); (3) Noa bruto sem cabeçalho de metadados/rodapés sigilosos, emitindo `alerta_integridade` em cauda silenciosa (`audio_minutos` muito maior que o último timestamp) e transcrição curta (`< 20 min`); (4) Google Meet `.md`. `_meetNomeFalanteValido_` + `_meetParseMarkdown_` eliminam falsos positivos de falante em citações coloquiais (`"Aí eu falei:"`) no Meet presencial sem falantes, preservando `[HH:MM:SS]` e a aba `Observações`; `_iaDetectarFonte_` distingue `SESSION_TEXT` serializado de `MEET_EXPORT_FULL`.
- **Sanitização e diarização por IA paralela (`Agora` e Batch `-50%`) (`Código.js`).** `IA_MODELO_SANITIZACAO = 'gemini-3-flash-preview'` (`thinkingLevel: 'MINIMAL'`, fallback automático em `404/400` para `IA_MODELO_PADRAO` e retry em `429/5xx`; benchmark real Fase 0 em 4 chunks no Apps Script: `12,20 s`, `99,3%` de retenção, `86%/14%` vs `88%/12%` HumanTrack, `15` termos clínicos corrigidos, `0` erros JSON). `_iaFatiarTextoExterno_` + `_iaSanitizarTextoEmPartesAgora_` fatia por blocos `[HH:MM:SS]` com sobreposição e executa em paralelo via `UrlFetchApp.fetchAll`, preservando `arquivo_id` bruto e `resumo_meet`. `profTranscreverAudioIA` aceita texto/Markdown sem exigir consentimento de áudio tanto em `agora` quanto em `segundo_plano` (Batch `-50%` via `_iaEnviarBatchGemini_` sem Files API), recolhido por `_iaConsultarUmBatch_`. `_iaNormalizarDiarizacao_` e `_iaSerializarTranscricaoTxt_` aceitam `origem` em `['meet','humantrack','noa','texto_ia','audio']`, limpam cirílico/tailandês em todas as origens, preservam `incerto: true` e `alerta_integridade` e exibem `Silêncio —` em fontes de texto.
- **Interface `#prtDiar`, alertas e sigilo (`index-dev.html`).** `PRT_ENVIO_EXT.md = 'txt'`; hidratação imediata em `#prtDiar` no upload de `.md` HumanTrack; botão `"Sanitizar e separar falas (IA)"` (`Agora` / `Segundo plano -50%`) em itens de texto sem diarização; faixas `#prtEnvioAlertaIntegridade` e `#prtDiarAlertaIntegridade`; selos de origem (`HumanTrack ·`, `Noa Notes (IA) ·`, `Google Meet ·`), `Silêncio —` e marcador `(?)` em turnos incertos limpo ao clicar no falante; `#prtSwDados` estende a máscara `****` (`prtMascararNomePacienteTexto_`) para `#prtEnvioTexto` e `.prt-diar-fala` dentro de `#prtDiar`.
- **Testes.** `68/68` suítes `backend_*.js` (`backend_21_7_2.js` `9/9`, `backend_21_4_3.js` `22/22`, `0` falhas), `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`, `conferir_entrega_16_5.py --so-gabarito` OK, `validar_index_dev.py --depois` OK (`36.712` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` OK, Playwright `..\PACOTE_21_7_2_fluxo.js` (`12/12` em `390` e `12/12` em `1280`, claro e escuro), deploy `@129` (`clasp pull` diferença zero, `ping` `21.7.2`) e `vmc_fumaca.js` OK.

## Pacote 21.7.3 (OS-1) — Fluxo Clínico da Sessão, Notas com Auto-Save (`1,5 s`) e Sem Blocos Vazios (`1c1-v3`), Roteamento Histórico → Prontuário, `#ageModal`, `Preparação` Harmônica (1ª Sessão + 4 Blocos + Timestamp), Escalas `n=1`/Multi-Subescala e Hotfix `OBS-10` (18/12/2026, backend + frontend; Fase 21)

- **Diarização Meet e Notas IA `1c1-v3` (`Código.js`).** `VERSAO_PACOTE = '21.7.3'`; mantidas `143` ações no `doPost` e `12` abas em `_loteProntuario_()` (Nível 1, zero colunas/abas novas). `_pacienteNomeParaDiar_` + `_meetTokensNome_` + `_meetScoreNome_` + `_meetIdentificarFalante_` reforçam `_meetParseMarkdown_(md, nomeProfissional, nomePaciente)` e `_envioParseTextoExterno_(..., nomePaciente)` comparando tokens normalizados de profissional e paciente antes de fallback posicional (`incerto: true` se nenhum casar). `IA_VERSAO_PROMPT = '1c1-v3'`, instruções 6–7 de `profGerarNotasIA` exigindo `texto: ""` em blocos sem evidência clínica real (exceto `nextSessionThemes`) e `_iaNotasFormatar_` filtrando blocos vazios.
- **Fluxo Transcrição → Notas → Evolução, split-button IA e auto-save (`index-dev.html`).** `PRT.fonteMudou` sinaliza `#prtNotasFonteMudou` / `#prtEvoFonteMudou` quando a transcrição-fonte é removida ou alterada/reimportada (`KEEP-02` intacto), com `"Regerar com IA"` e `"Confirmar e manter texto atual"`. Removido `#prtEnvioGerarEvo` da aba `Transcrição` (`ERR-02`). `prtBotaoMenuIAHtml_` vira split-button real de `44px` (clique direto executa `agora`, chevron-down abre `Em segundo plano (-50%)`, fechamento ao clicar fora). `prtNotasAgendarAutoSave_` + `prtNotasFlushAutoSave_` + `prtNotasSalvar_(true, ...)` salvam em `1.500 ms` preservando foco/cursor no `contenteditable` com `#prtNotasAutoStatus` (`Alterações pendentes…` → `Salvando…` → `Salvo às HH:mm`) e flush imediato ao trocar de aba/sessão ou sair do Prontuário; `prtAplicarNotasIA_` omite blocos vazios retornados pela IA preservando blocos protegidos.
- **Histórico → Prontuário, `#ageModal`, `Preparação` Harmônica, `Escalas n=1` e `OBS-10` (`index-dev.html`).** Em `hisLinhaHtml_`, sessões `realizada` abrem diretamente no Prontuário (`hisAbrirProntuario_`) com botão secundário `"Ver na Agenda"` (`hisAbrirAgenda_`). `#ageModal` só fecha no backdrop se `mousedown`/`pointerdown` e `click` ocorrerem no próprio overlay. `prtDentroJanela_` compara timestamp local completo (`data + hora`). `prtPrepHtml_` exibe cartão rico de 1ª sessão (`prtPrepAnamneseHtml_` checando propriedades reais de `PROF_PACIENTE_SEL.anamnese` + máscara `#prtSwDados`) e 4 blocos harmônicos sem parênteses técnicos (`1. Última sessão`, `2. Escalas e Inventários`, `3. Automonitoramento`, `4. Metas GAS, Mapas e Combinados`) com pluralização corrigida em `gasItensPreparacao_` (`avançou/avançaram`, `manteve/mantiveram`, `regrediu/regrediram`). `escResumoChipsHtml_` remove a trava `total >= 2 && series.length === 1` em `prtPrepHtml_` e `escPainelCartaoHtml_`, exibindo escore/faixa/alerta de risco em `n=1` e multi-subescalas (`DASS-21`). Hotfix `OBS-10`: removidos os selos `"IA"` / `"· IA"` de `qdrSvgDiagramaHtml_` (`"Profissional"`) e `qdrDetalheProfHtml_` (`"Bloco N"`), preservando `b.autoria` e `#qdrAvisoRevisaoIa`.
- **Testes.** `node --check Código.js` OK, `backend_21_7_3.js` (`8/8`), `backend_21_7_2.js` (`9/9`), `backend_21_7_1.js` (`12/12`), `backend_16_11.js` (`28/28`), `backend_21_4_3.js` (`22/22`), `backend_21_4_5.js` (`26/26`), `backend_21_5_1.js` (`10/10`), `backend_21_5_2.js` (`10/10`), `backend_21_6.js` (`35/35`), `backend_21_7.js` (`20/20`), `backend_21_2.js` (`33/33`), `backend_21_2_1.js` (`27/27`), `backend_21_4_2.js` (`17/17`), `teste_escores.js` (`439/439`), `teste_fontes.js` (`356/0`), `validar_index_dev.py --depois` OK (`37.241` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK e Playwright `..\PACOTE_21_7_3_fluxo.js` (`390`: `13/13`, `1280`: `13/13`, claro e escuro).

## Pacote 21.7.3.1 (18/12/2026, implantação @131, tag `v21.7.3.1` — Hotfix Pós-Auditoria QA da OS-1)

Correção cirúrgica dos 6 achados (`3 P1` + `3 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_7_3_os1_2026-12-18_1622\PARECER_AUDITORIA.md`, mantendo Nível 1 (`143` ações no `doPost`, `12` abas em `_loteProntuario_()`, zero `Z143`) e `21.7.4` livre para a `OS-2`:

- **Auto-save realmente silencioso (`ACHADO-01`).** `chamarServidor(acao, dados, opcoes)` suporta `opcoes.silencioso === true` (pula `mostrarLoading`, pula `#vmcAvisoLento` e, em falha de rede, retorna `{ ok: false, erro_rede: true, erro: 'Falha de conexão' }` sem `_aguardarTentarDeNovo_()` nem `#vmcErroRede`/`btn.focus()`). `prtNotasSalvar_(true, ...)` envia `{ silencioso: true }` e reflete falhas exclusivamente em `#prtNotasAutoStatus` (`"Não salvo — falha de conexão"`).
- **Concorrência e flush por sessão `sid` (`ACHADO-02`).** `PRT.notasAutoVooPorSid[sid]`, `PRT.notasAutoPendPorSid[sid]` e `PRT.notasAutoPausarPorSid[sid]` coordenam auto-save em voo por sessão: edições feitas durante o voo disparam o 2º `profSalvarNotas` com `r.base` atualizado mesmo após trocar `S1 → S2` (mesmo paciente); `prtZerar_()` executa `prtNotasFlushAoZerar_()` antes de limpar `PRT.notas`; clique manual `"Salvar notas"` (`prtNotasSalvar_(false)`) e `"Gerar com IA"` (`prtNotasGerarIA_`) aguardam `PRT.notasAutoVooPorSid[sid]` antes de enviar (zero falso `codigo: 'conflito'`); início de auto-save cancela timer obsoleto do mesmo `sid` e ignora chamadas sem alteração pendente.
- **Timestamp UTC → hora local (`ACHADO-03`).** `prtDataHoraLocalMs_` verifica `/[Zz]$|[+-]\d{2}:?\d{2}$/` antes da regex literal sem fuso, convertendo com `new Date(tsTxt)` e comparando a data local (`getFullYear`/`getMonth`/`getDate`) contra `iso` para usar o timestamp exato em milissegundos locais.
- **Especificidade do split-button IA (`ACHADO-04`).** Seletores elevados para `.prof-lem-btn.prt-ia-split-main` e `.prof-lem-btn.prt-ia-split-chev` (`borderTopRightRadius: 0px`, `borderRightWidth: 0px`, `borderTopLeftRadius: 0px`, `marginLeft: 0px`).
- **Backend `1c1-v4` e fallback legado (`ACHADO-05`, `ACHADO-06`).** `IA_VERSAO_PROMPT = '1c1-v4'` alinha `_iaPapelBlocoNota_('nextSteps')` à Regra 6 (retornar `""` sem frase burocrática quando não houver combinado/tarefa/encaminhamento concreto); `_pacienteNomeParaDiar_` aceita `(controle, sig)` e `_iaLerTextoSessao_` repassa `nomeProfissional` e `nomePaciente` a `_meetParseMarkdown_` no fallback legado (atualizados `profGerarNotasIA`, `profGerarEvolucaoIA` e `profGerarQuadroIa`).
- **Testes.** `node --check Código.js` OK, `backend_21_7_3.js` (`10/10`), `backend_16_11.js` (`28/28`) + todas as suítes Node de contrato/escalas verdes, `validar_index_dev.py --depois` OK (`37.341` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` OK, `conferir_entrega_16_5.py --so-gabarito` OK e Playwright `..\PACOTE_21_7_3_1_fluxo.js` (`390`: `8/8`, `1280`: `8/8`, claro e escuro, com atraso simulado de `400 ms`, falha de rede real, `S1 → S2`, clique manual durante voo, testes UTC BRT e inspeção visual).

## Pacote 21.7.4 (OS-2) — Gênero/Tratamento (`OBS-31`), Arquitetura IA 2-Tier `D3` (`gemini-4-hydrogen` + `1c1-v5`), Automonitoramento e Alerta de Risco na Janela da Sessão, Marcação Inline em 2 Níveis e Melhorias GAS Colaborativo (19/12/2026, implantação @132, tag `v21.7.4`)

- **Gênero/Tratamento aditivo e blindagem de nome próprio (`OBS-31`, `Código.js` + `index-dev.html`).** Mantidas `143` ações no `doPost` e `12` abas em `_loteProntuario_()` (Nível 2: coluna aditiva `genero` em `HEADERS_CONTROLE_PACIENTES` / `ABA_PACIENTES`, valores válidos `''`|`'M'`|`'F'`|`'N'`). `cadastrarPaciente`, `profEditarPaciente`, `buscarPaciente`, `listarPacientesDoProfissional` e `lerDadosPaciente` (`genero_cadastro`) persistem e expõem `genero`; `_iaTratamentoPaciente_` injeta `o paciente` / `a paciente` / `a pessoa atendida` nas `4` sínteses clínicas em 3ª pessoa (`profGerarNotasIA`, `profGerarEvolucaoIA`, `profAnalisarGasIa`, `profGerarQuadroIa`), enquanto `profSugerirMetasGas` (sem sufixo `Ia`) já redige descritores em 1ª pessoa sem nome do paciente. Na interface, seletor `Gênero / Tratamento` no cadastro e no modal `Editar paciente`, além da linha de leitura `Gênero / Tratamento` em `Dados Cadastrais` (editada pelo botão de lápis `pacEdAbrir`).
- **Arquitetura IA 2-tier `D3` e prompts `1c1-v5` (`Código.js`).** Tier 2 clínico `IA_MODELO_CLINICO = 'gemini-4-hydrogen'` (com override operacional `IA_MODELO_CLINICO_OVERRIDE` em `ScriptProperties` validado por `_iaModeloClinicoAtivo_()`, bloqueando `gemini-2.5-flash*`) e Tier 1 operacional/fallback `IA_MODELO_PADRAO = 'gemini-3.5-flash-lite'` (`IA_MODELO_SANITIZACAO = 'gemini-3-flash-preview'`). `thinkingConfig: { thinkingLevel: 'MINIMAL' }` em `_iaMontarCorpoGemini_` fica restrito exclusivamente a modelos `'flash-lite'` (e localmente em `_iaSanitizarTextoEmPartesAgora_`), preservando o raciocínio nativo do `gemini-4-hydrogen`. `_iaChamarGemini_` e `_iaEnviarBatchGemini_` aplicam fallback automático em HTTP `404`/`410` para `IA_MODELO_PADRAO`. `IA_VERSAO_PROMPT = '1c1-v5'` incorpora acentuação PT-BR obrigatória, glosa explícita de carry-forward em português, registro impessoal de conduta de segurança em `procedimentos` CFP diante de `alerta_risco_flag: true` e vocabulário estrito `"sessão"`/`"sessões"`.
- **Automonitoramento, alerta de risco por timestamp local e `<mark>` em 2 níveis (`ERR-17`, `OBS-20A`, `OBS-30A`, `Código.js` + `index-dev.html`).** `_iaMedidasObjetivasSessao_` particiona `(fim(antSessao), fim(sessao)]` em horário local (`_iaTsLocalInfo_` tratando `Date` e strings UTC `Z`/offset, `VAC-003`), agregando `ABA_AUTOMONITORAMENTO` (`35` grupos mapeados nas etapas 1, 2, 4 e 5 + texto livre em `agradaveis`/`desagradaveis` e `humor_medio`, zero leitura de blocos `Privada`), `alerta_risco_flag` e separação de avaliações GAS no mesmo dia por `sessao_id`/`respondido_em`. `_limparRicoHtml_`, `_iaTextoParaNotasHtml_` e `prtRicoMontar_` sanitizam e montam nó a nó `<mark class="prt-mark-risco">` (vermelho exclusivo de risco, `--c-risk-*`) e `<mark class="prt-mark-atencao">` (âmbar clínico, tokens `--c-warn-*` em `:root` claro e escuro).
- **GAS colaborativo, barra limpa com popover `Ações`, histórico tabular e multi-dia (`OBS-32`, `OBS-33`, `ERR-18`, `OBS-28`, `Código.js` + `index-dev.html`).** `lerMinhasMetas` expõe `objetivos` e `problemas` colaborativos na tela `Minhas Metas` do paciente mantendo remoção server-side de `observacao_prof`, `analise_json`, T-Scores, notas `-2..+2` e alertas. No detalhe GAS do profissional, a barra (`.prof-lem-btn.gas-acao-btn`, `min-height: 44px`) exibe `"Avaliar em sessão"` + `"Editar"` (em plano ativo) ou `"Reabrir plano"` (em plano encerrado) + botão `Ações` acoplado ao popover nativo `[popover="auto"]` (`anchor-name: --gas-acoes-anc` + fallback JS, `focusgroup="menu nomemory"` e 100% dos itens com ícone SVG incluindo `"Gerar análise IA"`, `"Imprimir / PDF"` e `"Reabrir plano"`), `Histórico de avaliações` em tabela responsiva (`@container`) com células numéricas coloridas e `tabular-nums`, proteção SVG para `data_inicio === data_alvo` (`data-alvo-igual="1"`) e atalho de lembrete `metas` com `dias_semana`.
- **Testes.** `72/72` suítes Node (`backend_21_7_4.js` `21/21`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), revisão `/claude-review` (`claude-sonnet-5-5`) incorporada, `validar_index_dev.py --depois` OK (`37.624` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, Playwright `..\PACOTE_21_7_4_fluxo.js` (`11/11` em `390` e `11/11` em `1280`, claro e escuro, `18` capturas PNG inspecionadas), `1` ciclo único `Z143` (`criar14_3` → `provar21_7_4` `ok: true` com leitura física de célula → `limpar14_3` `sobras: 0`), deploy `@132` (`clasp pull` diff `0`, `ping` `21.7.4`) e `vmc_fumaca.js` OK.

## Pacote 21.7.4.1 (Hotfix Pós-QA OS-2 — 20/12/2026, implantação @133, tag `v21.7.4.1`)

Correção cirúrgica dos 5 achados (`1 P1` + `4 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_7_4_os2_2026-12-19_2329\PARECER_AUDITORIA.md`, em Nível 1 (`143` ações no `doPost`, `12` abas em `_loteProntuario_()`, `appsscript.json` intocado, zero `Z143`), preservando `Pacote 21.8.0` livre para a `OS-3`:

- **Semântica estrita do vermelho clínico em `<mark>` e barra Rich-Text manual (`ACHADO-01` / `VAC-010`).** CSS de `.prt-prep-txt mark` e `.prt-nota-txt mark,.prt-prep-txt mark` alterado para amarelo suave neutro (`--c-warn-tint` / `--c-warn-ink`, `font-weight: 400`), reservando vermelho (`--c-risk-*`, `font-weight: 600`) exclusivamente a `mark.prt-mark-risco` e `mark[data-grifo="risco"]`. `_limparRicoHtml_` passa a controlar `pilhaMark` desembrulhando tags `<mark>` com `class`/atributos desconhecidos (ex.: `<mark class="evil">`, `<mark style="...">` colados de editores externos) sem deixar `</mark>` órfão, em simetria com `prtRicoMontar_` e `prtRicoSerializar_`. `PRT_RT_GRIFOS` e `prtRtAplicarGrifo_` passam a oferecer `'atencao'` (`Atenção` → `class="prt-mark-atencao"`) e `'risco'` (`Risco` → `class="prt-mark-risco"`).
- **Controles de modais em tema escuro (`ACHADO-02` / `VAC-011`).** `.prof-cad-field input,.prof-cad-field select` e `.prof-edit-field input,.prof-edit-field textarea,.prof-edit-field select` declaram `min-height: var(--hit-min); background: var(--c-surface); color: var(--c-ink);`, eliminando fundo branco em `data-tema="escuro"`.
- **Camada e quadrante do rótulo `"Meta 50 · Alvo ..."` no SVG GAS (`ACHADO-03`).** `gasSvgTScoreDetalhe_` separa `trajLinha` e `trajRotulo`, concatenando `trajRotulo` após `curva` (`faixasFundo + grades + trajLinha + curva + trajRotulo + nos`), e seleciona o quadrante livre com maior distância geométrica dos segmentos e nós quando `data_inicio === data_alvo`.
- **Reposicionamento passivo do fallback JS do popover GAS (`ACHADO-04`).** Removida a regra morta `.gas-menu-pop:not([popover])`; registrados listeners passivos `resize`/`scroll` em `window` para reposicionar `#gasMenuAcoesPop` via `gasMenuPosicionarFallback_` (ou fechá-lo ao sair da viewport) quando CSS Anchor Positioning não estiver ativo.
- **Paridade documental (`ACHADO-05`) e testes.** Alinhados os 5 identificadores exatos na documentação do `21.7.4`; `72/72` suítes Node (`backend_21_7_4.js`, `backend_21_4_4.js`, `backend_16_11.js`), `teste_escores.js`, `teste_fontes.js`, `validar_index_dev.py --depois` OK (`37.704` linhas), Playwright `PACOTE_21_7_4_fluxo.js` (`11/11` em `390` e `11/11` em `1280`, claro e escuro, capturas PNG inspecionadas), deploy `@133` (`clasp pull` diff `0`, `ping` `21.7.4.1`) e `vmc_fumaca.js` OK.

## Pacote 21.8.0 (OS-3) — Motor Editorial de PDFs do Sistema (`AGENTS.md` §6), Emissor Multi-Profissional Dinâmico com `CRP` e Famílias PDF 1 a 4 (20/12/2026, implantação @134, tag `v21.8.0`)

- **Emissor multi-profissional dinâmico (`Código.js` + `index-dev.html`).** Mantidas `143` ações no `doPost` e `12` abas em `_loteProntuario_()` (`appsscript.json` intocado). `_registroDaConta_('profissional', ...)` inclui `crp` no `perfil` de `autenticar`; `_dadosEmissorProfissional_(profissionalId)` normaliza `crp` (removendo prefixo duplicado `'CRP'`) e deriva `titulo` por gênero (`'Psicóloga Clínica'` para `'F'`, `'Psicólogo Clínico'` para `'M'`, `'Psicólogo(a) Clínico(a)'` para `''`/`'N'`), anexando `profissional: { nome, titulo, crp, genero }` de forma aditiva em `lerEscalas`, `lerMinhasMetas`, `lerMeusQuadros`, `lerMeuQuadro` e `_finMeu_` (`lerMeuFinanceiro`, preservando `meu.profissional` string + `meu.profissional_emissor`). No cliente, `PROF_SESSAO.crp`, `vmcGuardarEmissorPac_` (em `_chamarUmaVez_`) e `vmcDadosEmissorPdf_()` alimentam rodapés e blocos de assinatura sem hardcode do titular.
- **Motor editorial client-side imune ao tema escuro (`index-dev.html` + `marca/`).** Copiados `marca/logo-horizontal.svg` e `marca/simbolo-mono.svg`; CSP atualizada para `frame-src 'self' https://www.google.com;`; declarados `33` tokens `--pdf-*` apenas em `:root` claro (`VAC-006`: zero `#hex` em `<script>`, unidades `pt`/`mm` para `font-size < 13px`) e removido o `@media print` legado de `body.prt-imprimir` (mantendo o `@media print` residual de `finResumoHtml_` até a `OS-4 / 21.8.1`). `vmcImprimirDocumentoEditorial_(cfg)` monta documento isolado `<html lang="pt-BR" data-tema="claro">`, mede blocos em `174mm`, fatia tabelas longas repetindo `<thead>`, impõe `<= 1` caixa `#F6F6FB` por página, aplica `logo-horizontal.svg` na Página 1 (`.hero`) e `simbolo-mono.svg` `18×18px` nas Páginas `2..N` (`.page-mini-header`), numera `Página X de N` e aciona impressão via `<iframe hidden srcdoc>` com limpeza em `afterprint` (`function tira()`).
- **Famílias PDF 1 a 4 (`index-dev.html`).** (1) **Evolução CFP (`ERR-12`/`OBS-07`/`D4`/`KEEP-09`):** ausência de `data_nascimento` deixa de bloquear `#prtEvoCopiar` e `#prtEvoExportar` (mantendo trava ética `PRT.evoRevisar[s.id]` para rascunho IA), registra `"Não informado / Recusa registrada"` + `.completeness-note`, inclui nome e CRP em `prtEvoTexto_` e exporta via `prtEvoExportarEditorial_`. (2) **Prontuário Consolidado (`OBS-23`):** botões `#prtBtnConsolidado` e `#prtListaBtnConsolidado` abrem `#prtConsolModal` (`VAC-011`, filtro de período, seções marcáveis, painel não bloqueante `#prtConsolCompletude`, máscara `prtSensivel_`), gerando PDF multi-página com código de integridade SHA-256 (`8` caracteres hex uppercase) e exclusão `100%` de notas brutas de sessão e blocos/anotações `Privada`. (3) **Plano de Metas GAS (`OBS-24`):** `#gasMenuBtnPdf` (`gasExportarPdfProf_`) exporta `.kpi-strip`, objetivos/problemas expandidos, gráficos SVG sobre `#FFFFFF` sem sobreposição de datas no eixo X, tabela `-2..+2`, síntese longitudinal e histórico; `#gasPacBtnPdf` (`gasExportarPdfPac_`) exporta guia colaborativo `1..5` blindado por `KEEP-11` (zero `T-Score`, `-2..+2`, `observacao_prof` ou `analise_json`). (4) **Quadros Colaborativos:** `qdrImprimirProf_` e `#qdrPacBtnPdf` (`qdrExportarPdfPac_`) eliminam `100%` dos controles de formulário (`<input|select|textarea|button>`), renderizam diagrama SVG `174mm` com `viewBox` ajustado, setas roteadas sem recorte e zero rótulo `"IA"` (`OBS-10`), além de nota ética `CVV 188` / `SAMU 192` no PDF do paciente.
- **Testes.** `73/73` suítes Node (`71` `backend_*.js` incluindo `backend_21_8_0.js` `11/11` e `backend_20.js` sob `TZ=UTC`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`39.583` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, `6` PDFs editoriais (`15` páginas PNG em `220 DPI` inspecionadas visualmente sob `data-tema="escuro"`) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, Playwright `..\PACOTE_21_8_0_fluxo.js` (`13/13` em `390×844` e `13/13` em `1280×800`, `8` capturas UI inspecionadas), `1` ciclo único `Z143` (`sobras: 0`, `linhas_iguais_antes: true`), deploy `@134` (`clasp pull` diff `0`, `ping` `21.8.0`) e `vmc_fumaca.js` OK.

## Pacote 21.8.0.1 (Hotfix Pós-QA OS-3 — 20/12/2026, implantação @135, tag `v21.8.0.1`)

Correção cirúrgica dos 4 achados (`0 P0 · 2 P1 · 2 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_8_0_os3_2026-12-20_0245\PARECER_AUDITORIA.md` + melhoria UX aprovada (`VAC-015`), em Nível 1 (`143` ações no `doPost`, `12` abas em `_loteProntuario_()`, `appsscript.json` intocado, zero `Z143`), mantendo `Pacote 21.8.1` livre para a `OS-4`:

- **Fatiamento recursivo A4 sem corte silencioso por `overflow: hidden` (`ACHADO-01` / `VAC-013`, `index-dev.html`).** `prtEvoExportarEditorial_` emite `<div class="evo-subhead">` e os nós de `vmcRicoParaEditorialHtml_` diretamente como filhos de `<section class="editorial-section editorial-block">` (sem `<div class="evo-item">` monolítico), e `qdrImprimirProf_()` retorna a Promise de `qdrExportarPdfEditorial_('prof')`. `vmcFatiarBlocoAltoPdf_` opera para qualquer `filhos.length >= 1` via `vmcExpandirAtomosPdf_`: achata `<div>` intermediários, subdivide `<p>` gigantes (por lotes `<br>` e busca binária de palavras aproveitando o saldo `limPrimeiraOpt` da Página 1), `<ul>`/`<ol>` (preservando `start`) e `<blockquote>`, e impede `.evo-subhead` órfão no fim da página (`scrollHeight <= clientHeight + 1` em 100% das `.sheet-body`).
- **Máscara LGPD `****` por `sigla` e reset de `VMC_EMISSOR_PAC` (`ACHADO-02`, `ACHADO-03` / `VAC-014`, `index-dev.html`).** `prtMascararNomePacienteTexto_(texto, opcoes)` aceita `{ forcar, sigla, nomesExtras }` e resolve nomes candidatos estritamente para a `sigla` alvo (`PROF_PACIENTE_SEL` só quando `sigla` coincide, `PROF_PACIENTES_MEM[sigla]`, `PROF_LISTA`/`PROF_PACIENTES`, `gasNomePacientePorSigla_(sigla)` e `QDR_PROF.quadroMeta`), propagando `(ocultar, sigla)` por `prtMascararSeOculto_`, `vmcTextoEditorialHtml_`, `vmcRicoParaEditorialHtml_`, `gasExportarPdfProf_`, `qdrSvgDiagramaEditorialHtml_` e `qdrExportarPdfEditorial_` (zero vazamento em HTML ou `<text>` SVG mesmo com `PRT.ocultarDados === false` ou `PROF_PACIENTE_SEL === null`). `VMC_EMISSOR_PAC = null;` é limpo incondicionalmente em `sairDoSistema()` e no topo de `loginConcluir_`.
- **`color-scheme` nativo e blindagem do motor PDF (`ACHADO-04`, `index-dev.html`).** Declarado `color-scheme: light;` em `:root` e no `:root, html, body` de `vmcPdfCssEditorial_`, e `color-scheme: dark;` em `:root[data-tema="escuro"]` (corrigindo contraste de ícones nativos `input[type="date"]` e scrollbars em `#prtConsolModal` escuro).
- **Legenda visual com glifos SVG reais nos gráficos GAS (`VAC-015`, `index-dev.html`).** `gasLegendaTScoreSpaHtml_` (`.gas-leg-barra` na SPA) e `gasLegendaTScorePdfHtml_` (`.gas-pdf-leg` em `7.9pt` no PDF Família 3) substituem a prosa geométrica por mini-SVGs reais (`Partida`, `Avaliação completa`, `Avaliação parcial` **condicional** à existência de `av.parcial === true` na série sem o termo `carry-forward`, e `Trajetória esperada (Meta 50)` / `Meta esperada (T = 50)`), enquanto `gasSvgPorMetaDetalhe_` e `gasSvgPorMetaEditorial_` exibem mini-SVGs de linha+nó na cor exata de cada meta.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.8.0.1'`), suítes Node (`backend_21_8_0.js`, `backend_16_11.js`, `backend_21_7_3.js`, `backend_21_7_4.js`, `teste_escores.js`, `teste_fontes.js`) verdes, `validar_index_dev.py --depois` OK (`39.821` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, Playwright `..\PACOTE_21_8_0_fluxo.js` (`18/18` em `390×844` e `18/18` em `1280×800`, claro e escuro), `3` PDFs editoriais de prova (`15` páginas PNG em `220 DPI` inspecionadas visualmente) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, deploy `@135` (`clasp clone` diff `0`, `ping` `21.8.0.1`) e `vmc_fumaca.js` OK.

## Pacote 21.8.1 (OS-4) — Conclusão das Famílias Editoriais PDF (`5A` Escalas, `5B` Automonitoramento, `5C` Anamnese e `6A` Recibo Mensal & Resumo Financeiro), Compartilhamento Opt-In de Arquivos Complementares (`OBS-35`) e Janela Temporal Dual (`OBS-36` / `VAC-016`) (20/12/2026, implantação @136, tag `v21.8.1`)

- **Backend `OBS-35`, `lerHistorico` e `OBS-36` (`Código.js`).** `VERSAO_PACOTE = '21.8.1'`; **`146` ações** no `doPost` (`+3`: `profAlternarCompartArqComp` em `ACOES_COM_TRAVA`, `ACOES_DA_AGENDA` e `VMC_ACOES_GRAVACAO`; `lerMeusArquivosComp` em `ACOES_SO_LEITURA`; `lerMeuArqComp` em `ACOES_SO_LEITURA` e `VMC_ACOES_PESADAS` fora da trava), `12` abas preservadas em `_loteProntuario_()` e `appsscript.json` intocado. `lerHistorico` anexa `profissional: _dadosEmissorProfissional_(paciente.__profissional_id)`. `COLUNAS_ARQUIVOS_COMP` passa a `13` colunas com `compartilhado_paciente` (`profArqCompIniciar`, `profArqCompParte`, `profAlternarCompartArqComp` e `_arqCompLista_` impõem default estrito `'Nao'` e tratam célula legada vazia como `'Nao'`, expondo `compartilhado_paciente` em `_arqCompLista_` sem jamais vazar `arquivo_id`); `lerMeusArquivosComp` e `lerMeuArqComp` derivam o paciente estritamente do crachá (`s.sigla`), bloqueando antes de tocar o Drive qualquer item privado, revogado, removido ou de outro paciente; `lerMeusLembretes` inclui `arquivos_compartilhados: { total }` quando `> 0` (`_arqCompResumoInicioPaciente_`). Em `_iaMedidasObjetivasSessao_` (`VAC-016`), `fimSessaoMs` calcula `hora_inicio + duracao_min + 30 min` (limitado a `1 ms` antes da próxima sessão realizada do mesmo dia, sem ler `hora_fim`) e o filtro de `ABA_AUTOMONITORAMENTO` une `dentroJanelaTs(infoEp) || dentroJanelaTs(infoCr)` sem duplicar, anotando `'(episódio de DD/MM/AAAA, registrado em DD/MM/AAAA)'` quando `infoEp.iso !== infoCr.iso`.
- **Famílias Editoriais PDF `5A`, `5B`, `5C` e `6A` (`index-dev.html`, `AGENTS.md` §6).** (1) **Família `5A` (Escalas):** `#escpBtnPdf`, `[data-escp-pdf]` por cartão, `#escResBtnPdf` e `#escpSwDados` exportam trajetória vetorial SVG sobre `var(--pdf-paper)` com legenda mini-SVG (`VAC-015`), tabela psicométrica com faixas/deltas e citação APA (`ESC_ESCALAS`), blindando `100%` a trava ética `BSS` (`escoreOculto`) e os chips exclusivos do profissional na visão do paciente. (2) **Família `5B` (Automonitoramento):** `#pevBtnPdf`, `#pevSwDados` e `#histBtnPdf` exportam `Painel de Evolução` e registro individual com faces vetoriais `#i-humor-1..5` inline em `--pdf-*` (zero emojis Unicode), vocabulário `Situações desagradáveis`/`Situações agradáveis` (`AGENTS.md` §5) e fatiamento recursivo (`VAC-013`). (3) **Família `5C` (Anamnese):** `#profBtnAnamPdf` e `#pacBtnAnamPdf` exportam os `44` campos em `6` seções limpas sem controles de formulário, reservando `.pdf-mark-risco` exclusivamente a sinais de risco marcados (`VAC-010`) e mascarando PII completa (`VAC-014`). (4) **Família `6A` (Recibo Clínico Mensal & Resumo do Fluxo de Caixa):** `#finRecBtnPdf` (`finRecExportarPdfModal_`) gera o recibo mensal A4 sem jamais sugerir nem preencher `#finRecData` (exibindo `"Data de emissão: Não informada / Rascunho"` + `.completeness-note` quando vazia e mantendo `finLoteGerar_` Carnê-Leão, `finExportar_` CSV e `profSalvarRecibo` byte a byte intocados); `#finResumoBtnPdf` (`finResumoExportarPdf_`) substitui o último `window.print()` sobre DOM vivo por PDF editorial com gráfico SVG de duplo eixo (`finSvgSerieResumoEditorial_`), removendo o último bloco `@media print` legado de `index-dev.html`.
- **Frontend `OBS-35` e `OBS-36` (`index-dev.html`).** Em `Arquivos do paciente`, adicionados checkbox opt-in acessível `#prtArqCompartilhar` (`>= 44×44px`, desligado por padrão e resetado após upload), selos `Compartilhado com o paciente` / `Privado` e botão `Compartilhar com paciente` / `Revogar acesso` (`prtArqCompAlternarCompart_`). No paciente, `#cardQuadros` (`Materiais Terapêuticos`) abre `#sec-quadros-pac` com `2` sub-abas lado a lado (`.fin-abas.qdr-pac-abas`, `role="tablist"`, `>= 44px`) **`Atividades e Mapas`** | **`Guias e Arquivos`** (selecionando `Guias e Arquivos` quando há `0` quadros e `>= 1` arquivo), oferecendo **`Ler`** (`Blob` URL sob whitelist MIME segura) e **`Baixar`** (`<a download>` + `URL.revokeObjectURL` + limpeza em `qdrZerar_`). Na aba `Preparação`, `prtPrepAutoInfo_(ant, s, r)` une `dentro(dtEp) || dentro(dtCr)` em `[início(ant), início(s)]` e `prtPrepAutoCardHtml_` exibe chips `Em sessão`, `Episódio: DD/MM/AAAA` e `Registrado em DD/MM/AAAA`.
- **Testes.** `74/74` suítes Node (`backend_21_8_1.js` `14/14`, `backend_20.js` `167/167` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `146` ações, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`41.894` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1718`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, `11` PDFs editoriais (`17` páginas PNG em `220 DPI` inspecionadas visualmente sob `data-tema="escuro"`) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, Playwright `..\PACOTE_21_8_1_fluxo.js` (`11/11` em `390×844` e `11/11` em `1280×800`, claro e escuro, `10` capturas UI inspecionadas), `1` ciclo único `Z143` (`OBS-35` e `lerHistorico` provados no servidor real, `limpar14_3` com `sobras: 0` e `linhas_iguais_antes: true`), deploy `@136` (`clasp clone` diff `0`, `ping` `21.8.1`) e `vmc_fumaca.js` OK.

## Pacote 21.8.1.1 (Hotfix Pós-QA OS-4 — 20/12/2026, implantação @137, tag `v21.8.1.1`)

Correção cirúrgica dos 4 achados (`0 P0 · 2 P1 · 2 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_8_1_os4_2026-12-20_1825\PARECER_AUDITORIA.md`, em Nível 1 (`146` ações no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` intocado, zero `Z143`), mantendo `Pacote 21.8.2` 100% livre para a `OS-4B` (`OBS-37`):

- **Preservação de declaração legal + `.kpi-strip` em recibos multi-sessão e blindagem estrutural de `vmcFatiarBlocoAltoPdf_` + `vmcExpandirAtomosPdf_` (`ACHADO-01` / `VAC-017`, `index-dev.html`).** `finRecExportarPdfEditorial_` separa `01 Declaração de Recebimento` (`<p>` jurídico + `.kpi-strip`) e `02 Demonstrativo de Sessões Realizadas` (`<table class="editorial-table">`) em `2` blocos `.editorial-block` independentes (renumerando `03 Síntese Descritiva para Escrituração` via `nSec()`). Em paralelo, `vmcFatiarBlocoAltoPdf_` preserva `100%` dos irmãos anteriores (`irmAntes`, medidos em `hCand` na 1ª fatia ou fatiados antes da tabela) e posteriores (`irmDepois`, medidos na última fatia ou em fatia de continuação) para blocos de tabela única, e `vmcExpandirAtomosPdf_` fatia recursivamente múltiplas `table.editorial-table` filhas no mesmo bloco com repetição de `<thead>` (`scrollHeight <= clientHeight + 1`).
- **Precedência determinística de `sigla` na máscara LGPD `****` das Famílias `5A`, `5B` e `5C` (`ACHADO-02` / `VAC-014` + `VAC-017`, `index-dev.html`).** `profCarimbarContextoPac_` carimba `_vmcSigla`/`_vmcNome` não-enumeráveis nos registros carregados; `ESCP_STATE`, `ESC_HIST_STATE`, `PEV_STATE`, `ANAM_PROF_STATE`, `ESC_ULTIMO_RESULTADO_PDF` e `#histModalOverlay` (`_p136Sigla`/`_p136Nome`, `#histModalHumor`, `#histModalData`) persistem `sigla`/`nome` do paciente aberto e limpam tudo em `profVoltarDashboard()`, `histFecharModal()`, `escHistFecharDetalhe()`, `loginConcluir_()` e `sairDoSistema()`. Os wrappers (`escExportarPdfPainel_`, `escExportarPdfResultadoAtual_`, `pevExportarPdfPainel_`, `histExportarPdfModal_`, `anamExportarPdfProf_`) passam `sigla` explícita e os 3 geradores (`escExportarPdfEditorial_`, `autoExportarPdfEditorial_`, `anamExportarPdfEditorial_`) resolvem `sigla` na ordem `opts.sigla -> registro/dados -> estado do painel/modal -> PROF_PACIENTE_SEL.sigla -> PRT.sigla` com `vmcPacMemPorSigla_` case-insensitive (sem fallback para `anamnese` de outro paciente), lendo `PROF_PACIENTE_SEL.nome`/`.contato` somente quando `PROF_PACIENTE_SEL.sigla === sigla` e repassando `nomesExtras` a `prtMascararSeOculto_` / `prtMascararNomePacienteTexto_` com normalização `NFC`, suporte a nomes hifenizados/sobrenomes curtos com tratamento e colapso de preposições (`0` vazamento e `0` falso-positivo sob `PROF_PACIENTE_SEL = null` e `PROF_PACIENTE_SEL = { sigla: 'OUTRO', nome: 'Helena Outro Paciente' }`).
- **Switches acessíveis `Dados do paciente` em `#profModAnamBody` (`5C`) e `#histModalOverlay` (`5B`) (`ACHADO-03`, `index-dev.html`).** Adicionados `#anamSwDados` (`profAnamBarraAcoesHtml_`) e `#histSwDados` (`#histModalPrivBar`, visível exclusivamente quando `!!PROF_SESSAO` e oculto com `display: none` para paciente, preservado após `histFecharModal()`), ambos com `role="switch"`, `class="prt-sw"`, `min-height >= 44px`, contraste escuro (`VAC-011`) e sincronização mútua via `vmcSincronizarSwitchesPrivacidade_()` e `prtZerar_()` (além de `.prt-sw-ponto` corrigido em `#escpSwDados` e `#pevSwDados`).
- **Paridade documental e asserção positiva/negativa `BSS` (`ACHADO-04`, `docs/arquitetura.md`, `PACOTE_21_8_1_RELATORIO.md`, `PACOTE_21_8_1_fluxo.js`).** Substituídas as menções inexistentes `_arqCompNormalizarCompartilhado_`/`_arqCompAtivos_` pelos identificadores reais de `Código.js` (`_arqCompLista_`, `profArqCompIniciar`, `profArqCompParte`, `profAlternarCompartArqComp`) e corrigida a chamada `escRenderizarConteudoResultado(reg, def, modo, contexto)` provando o par positivo (`PHQ-9` `#escResBtnPdf === true`) e negativo (`BSS` `#escResBtnPdf === false`) no paciente.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.8.1.1'`), suítes Node (`backend_21_8_1.js`, `backend_21_8_0.js`, `backend_20.js` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js`, `teste_escores.js`, `teste_fontes.js`) verdes, `validar_index_dev.py --depois` OK (`42.524` linhas, `hex: 0`, `rgba: 24`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1734`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, Playwright `..\PACOTE_21_8_1_fluxo.js` (`15/15` em `390×844` e `15/15` em `1280×800`, claro e escuro), PDF de Recibo `20` sessões renderizado em `220 DPI` (`2` páginas PNG inspecionadas visualmente) e aprovado com `exit code 0` em `editorial/validar_material.py --perfil sistema`, deploy `@137` (`clasp clone` diff `0`, `ping` `21.8.1.1`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.8.2 (OS-4B) — Camada 2 Aditiva Condicional nas `Metas GAS` (`OBS-37` / `KEEP-10` / `KEEP-11`), `Grade Semanal Reativa (Seg–Dom)` na Nuvem (`ERR-20` / `KEEP-14` / `HT-15`) e Cabeçalho Editorial Limpo da Ficha do Paciente (`OBS-38` Opção A) (20/12/2026, implantação @139, tag `v21.8.2`)

- **Camada 2 aditiva condicional nas `Metas GAS` (`OBS-37`, `KEEP-10`, `KEEP-11`, `Código.js` + `index-dev.html`).** `VERSAO_PACOTE = '21.8.2'`; mantidas **`146` ações** no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` 100% intocado e `_gasTScore_(soma, n)` (`w = 1`, `ρ = 0.3`, Bard-Pondarré #13) `100%` invariante. `_gasListaOpcoesSubrelato_`, `_gasNormalizarSubrelatoMeta_`, `_gasHigienizarDetalheNota_` e `_gasResumoDetalheNota_` persistem `subrelato_condicional` dentro de `metas_json` (`Planos_GAS`) e `detalhe_condicional` (`{ intensidade, contexto, nota_curta }`) dentro de `notas_json` (`Respostas_GAS`): qualquer `detalhe_condicional` enviado com `nota === +2` (`opção 4`) ou nível fora de `niveis_gatilho` é descartado automaticamente (`null`); entradas deduplicadas por `_gasDeduplicarNotas_` preservam o `detalhe_condicional` do registro válido; respostas em carry-forward (`repetida_anterior: true` em `_gasCalcularSerie_`) nunca herdam detalhe de avaliação anterior; `lerMinhasMetas` converte `niveis_gatilho` em `opcoes_gatilho: [0..3]` e expõe `resumo_detalhe` sem jamais vazar `-2..+2`, `T-Score`, `observacao_prof` ou `analise_json`. No frontend, o editor de metas inclui `gasAplicarGrade7Dias_` (`Grade simétrica 7 dias (0 | 1–2 | 3–4 | 5–6 | 7)` com polaridades direta e inversa `(7 - k)` distinguindo substantivos `"uso/consumo de..."` de verbos em 1ª pessoa), coleta condicional em `#gasAvalModal` (`gasAvalMetaPedeSubrelato_`, `gasAvalMudarDetalhe_`, `gasAvalMudarObs_`, `gasAvalOculto_` mascarando `100%` dos prompts, `<option>` e campos `readOnly` quando `GAS_PROF.ocultarDados || PRT.ocultarDados || QDR_PROF.ocultarDados` está ativo sem corromper `detalhe_condicional`/`observacao_prof`) e `#sec-gas-pac` (`gasPacMudarDetalhe_`, limpando `GAS_PAC.detalhes` em `gasPacConfirmarEnvio_`, `gasZerar_`, `sairDoSistema` e `loginConcluir_`), sincronia 1:1 de `#gasSwDados` em `gasProfGeralHtml_` / `gasProfDetalheHtml_` / `vmcSincronizarSwitchesPrivacidade_`, exibição em Histórico GAS, `Preparação`, `_iaMedidasObjetivasSessao_`, `profAnalisarGasIa` e PDF Família 3 (`gasExportarPdfProf_` com `gasCarimbarPlanosPac_` + `gasExtrasNome_` blindando `VAC-014`/`VAC-017` mesmo sob `PROF_PACIENTE_SEL = 'OUTRO'` e `PROF_PACIENTES_MEM = {}`, e `gasExportarPdfPac_`).
- **`Grade Semanal Reativa (Seg–Dom)` na nuvem (`ERR-20`, `KEEP-14`, `HT-15`, `Código.js` + `index-dev.html`).** Adicionado `grade_semanal` em `QDR_CATALOGO_MODELOS` e `QDR_MODELOS` / `QDR_MODELOS_ORDEM` (`21` modelos estruturados + `quadro_livre`, categoria `Monitoramento`, referências Marlatt & Donovan, 2009; Sobell & Sobell, 1992; Bard-Pondarré et al., 2023), mantendo o motor Canvas dos outros `20` modelos estruturados 100% intocado para a `OS-5 / 21.9.0`. O motor puro `qdrGradeCalcularSemana_(config, semana)` distingue `'?'` (`diasInformados === 0` em `7/7 = '?'` -> `nota: null`, `notaTexto: '–'`, `media: null`, `pico: null`, `nivelGasSugerido: null`, exibindo `sem dado` nos gráficos) de `'0'`, isola antecedentes nos dias fora de cada item (`predominantePorItemFora` e `predominanteRiscoPorItemFora`, consumidos por `qdrGradeContextoSugeridoItem_`) e calcula `nota` `0–10` alinhada 1:1 à escala GAS (`4` dias em `70 mg` + `3` em `140 mg` -> `4` dias em controle, `Nota 5,7`, `Nível GAS 0` e pico `2 comprimidos (140 mg)`). `_qdrGradeIsoValido_` e `_qdrValidarDatasGradePayload_` validam estritamente `^\d{4}-\d{2}-\d{2}$` no intervalo `2020..2099` inclusive em payloads top-level sem wrapper (bloqueando `20206-12-13` e `2026-02-30` com `codigo: 'data_invalida'`); `_qdrGradeParaPaciente_` remove `notas_terapeuta`, `plano_gas_id` e `meta_gas_id` em `lerMeuQuadro`; `salvarMeuQuadro` recusa `operacao_grade` desconhecida (`codigo: 'operacao_invalida'`) e `_qdrMesclarGradePaciente_` blinda `config`, `historico_semanas` e autoria `'profissional'` contra adulteração pelo paciente (Trava 1), preserva `100%` de `semana_atual` e `210 mg` (`'3'`) na operação `editar_historico`, arquiva e abre `+7d` com `'?'` em `fechar_semana`, grava `snapshot_antes_paciente` e cumpre lembrete ativo `tipo === 'quadros'`. Na SPA, oferece grade responsiva `Seg..Dom` (`>= 44px`, cartões empilhados `< 760px` via `@container`/`@media` e tabela em desktop/Drawer `#qdrGradeHistModal` `min(96vw, 980px)`), reidratação in-place `qdrGradeRehidratarCorpoProf_` preservando `#qdrBtnSalvar` no `blur`, sincronia 1:1 entre `#qdrSwDados` e `PRT.ocultarDados` com máscara `VAC-014`/`VAC-017` integral (`qdrCarimbarMetaPac_` + `qdrGradeExtrasNome_`) na tela, em `picoRotulo`, `predominante`, rótulos `<option>` e no Drawer `#qdrGradeHistModal` (`qdrGradeRenderDrawerHist_`, `qdrGradeMudarCelula_`, `#qdrGradeHistObs` `readOnly` preservando texto original e limpeza de `#qdrGradeHistAcoes` + `QDR_GRADE_DRAWER` em `vmcFecharSobreposicoes_` e `prtZerar_`, além de `qdrExportarPdfEditorial_` / `qdrSvgDiagramaEditorialHtml_` com `extrasQdr`), `4` gráficos vetoriais SVG até `52` semanas (`qdrGradeGraficosHtml_`, grade `2×2`) com mini-SVGs reais nas legendas (`VAC-015`) e separação anti-colisão `[esq, dir]` no eixo X e em `sem dado`, ponte 1-clique `qdrGradeLevarParaAvaliacaoGas_` -> `gasAbrirModalAval_` e PDF Editorial `qdrGradeExportarPdfEditorial_` (`AGENTS.md` §6, máscara LGPD `VAC-014`/`VAC-017` com `extrasNome` e `vmcFormatarInlinePdf_` imune a `****.` no profissional, e nota ética `CVV 188` / `SAMU 192` sem `uso_terapeuta` no paciente).
- **Cabeçalho editorial limpo da ficha do paciente (`OBS-38` Opção A, `index-dev.html`).** `profBuildHeader_` substitui o banner índigo chapado e a grade `2×2` multicor por `.prof-pv-topo` (`← Voltar`) + `.prof-pv-card` em superfície limpa (`var(--c-surface)`, borda `var(--c-line)`, claro e escuro, reduzindo `rgba` fora de `:root` de `24` para `17`), `.prof-pv-ident` e `.p135-acoes-wrap` com botão neutro `Editar` (`pacEdAbrir`) + menu Top Layer `Gerenciar` (`#pacBtnGerenciar` + `#pacMenuGerenciarPop[popover="auto"]`, `anchor-name: --pac-gerenciar-anc`, `pacMenuGerenciarInstalar_`, `pacMenuGerenciarAlternar_`, `pacMenuGerenciarExec_`, recolhendo `Redefinir senha`, `Desativar paciente`, separador e `Excluir cadastro...` sem vermelho decorativo `AGENTS.md` §5; quando `ativo === 'nao'`, exibe selo `Cadastro inativo` + botão `Reativar`), omitindo ações em `'Carregando…'`/`'Erro ao carregar'` e preservando funcionamento integral de teclado/clique pós-`outerHTML` em `p135ConfirmarDesativar` e `p135ConfirmarReativar`.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.8.2'`), `75/75` suítes Node (`backend_21_8_2.js` `27/27`, `backend_20.js` `167/167` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `146` ações, `backend_21_7.js` `21` modelos estruturados, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`45.325` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1823`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, `5` PDFs editoriais (`16` páginas PNG em `220 DPI` inspecionadas visualmente sob `data-tema="escuro"`, incluindo estresse `18` semanas anonimizado sob `PROF_PACIENTE_SEL = 'OUTRO'`) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, Playwright `..\PACOTE_21_8_2_fluxo.js` (`24/24` em `390×844` e `24/24` em `1280×800`, claro e escuro, capturas UI inspecionadas), `1` ciclo único `Z143` (`provar21_8_2` `ok: true`, `limpar14_3` com `sobras: 0` e `linhas_iguais_antes: true`), deploy `@139` (`clasp clone` diff `0`, `ping` `21.8.2`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.8.2.1 (Hotfix Pós-QA OS-4B) — Fechamento Integral da Trava 1 de Autoria Multi-Operação na `Grade Semanal Reativa (Seg–Dom)` (`ACHADO-01` `P1` / `VAC-020`) (21/12/2026, implantação @140, tag `v21.8.2.1`)

Correção cirúrgica Nível 1 do único achado (`0 P0 · 1 P1 · 0 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_8_2_os4b_2026-12-21_0255\PARECER_AUDITORIA.md`, mantendo **`146` ações** no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` 100% intocado e `21.9.0` reservado para a `OS-5`:

- **Validação determinística pré-Drive em `salvarMeuQuadro` (`ACHADO-01` / `VAC-020`, `Código.js`).** `VERSAO_PACOTE = '21.8.2.1'`. Extraídos os helpers puros `_qdrExtrairOpGradePaciente_(envObj, gEnv)` e `_qdrValidarOperacaoGradePaciente_(docOrig, envPacEfetivo)`, executados em `salvarMeuQuadro` antes de `_qdrMesclarEnvioPaciente_` e `_qdrGravarDocDrive_` (eliminando qualquer arquivo JSON órfão no Drive ou incremento de `revisao` em requisição recusada): recusa verbos desconhecidos ou divergentes entre envelope externo e interno (`codigo: 'operacao_invalida'`); exige `operacao_grade === 'editar_historico'` explícita sempre que `semana_historico_editada` estiver presente (`codigo: 'operacao_invalida'`); valida datas via `_qdrValidarDatasGradePayload_`; em `editar_historico`, exige `id_semana` não-vazio existente em `historico_semanas` (`codigo: 'semana_nao_encontrada'`) e bloqueia semanas consolidadas pelo psicólogo (`autoria === 'profissional'` -> `codigo: 'autoria_profissional'`); em `fechar_semana`, recusa com `codigo: 'limite_historico'` quando `52/52` semanas históricas forem `autoria === 'profissional'`.
- **Blindagem simétrica em `_qdrMesclarGradePaciente_` (`VAC-020`, `Código.js`).** Removidos o fallback implícito sem `operacao_grade` e o `.push()` quando `achouIdx === -1` no ramo `editar_historico` (atualizando exclusivamente quando `achouIdx >= 0 && historico[achouIdx].autoria !== 'profissional'`). Em `fechar_semana`, colisão de `paraFechar.id_semana` com semana `autoria === 'profissional'` preserva a entrada do profissional `100%` intocada e arquiva a semana do paciente sob novo `id_semana` único sufixado (`<prefixo>_pac_<n>`, `<= 57` chars compatível com `_qdrIdItemValido_`), enquanto a regra de capacidade de `52` semanas substitui `historico.shift()` cego pela remoção exclusiva do item mais antigo com `autoria !== 'profissional'`.
- **Guarda de UI e selo neutro na visão do paciente (`index-dev.html`).** `qdrGradeFecharSemana_('prof')` carimba `arq.autoria = 'profissional'`; `qdrGradeHistoricoHtml_(perfil, config, historico, editavel, ocultar, sig, extrasOpt)` renderiza o botão `Editar semana` apenas quando `perfil === 'prof' || sh.autoria === 'paciente'` e exibe `<span class="gas-selo">Registrada em sessão</span>` (zero vermelho `AGENTS.md` §5, zero emoji) nas semanas do profissional vistas pelo paciente; `qdrGradeAbrirDrawerHist_(perfil, idx)` e `qdrGradeSalvarDrawerHist_()` bloqueiam imediatamente abertura e envio quando `perfil === 'pac' && alvo.autoria !== 'paciente'`.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.8.2.1'`), suítes Node verdes (`backend_21_8_2.js` `30/30` incluindo `D10b`, `D10c` e `D10d`, `backend_21_8_1.js` `14/14`, `backend_21_8_0.js` `11/11`, `backend_21_7.js`, `backend_21_6.js`, `backend_20.js` `167/167` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `'21.8.2.1'`, `teste_escores.js`, `teste_fontes.js`), `validar_index_dev.py --depois` OK (`45.339` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1823`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`46.957/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, Playwright `..\PACOTE_21_8_2_fluxo.js` (`24/24` em `390×844` e `24/24` em `1280×800`, claro e escuro, capturas de `Histórico semanal` inspecionadas), deploy `@140` (`clasp clone` diff `0`, `ping` `21.8.2.1`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.9.0 (OS-5) — Redesenho Integral de `Mapas Terapêuticos`: Preview Compacto + Studio em Tela Cheia, Canvas Vetorial Interativo, 5 Topologias Distintas, Drawer `Detalhes do ponto` e 3 Estados `D1` (`OBS-13`, `OBS-15`, `D1`, `KEEP-01`..`KEEP-05`) (24/12/2026, implantação @141, tag `v21.9.0`)

- **Contratos preservados e cortes escopados (`Código.js`).** `VERSAO_PACOTE = '21.9.0'`; mantidas **`146` ações** no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` 100% intocado, `grade_semanal` (`OS-4B` / `VAC-020`) e os `6` modelos `tabular` (`rpd`, `ativacao_comportamental`, `balanca_decisao`, `escada_exposicao`, `resolucao_problemas`, `analise_funcional_multi`) 100% preservados. Em `QDR_CATALOGO_MODELOS.quadro_livre`, `nome` passa a `'Mapa Livre Colaborativo'`. Conforme `Apontamento #1`, `OBS-20` (`Onde quebrar o ciclo`) e `OBS-09` ficam fora da `21.9.0`: em `profGerarQuadroIa` e `_qdrNormalizarSaidaIa_`, `ciclo_manutencao` gera exclusivamente seu anel circular fechado horário (`b[N-1] -> b[0]`) sem bloco `"Onde quebrar o ciclo"` e sem injetar `automonitoramento` no prompt (mantendo `automonitoramento`, exclusão de `Privada` e `_iaTratamentoPaciente_` sem nome civil nos demais modelos).
- **Motor geométrico determinístico e solver anti-colisão (`Código.js` + `index-dev.html`).** `_qdrResolverColisoesBlocos_(blocos, opts)` e seu par espelhado no cliente `qdrResolverColisoesBlocos_(blocos, opts)` aplicam pré-desempilhamento determinístico para centros coincidentes + até `80` iterações de separação de bounding boxes com `gap = 28`, `minCoord = 28`, suporte a `ancoraId` e translação global preservando distâncias mútuas. `_qdrCalcularLayoutDeterministico_(modelo, blocos, arestas)` e `qdrCalcularLayoutDeterministico_(modelo, blocos, arestas)` implementam as `5` topologias distintas (além dos demais modelos `diagrama`/`hibrido`/`quadro_livre` em `_qdrHigienizarDocProf_` e `_qdrNormalizarSaidaIa_`): (1) `mapa_clinico` (`forma: 'elipse'` central + `1` ou `2` anéis radiais concêntricos defasados); (2) `temas_sessao` (`2–3` colunas alinhadas no topo + bloco de síntese centralizado abaixo); (3) `ciclo_manutencao` (`KEEP-04`, anel elíptico horário fechado para `2..15` elos); (4) `cinco_ps` (`Formulação dos 5 Ps`, `Problema atual` em `(385, 246)` cercado por `4` quadrantes fixos `(36, 36)`, `(744, 36)`, `(36, 464)`, `(744, 464)`); (5) `abc` (`KEEP-05`, `A -> B -> C` alinhados horizontalmente em `y = 48` + `Função e alternativa` centralizada abaixo em `(278, 264)`).
- **Preview compacto vs. Studio em tela cheia, Canvas interativo e Drawer lateral (`index-dev.html`).** Superfícies renomeadas para `Mapas Terapêuticos` (`#profAtalhoQuadros`, `#profMod-quadros`), aba `Mapas` (`#prtAba-quadro`), sub-aba `Mapas e Atividades` (`#qdrPacAbaQuadros`) e rótulos `QDR_ACESSO_ROT` (`Privado (só terapeuta)`, `Leitura para o paciente`, `Colaborativo (paciente preenche)`). Para todo documento `qdrEhModoMapaCanvas_(modelo, doc)`, `qdrDetalheProfHtml_` renderiza Preview compacto limpo (`qdrSvgDiagramaHtml_` no desktop `>= 768px` e alternador `Guiado | Mapa visual` `qdrPreviewAlternarVista_` no mobile `390×844`, mais `qdrMudarAcessoPreview_` e `qdrAbrirStudioDiretoBtn_`) e botão primário `Abrir Studio` (`qdrAbrirStudio_` / `qdrFecharStudio_` sobre `#qdrStudioOverlay`, `qdrStudioRender_`, `qdrStudioPreencherDom_`, `qdrToggleStudioInfo_`, `qdrEditarMetaStudio_`, `qdrStudioMudarAcesso_`, `qdrStudioEditarReguaGlobal_`). O Canvas SVG (`qdrStudioPintarCanvas_`, `qdrSvgElementosMapa_`, `qdrBordaNo_`, `qdrGeometriaArestas_`) desenha arestas borda-a-borda com setas vetoriais reais, deslocamento bidirecional e pílulas de rótulo legíveis, com câmera Pan/Zoom `50%–200%` (`qdrInstalarEventosViewport_`, `qdrAplicarTransformCamera_`, `qdrCanvasMudarZoom_`, `qdrCanvasWheel_`, `qdrAjustarTela_`), `Organizar` (`qdrOrganizarCanvasStudio_`), arrasto direto sem sobreposição (`qdrCanvasPointerDown_`, `qdrCanvasPointerMove_`, `qdrCanvasPointerUp_`) e navegação por teclado (`qdrNoKeyDown_`, `qdrMoverPontoTeclado_`). Clicar em um nó abre `#qdrDrawerPonto` (`qdrSelecionarPontoStudio_`, `qdrFecharDrawerPonto_`, `qdrStudioRenderDrawer_`, `qdrAdicionarPontoStudio_`, `qdrDrwEditarCampo_`, `qdrDrwMudarCategoria_`, `qdrDrwMudarCor_`, `qdrDrwToggleRegua_`, `qdrDrwEditarReguaRot_`, `qdrDrwEditarReguaVal_`, `qdrDrwEditarRotuloConexao_`, `qdrDrwRemoverConexao_`, `qdrDrwAdicionarConexao_`, `qdrDrwRemoverPontoAtual_`), com `Escape` em camadas (`Drawer` -> painel `Informações` -> `Studio`) e contraste escuro explícito (`VAC-011`).
- **Visão responsiva do paciente, PDF Editorial Família 4 e blindagem LGPD nas 9 superfícies (`index-dev.html`).** Em `qdrPacAbrirUm_` / `qdrPacRender_`, mapas abrem em `Guiado` em `< 768px` (`390×844`) e em `Mapa visual` em `>= 768px` (`1280×800`, `qdrPacPosRenderCanvas_`, `qdrPacPintarCanvas_`), com alternador 1-clique `Guiado | Mapa visual`, painel colaborativo de ponto `#qdrPacPontoBox` (`qdrPacSelecionarPontoMapa_`, `qdrPacFecharPontoBox_`, `qdrPacRenderPontoBox_`, `qdrPacEditarPontoMapa_`, `qdrPacEditarReguaMapa_`, preservando autoria do terapeuta `KEEP-03`) e botão `#qdrPacBtnPdf`. Na Família 4 (`qdrSvgDiagramaEditorialHtml_`, `qdrReguaEditorialHtml_`, `qdrExportarPdfEditorial_`), o PDF profissional usa `.hero-tag` `'MAPA TERAPÊUTICO COLABORATIVO'` e subtítulo `'Mapa Terapêutico Colaborativo • Uso clínico'` com tokens `--pdf-*` (`qdrCorTokensEditorial_`) imunes a `data-tema="escuro"`. `#qdrStudioSwDados` (`qdrStudioAlternarPrivacidade_`) sincroniza com `vmcSincronizarSwitchesPrivacidade_()`, limpando `QDR_CANVAS` / `#qdrStudioOverlay` em `vmcFecharSobreposicoes_()`, `profVoltarDashboard()`, `prtZerar_()`, `qdrZerar_()`, `sairDoSistema()` e `loginConcluir_()` e blindando as `9` superfícies sob `PROF_PACIENTE_SEL = 'OUTRO'` e `PROF_PACIENTES_MEM = {}` (`VAC-014` / `VAC-017`).
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.9.0'`), suítes Node verdes (`backend_21_9_0.js` `15/15` incluindo `225/225` cenários `1..15` blocos × `15` modelos, `backend_21_8_2.js` `30/30`, `backend_21_8_1.js` `14/14`, `backend_21_8_0.js` `11/11`, `backend_21_7_4.js` `21/21`, `backend_21_7.js` `20/20`, `backend_21_6.js`, `backend_20.js` `167/167` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `28/28`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`46.773` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1870`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, `3` PDFs Família 4 (`Ciclo de Manutenção`, `Formulação dos 5 Ps` e variante anonimizada, `6` páginas PNG em `220 DPI` inspecionadas) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, Playwright `..\PACOTE_21_9_0_fluxo.js` (`20/20` em `390×844` e `20/20` em `1280×800`) + `..\PACOTE_21_8_2_fluxo.js` (`24/24` em `390×844` e `24/24` em `1280×800`), deploy `@141` (`clasp clone` diff `0`, `ping` `21.9.0`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.9.0.1 (Hotfix Pós-QA OS-5) — Blindagem Flex e Contraste `:hover` no `#qdrStudioOverlay` (`VAC-004`), Arcos Externos e Camada Superior de Rótulos SVG sem Oclusão nos Mapas Horizontais, `temas_sessao` `3+` Blocos e Translação Simétrica `3600` (`ACHADO-01`..`03` / `VAC-021`) (24/12/2026, implantação @142, tag `v21.9.0.1`)

Correção cirúrgica Nível 1 dos `3` achados (`0 P0 · 2 P1 · 1 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_9_0_os5_2026-12-24\PARECER_AUDITORIA.md`, mantendo **`146` ações** no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` 100% intocado e `21.10.0` reservado para a `OS-6`:

- **Blindagem Flex de `#qdrStudioOverlay` e contraste `:hover`/`:focus-visible` de `.prof-lem-btn.prt-btn-pri` (`ACHADO-01` / `VAC-004` + `VAC-021`, `index-dev.html`).** Declarado `flex-shrink: 0` em `.qdr-studio-topbar`, `.qdr-studio-msg-bar` (wrapper de `QDR_PROF.msg` em `qdrStudioRender_`) e `.qdr-studio-info-panel` (`max-height: 34dvh; overflow-y: auto; flex-shrink: 0` em `@media (max-width: 767px)`), com `min-height: 0` em `.qdr-canvas-viewport` dentro de `.qdr-studio-stage`, eliminando `100%` da compressão Flexbox e da sobreposição sobre `#qdrStudioInfoBox` com `Informações` e `#qdrDrawerPonto` abertos simultaneamente. Adicionada regra explícita `.prof-lem-btn.prt-btn-pri:hover,.prof-lem-btn.prt-btn-pri:focus-visible,.qdr-studio-overlay .prof-lem-btn.prt-btn-pri:hover` após `.prof-lem-btn:hover`, preservando fundo `var(--c-action-hover)` e texto `var(--c-ink-inv)` (`>= 7:1`) no claro e no escuro.
- **Topologia `temas_sessao` `3+` blocos, roteamento em arco externo e camada `.qdr-edge-label` acima dos nós (`ACHADO-02` / `VAC-021`, `Código.js` + `index-dev.html`).** `VERSAO_PACOTE = '21.9.0.1'`. Em `_qdrCalcularLayoutDeterministico_` e `qdrCalcularLayoutDeterministico_` (paridade `1:1`), `temas_sessao` detecta o bloco final de síntese/encaminhamento já para `lista.length >= 3`, posicionando os `N - 1` temas nas colunas superiores e o bloco final centralizado na faixa inferior (`gapYT = 56`, eliminando o cruzamento `b1 -> b3` por trás de `b2` no template padrão de `3` blocos, além de corredor vertical `56–60 px` nas grades multi-linha). Em `qdrGeometriaArestas_`, conexões quase horizontais com vão estreito (`gapLivreH < lwEst + 28`) ou interceptando `3º` bloco intermediário são roteadas por arco quadrático externo superior/inferior (`yBordaNoEmX`, `xBordaNoEmY`, `segIntersetaRect`, com arco oposto ou concêntrico em pares `bidir` e ponta `marker-end` visível na borda livre), expandindo `minX, minY, maxX, maxY` por `(lx ± meiaL, ly ± 18)` e removendo o clamp `Math.max(0, ...)` do `viewBox` em `qdrSvgDiagramaHtml_` e `qdrSvgDiagramaEditorialHtml_` (enquadradas também em `qdrAjustarTela_`). `qdrSvgElementosMapa_` separa `arestasLinhasHtml` e `arestasRotulosHtml` (`<g class="qdr-edge-label" pointer-events="none">` mascarado por `prtMascararSeOculto_`), pintando os rótulos em camada acima dos nós (`#qdrStudioEdgeLabels` em `qdrStudioRender_`/`qdrStudioPintarCanvas_`, `#qdrPacEdgeLabels` em `qdrPacRender_`/`qdrPacPintarCanvas_`, `qdrSvgDiagramaHtml_` e `qdrSvgDiagramaEditorialHtml_`).
- **Translação simétrica no teto `3600` do solver anti-colisão (`ACHADO-03` / `VAC-021`, `Código.js` + `index-dev.html`).** Em `_qdrResolverColisoesBlocos_` e `qdrResolverColisoesBlocos_` (paridade `1:1`), após `shiftX`/`shiftY` para `minCoord = 28`, aplica-se translação rígida de conjunto `recuoX = Math.min(maxX - 3600, minPosX - minCoord)` e `recuoY = Math.min(maxY - 3600, minPosY - minCoord)` quando `maxX > 3600` ou `maxY > 3600` (mais passe contido com transferência de sobra quando o conjunto toca simultaneamente `28` e `3600`), garantindo `minGap >= 28 px` e `28 <= x, y <= 3600`.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.9.0.1'`), suítes Node verdes (`backend_21_9_0.js` `18/18` incluindo `temas_sessao` `3` blocos, `5`/`10` blocos em `(3600, 3600)` e paridade `1:1` cliente/servidor, `backend_21_8_2.js` `30/30`, `backend_21_8_1.js` `14/14`, `backend_21_8_0.js` `11/11`, `backend_21_7_4.js` `21/21`, `backend_21_7.js` `20/20`, `backend_20.js` `167/167` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `28/28`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`47.007` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1873`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, PDFs Família 4 de `Análise Funcional ABC` e `Mapa de Temas da Sessão` (`4` páginas PNG em `220 DPI` inspecionadas) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, Playwright `..\PACOTE_21_9_0_fluxo.js` (`24/24` em `390×844` e `24/24` em `1280×800`) + `..\PACOTE_21_8_2_fluxo.js` (`24/24` em `390×844` e `24/24` em `1280×800`), deploy `@142` (`clasp clone` diff `0`, `ping` `21.9.0.1`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.9.0.2 (Hotfix Pós-QA OS-5 — `OBS-P2-01`) — Contenção Responsiva de `#qdrDrawerPonto` dentro de `.qdr-studio-stage` com `#qdrStudioInfoBox` Simultâneo em `< 768px` (`VAC-021`) (27/12/2026, implantação @143, tag `v21.9.0.2`)

Correção cirúrgica Nível 1 do único apontamento ergonômico residual (`0 P0 · 0 P1 · 1 P2` -> `0 P0 · 0 P1 · 0 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_9_0_1_hotfix_2026-12-24\PARECER_AUDITORIA.md` (`OBS-P2-01`), mantendo **`146` ações** no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` 100% intocado e `21.10.0` reservado para a `OS-6`:

- **Contenção `max-height: min(60dvh, 100%)` de `.qdr-drawer-ponto` e equilíbrio via `:has()` de `.qdr-studio-info-panel` (`OBS-P2-01` / `VAC-021`, `Código.js` + `index-dev.html`).** `VERSAO_PACOTE = '21.9.0.2'`. Declarado `flex-shrink: 0` em `.qdr-drawer-head` e `.qdr-drawer-foot` e `min-height: 0` em `.qdr-drawer-body`. Em `@media (max-width: 767px)`, `.qdr-drawer-ponto` passa de `max-height: 60dvh` para `max-height: min(60dvh, 100%)` e `.qdr-studio-overlay:has(.qdr-drawer-ponto:not([hidden])) .qdr-studio-info-panel` reduz a faixa superior expansível de `34dvh` para `max-height: 22dvh` apenas quando `#qdrDrawerPonto` e `#qdrStudioInfoBox` estão abertos simultaneamente (sem alterar `qdrStudioRender_`), garantindo `0 px` de corte por `.qdr-studio-stage { overflow: hidden }` (`drwRect.top >= stageRect.top` e `drwRect.bottom <= stageRect.bottom`) e mantendo cabeçalho (`#qdrDrwBtnFechar` `>= 44 px`), corpo rolável (`>= 72 px`) e rodapé `100%` visíveis em `390×844` (`bodyClientHeight = 235 px`), `390×640` (`76 px`), `375×667` (`97 px`) e `1280×800` (`381 px`).
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.9.0.2'`), suítes Node verdes (`backend_21_9_0.js` `18/18`, `backend_21_8_2.js` `30/30`, `backend_20.js` `167/167` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `28/28`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`47.008` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1873`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK, Playwright `..\PACOTE_21_9_0_fluxo.js` (`24/24` em `390×844` e `24/24` em `1280×800`), deploy `@143` (`clasp clone` diff `0`, `ping` `21.9.0.2`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.10.0 (OS-6) — Onda 3A: Fluidez Camada 1 Cache SWR Volátil (`HIS_MEM` / `QDR_DOC_MEM` / `FIN_PAC_MEM`) e UI Otimista, Dashboard `Sessões` (`#sec-prof-sessoes` / `#sesProfSwDados`) + Engrenagem (`#profHeaderBtnConfig`), Densidade Mobile `390×844` da Lista de Pacientes, `Modo Focado` Real em Tela Cheia com `Esc` e Higiene A11y (`ERR-07`, `OBS-18`, `OBS-01`, `OBS-03`, `OBS-04`, `OBS-05`, `D2`, `D5`) (27/12/2026, implantação @144, tag `v21.10.0`)

- **Pilar 1 — Cache SWR em memória da aba & UI otimista (`ERR-07`, `OBS-18`, `D2`, `VAC-001`, `VAC-002`, `index-dev.html` + `VERSAO_PACOTE = '21.10.0'` em `Código.js`).** Mantidas **`146` ações** no `doPost` e **`12` abas** em `_loteProntuario_()` (zero ação nova no servidor; zero byte clínico em `localStorage`/`sessionStorage`). `HIS_MEM` (`HIS_SWR_TTL_MS = 90000`, `hisHidratarMem_`, `hisCarregar_`), `QDR_DOC_MEM` (`qdrMemGuardar_`, `qdrRevalidarDetalheSwr_`) e `FIN_PAC_MEM` (`finPacModuloHtml_`, `finPacCarregar_`) hidratam instantaneamente `Prontuário`, `Histórico de sessões`, `Mapas Terapêuticos` e `Financeiro` ao alternar `P1 -> P2 -> P1` (`0` ativações de `#loadingOverlay.visible`), com contadores monotônicos (`HIS_MEM_VER`, `QDR_MEM_VER`), invalidação síncrona em `profMemEsquecer_` seguida de revalidação silenciosa pós-gravação (`profPreBuscar_` + `hisCarregar_`), proteção de rascunhos/digitação/Studio abertos (`hisPrtTemRascunhoOuFocoVivo_`, `!qdrMudouProf_()`) e limpeza `100%` em `hisZerar_()`, `qdrZerar_()`, `finZerar_()`, `descartarCachesPaciente_()`, `loginConcluir_()` e `sairDoSistema()`. `prtArqCompAlternarCompart_` (`profAlternarCompartArqComp`) e `qdrMudarAcessoPreview_` / `qdrMudarAcessoSelect_` (`profSalvarQuadro` no Preview) aplicam atualização otimista imediata com `aria-busy="true"` silencioso e reversão automática + mensagem clara em `{ ok: false }` ou falha de rede.
- **Pilar 2 — Dashboard (`#profHeaderBtnConfig` + `#profAtalhoSessoes` / `#sec-prof-sessoes`) & Lista de Pacientes (`OBS-04`, `OBS-01`, `D5`, `index-dev.html`).** Em `.prof-header-acoes`, `#profHeaderBtnConfig` (`>= 44×44 px`, contraste `>= 7,28:1`, `cfgAbrirTela('inicio')`, retorno `14.32`) recolhe Configurações para o cabeçalho e libera o `8º` cartão do grid `.prof-atalhos` (`4×2` desktop / `2×4` mobile) para `#profAtalhoSessoes` (`sesProfAbrirVisaoGeral()`, `sesProfRender_()`). `#sec-prof-sessoes` consolida as sessões do consultório sobre `profLerAgenda` + `HIS_MEM` com filtros de `Paciente`, `Status` (vocabulário estrito `AGENTS.md` §5), `Modalidade` e `Janela`, atalhos 1-clique `Abrir prontuário` (preservando `PRT.ocultarDados`) e `Ver na Agenda`, e switch `#sesProfSwDados` (`10ª` superfície LGPD sincronizada por `vmcSincronizarSwitchesPrivacidade_()`, mascarando `<option>`, cartões, mensagens NFC/NFD e `aria-label`). Em `profRenderPacientes_()`, omitido o selo redundante `"Ativo"` nos ativos (mantendo `"Inativo"` nos desativados), alinhado `.prof-pac-info` à esquerda e neutralizado `.prof-pac-acao.perigo` em repouso (`var(--c-ink-3)`, mantendo `44×44 px`, `aria-label` e dupla confirmação `#pacExModal`, limpando também `#pacExTitulo` e contêineres de Agenda/Financeiro no logout).
- **Pilar 3 — `Modo Focado` real em tela cheia com expansão útil e precedência de `Escape` (`OBS-05`, `index-dev.html`).** Sob `html[data-prt-foco="1"]` e `body.prt-foco-ativo` em `#sec-prof-prontuario.active`, colapsam-se com `display: none !important` `#topbar` (zerando `padding-top` de `body.com-barra` e `.app`), `.prt-sessao-topo .gra-voltar` e `.prt-nav` (`deltaTop <= -48 px`), ampliando `.app` para `min(1320px, 100%)`. O botão flutuante `#prtBtnSairFoco` (`min-height: 44px`, `aria-keyshortcuts="Escape"`, oculto sob `.qdr-studio-overlay.aberto` e modais `.show`) e o listener em 2 fases (`_VMC_ESC_CAMADA_ACIMA` em captura + saída na camada mais externa devolvendo foco a `#prtSwFoco`) restauram o layout sem interferir em popovers/drawers/Studio/modais, com desligamento automático em `abrirSecao`, `prtVoltarLista_()`, `prtZerar_()` e `sairDoSistema()`.
- **Pilar 4 — Higiene de acessibilidade e formulários (`OBS-03`, `index-dev.html`).** `100%` dos controles `<input>`, `<select>` e `<textarea>` estáticos e de templates JS possuem `id` único (e `name` aplicável, preservando `md5 eab1cd8ab08e53e0612dc8fc749221a8` do gabarito clínico `16.5`), `0` `id`s duplicados no DOM vivo, `0` `<label for>` órfãos, `0` controles visíveis sem nome acessível e atributos `autocomplete` semânticos em login, ativação, Meus dados e Anamnese.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.10.0'`), suítes Node verdes (`backend_21_9_0.js` `18/18`, `backend_21_8_2.js` `30/30`, `backend_21_5_1.js` `10/10`, `backend_21_5_2.js` `10/10`, `backend_20.js` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `28/28`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`47.773` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1900`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), Playwright `..\PACOTE_21_10_0_fluxo.js` (`15/15` em `390×844` e `15/15` em `1280×800`, claro e escuro, `14` PNGs inspecionados visualmente) + `..\FECHO_varredura.js` (`34` telas em `390` e `1280`, `0` erros), deploy `@144` (`clasp clone` diff `0`, `ping` `21.10.0`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.10.0.1 (Hotfix Pós-QA OS-6) — Simetria `1:1` de `Escape` nas Camadas Internas sob `Modo Focado`, Ocultação Integral de `#prtBtnSairFoco` em Todos os Scrims Modais e `<form>` Semântico nos `3` Fluxos Secundários de Senha (`ACHADO-01`..`03` / `VAC-022`) (27/12/2026, implantação @145, tag `v21.10.0.1`)

Correção cirúrgica Nível 1 dos `3` achados (`0 P0 · 2 P1 · 1 P2` -> `0 P0 · 0 P1 · 0 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_10_0_os6_2026-12-27\PARECER_AUDITORIA.md` (`VAC-022`), mantendo **`146` ações** no `doPost`, `12` abas em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` 100% intocado e `21.11.0` reservado para a `OS-7`:

- **Simetria `1:1` de `Escape` entre guarda e fechamento de camada interna (`ACHADO-01` / `VAC-022`, `Código.js` + `index-dev.html`).** `VERSAO_PACOTE = '21.10.0.1'`. `vmcQualCamadaAbertaAcimaFoco_`, `vmcTemCamadaAbertaAcimaFoco_`, `vmcSincronizarEdicaoVivaPrt_` e `vmcFecharCamadaInternaEscape_` fecham exatamente `1` camada mais prioritária por toque de `Escape` antes de `prtSairFoco_(true)` — cobrindo `[popover]:popover-open` (`#gasMenuAcoesPop` / `#pacMenuGerenciarPop`), `#qdrStudioOverlay`, todos os modais `.p5-modal-overlay.show` / `.p11-mov.show` (incluindo `#p137SenhaModal`, `#pacExModal`, `#pacEdModal`, `#p135DesativarModal`, `#p135ReativarModal`, `#profLemEncerrarModal`, `#finModal`, `#locModal`, `#escModalComoUsar`), `.prt-rt-pop`, `PRT.iaMenu`, `QDR_PROF.menuIaSessao`, `QDR_PROF.menuMais`, `GAS_PROF.menuAcoes`, `PAC_GERENCIAR_MENU.aberto`, `.qdr-menu-pop`, `PRT.notasMenuIdx`, `PRT.notasTagAberta`, `PRT.notasModelos` (`prtNotasModelosFechar_()`) e `PRT.envio.turnoEditIdx` — sem destruir rascunhos/digitação viva nos blocos Rich-Text de Notas/Evolução.
- **Ocultação integral de `#prtBtnSairFoco` em todos os scrims modais (`ACHADO-02` / `VAC-022`, `index-dev.html`).** Regra CSS de `.prt-btn-sair-foco` expandida exclusivamente com seletores de classe em `:has()` (`VAC-006`) para cobrir `.qdr-studio-overlay.aberto`, `.p5-modal-overlay.show`, `.hist-modal-overlay.show`, `.pev-modal-overlay.show`, `.p11-mov.show`, `.rr-submodal-overlay.show`, `.folha-scrim.show` e `.age-fundo:not(.hidden)` (`display: none !important`).
- **`<form>` semântico nos `3` fluxos secundários de senha (`ACHADO-03` / `VAC-022`, `index-dev.html`).** `#loginAtivar`, `#formP137Senha` (`#p137SenhaModal`) e `#formPacSenha` (`#pacSenhaModal`) envolvem `100%` dos `7` campos `type="password"` restantes (`8/8` com `#formLogin`) em `<form novalidate>` com `<input type="text" autocomplete="username" class="hidden" tabindex="-1">` (`#loginAtivarUserAuto`, `#p137SenhaUserAuto`, `#pacSenhaUserAuto`), botões primários `type="submit"` sem `onclick` duplicado (`#btnSalvarSenha`, `#p137SenhaBtnEnviar`, `#pacSenhaBtnEnviar`) e limpeza em `sairDoSistema()`, zerando `100%` dos avisos `[DOM]` de formulários de senha no Chromium.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.10.0.1'`), suítes Node verdes (`backend_21_9_0.js` `18/18`, `backend_21_8_2.js` `30/30`, `backend_21_5_1.js` `10/10`, `backend_21_5_2.js` `10/10`, `backend_20.js` em `America/Sao_Paulo` e `TZ=UTC`, `backend_16_11.js` `28/28`, `teste_escores.js` `439/439`, `teste_fontes.js` `356/0`), `validar_index_dev.py --depois` OK (`48.004` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1903`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), Playwright `..\PACOTE_21_10_0_fluxo.js` (`18/18` em `390×844` e `18/18` em `1280×800`, claro e escuro, `0` avisos `[DOM]` via CDP), deploy `@145` (`clasp clone` diff `0`, `ping` `21.10.0.1`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.11.0 (OS-7) — Onda 3B (Fechamento `8/8` = `100%` da Spec Mestre Fase 5): Copiloto Clínico Longitudinal `"Pergunte ao Prontuário"` (`OBS-29` / `HT-13`), Análise Longitudinal IA + Referências Científicas DOIs nas Escalas (`OBS-30B` / `HT-14` / `KEEP-12`), `11ª` Superfície LGPD (`#copSwDados`) e PDF Editorial Família `6B` (`AGENTS.md` §6.4) (28/12/2026, implantação @146, tag `v21.11.0`)

- **Contratos Backend, Persistência Híbrida e Exclusão Segura (`Código.js`).** `VERSAO_PACOTE = '21.11.0'`; **`151` ações** no `doPost` (`+5` ações exclusivas de profissional validadas por `_lembreteAlvo_`, `0` públicas novas), **`12` abas** preservadas em `_loteProntuario_()` (`ABA_COPILOTO_CHATS = 'Copiloto_Chats'` [`10` colunas em `COLUNAS_COPILOTO_CHATS`] e `ABA_ANALISES_ESCALAS = 'Analises_Escalas'` [`9` colunas em `COLUNAS_ANALISES_ESCALAS`] criadas sob demanda na `Controle` fora do lote crítico), `appsscript.json` e `docs/escalas/fontes.json` 100% intocados. As `4` ações de leitura/IA (`profLerCopilotoChats`, `profPerguntarProntuarioIa`, `profLerAnalisesEscalas` e `profAnalisarEscalaIa`) residem em `ACOES_SO_LEITURA` e **fora de `ACOES_COM_TRAVA`** (`VAC-007`), adquirindo `_comTrava_` exclusivamente no trecho curto final de gravação em planilha (com idempotência por `id_envio`); `profGerenciarCopilotoChat` (`'renomear' | 'favoritar' | 'pasta' | 'apagar'`) roda em `ACOES_COM_TRAVA`, `ACOES_DA_AGENDA` e `VMC_ACOES_GRAVACAO`. As mensagens completas de cada conversa ficam em `Copiloto_Clinico/<sigla>/<chat_id>.json` no Drive do profissional (`_copLerDocDrive_`, `_copGravarDocDrive_`, cache `CacheService`), jamais expondo `arquivo_json_id` ao cliente (`_copMontarMetaCliente_`, `_copListarDoPaciente_`). Na exclusão do paciente (`profExcluirPaciente`), `_copilotoApagarDoPaciente_(controle, siglaPaciente, profissionalId)` remove `100%` das linhas da sigla em `ABA_COPILOTO_CHATS`, `ABA_ANALISES_ESCALAS` e jobs `alvo === 'escala_analise'` em `ABA_FILA_IA`, além de mover `Copiloto_Clinico/<sigla>` para a lixeira do Drive (`setTrashed(true)`).
- **Grounding Bruto Transversal e Blindagem Absoluta de `Privada` e PII (`OBS-29`, `HT-13`, `D3`, `Código.js`).** `_copMontarContextoBrutoPaciente_(alvo, sig, pergunta)` cruza diretamente os registros brutos de `9` fontes (`Sessoes`, `Notas_Sessao` públicas, `Evolucoes` CFP, transcrições `.txt` de `Envios_Sessao`, `Escalas`, `Automonitoramento`, `Planos_GAS` + `Respostas_GAS`, `Quadros_Clinicos` e campos estritamente clínicos da `Anamnese`), convertendo todos os timestamps UTC `Z` para `dd/MM/yyyy` local `BRT` (`_iaTsLocalInfo_`, `VAC-003` / `VAC-016`). Exclui `100%` dos blocos com `b.p === true` em `Notas_Sessao`, **jamais lê `ABA_ANOTACOES_COMP`**, remove `100%` dos campos civis diretos da `Anamnese` e higieniza nomes próprios (incluindo `alvo.paciente.nome_completo` da `Controle` mesmo sem `Anamnese` preenchida, com e sem acento NFC/NFD), CPF, e-mail e telefone em todos os textos livres via `_iaExtrairNomesPiiPaciente_` + `_iaAnonimizarPiiTextoPrompt_` antes de chamar `UrlFetchApp` (`IA_MODELO_CLINICO = 'gemini-4-hydrogen'` com fallback `D3` `404`/`410` para `IA_MODELO_PADRAO = 'gemini-3.5-flash-lite'`). O prompt impõe tratamento em 3ª pessoa (`_iaTratamentoPaciente_`), sinal `+` explícito, cautela em `N <= 3`, proibição absoluta de sugerir medicação psiquiátrica, vocabulário `"sessão"`/`"sessões"` e `"Status"` (`AGENTS.md` §5) e zero emojis Unicode.
- **Rigor Psicométrico, Trava Anti-Recálculo `input_hash` e Invisibilidade ao Paciente (`OBS-30B`, `HT-14`, `KEEP-12`, `Código.js` + `index-dev.html`).** `_escPrepararSerieAnaliseIa_` exige `n >= 2` aplicações válidas (`codigo: 'aplicacoes_insuficientes'` em `n < 2`), calcula deltas autoritativos frente à `1ª` aplicação e à imediatamente anterior e gera `input_hash` SHA-256 determinístico (`serieAssinatura`): chamadas em `profAnalisarEscalaIa` com série inalterada e `forcar !== true` retornam `reaproveitada: true` com `0` chamadas extras ao Gemini. Suporta `modo: 'agora'` e `modo: 'segundo_plano'` (Batch API `-50%` em `ABA_FILA_IA` `alvo: 'escala_analise'`, `_escBatchSessaoId_`, `_escPersistirAnaliseBatch_`, integrado a `_iaFilaDoPaciente_`, `_iaConsultarUmBatch_`, `profConsultarBatchIA` e `_iaRecolherBatches_`). `lerDadosPaciente` (`profLerDadosPaciente`) hidrata `analises_escalas: _escAnalisesDoPaciente_(controle, sigla)`, enquanto `lerEscalas` e `lerHistorico` jamais retornam análises IA. No `Painel das Escalas`, `escpReferenciasDoisHtml_` (`<details class="escp-ref-box">` com validação brasileira e links `https://doi.org/...` seguros de `ESC_ESCALAS[cod].ficha`) e `escpAnaliseLongitudinalHtml_` (`.escp-ia-box`, split-button `escpGerarAnaliseIa_` / `escpAlternarMenuIa_` / `escpConferirBatchAnalise_`, selo sincronizado vs `"Há novas aplicações desde a última análise"` via `escpAnaliseEstaSincronizada_` e confirmação `escpPedirRegerarAnalise_`) só renderizam quando `ESC_HIST_STATE.visaoProfissional === true && !!PROF_SESSAO`, mantendo a visão do paciente e a trava ética `BSS` (`escoreOculto: true`) `100%` intocadas.
- **UI `"Pergunte ao Prontuário"`, `11ª` Superfície LGPD (`#copSwDados`) e PDF Editorial Família `6B` (`index-dev.html`, `AGENTS.md` §6.4).** Os botões `#prtBtnCopiloto` (card `Prontuário` da Ficha), `#prtListaBtnCopiloto` (`#sec-prof-prontuario`) e `#escpBtnCopiloto` (`#sec-escalas-painel` prof) abrem `#sec-prof-copiloto` (`copAbrirPaciente_`, retorno exato `← Voltar` em `copVoltar_`), com layout lado a lado em desktop (`1280×800`, `.cop-btn-hist-mob` oculto via `.prof-lem-btn.cop-btn-hist-mob`) e drawer recolhível em mobile (`390×844` / `375×667`, `0 px` overflow), `4` prompt starters (`COP_STARTERS_CLINICOS`), pílulas `.cop-fonte-pill` em `dd/MM/yyyy`, chips `.cop-chip-btn` (`>= 44 px`, `copClicarChipFollowup_` por índice sem PII em atributos DOM), nota ética `#copNotaEtica`, organização por pastas/favoritas/busca/renomeação/exclusão, simetria `1:1` de `Escape` (`copTemCamadaInternaAberta_`, `copFecharCamadaEscape_`, `escpFecharMenuIa_` integrados a `vmcQualCamadaAbertaAcimaFoco_`, `vmcFecharCamadaInternaEscape_` e ocultação CSS `:has()` de `.prt-btn-sair-foco`, `VAC-022`), caches SWR voláteis `COP_MEM` e `ESCP_ANALISE_MEM` (`0` bytes em Web Storage, limpos em `copMemEsquecer_`, `copZerar_`, `prtZerar_`, `descartarCachesPaciente_`, `loginConcluir_` e `sairDoSistema`) e `#copSwDados` sincronizado nas **`11/11` superfícies LGPD** (`vmcSincronizarSwitchesPrivacidade_()`). `copExportarPdfEditorial_()` gera o PDF Família `6B` via `vmcImprimirDocumentoEditorial_()` com `.hero-tag: 'SÍNTESE CLÍNICA • CONFIDENCIAL'`, `<= 1` caixa `#F6F6FB` na Página 1 e `0` nas Páginas `2..N`, preservação de máscaras `****` (`copBlocosTextoEditorialPdf_`) e precedência estrita de `sigla` (`VAC-017`).
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.11.0'`), `75/75` suítes Node `backend_*.js` em `America/Sao_Paulo` e `75/75` sob `TZ=UTC` (`backend_21_11_0.js` `25/25`, `backend_18_10a.js`, `backend_16_11.js` `'21.11.0'` / `151` ações, `backend_21_9_0.js`, `backend_21_8_2.js`, `backend_20.js`), `teste_escores.js` (`439/439`), `teste_fontes.js` (`356/0`), `validar_index_dev.py --depois` OK (`49.438` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1957`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), PDFs Família `6B` multi-página (`3` págs. normal + `3` págs. anonimizado sob `PROF_PACIENTE_SEL = 'OUTRO'`, `6` PNGs `220 DPI` inspecionados sob `data-tema="escuro"`) aprovados com `exit code 0` em `editorial/validar_material.py --perfil sistema`, Playwright `..\PACOTE_21_11_0_fluxo.js` (`15/15` em `390×844` e `15/15` em `1280×800`, claro e escuro, `0` avisos `[DOM]`, `9` PNGs UI inspecionados), `1` único ciclo `Z143` no `@HEAD` real (`sobras: 0`, `linhas_iguais_antes: true`), deploy `@146` (`clasp clone` diff `0`, `ping` `21.11.0`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.11.0.1 (Hotfix Pós-QA OS-7) — Anonimização Case-Insensitive `'gi'` de PII + Apóstrofos + Filtro `Privada` Legado, Preservação `115/115` DOIs Elsevier/Wiley/SICI (`<768::...>`) e Coerência LGPD Inline / `Escape` / SWR Batch (`ACHADO-01`..`03` / `VAC-023`) (28/12/2026, implantação @147, tag `v21.11.0.1`)

Correção cirúrgica Nível 1 dos `3` achados (`0 P0 · 2 P1 · 1 P2` -> `0 P0 · 0 P1 · 0 P2`) do parecer independente `VMC-offline\auditorias\pacote_21_11_0_os7_2026-12-28\PARECER_AUDITORIA.md` (`VAC-023`), mantendo **`151` ações** no `doPost` (`0` ações novas), **`12` abas** em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` e `docs/escalas/fontes.json` 100% intocados (zero `Z143` e zero re-renderização `220 DPI`, Família `6B` já homologada `exit code 0`):

- **Anonimização case-insensitive `'gi'` de PII + apóstrofos + filtro `Privada` legado (`ACHADO-01` / `VAC-023`, `Código.js`).** `VERSAO_PACOTE = '21.11.0.1'`. Em `_iaAnonimizarPiiTextoPrompt_`, os candidatos são extraídos por `t.split(/\s+/)` e `t.split(/[\s\-'’]+/)` (cobrindo sobrenomes com apóstrofo reto/curvo como `Sant'Anna` e `D'Ávila`), `mapaDiac` inclui `y: '[yýÿYÝŸ]'`, `padraoFlexivel` aceita `['\u2019]` e a `RegExp` é compilada com flag **`'gi'`**, garantindo `0%` de vazamento independentemente de `CAIXA ALTA`, `minúsculas`, `Title Case`, `NFC` ou `NFD` na pergunta atual, nas `9` fontes brutas e em `historico_conversa` multi-turno. Em `_copMontarContextoBrutoPaciente_`, o filtro de blocos `Privada` em `Notas_Sessao` rejeita `b.p === true || b.p === 1 || /^(true|1|sim)$/i.test(String(b.p || '').trim())`.
- **Preservação `100%` dos `115` links DOIs nas `40` escalas do catálogo (`ACHADO-02` / `VAC-023`, `Código.js` + `index-dev.html`).** `_escHigienizarFichaCatalogo_` (`Código.js`) e `escpReferenciasDoisHtml_` / `escpFormatarRefSeguraHtml_` (`index-dev.html`, sem `#` literal `VAC-006`) removem apenas tags HTML reais (`/<\/?[a-zA-Z][^>]*>/g`), preservando o segmento numérico SICI `<768::AID-JCLP2270510607>` da `BIS-11`. `escpFormatarRefSeguraHtml_` linkifica URLs `https://doi.org/...` preservando parênteses balanceados internos (`DASS-21`, `URICA-A/D/T/HA`, `PSWQ` x2, `BIS-11`), aparando `)` final apenas enquanto `count(')') > count('(')` (`(corrigendum: ...)` da `BIS-11`), codificando `<` e `>` como `%3C` e `%3E` no atributo `href` e escapando o texto visível com `esc()`.
- **Proteção LGPD de inputs inline do Copiloto, simetria `1:1` de `Escape` em `.escp-ia-confirma` e sincronia SWR pós-Batch `-50%` (`ACHADO-03` / `VAC-022` + `VAC-023`, `index-dev.html`).** Sob `PRT.ocultarDados === true`, `copAlternarPrivacidade_()`, `copSincronizarInputsVivos_()` e `vmcSincronizarSwitchesPrivacidade_()` fecham `COP_STATE.renomeandoId`/`editandoPastaId` e limpam `renomearTexto`/`pastaTexto`, `copIniciarRenomear_()` e `copIniciarPasta_()` bloqueiam abertura exibindo feedback informativo discreto (`Ative "Dados do paciente" para renomear ou editar a pasta da conversa.`) e `copRender_()` jamais renderiza ou popula `#copInputRenomear` / `#copInputPastaInline` enquanto `PRT.ocultarDados` estiver ativo. O novo helper `escpFecharConfirmaRegerarIa_(devolverFocoOpt)` fecha `.escp-ia-confirma` (`ESCP_IA_STATE.confirmarRegerarCod`) e devolve foco a `#escpIaBtnRegerar-<codId>`, integrado a `vmcQualCamadaAbertaAcimaFoco_` (`'escp_iaconfirma'`), `vmcFecharCamadaInternaEscape_` e `vmcFecharSobreposicoes_`. Em `escpGerarAnaliseIa_` e `escpConferirBatchAnalise_`, a conclusão sincroniza `vmcPacMemPorSigla_(sig).analises_escalas` (além de `ESCP_ANALISE_MEM` e `PROF_PACIENTE_SEL.analises_escalas`) e limpa o job `'processando'` em `HIS.dados.fila_ia` e `HIS_MEM[kSig]`, preservando o cache SWR em `P1 -> P2 -> P1`.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.11.0.1'`), `75/75` suítes Node `backend_*.js` em `America/Sao_Paulo` e `75/75` sob `TZ=UTC` (`backend_21_11_0.js` `29/29`, `backend_18_10a.js` `81/81`, `backend_16_11.js` `28/28`, `backend_20.js`), `teste_escores.js` (`439/439`), `teste_fontes.js` (`356/0`), `validar_index_dev.py --depois` OK (`49.547` linhas, `hex: 0`, `rgba: 17`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1958`, `sem chamada: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), Playwright `..\PACOTE_21_11_0_fluxo.js` (`18/18` em `390×844` e `18/18` em `1280×800`, claro e escuro, `115/115` DOIs nas `40` escalas com `0` falhas e `0` XSS, `0` avisos `[DOM]`, `8` PNGs UI inspecionados), deploy `@147` (`clasp clone` diff `0`, `ping` `21.11.0.1`), `vmc_fumaca.js` e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.11.1 — Menu Único de Conta na `#topbar` (`#userBadgeBtn` + `#contaMenuPop`), Remoção dos `2` Botões `Sair` Soltos, Engrenagem Dentada `#i-settings` e Fallback Defensivo de Saudação (28/12/2026, implantação @148, tag `v21.11.1`)

Melhoria cirúrgica Nível 1 da Opção A aprovada pelo titular (`Antigravity\ORDEM-DE-SERVICO-PACOTE-21-11-1.md`), mantendo **`151` ações** no `doPost` (`0` ações novas, `VERSAO_PACOTE = '21.11.1'`), **`12` abas** em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` e `docs/escalas/fontes.json` 100% intocados (zero `Z143` e zero re-renderização `220 DPI`), e preservando `Pacote 21.12.0` reservado para `OS Motor 3 — Guardião Interno`:

- **Crachá interativo `#userBadgeBtn` e menu popover unificado `#contaMenuPop` na `#topbar` (`index-dev.html`).** Removidos integralmente o botão de saída solto da barra (`.btn-logout`), o segundo botão de saída do banner (`.prof-btn-logout`, reduzindo `rgba` fora de `:root` de `17` para `14`), o hambúrguer legado do paciente (`#pacHamburgerWrap`, `#pacHamburgerBtn`, `#pacHamburgerMenu`, `.pac-hamburger-*` e `pacToggleHamburger`) e a ocultação mobile `@media (max-width:540px)` de `#userBadgeText`. Dentro de `#userBadge`, `#userBadgeBtn` (`min-width: var(--hit-min); min-height: var(--hit-min)`, `aria-haspopup="menu"`, `aria-controls="contaMenuPop"`, `#userBadgeIco` `#i-user` de fallback quando a sigla está vazia, `#userBadgeText` visível em `1280×800`, `390×844` e `375×667`, e `.user-badge-chev` `#i-chevron-down`) abre `#contaMenuPop` (`z-index: 95`, `CONTA_MENU_ABERTO`): cabeçalho `#contaMenuCab` (`#contaMenuNome` + `#contaMenuSub`, exibindo exclusivamente os dados da conta logada sem PII de paciente), grupo do psicólogo `#contaMenuGrupoProf` (`#contaMenuBtnConfig` `Configurações`, `#contaMenuBtnDados` `Meus dados`), grupo do paciente `#contaMenuGrupoPac` (`#pacHamburgerAnamnese` `Minha anamnese` preservado para `atualizarMenuConformeSessao()`, `#contaMenuBtnSenhaPac` `Alterar senha` via `pacHamburgerAcao`), seletor `#contaMenuTemaWrap` (`.conta-tema-op` `Auto | Claro | Escuro` `>= 44×44 px` sem transição `color` para troca instantânea `0ms` com contraste `>= 4,5:1` `VAC-004` via `vmcTemaEscolher_` / `vmcTemaPintar_`), `.conta-menu-sep` e `#contaMenuBtnSair` (`Sair da conta` em `var(--c-ink)` neutro sem vermelho decorativo `AGENTS.md` §5, acionando `contaMenuSair_()` -> `confirmarSaida(sairDoSistema)`).
- **Roteamento contextual de `Configurações`, simetria `1:1` de `Escape` (`VAC-022`), `Modo Focado` e ciclo de vida (`index-dev.html`).** `contaMenuSincronizar_()`, `contaMenuAbrir_(viaTecladoOpt)`, `contaMenuFechar_(devolverFocoOpt)`, `contaMenuAlternar_(ev)`, `contaMenuIrConfig_()` e `contaMenuIrMeusDados_()` governam o menu com navegação por teclado (`ArrowDown`/`ArrowUp`), clique externo e devolução de foco a `#userBadgeBtn` no `Escape` (`'conta_menu'` registrado em `vmcQualCamadaAbertaAcimaFoco_` e `vmcFecharCamadaInternaEscape_`). Em `contaMenuIrConfig_()`: (1) se `secaoAtivaId() === 'sec-prof-config'` (ou subtelas com `CFG.dentro`), apenas fecha o menu / restaura o modo `'geral'` sem sobrescrever `CFG.origem` nem `CFG.origemSecao` (anti-loop); (2) sob `PROF_FLUXO`, passa por `confirmarSaida(...)` encerrando `PROF_FLUXO` de forma síncrona antes de `cfgAbrirTela('inicio')`; (3) em `sec-prof-agenda-cal`, chama `cfgAbrirTela('agenda')`; (4) nas demais seções do psicólogo, grava `CFG.origemSecao = secAtual` e chama `cfgAbrirTela('secao')`, enquanto `cfgVoltar_()` retorna exatamente a `CFG.origemSecao` quando `CFG.origem === 'secao'` (com fallback seguro para `'sec-prof-dashboard'`). `contaMenuFechar_(false)` é executado em `prtAplicarFoco_()` (ao entrar em `Modo Focado`), `vmcFecharSobreposicoes_()`, `topbarAtualizar()`, `abrirSecao()`, `pacHamburgerAcao()`, `profVoltarDashboard()`, `atualizarBadgeUsuario()`, `loginConcluir_()` e `sairDoSistema()`.
- **Banner `.prof-header`, engrenagem dentada `<symbol id="i-settings">`, fallback defensivo e contenção `375×667` (`index-dev.html`).** `#profHeaderBtnConfig` preserva `onclick="cfgAbrirTela('inicio')"` e acrescenta `<span class="prof-btn-config-txt">Configurações</span>` (visível em `>= 640px`, oculto em `< 640px`). `<symbol id="i-settings">` substitui os raios retos antigos pela engrenagem dentada clássica de `8` dentes em `viewBox="0 0 24 24"`. `profAtualizarCabecalhoConta_()` (chamada em `loginConcluir_`, `profAbrirMeusDados`, `profSalvarMeusDados` e `atualizarBadgeUsuario`) normaliza `PROF_SESSAO.crp` via `vmcNormalizarCrpPdf_()`, preenche `#profNomeHeader` e `#profSiglaHeader` sem jamais produzir `'undefined'` e alterna `#userBadgeIco` quando `sigla` é vazia. `#profMeusDadosModal .p5-modal-card` adota `max-height: calc(100vh - 24px); display: flex; flex-direction: column` com `.p5-modal-body` rolável (`VAC-021`).
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.11.1'`), `75/75` suítes Node `backend_*.js` em `America/Sao_Paulo` e `75/75` sob `TZ=UTC` (`backend_21_11_0.js` `29/29`, `backend_16_11.js` `28/28`, `backend_20.js`), `teste_escores.js` (`439/439`), `teste_fontes.js` (`356/0`), `validar_index_dev.py --depois` OK (`49.785` linhas, `hex: 0`, `rgba: 14`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1965`, `sem chamada: 0`, `classes novas sem uso: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), Playwright `..\PACOTE_21_11_1_fluxo.js` (`9/9` em `390×844`, `9/9` em `375×667` e `9/9` em `1280×800`, claro e escuro, `12` PNGs inspecionados, `0` avisos `[DOM]`) + `..\PACOTE_21_10_0_fluxo.js` (`18/18` em `390` e `1280`) + `..\PACOTE_21_11_0_fluxo.js` (`18/18` em `390` e `1280`) + `..\FECHO_varredura.js` (`34` telas em `390` e `1280`, `0` erros), deploy `@148` (`clasp clone` diff `0`, `ping` `21.11.1`), `vmc_fumaca.js` (`p21111-pub`) e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.11.2 — Remoção Total de Sigla na `#topbar`, em `#contaMenuCab` e em `#profSiglaHeader` (29/12/2026, implantação @149, tag `v21.11.2`)

Ajuste cirúrgico Nível 1 da Opção A decidida pelo titular (`Antigravity\ORDEM-DE-SERVICO-PACOTE-21-11-2.md`, `CP-053`), mantendo **`151` ações** no `doPost` (`0` ações novas, `VERSAO_PACOTE = '21.11.2'` única linha alterada em `Código.js`), **`12` abas** em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` e `docs/escalas/fontes.json` 100% intocados (zero `Z143` e zero re-renderização `220 DPI`), preservando `Pacote 21.12.0` (`@150`, `v21.12.0`, `200ª ed.`) reservado para `OS Motor 3 — Guardião Interno`:

- **`#userBadgeBtn` sem sigla (`index-dev.html`).** Removido `<span id="userBadgeText">TST</span>` do HTML e todas as referências a `userBadgeText` do JS (`profAtualizarCabecalhoConta_()`, `atualizarBadgeUsuario()`, `sairDoSistema()`) — `0` ocorrências em `repo-github\` —, e removida a classe `.hidden` inicial e os toggles sobre `#userBadgeIco`, exibindo sempre e exclusivamente `#i-user` + `.user-badge-chev` (`#i-chevron-down`) com alvo `>= 44×44 px` e contraste WCAG AA `>= 4,5:1` em claro, `:hover` e escuro (`VAC-004`).
- **Cabeçalho `#contaMenuCab` e banner `.prof-header` sem fallback de sigla (`index-dev.html`).** Para psicólogo (`PROF_SESSAO`): `nomeP = String(PROF_SESSAO.nome_completo || '').trim() || 'Profissional'` (sem fallback para `sigla`), e `#contaMenuSub` / `#profSiglaHeader` exibem `profAreaTitulo_() + (crpP ? ' · CRP ' + crpP : '')` (sem `· VMC` / `· <sigla>`). Para paciente (`carregarSessao()`): `nomeC = String(pac.nome || '').trim() || String(pac.nome_completo || '').trim() || 'Paciente'` (sem fallback para `sigla`), e `#contaMenuSub` exibe sempre `'Área do Paciente'` (removido `'Código ' + sigC`). `vmcSiglaSessao_()` permanece intacta para isolamento interno de rascunhos em `sessionStorage`.
- **Testes.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.11.2'`), `75/75` suítes Node `backend_*.js` em `America/Sao_Paulo` e `75/75` sob `TZ=UTC` (`backend_16_11.js` `VERSAO_PACOTE = 21.11.2`), `teste_escores.js` (`439/439`), `teste_fontes.js` (`356/0`), `validar_index_dev.py --depois` OK (`49.757` linhas, `hex: 0`, `rgba: 14`, `font-size < 13px: 0`, `emoji: 0`, `funções: 1965`, `sem chamada: 0`, `classes novas sem uso: 0`), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), Playwright `..\PACOTE_21_11_2_fluxo.js` (`5/5` em `390×844`, `5/5` em `375×667` e `5/5` em `1280×800`, claro e escuro, `15/15` PNGs inspecionados, `0` avisos `[DOM]`) + `..\PACOTE_21_11_1_fluxo.js` (`9/9` em `390`, `375` e `1280`) + `..\PACOTE_21_10_0_fluxo.js` (`18/18` em `390` e `1280`) + `..\PACOTE_21_11_0_fluxo.js` (`18/18` em `390` e `1280`) + `..\FECHO_varredura.js` (`34` telas em `390` e `1280`, `0` erros), deploy `@149` (`clasp clone` diff `0`, `ping` `21.11.2`), `vmc_fumaca.js` (`p21112-pub`) e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.12.0 (`OS Motor 3 — Guardião Interno`) — Faxina 7d de Colegas em Lixeira 30d Desacoplada do Ping (`E5`), Estorno de Cota Diária, Silêncio Noturno `22h00–06h59 BRT`, Expurgo Seletivo `> 7d` em `ScriptProperties`, Backup Dominical `03h30 BRT` (`E3`) e Telemetria Zero-PII em `Saúde_Robôs` (`E14`) (29/12/2026, implantação @150, tag `v21.12.0`)

Entrega integral de `AUTOMACAO-GOOGLE\motor3-guardiao-cogniativo\OS_MOTOR3_GUARDIAO_COGNIATIVO.md` (`CP-053` + Despacho Central), mantendo **`151` ações** no `doPost` (`0` ações novas), **`12` abas** em `_loteProntuario_()`, `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `0` alterações funcionais na UI de `index-dev.html` (apenas paridade do marcador da linha 2 com `VERSAO_PACOTE = '21.12.0'`), `appsscript.json`, `docs/escalas/fontes.json` e `Investimentos\Código.js` (`E24` congelado) `100%` intocados:

- **Separação e segurança da faxina de áudios de colegas (`E5`, `Código.js`).** `_envioLimparAudiosColegas_(quando, opcoes)` mantém intactas a blindagem tripla do dono (`_calDoDono_(pid) || sigProf === 'VMC' || pid === 'PROF_VMC' || pid.toUpperCase() === 'PROF_VMC'`) e a conferência prévia de transcrição não vazia (`txtOk`), invertendo a remoção para usar **`DriveApp.getFileById(x.arquivo_id).setTrashed(true)`** (Lixeira do Google Drive com retenção de 30 dias) como caminho primário e fallback REST v3 `PATCH` `{ trashed: true }` para Shared Drives (**zero `DELETE` irreversível**). Removida `100%` a chamada silenciosa de dentro de `monitorarPing_()`, criando-se `executarFaxinaColegasDiaria_(quando)` (invólucro público `rodarFaxinaColegasAgora()`) com gatilho próprio às `04h15 America/Sao_Paulo` e `simularFaxinaColegasEnsaio(quando)` `100%` somente-leitura (`0` `setTrashed`, `0` escrita em `Envios_Sessao` e `0` escrita em `Saúde_Robôs`).
- **Estorno de cota diária, silêncio noturno `22h00–06h59 BRT` e higiene `> 7 dias` em `ScriptProperties` (`E14`, `Código.js`).** `_reservarEmail_` normaliza valores inválidos/negativos para `0`, aplica o teto `max` apenas em reservas positivas (`n > 0`) e expõe `_estornarEmail_(cota, quantos, dono)` com clamp `>= 0` em todos os `10` fluxos de envio quando `_enviarEmail_` retorna `false` ou lança exceção. `enviarAvisosSessao_(quando)` valida `noite = agora.hora >= '22:00' || agora.hora < '07:00'` (`silencio_noturno: 1 | 0`), bloqueando lembretes de sessão e retentativas pós-meia-noite ao paciente na madrugada sem interromper `_calRecolocar_`, `_calSincronizar_`, `_calSincLembretes_`, `_meetSincPendentes_` nem a fila explícita `_ageEnviarFilaLinksNovos_`. Após `00h05 BRT` (no máx. 1x por janela `CacheService` `'m3:expurgo_cotas:' + agora.data`, `0` novas propriedades permanentes), `_motor3ExpurgarCotasAntigas_` remove exclusivamente chaves que casam com `RE_CHAVE_COTA_DIARIA = /^(emails|redefinicoes|lembretes|sessoes|cobrancas|proprios):(?:[A-Za-z0-9_-]+:)?(\d{4}-\d{2}-\d{2})$/` com `(diaHoje - diaChave) > MOTOR3_EXPURGO_COTAS_DIAS` (`7` dias), preservando `100%` de `GEMINI_API_KEY`, `GOOGLE_OAUTH_*`, `SEGREDO_SESSAO`, `PIMENTA_SENHA`, `E3_*`, `gcal:*`, `envio:*` e demais chaves permanentes.
- **Vigia interno, backup dominical `03h30 BRT`, `4` gatilhos idempotentes e `4` heartbeats Zero-PII em `Saúde_Robôs` (`E3` + `E14`, `Código.js`).** `_e3AvisarFalhaPing_` corrige `"O monitor horário"` para `"O monitor diário"`. `executarBackupSemanal_()` aciona `backupSobDemanda_()` aos domingos (`03h30 America/Sao_Paulo`, retenção das `5` datas limpas mais recentes), complementando o pré-voo `clasp --user run run-function rodarBackupAgora` antes de pacotes Nível 2/3. `instalarGatilhos()` limpa os `6` handlers gerenciados e registra de forma idempotente `monitorarPing_` (`7 h`), `enviarLembretes_` (`5 min`), `executarFaxinaColegasDiaria_` (`04h15`) e `executarBackupSemanal_` (`SUNDAY` `03h30`). `_motor3RegistrarBatimento_` (isolado em `try/catch` sobre `SENTINELA_PLANILHA_ID` ou `MOTOR3_SAUDE_PLANILHA_SOMBRA_ID` na aba `ABA_SAUDE_ROBOS`, schema `10` colunas `COLUNAS_SAUDE_ROBOS` `1:1` com `NucleoSentinela.js` e `_motor3ContagensZeroPii_` aceitando apenas números finitos/booleanos) grava `motor3_lembretes_5min` via `_motor3HeartbeatLembretes_` (throttle `15 min` via `CacheService`, bypass imediato em `falhas > 0`, `sem_cota > 0` ou recuperação `VERDE`), `motor3_faxina_colegas`, `motor3_ping_interno` e `motor3_backup_planilhas`.
- **Testes e prova real.** `node --check Código.js` OK (`VERSAO_PACOTE = '21.12.0'`), **`76/76` suítes Node `backend_*.js` em `America/Sao_Paulo` e `76/76` sob `TZ=UTC`** (nova suíte `scripts/testes/backend_21_12_0_guardiao.js` `23/23` em `BRT` e `TZ=UTC`), `teste_escores.js` (`439/439`), `teste_fontes.js` (`356/0`), `validar_index_dev.py --depois` OK (`49.757` linhas, `hex: 0`, `rgba: 14`, `emoji: 0`, `funções: 1965`, `0` falhas), `conferir_tamanho_claude_md.py` OK (`45.302/50.000 B`), `conferir_entrega_16_5.py --so-gabarito` OK (`IGUAL`), Playwright `..\PACOTE_21_11_2_fluxo.js` (`5/5` em `390×844`, `375×667` e `1280×800`), execução real no Apps Script de `simularFaxinaColegasEnsaio` (`protegidos_dono: 1, apagados: 0, falhas: 0`), `rodarBackupAgora` (`Backups\2026-12-29\`, `48/48` planilhas copiadas, `erros = 0`, `retencao_rodou = true`) e `instalarGatilhos` (`4` gatilhos criados), deploy `@150` (`clasp clone` diff `0` `VAC-008`, `ping` `21.12.0`), `vmc_fumaca.js` (`p21120-pub`) e `pre_flight_engenharia.py --modo pos` (`aprovado: true`).

## Pacote 21.13.0 — Usabilidade Pós-Sessão 19 (`v2`): `#gasAvalModal` Passo a Passo + `N/A`, `#profLemForm` Multi-Recurso, Mapas `2 × 2` Anti-Colisão, Correções Editoriais PDF `E1..E10` (`Zero-PII`), `Arquivos Compartilhados`, Corte Temporal `<= fimDaSessao(s)` (`VAC-024`) & Integridade da Evolução/Escalas (29/12/2026)

Entrega conjunta backend + frontend (`CP-055` / `OS 21.13.0 v2`), mantendo **`151` ações** no `doPost` (`0` ações novas), **`12` abas** em `_loteProntuario_()` (`0` abas ou colunas novas), `appsscript.json` e `docs/escalas/fontes.json` `100%` intocados, além da citação literal dos `3` símbolos do Motor 3 (`MOTOR3_EXPURGO_COTAS_DIAS`, `_motor3HeartbeatLembretes_` e `ABA_SAUDE_ROBOS`):

- **Frente 1 — Avaliação GAS passo a passo (`1` meta por etapa + `N/A`), `Partida` rápida inline e `Salvar plano` no topo (`index-dev.html`).** `gasAvalRender_()` (`#gasAvalModal`) opera `1` meta ativa por etapa (`GAS_PROF.aval.etapaIdx`: `0..metasAtivas.length - 1` + etapa `Resumo e Observação`) com pílulas superiores acessíveis (`>= 44px`), selos discretos `Partida` (`nv === Number(m.nivel_inicial)`) e `Última nota` (`nv === Number(est.nota_atual)` quando `pl.total_avaliacoes > 0`), e botão explícito `Não aplicável neste período (N/A)` (`#gasAvalBtnNa`, `GAS_PROF.aval.puladas[m.id] = true`, omitindo a meta de `listaNotas` para acionar nativamente o `carry-forward` parcial de `_gasCalcularSerie_()` sem nota `0` artificial). Em `gasProfDetalheHtml_()`, quando `pl.total_avaliacoes === 0` e `pl.status === 'ativo'`, cada meta exibe seletor segmentado rápido `Partida (-2 | -1 | 0)` (`gasSalvarPartidaRapida_`), e `gasProfFormHtml_()` inclui `#gasBtnSalvarPlanoTopo` na barra superior.
- **Frente 2 — `#profLemForm` multi-recurso em `1` único salvamento + dia da semana explícito em `Toda semana` (`Código.js` + `index-dev.html`).** `profSalvarLembrete` e `profLembrarAgora` aceitam opcionalmente `dados.itens` (`1..15` recursos `{ id, tipo, instrumento, texto }` com a mesma agenda), validados atomicamente por `_lembreteValidarLote_` antes de qualquer escrita/envio e persistidos sob `1` único `_comTrava_`, abrindo todas as escalas selecionadas (`_lembreteAbrirEscala_`) e respeitando `_reservarEmail_('lembretes')` / `_estornarEmail_` item a item, mantendo `100%` intacto o contrato unitário (`dados.tipo` e `dados.enviar_id`). Na criação (`!PROF_LEM.editando`), `#profLemForm` renderiza lista acessível de caixas de seleção (`>= 44px`) com busca rápida nas `40` escalas (`#profLemBuscaEscala`), contadores vivos (`#profLemContSel`, `#profLemContEscalas`) e resumo vivo do dia da semana (`#profLemResumoSemanal`) quando `Quando === 'recorrente'` e `Repetir === 'semanal'`.
- **Frente 3 — Mapas `temas_sessao` em grade simétrica `2 × 2` e resolvedor anti-colisão de `.qdr-edge-label` (`Código.js` + `index-dev.html`).** `_qdrCalcularLayoutDeterministico_` e `qdrCalcularLayoutDeterministico_` usam `colsT = qtdTopoT <= 2 ? Math.max(1, qtdTopoT) : (qtdTopoT === 4 ? 2 : 3)`, `profGerarQuadroIa` instrui rótulos concisos de arestas (`<= 20` caracteres), e `qdrGeometriaArestas_` resolve deterministicamente colisões de `.qdr-edge-label` testando `t ∈ [0.5, 0.36, 0.64, 0.28, 0.72]` e deslocamento normal contra retângulos de nós e pílulas irmãs (em tela e PDF).
- **Frente 4 — Correções editoriais PDF `E1..E10` (`Código.js` + `index-dev.html`, validadas em `220 DPI` + `editorial/validar_material.py` `exit 0`).** `E1+E2`: `@page { size: A4; margin: 0; }` + `.sheet { width: 210mm; height: 296.5mm; padding: 16mm 18mm; box-sizing: border-box; }` eliminando cabeçalho/rodapé nativos do navegador e preservando área útil `174mm × 264.5mm` compatível com `vmcFatiarBlocoAltoPdf_` (`VAC-013`/`VAC-017`). `E3`: `vmcTituloGeneroPdf_` aceita `'M'`/`'MASC'`/`'MASCULINO'` e `'F'`/`'FEM'`/`'FEMININO'`. `E4`: `profAnalisarGasIa`, `_gasNormalizarProsaAnalise_` e `gasNormalizarProsaAnalise_` eliminam `t_inicial`/`t_score`/`delta_t` em análises novas e salvas. `E5`: interruptor visível `#gasSwPdfObs` (`"Incluir observações clínicas no PDF"`, `GAS_PROF.pdfIncluirObs = false` por padrão, resetado em `gasZerar_()` e `gasAbrirDetalhe_()`). `E6+E7`: `escTicksEixoYPdf_` gera marcas inteiras limpas no eixo Y da Família `5A` e `escSecoesInstrumentoEditorial_` remove o subtítulo inglês duplicado na Seção `01`. `E8+E9`: `qdrCortarEmPalavra_` corta resumos apenas em palavra inteira (`lastIndexOf(' ')`), `qdrSeloNoMapa_` exibe a categoria clínica nos nós `autoria === 'ia'` e `qdrTextosAcessoPdf_` alinha metadados/subtítulo/assinatura a `acesso_paciente`. `E10`: `vmcNomeArquivoPadrao_(siglaProc, siglaPac, dataOpt, ocultarOpt)` padroniza a nomenclatura `Zero-PII` `Cogniativoapp_DD-MM-AA_<SIGLADOPROCEDIMENTO>_<SIGLADOPACIENTE>` (sem `_` final antes da extensão, convertendo a sigla para `ANON` sob máscara LGPD `#prtSwDados`/`ocultarDados`) em `100%` dos PDFs (`<title>` do `srcdoc` + sincronia temporária e restauração de `window.document.title` em `vmcImprimirDocumentoEditorial_`) e downloads (`.txt`/`.csv`), cobrindo `EVO`, `PRT`, `GAS`, `GASPAC`, `GRD`, `MAP`, `MAPPAC`, `ESC-<COD>`, `ESCPNL`, `AUT`, `AUTPNL`, `ANA`, `COP`, `TRN`, `REC` e `CXA`.
- **Frente 5 — Desacoplamento entre `Anotações Complementares` (`100%` textual) e `Arquivos Compartilhados` (`index-dev.html`).** `#prtBtnAnotacoes` (`PRT.vista = 'anot'`) fica dedicado a anotações textuais, enquanto `#prtBtnArquivosComp` (`Arquivos Compartilhados`, ícone `#i-folder`, `PRT.vista = 'arquivos'`) e o atalho irmão `#qdrPacModArquivos` (`Arquivos Compartilhados (N)`) em `#profMod-quadros` concentram o envio e o compartilhamento de arquivos com blindagem LGPD completa (`VAC-014`/`VAC-017`/`VAC-023`).
- **Frente 7 — Corte temporal estrito por sessão `<= fimDaSessao(s)` (`VAC-024` / `Achado #1` · `P0 / CFP 001/2009`, `index-dev.html`).** `prtPrepHtml_` filtra `combinados` via `prtLembreteVigenteNaSessao_` (`dataIso(l.data_inicio) <= s.data`, criação `<= s.data` e vigência compatível com `data_termino`/`encerrado_em`), `prtMetasHtml_` e `gasItensPreparacao_` recortam planos e avaliações via `gasPlanoRecorteAteData_` (`dataIso(p.data_inicio || p.criado_em) <= s.data` e `av.data <= s.data`), e `prtQuadroHtml_` / `qdrItensPreparacao_` filtram `Mapas do caso` exigindo `dataIso(q.criado_em) <= s.data` sem alterar a galeria global fora de sessão. Ao abrir sessão passada (`s.data < hojeBRT`), `prtSessaoHtml_` exibe `#prtSeloRecorteHist` (`"Recorte histórico até DD/MM/AAAA"`, `#i-clock` `13px`), mantendo `prtEscalasDa_(s)` intacto.
- **Frente 8 — Integridade da Evolução e Escalas respondidas durante a sessão (`Achados #7, #14-A7 e #9`, `index-dev.html`).** `#prtAba-evo` exibe ícone discreto `<use href="#i-lock"/>` (`13×13px`), `prtEvoHtml_` renderiza o detector âmbar `#prtEvoDesatualizada` (`"As notas ou a transcrição mudaram após esta evolução — revise ou gere novamente."` + botão `#prtEvoBtnRegerar` `Gerar novamente` `>= 44px`) quando carimbos de notas públicas ou transcrição superam `s.evo.salvo_em` (mantendo cópia e PDF CFP liberados), `prtPrepHtml_` distingue escalas respondidas na própria data `s.data` com horário `>= s.hora` (`prtEscalaNoDiaDuranteSessao_`) como `"Respondida no dia da sessão (HH:MM)"` com atalho para a aba `Escalas`, e `rrAbrirSubmodalRespostas` exibe `"Respostas do instrumento · <SIGLA>"` em `#rrSubmodalTitulo` na visão do profissional (preservando `"Minhas respostas · <SIGLA>"` para o paciente).

## Pacote 21.13.1 — Polimento de Barras Multi-Botões (`8.110`), Ajustes Geométricos Mobile (`8.109`), Interpretação Clínica IA de Escalas a partir de `n >= 1` + Modalidade `Autorrelato × Heteroavaliação` (`Achado #10`) & Síntese em `3ª` Pessoa na Visão do Profissional com `Como interpretar?` e `Baixar PDF` (`Achado #11`) (29/12/2026)

Entrega conjunta backend + frontend (`OS 21.13.1 v2`), mantendo **`151` ações** no `doPost` (`0` ações novas), **`12` abas** em `_loteProntuario_()` (`0` abas ou colunas novas), `appsscript.json` e `docs/escalas/fontes.json` `100%` intocados:

- **Frente 1 — Polimento de barras multi-botões e menus `Mais ações` com cascata mobile unificada (`Débito 8.110`, `index-dev.html`).** Consolidação de `vmcPopMenuPosicionar_` e `vmcPopMenuInstalar_` com fechamento em camadas `1:1` por `Escape` (`VAC-022` via `vmcFecharCamadaInternaEscape_`), agrupamento de ações secundárias em menus `role="menu"` (`Mais ações` >= `44px`) nas barras `.prt-evo-acoes-barra`, `.prt-envio-acoes`, `.gas-acoes-barra`, `.qdr-barra-acoes` e `.qdr-studio-topbar-dir`, e bloco `@media (max-width:640px)` posicionado ao final de `<style>` garantindo `display: grid` sem empilhamento em escada nas `8/8` barras (`375×667` e `390×844`) e expansão `grid-column: 1 / -1` quando há filho único na linha em `.prt-envio-acoes`.
- **Frente 2 — Ajustes geométricos `>= 44px`, contenção da Anamnese e remoção de `Escape` duplicado em `#sairFolha` (`Débito 8.109`, `index-dev.html` + `admin.html`).** `.pev-periodo-btn` passa a `min-height: var(--hit-min)` (`44px`), `.anam-nav.barra-acao` usa `position: static` dentro de `.anam-card` em `<= 600px` com `.btn-step` contidos e sem transbordo horizontal, `admin.html` padroniza `.senha-olho` em `48×48px` (`top: 0; height: 48px`), e `#sairFolha` aplica `inert` no fundo quando aberto e delega o fechamento por `Escape` exclusivamente à pilha central `vmcFecharCamadaInternaEscape_` (`1:1`).
- **Frente 3 — Interpretação clínica IA de escalas a partir de `n >= 1` aplicação + distinção `Autorrelato × Heteroavaliação` (`Achado #10`, `Código.js` + `index-dev.html`).** `profAnalisarEscalaIa` passa a aceitar `n >= 1` aplicação (retornando `aplicacoes_insuficientes` apenas em `n === 0`), incorpora `criado_por` (`autorrelato` vs. `profissional`) ao `input_hash` e persiste na aba `ABA_ANALISES_ESCALAS = 'Analises_Escalas'` com suporte `Agora` / `Batch -50%` e sigilo `100%` invisível ao paciente (`lerMinhasEscalas` intocado). O prompt opera em `2` modos estritos: **`n === 1` (transversal)** — cruza perfil dos itens respondidos (destacando itens de risco como `Item 9` do `PHQ-9`) com notas públicas das sessões, metas `GAS` e confundidores clínicos, proibindo inventar melhora, piora ou tendência longitudinal — e **`n >= 2` (longitudinal evolutivo)** — analisa trajetória e alerta explicitamente quando há mistura entre `Autorrelato (paciente)` e `Heteroavaliação / Em sessão (profissional)`. Na visão do profissional, `escSeloModalidadeHtml_` exibe a modalidade nos cartões, tabelas, preparo de sessão e modal de respostas, e os gráficos SVG de evolução (tela e PDF Família `5A`, com seção `"Perfil da Aplicação — "` em `n === 1`) distinguem séries e marcadores (`círculo contínuo` para `Autorrelato` vs. `losango tracejado` para `Heteroavaliação`).
- **Frente 4 — Redação clínica em `3ª` pessoa na visão do profissional + botões `Como interpretar?` e `Baixar PDF` (`Achado #11`, `index-dev.html`).** `escRenderizarConteudoResultado` (com `escTextoClinicoTerceiraPessoaProf_` e `escRrBotaoRespostas`) substitui toda redação de `2ª`/`1ª` pessoa na visão do profissional por linguagem técnica em `3ª` pessoa (*"Orientação clínica: explorar este resultado em sessão..."*, *"Impacto funcional relatado"*, *"Ver respostas do instrumento"*), preservando `100%` intacta a voz acolhedora em `2ª` pessoa e `"Ver minhas respostas"` para o paciente. O cabeçalho de resultado do profissional (`.esc-res-prof-acoes`) expõe os botões acessíveis (`>= 44px`) **`Como interpretar?`** (`#i-help`, abrindo `#rrSubmodalInterpretar` integrado a `Escape` `VAC-022`) e **`Baixar PDF`** (`#i-download`, acionando `escExportarPdfDoResultadoAtual_` / Família `5A`).

## Pacote 21.14.0 — Onda 1 UX Completa: Semântica `A11y` `100/100` (`OS-UX-01`), Pilha `1:1` `VMC_OVERLAY_STACK` com `inert` e Restauração de Foco (`OS-UX-02`), Grafo Contextual `1` Clique `VMC_NAV_MEM` + Roteador `History API` `VMC_ROUTER` (`OS-UX-03` · `Débito 8.30` FECHADO) e Rascunho Contínuo `450 ms` em `sessionStorage` + `salvarRascunho keepalive` (`OS-UX-04`)

Entrega conjunta Nível 1 (`OS 21.14.0`), mantendo **`151` ações** no `doPost` (`0` ações novas, reutilizando `salvarRascunho`), **`12` abas** em `_loteProntuario_()` (`0` abas ou colunas novas), `13` colunas em `COLUNAS_ARQUIVOS_COMP`, `appsscript.json` e `docs/escalas/fontes.json` 100% intocados.

- **Frente 1 — Semântica Global `A11y`, Alvos `>= 44 px` Base e `Chart.js defer` (`OS-UX-01`, `index-dev.html`).** Landmark principal `<div class="app" role="main" id="conteudoPrincipal">`; substituição do `<a role="button">` sem `href` em `#calAvisoGrade` por `<button type="button" class="cal-aviso-acao">`; carregamento não-bloqueante de `Chart.js` via CDN jsDelivr (`https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js`) com SRI + `defer`; conformidade `WCAG 2.5.3 Label in Name` nos `40` botões `.esch-bloco-cadeado` (`aria-label` iniciando pelo texto visível `"Fechada — abrir ..."` / `"Aberta — fechar ..."`); e alvos mobile `>= 44×44 px` em `.hist-btn-lupa` e `<label class="fin-opcao" for="...">`.
- **Frente 2 — Gerenciador Unificado `1:1` de Modais/Overlays `VMC_OVERLAY_STACK` (`OS-UX-02`, `index-dev.html`).** `vmcOverlayAbrir_`, `vmcOverlayFecharTopo_`, `vmcOverlayLimparTudo_` e `vmcOverlaySincronizarInert_` aplicam `inert` exclusivamente nos irmãos dos ancestrais do overlay ativo (preservando modais filhos de `div.app` interativos enquanto o restante do shell fica `inert`), acompanhados de `MutationObserver` síncrono para reconciliar fechamentos diretos `.classList.remove('show')`, contenção de `Tab`/`Shift+Tab`, precedência consolidada `Escape 1:1` (`popovers/menus` -> `submodais/drawers` -> `modais principais/estúdios` -> `PRT.modoFocado`, bloqueada se `#loadingOverlay.visible`) e restauração exata de `document.activeElement` ao botão acionador.
- **Frente 3 — Memória Contextual de Retorno em `1` Clique `VMC_NAV_MEM` + Roteador Opaco `History API` `VMC_ROUTER` (`OS-UX-03` · `Débito 8.30` FECHADO, `index-dev.html`).** `VMC_NAV_MEM` memoriza a seção profissional de origem (`dashboard`, `pacientes`, `sessoes`, `biblioteca`, `agenda-cal`, `financeiro` com `FIN.aba`, `copiloto`, `gas`, `quadros`) + `scrollY`; `sesProfAbrirProntuario_` registra `PRT.origemDiretaSecao = 'sec-prof-sessoes'` permitindo retorno em `1` clique via `prtVoltarLista_()` e expõe o atalho secundário `#prtBtnVerFicha` (`"Ver ficha do paciente"`). `VMC_ROUTER` opera com estados opacos `{ vmcNonce: VMC_NONCE_CARGA, idx }` iniciados estritamente após a limpeza de query params sensíveis (`0` `#/` ou PII na URL/`history.state`), fecha overlays `1:1` em `popstate`, arma sentinela no `1º input`/`change` em fluxos protegidos abrindo `#sairFolha` no botão `Voltar` do celular/navegador e rotaciona `VMC_NONCE_CARGA` em `sairDoSistema()` bloqueando retorno pós-logout.
- **Frente 4 — Rascunho Contínuo `450 ms` da Etapa Aberta em `sessionStorage` + `salvarRascunho keepalive` (`OS-UX-04`, `index-dev.html` + `Código.js`).** Listener delegado (`input`/`change` com debounce de `450 ms`) persiste em `sessionStorage` (`0` bytes clínicos em `localStorage`) os campos da etapa atualmente aberta em `Anamnese` (`passos 1..4`, incluindo medicações/transtornos parciais e retomada direta de `rascunho.passo`) e `Automonitoramento` (`#sec-auto-*`, incluindo `#autoInpObsHumor` e emoções marcadas antes do slider Likert), filtrados por whitelists estritas (`vmcAnamFiltrarCamposPermitidos_` / `vmcAutoFiltrarCamposPermitidos_`). Sincroniza silenciosamente com `salvarRascunho` (`throttle >= 20 s` quando houver mudança) e dispara flush `keepalive: true` (`<= 60 KB` com fallback seguro no único helper `_chamarUmaVez_`) em `visibilitychange === 'hidden'` e `pagehide`, permanecendo `100%` desativado quando `PROF_FLUXO !== null` ou `REG_EDICAO !== null`.

## Pacote 21.14.0.1 — Hotfix Pós-QA Onda 1 UX: Blindagem de Carga Fresca `PRT.envio.turnoEditIdx` (`VAC-026`), Normalização `SVG` em `inert` e Rearme Determinístico de Sentinela em `VMC_ROUTER`

Correção cirúrgica Nível 1 dos achados `P1-1` e `P2-1..3` da auditoria 4-olhos do `Pacote 21.14.0` (`@154`, mantendo **`151` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`):

- **Blindagem de carga fresca contra falso `'prt_turno'` (`P1-1` · `VAC-026`, `index-dev.html`).** `var PRT = { ... envio: { ... } }` passa a inicializar `turnoEditIdx: -1`, `ocultarCurtas: false` e `menuMaisId: ''` em paridade integral com `prtEnvioZerar_()`, e todos os checadores (`prtTemAlteracaoSemSalvar_`, `vmcQualCamadaAbertaAcimaFoco_` e `vmcFecharCamadaInternaEscape_`) exigem `typeof PRT.envio.turnoEditIdx === 'number' && PRT.envio.turnoEditIdx >= 0` escopado a `secaoAtivaId() === 'sec-prof-prontuario'`, garantindo abertura imediata de `#sairFolha` já no `1º` `goBack()` em carga fresca do paciente.
- **Preservação de `<svg>` HTML5 em `vmcOverlaySincronizarInert_` e seletor `.cal-aviso-acao` (`P2-1` e `P2-2`, `index-dev.html`).** `vmcOverlaySincronizarInert_` normaliza `String(sib.tagName || '').toUpperCase()` (evitando `inert` em `<svg>` com `tagName === 'svg'` minúsculo quando overlays de nível `body` abrem) e `#calAvisoGrade > button` recebe `class="cal-aviso-acao"`.
- **Rearme determinístico de sentinela e limpeza de modal fechado na base `idx === 0` (`P2-3`, `index-dev.html`).** `VMC_ROUTER` arma a sentinela imediatamente no `1º input`/`change` (`VMC_ROUTER.sujoNoDom = true` em toda seção `vmcRouterSecaoEmFluxoProtegido_`), rearma-a tanto em `sairModalFechar()` (substituindo slot de overlay fechado via `history.replaceState`) quanto após fechamento de `#sairFolha` por `popstate`, e remove via microtask `history.back()` silencioso entradas fantasmas de overlays fechados por `Escape`/`X` no topo da pilha (inclusive sobre a base `idx === 0`).

## Pacote 21.15.0 — Onda 2 UX Completa: Ponte Direta `Agenda / Hoje / Sessões -> Sessão Agendada` no Prontuário sem Consumir `#N` (`OS-UX-05`) e Agenda Editorial Largura Total `+239 px` (`OS-UX-06`)

Entrega Nível 2 Leve das frentes **`UX-01` (`OS-UX-05`)**, **`UX-02` + `UX-03` (`OS-UX-06`)** e auditoria documental do débito **`8.95`** (`@155`, mantendo **`151` ações** no `doPost` [`0` ações novas] e **`12` abas** em `_loteProntuario_()` [`0` abas ou colunas novas]):

- **Frente 1 — Ponte Direta `1` Clique e Sessão `agendada` no Prontuário sem Consumir `#N` (`OS-UX-05` · `UX-01`, `Código.js` + `index-dev.html`).** `_sessaoAceitaPreparoENotas_(xOuEstado)` e `_envioSessaoAtiva_(controle, sig, sessaoId)` liberam preparo, notas da sessão (`profSalvarNotas`, `profGerarNotasIA`), áudio/transcrição (`profEnvioIniciar`, `profExtrairEnvio`, `profRemoverEnvio`, `profBuscarMeetSessao`, `profTranscreverAudioIA`, `profSalvarTranscricaoEnvio`, `_iaConsultarUmBatch_` exceto `alvo === 'evo'`) e mapas de sessão (`_qdrSessaoDoPaciente_`, `profSalvarQuadro`, `_qdrPersistirBatchIa_`) para `estado === 'agendada'` (incluindo linha legada `''` em `ABA_SESSOES`), rejeitando `falta`/`cancelada`/`engano` para escrita mas mantendo `profLerEnvio` aberto para leitura histórica. `profSalvarEvolucao`, `profGerarEvolucaoIA` e `_iaConsultarUmBatch_` (`alvo === 'evo'`) permanecem estritamente restritos a `estado === 'realizada'` (`CFP 001/2009`). No frontend, `#ageModal` (`#ageBtnAbrirProntuario`), `Sessões de hoje` (`hojeInicioHtml_`, com `sigla` incluída em `_hojeVisao_`) e `#sec-prof-sessoes` (`sesProfRender_`) expõem `"Abrir prontuário"` em 1º plano para `realizadas` e `agendadas`, registrando `PRT.origemDiretaSecao` em `VMC_NAV_MEM` / `VMC_ROUTER` para retorno exato em `1` clique. `prtDados_` separa `realizadas` (`n: 1..N`), `agendadas` (`n: null`, cabeçalho `"Sessão agendada · <Dia da semana>, DD/MM/AAAA às HH:MM"`, zero `#null` e fora de `prtConsolSessoesFiltradas_`) e `preservadas` (`falta`/`cancelada` com registro prévio, abertas em modo estrito somente-leitura sob `#prtBannerSomenteLeitura`). O corte temporal superior (`prtTetoSessaoBrt_` e `_iaMedidasObjetivasSessao_`) usa `max(fimDaSessao(s), agora_BRT)` nas sessões `agendadas`, preservando o corte estrito `@151` `<= fimDaSessao(s)` nas `realizadas` passadas (`VAC-024`). Na aba `Evolução Profissional` da sessão `agendada`, `#prtEvoTravaAgendada` explica a regra `CFP 001/2009` e expõe `#prtBtnMarcarRealizada` (`min-height: 44px`, `disabled` com `#prtEvoBloqFuturo` quando `s.data > hoje_BRT`, e abrindo `#modalConfirma` -> `profMarcarSituacao` quando `s.data <= hoje_BRT`, renumerando `#N` e abrindo imediatamente o editor de Evolução).
- **Frente 2 — Agenda Editorial Largura Total `+239 px`, Cápsula `Dia | Semana | Mês`, Correção `06:00`, Sublinhas `30 min`, Véu `Hoje`, Toggle `Janelas livres` e Gaveta `Semana clínica` (`OS-UX-06` · `UX-02` + `UX-03`, `index-dev.html`).** Removidas as `3` tarjas `border-left: 6px` de `.cal-mini`, `.cal-legenda` e `.cal-header` (`1px solid var(--c-line)`). `.cal-lateral` (`225px`) passa a ser recolhível em `>= 980px` (`#calBtnLateral`, `aria-expanded`, `min-height: 44px`, persistindo `'1'`/`'0'` em `localStorage.vmc_cal_lat_recolhida` com `0` bytes de PII e devolvendo `+239 px` a `#calGridCard`), acompanhada de `#calBtnLegendaPop` / `#calLegendaPop` (`popover="auto"`, `Escape 1:1`) e pílulas `#calFiltroLocais` visíveis quando houver múltiplos locais ativos ou filtro aplicado. O seletor de período adota cápsula segmentada `Dia | Semana | Mês` (`.cal-seg-visao`, `#calBtnDia`, `#calBtnSemana`, `#calBtnMes` `>= 44px`), com visão panorâmica mensal de `42` células (`calRenderMes_`, `agePeriodo_`/`ageDentro_`/`calNavegar` estendidos, `0` ações novas no backend). A grade horária elimina o recorte superior do rótulo `06:00` (`.cal-hora-label:first-child { transform: none; padding-top: 3px; }`), adiciona sublinhas tracejadas de `30 min` (`--cal-meia-hora`), aplica véu contínuo `--cal-hoje-bg` + topo `2px` na coluna de `Hoje`, oculta `.cal-disp-bloco` por padrão atrás do toggle `#calBtnJanelasLivres` (`"Janelas livres"`) e entrega a gaveta recolhível `#calBtnSemanaClinica` / `#calSemanaClinicaBox` (`"Semana clínica"`, `4` KPIs calculados `100%` localmente sobre `CAL_SESSOES` + `CAL_GRADE_JANELAS`).
- **Baixa Documental Parcial do Débito `8.95` (`status_projeto_vmc.md`).** Auditados no código real e baixados os subitens `(3)` (`calFaixaHoras_` no `14.14`/`14.27`), `(6)` (`_ageLerTokenLink_`/`_linkTentativaErrada_` no `14.34`), `(7)` (`_ageEventos_` + `#calSinoPainel` abrindo a sessão no `19.8`), `(11)` (`_ageIcs_` com `ORGANIZER`/`ATTENDEE` e `id_convite` preservando `UID` no `14.35`) e a metade de vencimento automático de `(15)` (`_agePedidoVenceEm_`/`_agePedidosVencer_` no `14.28`), mantendo abertos apenas a desistência/teto de pedidos pelo paciente em `(15)` e os limites estruturais/decisões `(10)`, `(12)` e `(16)`.

## Pacote 21.15.0.1 — Hotfix Pós-QA Onda 2 UX: Completude Somente-Leitura em Sub-Renderizadores Compartilhados (`VAC-027`), Sincronia `toggle` + Ancoragem de `#calLegendaPop` e Formatação de `#calPeriodo` na Virada de Ano

Correção cirúrgica Nível 1 dos achados `P1-A..C` e `P2-A..C` da auditoria 4-olhos do `Pacote 21.15.0` (`@156`, mantendo **`151` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`):

- **Completude Somente-Leitura em Transcrição/Diarização, Mapas e GAS (`P1-A` + `P1-B` · `VAC-027`, `index-dev.html`).** `prtSessaoEhSomenteLeitura_(sOpt)` suprime `#prtTrExcluir` (`"Excluir transcrição"`), `#prtDiarSalvar`, `#prtDiarInverter` e `#prtEnvioConfirma` em `prtDiarHtml_` e `prtEnvioItemHtml_`, além de blindar `prtEnvioRemover_`, `prtEnvioRemoverSim_`, `prtEnvioBuscarMeet_`, `prtDiarInverter_`, `prtDiarTrocarFalante_`, `prtDiarEditarTexto_` e `prtDiarSalvar_`. Em `Mapas` e `Metas GAS`, `qdrMapaSessaoSomenteLeitura_(sigla, qMeta)` e `soLeituraOpt` suprimem `"Abrir Studio"` e `"Registrar na Evolução"` em `qdrCardResumoProfHtml_` e `qdrDetalheProfHtml_` (exibindo `#qdrDetSomenteLeitura` e mantendo `"Exportar PDF"`, com guardas em `qdrAbrirStudio_` e `qdrSalvarProf_`) e suprimem `"Avaliar em sessão"` e `"Duplicar"` em `gasCardResumoHtml_`.
- **Sincronização do Evento Nativo `'toggle'`, `aria-pressed` In-Place e Ancoragem Geométrica de `#calLegendaPop` (`P1-C` + `P2-A` + `P2-B` · `VAC-027`, `index-dev.html`).** `.cal-leg-pop` declara `position: fixed; inset: auto; margin: 0;` e `calLegendaPopPosicionar_(btn, pop)` ancora o popover junto ao `getBoundingClientRect()` de `#calBtnLegendaPop` com clamp de viewport (`>= 12 px`). `calLegendaPopInstalar_()` registra listener nativo `'toggle'` sincronizando `CAL_LEG_POP_ABERTO` e `#calBtnLegendaPop[aria-expanded]` inclusive após *light-dismiss* (permitindo reabertura imediata no `1º` clique e evitando consumo espúrio de `Escape`), enquanto `locLegenda_()` atualiza `aria-pressed` in-place nos botões `[data-local]` de `#calLegendaPopCorpo` preservando foco.
- **Formatação Limpa de `#calPeriodo` na Virada de Mês/Ano (`P2-C`, `index-dev.html`).** `calFormatarPeriodoSemana_(ini, fim)` formata `"28/12/2026 – 03/01/2027"` quando o intervalo semanal cruza o ano, `"DD/MM – DD/MM/AAAA"` quando cruza o mês no mesmo ano e `"DD – DD de <mês>, AAAA"` dentro do mesmo mês, alinhando também a visão `Dia` (`"<Dia>, DD de <mês>, AAAA"`).

## Pacote 21.16.0 — Onda 3 UX Podada: Ficha do Paciente em `10` Abas Horizontais Acessíveis (`OS-UX-07`), Desbloqueio do Convite Doctoralia (`tem_senha`), Card `Última Sessão`, Congelamento Histórico de `T-Score`/`ΔT`, `Continuidade da Sessão Anterior`, Pré-Aquecimento `top 12` (`Débito 8.92` FECHADO), Auto-Refresh `180 s` (`Débito 8.94` FECHADO) e Carona `P2-RES-1` (`OS-UX-08` Podada)

Entrega da Onda 3 Podada do Plano Diretor de UX/Arquitetura (`@157`, mantendo **`151` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, `0` abas ou colunas novas, Esteira Enxuta Nível 1/2 Leve):

- **Frente 1 — Ficha do Paciente em `10` Abas Horizontais Acessíveis, Anel SVG de Completude, Card `Acesso ao Portal` e Card `Última Sessão` (`OS-UX-07`, `Código.js` + `index-dev.html`).** `lerDadosPaciente` em `Código.js` adiciona `tem_senha: !!String(paciente.senha_hash || '').trim()` ao objeto `paciente` com `0` exposição de `senha_hash` e sem nova ação no `doPost`. Em `index-dev.html`, as `10` sanfonas verticais `.prof-pv-mod-head` (`0` órfãs remanescentes) são substituídas por cabeçalho editorial persistente (nome/sigla/status, `#pacFichaSwDados` sincronizado com `PRT.ocultarDados` e `#prtSwDados`, CTAs primários `#prtBtnRegistros` `"Abrir Prontuário"` e `#prtBtnCopiloto` `"Pergunte ao Prontuário"`) + `<div class="pac-tablist" id="pacFichaTablist" role="tablist" aria-label="Seções do paciente">` com `10` botões `<button type="button" role="tab">` (`info`, `sessoes`, `escalas`, `gas`, `mapas`, `auto`, `lembretes`, `arquivos`, `anotacoes`, `financeiro`, `min-height: 44px`, sublinhado `3px`, rolagem horizontal contida sem `overflow-x` na página e navegação WAI-ARIA `ArrowRight`/`ArrowLeft`/`Home`/`End` em `pacTabKeydown_`), memória `VMC_NAV_MEM.abaPorSigla` limpa em `vmcNavMemZerar_()`, carga sob demanda em `pacGarantirCargaAba_` e alias retrocompatível `profToggleModulo_` -> `profAbrirAbaPaciente_`. A aba `Informações` renderiza `#pacAnelCompletude` (`pacAnelCompletudeHtml_`, `5` marcos cadastrais sem vermelho decorativo, `VAC-010`) e `#pacCardAcessoPortal` (`pacCardAcessoPortalHtml_`, habilitando `#pacFichaBtnConviteEmail` via `#modalConfirma` -> `profEnviarConvite` `canal: 'email'` com `_reservarEmail_('convites')` e `#pacFichaBtnConviteWhats` via `vmcLinkWhatsApp` / `canal: 'link'` mesmo quando `anamnese_preenchida === false`). O topo da aba `Sessões` exibe `#pacCardUltimaSessao` (`pacCardUltimaSessaoHtml_`, `Achado #8`) com prévia de `2` linhas filtrando `100%` dos blocos `Privada` (`b.p === true`, `VAC-003`), máscara `prtSensivel_()` nas `10` abas (`VAC-014`/`VAC-017`) e CTA `#pacUltSesBtnGerarNotas` (`"Abrir para gerar notas"`) quando há envio/transcrição sem notas públicas.
- **Frente 2 — Congelamento Histórico de `T-Score`/`ΔT`, Card `"Continuidade da Sessão Anterior"`, Pré-Aquecimento `top 12` (`Débito 8.92` FECHADO), Auto-Refresh `180 s` (`Débito 8.94` FECHADO) e Carona `P2-RES-1` (`OS-UX-08` Podada, `index-dev.html`).** `gasPlanoRecorteAteData_(pl, dataLimiteIso, sesRefOpt)` recorta `pl.avaliacoes` por `av.data <= fimDaSessao(s)` nas sessões `realizadas` (preservando `status: 'ativo'` se `concluido_em > fimDaSessao(s)` e mantendo `max(fimDaSessao(s), agora_BRT)` nas `agendadas`), congelando `t_atual` e `ΔT` em `prtMetasHtml_(s)` e `gasItensPreparacao_(antRef, sesRef)`. `prtPrepHtml_` exibe no topo o card `#prtPrepContinuidade` (`"Continuidade da sessão anterior (#N-1 · DD/MM/AAAA)"`, `Achado #14-A1`) sempre que houver sessão realizada anterior (`s.n >= 2` ou `agendada` após `>= 1` realizada), derivado `100%` em memória das notas públicas ou evolução CFP sem qualquer bloco `Privada` (`VAC-003`) e sob `prtSensivel_()` (`VAC-014`). `profPreCarregar_(ativos)` limita a fila silenciosa aos `top 12` pacientes prioritários (`PROF_PRE_MAX = 12`, agendados hoje/próximos `7` dias -> atendidos recentemente -> ativos, sem abortar na `1ª` falha individual — **Débito `8.92` FECHADO**), `profInicioAutoRefresh_()` (`PROF_INICIO_TTL_MS = 180000`) revalida silenciosamente o `Início` apenas com `visibilityState === 'visible'`, `secaoAtivaId() === 'sec-prof-dashboard'`, `VMC_OVERLAY_STACK` vazia (após `vmcOverlayReconciliarFechamentosSincrono_()`) e `VMC_CHAMADAS_EM_VOO === 0` (zerado em `sairDoSistema()` — **Débito `8.94` FECHADO**), e `qdrMapaSessaoSomenteLeitura_` adota `dados.historico || dados.sessoes` (`P2-RES-1`).

## Pacote 21.16.0.1 — Hotfix Pós-QA Onda 3 UX: Bloqueio Integral Financeiro sob Máscara (`P1-FIN-MASK`), Fim do Bypass LGPD com Formulários em Tabpanel Oculto (`P1-LGPD-BYPASS` · `VAC-028`), Máscara + Selo Somente Leitura em Mapas (`P2-MAPAS-MASK` / `P2-QDR-BADGE`), Ocultação Demográfica na Anamnese (`P2-ANAM-PROFISSAO`) e Alinhamento de `prtTetoSessaoBrt_` (`P2-GAS-PREP-CORTE`)

Correção cirúrgica Nível 1 dos achados `P1-FIN-MASK`, `P1-LGPD-BYPASS` e `P2`s da auditoria 4-olhos do `Pacote 21.16.0` (`@158`, mantendo **`151` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`):

- **Bloqueio em Dupla Camada de `finPacCorpoHtml_` / `finPacLer_` sob `PRT.ocultarDados === true` (`P1-FIN-MASK` · `VAC-028`, `index-dev.html`).** Todos os controles de `finPacCorpoHtml_` (`#finPacValor`, `#finPacEncItem`, `#finPacEncSub`, `#finPacEncTexto`, `#finPacEncNome`, `#finPacN`, `[data-fin-pg]`, `#finPacTitNome`, `#finPacTitDoc`, rádios e botão `Salvar`) recebem `disabled` (e `readonly` nos inputs textuais) sob máscara ativa, e `finPacLer_()`, `finPacAlternar_()`, `finPacMaisPagador_()`, `finPacSalvar_()` e `finPacEstornar_()` bloqueiam qualquer mutação de `FIN.pac.cadastro` enquanto `PRT.ocultarDados === true`.
- **Repintura Global de Privacidade sem Bypass de Formulários em `role="tabpanel"[hidden]` (`P1-LGPD-BYPASS` · `VAC-028`, `index-dev.html`).** `profRepintarPrivacidadeFicha_()` remove o `return;` precoce quando `#profLemForm` ou `#profEdContatoEmail` estiverem montados no DOM: antes de repintar sob máscara (`PRT.ocultarDados === true`), `pacCapturarRascunhoFormPriv_(sig)` captura o snapshot em memória (`PAC_RASCUNHO_FORM_PRIV_`, zerado em `prtZerar_()`), `profRenderPaciente_()` repinta `10/10` abas e cabeçalho `100%` mascarados, e ao desativar a máscara `pacRestaurarRascunhoFormPriv_(sig)` restaura o formulário e o foco sem perda de rascunho.
- **Consistência de Máscara em Mapas e Anamnese + Selo `"Somente leitura"` + Corte GAS na Preparação (`P2-MAPAS-MASK`, `P2-QDR-BADGE`, `P2-ANAM-PROFISSAO`, `P2-GAS-PREP-CORTE`, `index-dev.html`).** `qdrCardResumoProfHtml_` aplica `prtSensivel_()` a `q.titulo` e `q.resumo_curto` quando `ocultar === true` e renderiza `<span class="gas-selo" data-qdr-selo-soleitura="1">Somente leitura</span>` quando `soLeitCard === true`. `profRenderizarAnamnese_` adiciona `escolaridade`, `profissao` e `estado_civil` a `chavesPiiDireto`. `prtTetoSessaoBrt_` calcula `fimSesMs = inicio + duracao_min + 30 min` também nas sessões realizadas (usado como limite superior e inferior disjunto `(fim(ant), fim(s)]` em `prtDentroJanela_` e `prtPrepAutoInfo_`), alinhando `avals` e `ptsMini` em `gasItensPreparacao_`.

## Pacote 21.18.0 — Onda 4A UX (`OS-UX-09`): Central Assíncrona `VMC_BG_FILA` em Memória Volátil, Timeouts por Ação `270s`/`150s` (`VAC-025` + `Débito 8.108` FECHADO), `em_andamento` Aditivo e Blindagem Concorrente / LGPD

Entrega Nível 1 da Onda 4A UX (`@161`, mantendo **`152` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, zero `Z143`):

- **Timeouts por Ação sem Reenvio de Mutação (`vmcTimeoutEfetivo_` · `VAC-025` · `Débito 8.108` FECHADO, `index-dev.html` + `Código.js`).** `_chamarUmaVez_` e `chamarServidor` parametrizam `AbortController` em `270000 ms` para `profTranscreverAudioIA`, `150000 ms` para `profExtrairEnvio` (**`8.108` FECHADO**), `profGerarNotasIA`, `profGerarEvolucaoIA`, `profGerarQuadroIa`/`IA`, `profAnalisarGasIa`/`IA` e `profConsultarBatchIA`, preservando `60000 ms` nas demais rotas, com `repeteSozinho = !ehGravacao && !ehPesada && !semReenvioTimeout` (`0` reenvio automático após `AbortError`, queda transitória de rede ou `em_andamento`). No `Código.js` (`VERSAO_PACOTE = '21.18.0'`), `profTranscreverAudioIA` enriquece aditivamente o retorno sob trava ativa no `CacheService` (`{ ok: false, codigo: 'em_andamento', envio_id, sessao_id, etapa, mensagem, erro }`), atualiza etapas (`organizando_texto`, `enviando_midia`, `transcrevendo_audio`, `gravando_transcricao`) e limpa `_MEMO_.cache[lockKey]` + `CacheService` nos blocos `finally`.
- **Central Assíncrona `VMC_BG_FILA`, Polling Somente-Leitura `5s..15s` e Blindagens Clínicas (`index-dev.html`).** Mapas `Object.create(null)` `100%` em memória volátil (`0` `localStorage`/`sessionStorage`), indexados por `SIGLA|sessaoId|alvo` + `VMC_GERACAO_SESSAO`, executam as `6` operações de IA/extração com `{ silencioso: true }` (`0` `#loadingOverlay`), banner local `.vmc-bg-inline` isolado por `vmcBgEstaNaVistaAlvo_` + `"Continuar em segundo plano"`, chip `#vmcBgChip` + `#vmcBgPop` na `#topbar` (`Escape` `1:1`, tokens `--c-btn-pri-*` `WCAG AAA >= 7,10:1`), polling somente-leitura (`5s..15s`, pausado em `hidden`, `!it.pollEmVoo`, `consumir: false` até aplicação em lotes `-50%` de `notas`/`evo` e guarda em `prtAutoRecolherBatch_`), Toast `#vmcToast` `"Ver agora"` `100%` mascarado por `PRT.ocultarDados` (`VAC-014`/`028`/`030`), proteção concorrente `fotoCamposNoDisparo`/`fotoBlocosNoDisparo` (`P0 Guard`), travas `CFP 001/2009` e `somenteLeitura` (`VAC-026`/`027`), guarda `beforeunload` e `vmcBgZerar_()` em `sairDoSistema()`.

## Pacote 21.19.0 — Ondas 5 e 6 UX (`OS-UX-11` + `OS-UX-12` + `P2-01` de `21.18.0`): `admin.html` Editorial (`VAC-029` + `tokens.css` + `validar_tokens_sync.py` + `Débito 8.75 [item 2]`), Ergonomia Contextual do Fluxo de Caixa (`Débitos 8.97 [item 5] e 8.98` + Switch LGPD & Trava Fiscal Carnê-Leão + PDF Editorial Puro) e `precisa_diarizacao` Explícito

Entrega Nível 1 das Ondas 5 e 6 UX (`@162`, mantendo **`152` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, zero `Z143`):

- **`admin.html` Editorial, Modo Escuro Contido `VAC-029`, Paridade `tokens.css` e `validar_tokens_sync.py` (`OS-UX-11` + `Débito 8.75 [item 2]` FECHADO).** `admin.html` adota `CSP` e fonte `'Figtree'` (`0` `Nunito`/`Quicksand`), `:root` e `:root[data-tema="escuro"]` alinhados a `index-dev.html` (`--c-btn-pri-bg: #4C4A8F`, `--c-btn-pri-ink: #FFFFFF` claro / `#F4F3FB` escuro, `0` elementos visíveis com `rgb(168, 165, 224)`, `scrollbar-width: thin` com contraste `WCAG 1.4.11 >= 3,25:1`), alternância de tema `#admBtnTema` (`vmcTemaAplicar_()` / `vmcTemaAlternar_()`), `<div class="app" role="main">`, contraste `>= 9,75:1` em `#admLoginSub`/`.login-footer`, `0` emojis Unicode (ícones SVG inline moderados), pilha `ADM_MODAL_PILHA` `Escape` `1:1` com restauração de foco nos `5` modais (incluindo `modalPedido`), alvos `.modal-close`/`.btn-icon` `>= 44×44 px`, busca instantânea `#admBuscaProf` acima de `#profTable` e links apontando para `index-dev.html` + redirecionamento pós-senha de admin para `admin.html?senha_criada=1` (**`Débito 8.75` item 2 FECHADO**). Em `index-dev.html` e `docs/design/tokens.css`, `100%` dos tokens (`211` claros + `119` escuros) ficam sincronizados e os `10` `rgba()` residuais fora de `:root` migram para `--c-alerta-box` / `--c-loading-bg` (`rgba_fora_root == 0`, `hex_fora_root == 0`), verificados por `scripts/validar_tokens_sync.py` (`exit 0`).
- **Ergonomia Contextual do Fluxo de Caixa, Prévia Reativa, LGPD + Trava Fiscal, Estornados, CSV Filtrado e PDF Editorial Puro (`OS-UX-12` + `Débitos 8.97 [item 5] e 8.98`).** `finAbrirTela(abaAlvo, origemSecao)` + `finVoltar_()` conectam os 3 blocos de `Pendências financeiras` do `Clinical Inbox` às abas `receitas`, `recibos` e `despesas` com retorno em `1` clique; `"Completar CPF"` (`finAbrirCadastroCpfPaciente_`) abre o cartão vertical `Dados Cadastrais` da Ficha do Paciente (`1` de `10` cartões aberto por vez) com retorno em `1` clique para `recibos` (oculto/bloqueado sob máscara LGPD); `finRecModal_` atualiza `#finRecDesc` via `finRecDescricaoOficial_` (`1:1` com `_finLoteDescricao_`) mantendo **`#finRecData` `100%` vazio/manual**; `#finSwDados` e `#finModalSwDados` mascaram `6/6` abas e `6/6` modais preservando rascunhos e anexos `input[type=file]` em memória volátil (`FIN_RASCUNHO_PRIV_`) e bloqueiam `finLoteGerar_` (Carnê-Leão `fixtures_lote_20_1.json` byte a byte intocado), `finRecSalvar_`, `finConfigSalvar_` e `finExportar_` sob máscara; `_finEstornados_` expõe pagamentos `estornado` com chip `.fin-tag-estornado` estritamente fora dos somatórios (**`Débito 8.97` item 5 FECHADO**); `"Exportar visão filtrada (CSV)"` declara os filtros e sanitiza fórmulas (`= + - @ \t \r`, **`Débito 8.98`**); e `finRecExportarPdfEditorial_` / `finResumoExportarPdfEditorial_` eliminam `100%` dos estilos inline (`exit 0` em `editorial/validar_material.py --perfil sistema`).
- **Fechamento Cirúrgico do `P2-01` da Auditoria `21.18.0` (`index-dev.html` + `Código.js`).** `vmcBgConsultarItemLeitura_` sob `item.exigeDiarizacaoTxt === true` exige turnos diarizados (`rEnv.diarizacao.turnos.length > 0`) ou `rEnv.precisa_diarizacao === false` explícito (nunca tratando `undefined` como concluído), e `profLerEnvio` só emite `precisa_diarizacao: false` quando há turnos diarizados salvos sem trava `ia:aud:run:*` ativa.

## Pacote 21.20.0 — Onda 4B IA Clínica (Fechamento das 6 Ondas do Plano Diretor de UX): Studio de Mapas v2 (`temas_sessao` + `cinco_ps` + Seletor/Gerador `<= 2` Cliques + Citações Ancoradas `VAC-031`), Auditoria Metodológica GAS, Copiloto Multi-Entidade Acionável e Polimentos `P2`

Entrega Nível 1 da Onda 4B IA Clínica encerrando as `6` Ondas do Plano Diretor de UX (`@163`, mantendo **`152` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, `IA_VERSAO_PROMPT = '1c1-v6'`, zero `Z143`, mantendo `100%` o acordeão vertical de `10` cartões sóbrios de `#sec-prof-paciente` [`21.17.0`] e deixando `Débito 8.3` fora do escopo):

- **Frente `10A` — Studio de Mapas v2, Layouts Determinísticos `temas_sessao` / `cinco_ps`, Badge `"IA · A revisar"` e Citações Ancoradas (`Achados #3, #4, #5, #14-A6` · `VAC-027` · `VAC-031`, `Código.js` + `index-dev.html`).** O topo de `#qdrStudioOverlay` ganha seletor rápido `#qdrStudioSelMapa` (`qdrStudioTrocarMapaRapido_`, com guarda de rascunho/edição não salva e contador monotônico `QDR_CANVAS.seqTrocaMapa` incrementado antes de retornos precoces e em `qdrAbrirStudio_`/`qdrFecharStudio_`) e gerador rápido `#qdrStudioBtnGerarIa` + `#qdrStudioGerarPop` (`<= 2` cliques via `VMC_BG_FILA` sem `#loadingOverlay`, `Escape 1:1`, omitido/bloqueado integralmente quando `qdrStudioEhSomenteLeitura_() === true`). `_qdrCalcularLayoutDeterministico_` / `qdrCalcularLayoutDeterministico_` organizam `temas_sessao` em colunas verticais paralelas com subcards tipados sob cada tema e faixa superior de cautela epistemológica (`"Hipótese clínica em construção — validar colaborativamente"`), e `cinco_ps` em `4` colunas evolutivas horizontais (`Antes · Predisponentes -> No início · Precipitantes -> Hoje · Problema atual & Perpetuadores | A favor · Protetores / Forças`, priorizando `categoria === 'problema'` e `gap >= 28px`, `0` colisão em tela e PDF `174mm`). O badge `"IA · A revisar"` aparece exclusivamente para o profissional quando `revisao_ia === 'pendente'` (`OBS-10`: `0` menção a `"IA"` em `#sec-quadros-pac` ou no PDF Família 4, mantendo o bloqueio de compartilhamento até revisão). Em `profGerarQuadroIa`, cada nó aceita `citacoes` (`<= 2`), filtrando `100%` de blocos `Privada` (`_iaBlocoEhPrivado_`), preservando o literal da fala (`_qdrLimparLiteralSemTrocarVocab_`) com ancoragem estrita por palavras inteiras e ordem monotônica na fonte (`_qdrCitacaoAncoradaNaFonte_` — `VAC-031`), omitidas `100%` em `lerMeusQuadros`/`lerMeuQuadro` e exibidas apenas em `#qdrDrawerPonto` mascaradas via `prtSensivel_()` sob `PRT.ocultarDados === true`.
- **Frente `10B` Podada — Auditoria Metodológica de Unidimensionalidade no GAS (`Achado #13`, `Código.js` + `index-dev.html`).** `_gasAuditarUnidimensionalidade_(metas)` (*Krasny-Pacini et al., 2013; Bard-Pondarré et al., 2023*) e o schema aditivo `auditoria_unidimensionalidade` de `profAnalisarGasIa` sinalizam metas multi-comportamento, ausência de observabilidade e assimetria/inversão entre níveis `-2..+2` (com normalização léxica segura de `nenhum(a)`/`zero` -> `0` sem falsos alertas em `"sem nenhuma..."` ou prefixos temporais `"Em 7 dias, ..."`). `_gasTScore_` (`w = 1, ρ = 0.3`) permanece `100%` intocado; `lerMinhasMetas` continua sem `analise_json`; e `#gasAuditoriaUnidimBox` usa tom consultivo âmbar/neutro (`0` vermelho decorativo `VAC-010`) mascarado por `prtSensivel_()`.
- **Frente `10C` Podada — Copiloto Clínico Multi-Entidade Acionável (`Achados #12, #15, #16`, `Código.js` + `index-dev.html`).** `_iaBlocoEhPrivado_(b)` unifica o bloqueio server-side de notas privadas (`0` leitura de `Anotacoes_Comp`). `profPerguntarProntuarioIa` devolve `fontes_citadas` estruturadas retrocompatíveis com strings antigas e renderizadas como chips `<button type="button" class="cop-fonte-chip">` (`>= 36px`, mascarados por `prtSensivel_()`) que abrem Sessão, Escala, Meta GAS ou Mapa (com guarda assíncrona `_copNavSeq` e `1` cartão vertical aberto por vez na Ficha do Paciente) registrando `VMC_NAV_MEM.retornoCopiloto` para retorno em **`1` clique** ao chat ativo do Copiloto. `instrumentos_sugeridos` passa por validação estrita no servidor contra as `40` escalas de `ESCALAS_MENU` e os `45` grupos de `AUTO_GRUPOS_CATALOGO` (`1:1` com `COP_AUTO_GRUPOS_CATALOGO`), com CTA `1`-clique bloqueado para mutação sob `PRT.ocultarDados === true`; e `copGerarStartersContextuais_` gera `4` perguntas iniciais `Zero-PII` adaptadas aos dados reais do prontuário.
- **Frente 4 — Polimentos `P2-01`, `P2-02` e `P2-04b` Absorvidos da Auditoria `21.19.0` (`index-dev.html`).** `finRecExportarPdfEditorial_` mascara número do recibo (`****`), valores (`R$ ****`) e datas (`**/**/****`) sob `PRT.ocultarDados === true` com espaçamento protetor anti-`MARKDOWN_BOLD_LEAK` (`VAC-022`), e `finRecModal_` mascara `#finRecDatas` sem mutar `r.datas`; `#finRecBtnSalvar`, `#finBtnLoteRecibos` e `#finBtnLoteDespesas` recebem `aria-disabled="true"` + `.fin-btn-priv-bloq` sob máscara; e `finResumoExportarPdfEditorial_` usa `var granAtiva = r.granul || FIN.granul;` na legenda da série.

## Pacote 21.20.0.1 — Hotfix Pós-QA Onda 4B: Campo Canônico `s.estado` em Starters (`P2-01`), Zero `data-rotulo`/`data-data` em `.cop-fonte-chip` (`P2-02`), Máscara de `r.data` em `finRecModal_`/`finLoteModal_` (`P2-03`) e Paridade `p: _iaBlocoEhPrivado_(b)` em `profSalvarNotas` (`P2-04` · `VAC-032`)

Correção cirúrgica Nível 1 dos `4` apontamentos `P2` da auditoria 4-olhos (`e111b072`) do `Pacote 21.20.0` (`@164`, mantendo **`152` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, zero `Z143`):

- **Leitura Canônica `(s.estado || s.status)` em `copGerarStartersContextuais_` (`P2-01` · `VAC-032`, `index-dev.html`).** Como `_ageHistorico_` (`Código.js:9501`) devolve `s.estado`, o filtro de sessões realizadas passa a ler `(s.estado || s.status)` para ativar o starter longitudinal em prontuários reais.
- **Resolução por Índice em Memória em `.cop-fonte-chip` e Omissão de `data-codigo` sob Máscara (`P2-02` · `VAC-032`, `index-dev.html`).** `.cop-fonte-chip` emite apenas `data-tipo`, `data-msg-idx` e `data-fonte-idx` (`0` `data-rotulo`, `0` `data-data`, `0` `data-sessao-id` no DOM) e `copAbrirFonteCitada_` resolve a fonte diretamente em `slot.msgsPorChat[COP_STATE.chatId]`; sob `PRT.ocultarDados === true`, `.cop-inst-box` omite `data-codigo` e `.cop-starter-btn` resolve por `data-starter-idx` mascarando o texto visível.
- **Máscara de `r.data` em `finLoteModal_` e `#finRecData` em `finRecModal_` sob `finOcultar_()` (`P2-03` · `VAC-032`, `index-dev.html`).** `finLoteModal_` mascara a coluna `Data` com `'**/**/****'` sob `finOcultar_()`; `finRecModal_` define `#finRecData.value = finOcultar_() ? '' : (r.data || '')` (com `if (finOcultar_()) return;` em `finCapturarRascunhoPriv_()`, preservando `r.data`/rascunho ao desmascarar e mantendo `''` para recibos novos sem data) e `finRecExportarPdfEditorial_` lê `(!ocultar && elData)`.
- **Paridade `1:1` de Escrita/Leitura em `profSalvarNotas` (`P2-04`, `Código.js`).** `profSalvarNotas` grava `p: _iaBlocoEhPrivado_(b)` em paridade `1:1` com os leitores de prontuário e montadores IA.

## Pacote 21.20.0.2 — Hotfix UX/UI na Agenda (`#ageModal`): Grade Editorial Unificada `.age-pac-acoes` no Cartão `Paciente` e Simetria `50%/50%` com Compensação Dinâmica de Scrollbar em `#ageAcoes` (`VAC-033`)

Polimento cirúrgico Nível 1 da janela `#ageModal` (`Sessão`) da Agenda (`@165`, mantendo **`152` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, zero `Z143`):

- **Desacoplamento de `#ageBtnAbrirProntuario` e Grade Editorial `.age-pac-acoes` (`index-dev.html`).** A linha `.age-pac` passa a conter exclusivamente a identificação do paciente (`<strong>` com `flex: 1 1 auto; min-width: 0;`, `#ageBtnEditarPac.age-lapis` `44×44 px` e `"Trocar"` quando aplicável), com máscara `****` estendida também ao resumo recolhido `#ageSecRes_pac` sob `PRT.ocultarDados === true`. Abaixo das tags `.age-marcas`, a nova grade `.age-pac-acoes` (`display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2);`, preservando `.age-onde` quando houver sala/endereço via `ageOndePartes_`) posiciona `#ageBtnAbrirProntuario` (`#4C4A8F` contido `VAC-029`) e `#ageBtnMeet` (`"Iniciar sessão on-line"`) lado a lado `50% / 50%` na 1ª linha e `[data-sala="copiar"]` (`"Copiar link para o paciente"`) em `grid-column: 1 / -1` (`100%` centralizado) na 2ª linha; em sessões presenciais com endereço, `.age-onde-end` ocupa `1 / -1` acima de `Abrir prontuário` + `Abrir no mapa` (`50% / 50%`); em sessões `realizadas` (`:only-child`), `Abrir prontuário` ocupa `100%`; e em `<= 440px` (`375px`/`390px`) a grade colapsa para `1fr` uniforme sem truncamento.
- **Simetria `50%/50%` e Alinhamento Vertical `0 px` no Rodapé `#ageAcoes` (`index-dev.html`).** `.age-card .p5-modal-acoes` adota separador `border-top: 1px solid var(--c-line)`, `padding: 14px 22px 18px` e `.p5-btn { flex: 1 1 0; min-width: 0; }` (`0 px` de diferença de largura entre `Fechar` e `Salvar` em `1280px`, `390px` e `375px`, com wrap controlado `.tem-3-acoes` em `<= 380px` para vistas de `3` botões). `ageSincronizarGutterRodape_()` mede `sbW = Math.max(0, corpo.offsetWidth - corpo.clientWidth)` e aplica `acoes.style.paddingRight = (22 + sbW) + 'px'` sempre que `#ageCorpo` exibir barra de rolagem vertical, mantendo `|rectSec.right - rectSalvar.right| == 0 px` e `|rectSec.left - rectFechar.left| == 0 px` (`VAC-033`).

## Pacote 21.21.0 — Onda UX-A (`Início e Navegação`): Hidratação `t = 0 ms` de `caixa_vistos`, Largura Desktop `1160 px`, Hub `#profHubModulos` de `5` Cards Expansíveis Inline, Acoplamento `1:1` `IM4 + IM5` e Lote Silencioso `profLembrarAtrasadosLote` (`VAC-034`)

Implementação Nível 2 da Onda UX-A (`@166`, **`153` ações** no `doPost` [`+1`: `profLembrarAtrasadosLote`], mantidas **`12` abas** em `_loteProntuario_()`, backup clínico pré-deploy `Backups\2026-12-31\` `49/49` `erros: 0`):

- **Frente A1 — Hidratação `t = 0 ms` no Login e Indicadores Aditivos sem Abertura Extra (`ERR-UX-01`, `Código.js` + `index-dev.html`).** `listarPacientesDoProfissional(s, enxuta)` (chamada por `autenticar` e `profListarPacientes`) lê `Alertas_Caixa_Vistos` e `Agenda_Config` dentro do mesmo `_loteCom_(controle, ...)` da planilha `Controle` já aberta (`0` abertura extra de planilha) e devolve `caixa_vistos` e `eventos_vistos_ate` tanto em `enxuta === true` quanto em `enxuta === false`, repassados integralmente por `autenticar`. No cliente, `profHidratarVistosInicio_(resp, opcoes)` hidrata `PROF_CAIXA_VISTOS` e `PROF_EVENTOS_VISTOS_ATE` antes do 1º `profRenderInicio_()` (com contador monotônico `PROF_CAIXA_VISTOS_REV` impedindo regressão por resposta SWR antiga), eliminando `100%` o flash vermelho de `4 s` de alertas já arquivados. Aditivamente, cada item de `pacientes` recebe `data_cadastro` limpo (`_dataCadastroLimpa_`), `ind_sessoes_realizadas` (contagem de `estado === 'realizada'` na aba `Sessoes` da `Controle`) e `ind_ultimo_auto: { data, hora, humor, tipo }` enriquecido de forma retrocompatível em `_calcularIndicadores_`.
- **Frente A2 — Largura Desktop `1160 px`, Switch LGPD no Dashboard/Lista e Rota Ativa em Configurações (`ERR-UX-02`, `index-dev.html`).** `body.vmc-prof-ativo` é sincronizada sempre que `PROF_SESSAO` estiver ativa (e removida em `sairDoSistema()`), expandindo `body.vmc-prof-ativo .app` e `.topbar-in` para `max-width: 1160px` (unificando os antigos tetos `1120px`/`1040px` por ID, preservando `800px` para o paciente, `1360px` em `body.vmc-largo` e `1320px` em `html[data-prt-foco="1"]`). `#profHeaderBtnConfig` foi removido de `.prof-header`, dando lugar ao switch sincronizado `Dados do paciente` (`#profDashSwDados`, espelhado também em `#pacListaSwDados` na lista `#sec-prof-pacientes` com máscara `100%` `prtSensivel_()`). Em `#contaMenuBtnConfig`, quando `#sec-prof-config` já está ativa, aplica-se `aria-current="page"` + badge `"Aberta"` (`#contaMenuCfgBadge`), movendo o foco ao título sem clique mudo.
- **Frente A3 — Quadro Único `#profHubModulos` de `5` Cards Horizontais com Expansão Inline `#profHubSubitens` (`OBS-UX-01`, `index-dev.html`).** Abaixo de `.prof-header`, `#profHubModulos` agrupa `5` cards horizontais compactos (`repeat(5, minmax(0, 1fr))` em `>= 860px`, `repeat(2, minmax(0, 1fr))` em `< 860px` com o 5º em largura cheia): `Agenda` (`calAbrirTela()`), `Pacientes` (`2` sub-cards), `Registros de Sessões` (`3` sub-cards), `Recursos Terapêuticos` (`3` sub-cards, incluindo as novas seções funcionais `#sec-prof-intervencoes` e `#sec-prof-automonitoramento` com `← Voltar`, máscara LGPD, refresh SWR e limpeza em `sairDoSistema()`) e `Fluxo de Caixa` (`5` sub-cards, com `FIN.ajustarAbaFiscalAoCarregar` resolvendo `'recibos'` vs `'config'`). `#profHubSubitens` abre `1` categoria por vez e fecha no 2º clique, ao navegar ou via `Escape` (`VAC-022`).
- **Frente A4 — Acoplamento `1:1` `IM4 + IM5` Dentro de `#profInboxWrap` (`index-dev.html`).** `#profKpiStrip` migra para o cabeçalho interno de `#profInboxWrap` (`border-bottom: 1px solid var(--c-line)`) com paridade matemática `1:1` com os badges das pastas verticais: `Sessões de hoje === hoje`, `Status pendente === pendentes`, `Alertas de risco === alertas` e `Fila e atualizações === pedidos + agenda + lembretes_hoje + atrasados + financeiro + recentes` (selecionando a 1ª pasta não vazia ao clicar).
- **Frente A5 — Triagem em Lote Silenciosa de `Atrasados` sem `[WhatsApp]` e com Saída Real da Fila (`ERR-UX-03` + `OBS-UX-02` + `VAC-034`, `Código.js` + `index-dev.html`).** `profLembrarAtrasadosLote` (`153ª` ação) processa `1..50` itens em `'enviar_email'` ou `'dispensar'` com pré-gravação atômica `setValues` e estorno seletivo em falha. No cliente, `profRenderAtrasados_` remove `[WhatsApp]` (`0` botão WhatsApp), filtra a fila ativa por `!l.email_hoje && !PROF_CAIXA_VISTOS[chaveAtraso]`, rebaixa itens já tratados para `<details class="prof-atraso-notificados">` fechado por padrão (fora do badge `Atrasados`, com ação `"Restaurar"` para dispensados), mantém foco/scroll/`<details open>` via `profAtrSincronizarBarraDom_` ao marcar checkboxes ou `"Selecionar todos"` (limitado a `50`) e dispara `profLembrarAtrasadosLote` e `profIniLemEmail_` com `{ silencioso: true }` (`0` `#loadingOverlay`, excluída do reset global `profMemEsquecer_('')` em `chamarServidor`).

## Pacote 21.22.0 — Onda UX-B (`Pacientes`, `Agenda` SWR `< 50 ms`, Modal `#ageModal` Compactado e Blindagem LGPD `100%` na Agenda + `VAC-035`)

Implementação Nível 1/Cache da Onda UX-B (`@167`, mantidas **`153` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, **`87/87` suítes `backend_*.js`**):

- **Frente B1 — Redesenho Editorial de `#sec-prof-pacientes` (`ERR-UX-04` + `OBS-UX-03`, `Código.js` + `index-dev.html`).** Removidos `100%` dos quadrados de sigla/iniciais (`.prof-pac-avatar`) e da lixeira externa `.prof-pac-acao.perigo` (`data-sigla` preservado apenas internamente no DOM/JS). O cabeçalho `.prof-sec-topo` unifica `← Voltar`, `Pacientes`, `+ Novo paciente` (`#profPacBtnNovo`) e `#pacListaSwDados`. A barra editorial (`#profPacToolbar`) opera em `0 ms` client-side sobre `PROF_LISTA` com ordenação padrão `Ordem alfabética (A–Z)` (`#profPacOrdem`: `az`, `za`, `cad_recente`, `cad_antigo`, `ativ_recente`, `inatividade`), `5` pílulas de filtro clínico rápido (`ativos`, `risco`, `pendente_acesso`, `inativos_14d`, `desativados`) alimentadas em `t = 0 ms` por `ind_ultima_sessao_data` (somente `estado === 'realizada'`) e `tem_senha` booleano em `listarPacientesDoProfissional`, busca `#profPacBuscaCampo` (nome + e-mail) com atualização in-place de `#profPacListaBox` sem recriar o input (preservando foco/cursor), e menu popover `#profPacMenuPop` (`⋯` `>= 44×44 px`, `Escape 1:1`, fechamento em scroll/resize/troca de seção e bloqueio duplo de mutações sob `PRT.ocultarDados === true`).
- **Frente B2 — Abertura Instantânea SWR da `Agenda` (`< 50 ms`), Cache `120 s` de `_calOcupados_` e Busca Local (`Código.js` + `index-dev.html`).** No servidor, `_calOcupados_` grava o resultado de `/freeBusy` em `CacheService` por `120 s` (`gcal_busy:<profId>:<de>:<ate>` + índice `gcal_busy_idx:<profId>` e carimbo `gcal_busy_rev:<profId>`), invalidado imediatamente em `profAgendaConectar`, `profAgendaOpcao`, `profAgendaDesconectar`, `_gcalGuardar_` e `_gcalEsquecer_`. No cliente, `AGE_SWR_MEM` é pré-aquecido `1,5 s` pós-login (`agePreAquecerSwr_`, limpo em `sairDoSistema()`), permitindo a `calAbrirTela()` renderizar a grade em `< 50 ms` com `0` `#loadingOverlay` e revalidar via `iniLerQuieto`, protegido contra corridas por `AGE.seqMutacao` / `AGE.seqLeitura` / `AGE.pendenteSwrResp` (`VAC-035`) e guarda defensiva em `ageDentro_()` (`P2-03`). `#calBuscaCampo` / `calBuscaEscolher_` filtra e navega dentro da própria `Agenda` exibindo `#calBuscaFiltroBar` (`Filtrando: <Nome>` + `Abrir ficha` + `Limpar`) e `.cal-ev-destaque`.
- **Frente B3 — Modal `Sessão` (`#ageModal`) Compactado por Padrão + Cabeçalho Rico + Menu `⋯` no Topo Direito (`ERR-UX-05`, `index-dev.html`).** Ao abrir sessão existente (`!!p.sessao`), `ageMostrar_` inicializa as `5` seções (`pac`, `quando`, `status`, `det`, `avisos`) fechadas por padrão com resumos `.age-sec-res` em `tabular-nums`, cabendo sem barra de rolagem (`Nova sessão` `!p.sessao` abre `pac` + `quando`; `Reagendar` abre `quando` + `status`; `Cancelar` abre `status`). O cabeçalho rico (`ageAplicarCabecalhoSessaoRico_`) exibe `#ageSobretitulo` (data/horário + badge `<K> realizadas`), `#ageTitulo` com o nome do paciente e botões `#ageBtnMaisTopo` (`⋯` -> `#ageMaisPop` flutuante com `0 px` de deslocamento e `Escape 1:1`) e `#ageBtnFecharTopo` (`×`), removendo `#ageBtnMais`/`.age-mais` centrais e expondo `.age-topo-rapido` (`Abrir prontuário` 1-clique, `Iniciar Meet`, `Reagendar`, `Cancelar`), com máscara em `apagarSessao` (`P2-02`) e `.tem-3-acoes` em `<= 440px` (`P2-01`).
- **Frente B4 — Blindagem LGPD `100%` na `Agenda`, Coesão de Cabeçalhos/`#topbar.marca` e Polimentos (`index-dev.html`).** `#calSwDados` integra `vmcSincronizarSwitchesPrivacidade_()` e mascara integralmente `ageDesenharDia_`, `calBalaoMostrar_` (nome + telefone `(**) *****-****`), lembretes, bloqueios, `calCancRender_`, `#calBusca`, sub-vistas (`Avisar`, `Lembrete`, `Bloquear datas`) e inputs sensíveis (`ageLer_` protegido contra sobrescrita `'****'`), enquanto `profAbrirPaciente` preserva `PRT.ocultarDados`. Padronizados os cabeçalhos `.prof-sec-topo` (`← Voltar` em Mapas), `#topbar.marca` ativa para `PROF_SESSAO` em `#sec-auto-painel`/`#sec-escalas-painel`, remoção do card morto `"Endereço"` em `#sec-prof-agenda`, deduplicação de botões no cartão `#2 Prontuário` (mantidos os `10` cartões verticais), `data-barra-titulo="Anamnese"` + remoção do seletor duplicado de tema em `#sec-menu`, chevron `rotate(180deg)` em `#profHubModulos` e TTL `20 s` em `finInicioRever_()` (`P2-01`).

## Pacote 21.23.0 — Onda UX-C (`Escalas e Inventários` em `2` Sub-Abas sem `N+1`, Central Transversal `Automonitoramento + Plano de Lembretes`, Central `Intervenções Cognitivas e Comportamentais` e Polimentos `C4` + `VAC-036`)

Implementação Nível 1 da Onda UX-C (`@168`, mantidas **`153` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, **`88/88` suítes `backend_*.js`**):

- **Frente C1 — `Escalas e Inventários` em `2` Sub-Abas (`#sec-prof-biblioteca`, `index-dev.html`).** Padronizado `.prof-sec-topo` com `#bibSwDados` integrado a `vmcSincronizarSwitchesPrivacidade_()` (com repintura imediata mesmo em segundo plano — `VAC-036`). `profAbrirBiblioteca(abaOpt)` abre por padrão a **`Aba 1 — Aplicações e Resultados`** (`0` `N+1`, alimentada por `PROF_LISTA` + `PROF_PACIENTES_MEM`, `4` KPIs locais, busca `#bibResBuscaCampo` in-place, `4` pílulas `>= 44px`, `#bibResOrdem`, datas `DD/MM/AAAA`, `0` quadrado de sigla, `Ver resultados` `1`-clique -> `#sec-escalas-painel` com `← Voltar` `1`-clique e `Aplicar / Liberar` bloqueado sob `PRT.ocultarDados === true`), mantendo `#bibConteudo` sempre montado no DOM dentro de `#bibPainelCatalogo` (`Aba 2 — Catálogo de Instrumentos (40)`).
- **Frente C2 — Nova Central Transversal `Automonitoramento (+ Plano de Lembretes)` (`#sec-prof-automonitoramento`, `Código.js` + `index-dev.html`).** No servidor, `_lembretesPlanoAtivoPorSigla_(controle, hojeIso)` lê `ABA_LEMBRETES` da `Controle` já aberta em `_inicioPorPaciente_` (`profLerFinanceiro({ so: 'inicio', por_paciente: true })`) e `profLembrarAtrasadosLote` (`0` abertura extra de planilha, preservando intocados `p.lembretes` e `resp.inicio`). No cliente, `#sec-prof-automonitoramento` expõe `+ Novo lembrete` (`#autoProfBtnNovoLem`), `#autoProfSwDados` e `2` sub-abas: **`Aba 1 — Preenchimentos e Adesão`** (`4` KPIs, busca in-place, pílulas `>= 44px`, ordenação, face oficial `#i-humor-1..5` sem emojis, `Painel de Evolução` sob demanda de `1` paciente com `profPreVersao_` e `← Voltar` `1`-clique, e `Combinar lembrete`) e **`Aba 2 — Plano de Lembretes`** (lista transversal por tipo, formulário integrado multi-recurso `1..15` via `profSalvarLembrete`/`profLembrarAgora`, edição, `profEncerrarLembrete`, preservação de rascunho `AUTO_LEM_RASCUNHO_PRIV_` e simetria `Escape 1:1`).
- **Frente C3 — Nova Central `Intervenções Cognitivas e Comportamentais` (`#sec-prof-intervencoes`, `index-dev.html`).** Barra de busca in-place + `7` pílulas de domínio clínico `>= 44px` e `2` sub-abas: **`Protocolos Interativos Estruturados (8)`** (`INT_PROTOCOLOS_TCC` ligado aos `8` protocolos de `QDR_MODELOS`, modal `#intProfModal` `Ver estrutura` com `Escape 1:1` e `Aplicar a um paciente` via `profSalvarQuadro` `{ silencioso: true }`, `id_envio` idempotente, guarda `modalAindaAberto` e retorno `1`-clique) e **`Guias Psicoeducativos e Folhas A4 (6)`** (`INT_GUIAS_CATALOGO`, `100%` vocabulário `AGENTS.md` §5, `Ler guia`, `Imprimir / Salvar PDF A4` via `vmcImprimirDocumentoEditorial_` aprovado com `exit 0` em `editorial/validar_material.py --perfil sistema`, e `Compartilhar com paciente` abrindo `Arquivos Compartilhados` com retorno `1`-clique).
- **Frente C4 — Polimentos Absorvidos de `21.22.0` (`index-dev.html`).** `.prof-pac-pill` elevado a `min-height: var(--hit-min)` (`44px`, `P2-01`) + `.prof-pac-ordem-sel` `min-width: 0` sem overflow em `375px`; guarda anti-loop em `ageCarregar_()` quando a janela devolvida não cobre `perPedido` (`P2-02`); `AGE_RASCUNHO_PRIV_` preservando rascunho vivo de `#ageModal` antes da máscara LGPD (`P2-03`); `.age-topo-rapido` em CSS Grid simétrico (`2×2` em `4`, `3` colunas em `3`, `1fr` em `1` ou `<= 380px`, `0` botão órfão); remoção de vermelho decorativo em repouso em `#ageMaisPop`/`.perigo-item` (`VAC-010`); e formatação `DD/MM/AAAA` via `vmcFormatarDataBR_()` em `#sec-prof-pacientes`.

## Pacote 21.24.0 — Simetria Geométrica `#profHubModulos` `48 px` (`5/5` Expansíveis) + `#ageModal` `44 px / 224 px`, `#profSemanaModal` (`ageResumoSemana_` `1:1` com `_ageLivres_`), `Lembretes de Hoje` (`IM 1` + Consolidação Multi-Recurso) e Agregação `Zero-N+1` na `Controle`

Implementação Nível 1/2 sem colunas ou abas novas (`@169`, mantidas **`153` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, **`89/89` suítes `backend_*.js`**):

- **Agregação `Zero-N+1` na `Controle` (`listarPacientesDoProfissional`, `Código.js`).** `abasLoteLista` inclui `[ABA_CAIXA_VISTOS, GRADE_ABA_CONFIG, ABA_SESSOES, ABA_EVOLUCOES, ABA_NOTAS_SESSAO, ABA_LEMBRETES]` tanto em `enxuta` quanto em `!enxuta` (`1` único `Values.batchGet`, `0` aberturas de planilhas individuais, `_lembretesAba_` via `_ageAba_` + `_ageLer_`), devolvendo com paridade `100%` (`backend_20.js` `Y4`) `ind_primeira_sessao_data`, `ind_proxima_sessao`, `ind_ultima_sessao`, `ind_evo_pendentes`, `escalas_liberadas`, `ind_lembretes_ativos` e `tem_telefone` (preservando `I3` quando `!lemDoPac`).
- **Consolidação Multi-Recurso de E-mails (`enviarLembretes_` + `profLembrarAgora`, `Código.js`).** Agrupamento por `_siglaChave_(sigla) + '|' + _lemHora_(hora)` com `montarEmailLembreteConsolidado_` para `K >= 2` (assunto neutro `'Seus combinados de hoje no COGNIATIVO'`, `1` cota, pré-gravação sob `_comTrava_` e rollback atômico completo restaurando `ultimo_email_em`, `escalas_liberadas` e cota em falha SMTP) e suporte a `dados.enviar_ids` (`1..15` IDs) em `_lembreteEnviarAgoraLote_` com idempotência `motivo: 'ja_enviado_hoje'`.
- **Hub `5/5`, `#profSemanaModal`, `Lembretes de Hoje` (`IM 1`), `#ageModal` `44 px` e Higiene `P2-01`/`P2-02` (`index-dev.html` + `status_projeto_vmc.md`).** `#profHubModulos` `5/5` cards expansíveis `48 px` (`Agenda` com `3` sub-cards e `Pacientes` com `Cadastrar novo paciente` sem `+` duplicado + `Meus Pacientes`); `#profSemanaModal` (`920 px` desktop, cabeçalho mobile `1` linha, cache isolado `PROF_SEMANA_MEM`, cobertura SWR estrita, estados `Carregando…`/`Tentar novamente`, cópia sem emojis e máscara LGPD sem transbordo) sobre `ageResumoSemana_` compartilhado com `calRenderSemanaClinica_`; `Lembretes de hoje` por exceção com `#profLemHojeBadge` e `<details class="prof-lem-hoje-auto">`; `#ageModal` `44 px / 224 px` (`0,0 px` delta, `VAC-033`); `intProfLerGuia_` reinicializando `idEnvio`/`chaveEnvio` (`P2-02`); e `status_projeto_vmc.md` corrigido para `backend_19_2_1.js` (`124/124`, `P2-01`).

## Pacote 21.25.0 + Micro-Hotfix 21.25.0.1 — Nova Tela `Meus Pacientes` (`#sec-prof-pacientes`) Estilo Caixa de E-mail Clínica em `3` Colunas + Painel Longitudinal 360° em `0 ms` + Fechamento Integral `P2` (`0 P0 · 0 P1 · 0 P2`)

Implementação Nível 1 sem ações, abas ou colunas novas (`@170` -> `@171`, mantidas **`153` ações** no `doPost` e **`12` abas** em `_loteProntuario_()`, **`90/90` suítes `backend_*.js`**, `#sec-prof-paciente` `100%` intocado):

- **Arquitetura `3` Colunas + Responsividade Contextual (`1340 px`, `index-dev.html`).** `abrirSecao` ativa `body.vmc-largo.vmc-pac-largo` (`max-width: 1340px`) apenas em `#sec-prof-pacientes` e `.prof-placeholder:has(.pac-mailbox) { padding: 12px 0 0 0; text-align: left; }` elimina o padding lateral de `20 px` e o topo de `40 px` quando a Caixa Clínica está montada (`+40 px` úteis no mobile: `#pacMailboxRoot` `348 px` em `390×844` e `333 px` em `375×812`, preservando `.prof-placeholder` centralizado para `.prof-pac-empty`): `>= 1080px` em `3` colunas reais (`240px | 376px | 1fr`, `0` reticências nas `8` pastas); `900..1079px` com pastas em pílulas horizontais no topo + `2` colunas (`348px | 1fr`); `< 900px` em lista com abertura do Painel 360° em vista dedicada mobile (`← Voltar à lista` `>= 44 px`, `Escape 1:1` `VAC-022` e empilhamento em `VMC_ROUTER` via `vmcRouterAoAbrirOverlay_('pacMailboxDetail')` / `vmcRouterAoFecharOverlay_('pacMailboxDetail')`).
- **Pastas Clínicas (`8`), Cascata Anti-Abandono TCC (`6` Ordenações) e Matriz Ética (`VAC-010`).** `#pacMailboxNav` classifica `ativos`, `risco` (vermelho `--c-risk-*` exclusivo quando `> 0` filtrando `PROF_CAIXA_VISTOS`), `semana` (`Seg..Dom`), `sem_proxima`, `tarefas` (`Entre sessões` por `abertos_preencher > 0`, `escalas_liberadas` ou `lemAtrasadosAtivos` via `profChaveAtrasoDe_(p.sigla, l.id, l.atrasado)` e `!l.email_hoje`), `gas`, `onboarding` e `inativos`. `#profOrdemPacientes` aplica cascata anti-abandono TCC em `risco` (`1º` risco ativo -> `2º` sem próxima sessão com `>= 1` sessões -> `3º` triagem `0` sessões -> `4º` evolução pendente / `GAS ΔT < 0` -> `A–Z`). Cartões em `3` micro-linhas sem `.prof-pac-avatar`/sigla: `GAS` em `3` cores (teal `T >= 50`, índigo `T < 50 && ΔT >= 0`, âmbar `ΔT < 0`), `BSS` `escoreOculto` sem `undefined`/faixa inventada (com guarda `!== null && trim() !== '' && isFinite(Number(...))` em `recChips`), faixas das `40` escalas resolvidas em `ESC_ESCALAS` (`faixaObj.cor === 'verde'` ou `'amarelo'` leve -> teal; demais -> âmbar) e automonitoramento pela periodicidade real sem `> 7 dias` fixo.
- **Painel Longitudinal 360° (`0 ms` + SWR Silencioso Debounced `180 ms`), Blindagem LGPD e Fechamento `P2`.** `5` faixas ilustradas com banner crítico dedicado no topo da Faixa 2 (sem tingir `#pac360Faixa2`), sparkline SVG GAS com linha `T 50` + legenda SVG real (`VAC-015`), formatação `valor_sessao` BR com milhar, `profEnviarConviteEmail_` devolvendo `{ ok, email_enviado, erro }`, `Aplicar Recurso` (`popover="auto"` `VAC-027` com toggle no `2º` clique via `pointerdown`), `Copiloto` acessível sob máscara LGPD, SWR unitário `profPreBuscar_(sigla)` com debounce `180 ms` + `swrSeq` + `profPreVersao_`, proteção de contagem em pastas filtradas sob `PRT.ocultarDados` (`#pacMailboxFiltroOcultoAviso` sem repetição textual, `0` `[data-sigla]` e `#profBtnToggleArquivados` mascarado `(•)`), `.prof-hub-grid` `1fr` em `<= 440px`, `PROF_HUB_ULTIMO_BOTAO_ID` no retorno de foco de `#profCadModal` (`P2-01` de `21.24.0`) e `profEvHtml_` sem `data-sigla`/`onclick` sob máscara (`P2-02` de `21.24.0`).
