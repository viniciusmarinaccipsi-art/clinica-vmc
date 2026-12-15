# Lições Aprendidas — Referência

369 lições acumuladas no desenvolvimento (numeração original preservada —
as conversas citam "lição #N"). Consultar antes de decisões não-triviais.
Lições novas nascem na seção 8 do status_projeto_vmc.md e entram aqui na
regeneração seguinte da skill clinica-vmc.

## Deploy, GitHub e Apps Script

**1. Sempre testar pelo site publicado em aba anônima.** Nunca pelo
arquivo local. Cache do navegador é fonte recorrente de confusão.

**(Obsoleta desde a esteira de 14/09/2026.)** **2. Upload no GitHub: sempre arrastar ("Upload files").** Copiar/colar
trunca arquivos grandes. URL direta: `https://github.com/USER/REPO/upload/main`.
"Uploads are disabled" = sessão expirou, fazer Sign in.
*(A partir de 14/09/2026 o deploy é por git push — esta lição vale só como histórico.)*

**(Obsoleta desde a esteira de 14/09/2026.)** **3. NUNCA deletar arquivo antigo antes do upload.** O GitHub sobrescreve.
Deletar cria janela de site quebrado.

**38. Cache do navegador esconde uploads bem-sucedidos.** Se o commit
aparece no GitHub com horário correto, o upload funcionou — qualquer
"versão antiga" visível é cache do cliente. Testar com `?v=N` ou aba
anônima ANTES de suspeitar do upload.

**41. "Concluído no status" ≠ "publicado em produção".** O Code.gs do
Pacote 12.2 ficou uma semana "concluído" sem deploy; o do 13.7.6 ficou
40 dias. Marcar CONCLUÍDO somente após teste em produção — especialmente
Code.gs, que exige redeploy explícito.

**(Obsoleta desde a esteira de 14/09/2026.)** **48. Windows esconde extensões "conhecidas"** (`.html`, `.py`, `.js`).
Não tentar renomear no Windows; conferir o nome final no GitHub após o
upload.

**49. Nome de arquivo no GitHub é case-sensitive.** `Index.html` ≠
`index.html`, e o Pages serve `index.html`. Garantir minúsculas ANTES de
arrastar.

**(Obsoleta desde a esteira de 14/09/2026.)** **64. Antes de redeploy do Apps Script, conferir se o código do fix está
no EDITOR** (Ctrl+F pelo marcador de versão, ex: "13.7.6"). Todo Code.gs
deve conter comentário com o número do pacote como marcador verificável.
Sequência: código no editor → salvar → Gerenciar implantações → lápis →
Nova versão → Implantar → testar em produção → só então CONCLUÍDO.
*(Com a esteira clasp, o marcador passa a ser `VERSAO_PACOTE` devolvida pelo `ping`.)*

## Processo e escopo

**8. Conversas longas geram retrabalho.** Migrar após ~15 turnos
substanciais, com resumo enxuto e status atualizado antes.

**9. Não misturar mudanças no mesmo pacote.** Cada pacote faz uma coisa,
testável isoladamente; bug no caminho vira pacote próprio.

**13. Respostas curtas do usuário = "executar".** Não pedir
micro-confirmações técnicas de quem não é programador.

**(Obsoleta desde a esteira de 14/09/2026.)** **15. Nomear versões de entrega** (`index_pacoteN_vX.html`) e guardar
todas nas pastas de backup. *(Descartado no reset — git resolve.)*

**(Obsoleta desde a esteira de 14/09/2026.)** **34. Nomenclatura cronológica de arquivos evita ambiguidade.** O número
do arquivo segue a ordem de deploy, não do roadmap conceitual.

**36. Verificar as ferramentas disponíveis no início da conversa.** Se
algo que seria usado (shell, edição de arquivos, conectores) estiver
ausente, avisar imediatamente — não contornar em silêncio.

**37. Débitos técnicos documentados são mais baratos que esquecidos.**
Tudo que for adiado vai para a seção de débitos do status na hora.

## Validação, testes e protótipos

**4. Validar antes de entregar:** `node --check`, tags balanceadas
(`div`, `button`, `script`), alinhamento `data-grupo` ↔ colunas,
funções essenciais intactas.

**6. Testes de "primeira vez"** exigem aba Automonitoramento/Escalas
realmente vazia — linhas residuais quebram a detecção.

**7. Protótipos antes de produção.** Validar fluxos em HTML de teste
antes de mexer no `index.html`.

**16. Verificar que a base contém as correções anteriores.** Grep por
marcadores: `pevConstruirCacheSubitens` (2.1), `P5_STATE` (5),
`autoFormatarHora` (10 v5), `.hidden` global (9).

**17. Protótipos com nomes EXATOS do formulário real** — nunca inventar
nomes de grupos/subitens; na implementação real, ler do DOM.

**20. Testar é encontrar o que só aparece na prática.** UX se valida
usando; bugs graves (Pacote 10, 11.6 v1) só apareceram com registros reais.

**23. Pacotes textuais extensos valem protótipo visual** com destaque
colorido por versão — forma mais eficiente de revisar texto.

**35. Preview interativo com toggles de estado** (primeira vez/veterano)
supera protótipo estático quando há múltiplos estados a validar.

**61. Fragmentos órfãos de funções substituídas causam crashes
silenciosos.** `node --check` não detecta código morto fora de função.
Após substituir função inteira via str_replace, grep pelo nome dela.

## Bugs técnicos recorrentes

**5. Bug de hora 1899:** Sheets serializa TIME como
`1899-12-30T07:15:28.000Z` (UTC). Em strings ISO, extrair com regex
`/T(\d{2}):(\d{2})/`.

**22. Horários do Google Sheets são UTC, não local.** `autoFormatarHora`
(frontend) trata 4 cenários.

**62. `lerAbaComoObjetos` converte células TIME/DATE antes de retornar.**
`getValues()` devolve Date objects; "20:35" local vira 23:35 UTC. Fix
definitivo no backend: `Utilities.formatDate(val, 'America/Sao_Paulo', 'HH:mm')`;
datas → `toISOString().slice(0,10)`; timestamps → `toISOString()`.

**63. `getUTCHours()` NÃO recupera a hora original de célula TIME** — o
Sheets armazena em UTC internamente; usar sempre `Utilities.formatDate`
com o fuso `America/Sao_Paulo`.

**40. "Há X dias" usa datas civis, não milissegundos.** Subtrair
timestamps falha entre dias civis com <24h de diferença (18/04 22:00 vs
19/04 03:00). Converter para `new Date(ano, mes, dia)` e subtrair;
`Math.round`, não `Math.floor`.

**10. CORS impede protótipos `file://` de chamar o Apps Script.**
Integrar no index ou publicar página de teste no GitHub Pages.

**11. Listas hardcoded duplicando o DOM divergem com o tempo.** Causa
raiz do bug das pizzas do Painel (41 de 49 grupos divergentes). Ler do DOM.

**14. Default seguro em estados assíncronos.** Enquanto o servidor não
responde, assumir o caso restritivo (travar) e liberar na confirmação.

**19. Blindar contra valores não-string do backend.**
`String(valor || '').trim()`; try/catch em renderização expõe o erro real
em vez de travar em "Carregando...".

**21. CSS de classe utilitária precisa ser global.** `.hidden`,
`.disabled`, `.active` nunca restritos a um contexto — regra local
mascara bugs estruturais por anos.

**28. `chamarServidor` NÃO adiciona `sigla` automaticamente.** Sempre
passar `{ sigla: ..., ... }` explícito no payload.

**29. Variável CSS não declarada no `:root` some silenciosamente.**
`var(--x)` sem declaração = transparente/undefined sem erro no console;
fallback inline mascara. Declarar no `:root` antes de usar (caso do
DASS-21 invisível).

**30. Borda de card em cor muito clara fica invisível.** Usar saturação
comparável às demais bordas (caso `.esc-card.blue` → `#BFD5DF`).

**39. `const` em top-level de `<script>` não vira `window.X`.**
`if (window.MEU_OBJ)` retorna false silenciosamente. Acessar a const
direto pelo nome, sem `window.`.

**57. `const` no escopo global não é içado.** Estado global acessado
antes da sua posição no arquivo deve ser `var` (caso `ESC_HIST_STATE`:
travamento total da tela do paciente).

**58. Sessão do paciente usa `carregarSessao()`, não objeto global
`SESSAO`.** Não inventar atalhos globais que não existem.

**59. Timestamp em célula do Sheets pode voltar como Date object.**
`_tsNormalizar_(val)`: se `instanceof Date` → `.toISOString()`; senão
`String(val).trim()`.

**50. Credenciais podem conter caracteres visualmente ambíguos** (sinais
tipográficos que se confundem com os do teclado). Sempre copiar/colar da
fonte segura; nunca digitar à mão, e nunca descrever a forma de uma senha
em documento, lição ou status (reescrita em 30/09/2026).

## Padrões arquiteturais

**12. Não reinventar padrões que já existem no código.** Se está
planejando mais do que codando, pare e procure o padrão pronto.

**18. Desacoplar frontend de backend.** O backend aditivo ignora campos
novos pacificamente — o frontend pode evoluir antes.

**24. Terminologia clínica consistente ajuda a memória do paciente**
(pares agradáveis/desagradáveis, bem-estar/mal-estar etc.).

**25. Escalas visualmente unificadas simplificam a UX** — o paciente
aprende um formato só.

**26. Derivar persistência dos dados que já existem no servidor** antes
de criar coluna nova ("tem registros = veterano", Pacote 11.5).

**27. Cores neutras para estados compartilhados** entre contextos de
cores diferentes (azul institucional = "preenchida" nos dois lados).

**31. Motor de cálculo aditivo por propriedades do item.** Um único
motor serve PHQ-9, PSS-10 (`reverso`), DASS-21 (`multiSubescalas`,
`criticoLimiar`) e SRQ-20 (`dicotomica`) — estender, nunca reescrever.

**32. Reutilizar função pelo output ("empréstimo").** Chamar a função,
capturar o que interessa, desfazer o efeito colateral — mais simples que
refatorar.

**33. Validar o fluxo inteiro antes de ação destrutiva/definitiva.**
Botão final só habilita com TODAS as pré-condições válidas.

**51. Telas read-only do profissional usam cards colapsáveis**
(`.prof-pv-mod`), nunca tudo aberto de uma vez.

**53. Anamnese é sempre row 2 — sobrescrever, nunca append.** Edição usa
`setValues` na linha 2; duplicar linha de anamnese é bug.

**54. Menu hamburger do paciente vive no `.app-header`**, alinhado ao
badge de logout, visível apenas logado.

**55. Desativar paciente = mover planilha + marcar Controle** — as duas
operações são inseparáveis.

**56. `lerDadosPaciente` retorna `ativo`** e o frontend decide os botões
por ele — nunca confiar em estado em memória.

**60. Lock de presença é fire-and-forget.** Gravar o lock sem `await`
para não atrasar a abertura do formulário; é indicação de presença, não
bloqueio funcional.

## Multi-tenant e segurança

**42. Multi-tenant lógico > múltiplos backends.** Um backend, um modelo
de dados com dono em tudo, isolamento por código validado server-side.

**43. Compatibilidade retroativa garante deploy seguro de mudanças
estruturais.** Parâmetros novos são opcionais com default no
comportamento antigo; o cliente migra em pacote separado.

**44. `profissional_id` nunca vem do cliente.** Sempre derivado
server-side via `Indice_Siglas` a partir da sigla autenticada.

**45. Toda função admin revalida credenciais em cada chamada**
(`validarCredenciaisAdmin`). Não existe "já autenticou antes".

**46. Credenciais admin em memória, não em sessionStorage.** XSS lê
sessionStorage; a variável JS morre com a aba.

**47. Migrações destrutivas exigem dupla confirmação** (`SIM` após o
plano em alto nível e `SIM` após a lista exata do que será apagado/movido,
com IDs visíveis).

**52. Headers das abas como constantes no Code.gs** (`HEADERS_*`),
usados ao criar planilha nova — adicionar coluna = atualizar o array.

## Checklist rápido antes de entregar qualquer arquivo

- [ ] `node --check` do JS passa
- [ ] Tags HTML balanceadas (`div`, `button`, `script`)
- [ ] Variáveis CSS usadas declaradas no `:root`
- [ ] Marcadores de correções anteriores preservados
- [ ] Nenhum fragmento órfão de função substituída
- [ ] Chamadas ao servidor passam `sigla` explícita
- [ ] Nenhuma chave técnica de dado vivo alterada
- [ ] Colunas com dados apenas adicionadas, nunca removidas
- [ ] Code.gs com `VERSAO_PACOTE` devolvida pelo `ping`
- [ ] Nenhum log com dados clínicos

## Esteira, scripts e verificação (Etapa 0 e Pacote 15.0)

**65. Descrição ≠ código.** O status afirmou "Escalas: 32 colunas" por meses; o `Code.gs` tem 38. Toda contagem ou nome citado num documento sai de grep no arquivo real, com data.

**66. "Nunca apagar" em excesso é dívida.** Colunas, funções, abas e documentos sem função foram preservados por regra e acumularam peso; o aditivo vale para contratos de dados vivos, não para código e docs de um laboratório.

**67. Marcador de versão precisa ser executável, não textual.** `ping` com string fixa mentiu desde maio; a constante de versão deve ser a mesma que o `ping` devolve e que o pacote declara.

**68. Comando de verificação só vale depois de rodar no shell real.** O `curl.exe` prescrito para o `ping` falhava no PowerShell 5.1 por dois motivos independentes (`-X POST` mantém POST sem corpo no 302 do Apps Script → 411; as aspas escapadas chegam corrompidas ao servidor). Um "erro" do ping pode ser do cliente, não do deploy: confirmar com um segundo cliente (`Invoke-RestMethod`, `node fetch`, curl no Bash) antes de concluir que a implantação quebrou. (Etapa 0, 14/09/2026)

**69. Contagem bruta de tags mente em SPA com templates.** O "div desbalanceado" (2.106 × 2.105) era um `<div` dentro de string JS de `innerHTML`; fora dos `<script>` o HTML estava íntegro. Contar tags só fora dos blocos de script e por profundidade acumulada antes de "corrigir". (15.0, 16/09/2026)

**70. Scripts Python contra Sheets precisam de wrapper de quota em TODAS as chamadas.** Retry só em `get_all_values` não bastou: o 429 veio de `sh.worksheet()` (metadados). Um `api()` único com espera de 65 s, `sh.worksheets()` uma vez por planilha e pausa entre planilhas resolveram. (15.0, 16/09/2026)

**71. Script com `input()` não roda pelo `!` do Claude Code.** O `!` não tem stdin (EOF na confirmação `SIM`); execução destrutiva com confirmação roda num PowerShell externo. O token OAuth também expira (`invalid_grant`): `autenticar()` deve cair no fluxo do navegador em vez de abortar (padrão em `limpeza_15_0.py`). (15.0, 16/09/2026)

## Redesenho e medição (Pacotes 16.0–16.3)

**72. Claude in Chrome só para inspeção visual.** A aba que a extensão abre fica em segundo plano: o Chrome limita `setTimeout` a 1 por segundo (10 saltos em ~3 s, `requestAnimationFrame` não dispara) e a extensão não captura requests nem console do Apps Script. Os "45 s sem resposta" medidos por ela eram throttling da aba, iguais em `index.html`. Medição é Playwright com o Chrome instalado (`channel: 'chrome'`), aba visível, `pageerror`/`console`/`request` capturados. (16.0.1, 18/09/2026)

**73. Validar pacote visual exige teste de execução, não só `node --check`.** Playwright com `pageerror`, console e requests, fluxo de login até a resposta do servidor ("Sigla ou senha incorretos" com sigla inválida), rodado no arquivo alterado **e** no de produção para comparar no mesmo minuto. Um script que só mede a requisição, e não a responsividade da página, passa e não prova nada. (16.0.1, 18/09/2026)

**74. "Falha de conexão com o servidor" pode ser latência do Apps Script.** Na mesma hora foram vistos 45 s sem resposta, 404 em HTML em 15 s e 200 em 6,7 s. Antes de abrir bug, testar produção e `index-dev.html` no mesmo minuto. Correção estrutural: `chamarServidor` com `AbortController` e timeout de 20 s, repetição automática após 2 s só em leitura/login (`VMC_ACOES_GRAVACAO` lista as 23 ações do `doPost` que gravam, editam, excluem ou travam registro), faixa "O servidor não respondeu…" com "Tentar de novo" que repete a mesma chamada sem perder o preenchido. (16.2.1 e 16.2.2, 18/09/2026)

**75. Bug sem reprodução não vira commit "Correção".** Trinta execuções sem reproduzir o sintoma significam que não há causa no código a corrigir; o commit diz o que foi feito de fato ("vmcTok com cache por token; bloqueio da thread não era do arquivo") e o relatório registra a evidência e o que falta para reproduzir. Uma mensagem de commit que afirma uma causa inexistente contamina o histórico. (16.0.1, 18/09/2026)

**76. Pranchas do Claude Design são pacotes JS, não folhas de estilo.** Cada `NN-*.html` guarda o conteúdo num `<script type="__bundler/template">` como string JSON, com estilo inline e zero classes CSS; as fontes vêm em base64 no manifesto. O que se aproveita em código é `tokens.css` (99 tokens claros + 58 escuros) e `mapa_campos.md`; nomes citados nas pranchas mas ausentes do `tokens.css` viram apelidos declarados no `:root`. (16.0, 18/09/2026)

## Pacote 16.4

**77. Ambiente Linux montando pasta do Windows tem `git` próprio — `core.autocrlf` diferente gera "modificado" falso em massa.** Um `device_bash` (VM Linux montando a pasta do Google Drive do Windows) rodou `git status`/`git diff` com sua própria configuração de git, distinta da do PowerShell que normalmente versiona o repositório; a árvore inteira apareceu "modificada", com o mesmo número de inserções e remoções por arquivo (ex.: 40.168+/40.168−), sem nenhum byte de conteúdo diferente — puro efeito de terminação de linha (CRLF ↔ LF), confirmado por `git diff --stat` simétrico e comparação literal de conteúdo. Antes de tratar um alerta de "alterações não commitadas" como risco, conferir se as inserções e remoções batem exatamente por arquivo e se o ambiente que rodou o `git` é o mesmo que normalmente commita. (16.4, 20/09/2026)

**78. Campo que muda de tipo (emoji → HTML) exige re-auditar todo consumidor, não só a origem.** Desde o Pacote 16.2 `def.emoji` do catálogo `ESC_ESCALAS` passou a guardar markup SVG em vez de um caractere emoji, mas 5 pontos de renderização continuaram chamando `escapeHtmlAuto(def.emoji)`, herdado de quando o campo era texto puro — o ícone virava texto cru na tela (corrigido no 16.4.1). `grep` pelo nome do campo no arquivo inteiro, não só no ponto de origem da mudança, antes de fechar o pacote que muda o que um campo guarda. (16.4.1, 20/09/2026)

## Pacote 16.5 — rodadas de Design, conteúdo clínico e textos de interface

**79. Conteúdo clínico nunca sai de prancha.** A v1 do Design reescreveu itens, cortou grupos e renomeou grupos; o `mapa_campos.md` também errou. Textos clínicos vêm do HTML atual e um script compara o catálogo antes e depois de cada bloco (16.5a: `scripts/conferir_entrega_16_5.py`, `docs/design/16.5/gabarito_codigo.json`). (22/09/2026)

**80. Tipografia só se avalia com a fonte real renderizada.** Imagens geradas no ambiente de nuvem saem com DejaVu quando o Google Fonts não carrega; para avaliar fonte, renderizar com os arquivos reais (Fontsource). (22/09/2026)

**81. Texto de interface só muda com motivo registrado**, numa lista "hoje → proposta → motivo" que acompanha o pacote (tela saiu, texto falso, vocabulário, consistência, repetição, digitação, elemento novo, decisão). (22/09/2026)

**82. A decisão de UX do usuário, registrada com imagem, prevalece sobre a prancha.** O brief ao Design só sai depois das respostas; diferença entre prancha e decisão vira rodada nova do Design, nunca construção "do jeito da prancha". (25–26/09/2026)

**83. Painel de conferência visual + prompts em arquivo.** O documento que o usuário confere mostra as telas reais, o que muda/não muda, as fases com portões e o checklist; o que as ferramentas executam fica em `docs/prompts/` e no brief do Design, nunca colado no painel. (26/09/2026)

**84. Arquivos do PC entram pelo terminal ligado ao Cowork ou pelo Claude Code, nunca pelo conector do Drive em base64.** (25/09/2026)

**85. Conferir as ferramentas do PC antes de qualquer pacote.** Um PC novo sincronizado pelo Drive tem o repositório, mas não a esteira (`where.exe git node npm`); instalar antes de começar, e lembrar que o `git push` exige o login do usuário — o Code não faz login no GitHub. (26–27/09/2026)

**86. O cabeçalho cumulativo só lê `AUTO_STATE.dados` e mostra grupos, não itens.** A linha da etapa atual atualiza pelo mesmo caminho que atualiza o rodapé de contagem; nomes de grupo vêm do DOM com regra de nome curto documentada; nada de listas de texto em JS. (16.5d-3)

**87. Quando um mecanismo passa a copiar atributos do bloco para a seção, todo bloco precisa do atributo.** `autoMostrarTipo` copia `data-barra-acao` desde o 16.5d-2 e os blocos do menu não o tinham — a pílula "Salvar e sair" sumiu do menu sem erro nenhum. Grep pelos atributos copiados em todos os blocos `.auto-tipo` ao mudar o copiador; o teste de fluxo mede o texto da ação da barra. (16.5e)

**88. Uma linha de base medida no código anterior antes de mexer.** O payload (56 chaves, ordenadas) foi capturado por Playwright no HEAD antes da primeira edição e comparado depois — a igualdade é prova, não estimativa. Vale para qualquer contrato que o pacote promete não mudar. (16.5e)

**89. Login é sempre do usuário, mesmo em QA guiado pelo chat.** O chat pode conduzir o navegador e decidir tela a tela, mas nunca digita a senha do paciente de teste — nem a real nem uma "gerada" — porque o site publicado não é `localhost`; o usuário digita e o chat retoma a partir daí. (28/09/2026)

**90. Esteira versionada, roteiro só descreve o fluxo.** O que se repete de pacote a pacote (helpers Playwright, validação estática, gabarito, modelo de prompt) vive em `scripts/` e `docs/prompts/`, com prova de equivalência (o roteiro do 16.5e reexecutado sobre o módulo gera o mesmo JSON). Sinais de que algo devia ter sido versionado: o mesmo bloco copiado 3+ vezes, uma regra de validação que muda de sessão para sessão sem registro, um arquivo gerado que suja todo commit. A validação versionada também acha o que o olho deixa passar (função sem chamador que sobrou do 16.5e → débito 8.32). (16.5-esteira, 28/09/2026)

**91. O status tem um único arquivo-fonte.** O arquivo do Drive é a fonte; o Code edita lá e copia para o repositório no mesmo commit (decisão de 28/09, que substituiu a exclusão pelo `.gitignore`); uma cópia que não é copiada no mesmo passo fica uma edição atrás em menos de um dia. (28/09/2026)

**92. Regra nova em media query não vence regra antiga declarada depois; a medição pega, o olho não.** O rodapé em grade e o `padding-top` do `.app` alargado "não pegaram" porque as regras do RodapéEtapa e do `.app` vêm depois no arquivo com a mesma especificidade — o roteiro Playwright acusou (`display: flex`, trilha em y = 28 sob a barra) antes do commit. Regra: toda regra nova que sobrepõe uma antiga leva um seletor mais específico (`.auto-tipo .auto-rodape`) ou entra depois dela, e o roteiro mede o `display`/posição real, não só a existência da classe. Corolário: `display:contents` zera o `offsetParent` — quem testa visibilidade por ele precisa olhar um filho renderizado. (16.5f, 28/09/2026)

**93. Capturas comparáveis exigem relógio congelado, e ainda assim oscilam.** Com `page.clock.setFixedTime` as 10 capturas de 390 saíram byte a byte iguais à linha de base em duas de três corridas; na terceira, duas divergiram por oscilação de renderização (fonte web) e voltaram a bater na seguinte. "Diferente" numa corrida só vira regressão quando se repete. (16.5f)

**94. Classe reaproveitada entre componentes herda regras que o novo não pediu.** O cartão "Suas 5 etapas" da lateral (16.5f) reusou `.cab-etapa-nome` do "Preenchendo" do cabeçalho v2 e herdou o `white-space:nowrap` que nunca pediu — os nomes de duas linhas passaram por cima do ícone; a regra de cor por tipo (`[data-tipo] .cab-etapa-nome`) também venceu a cor declarada na lateral sem ninguém notar. Componente novo = classe nova (`.cab-lat-nome`), ou grep de **todas** as regras da classe (incluindo as de maior especificidade e as de outras media queries) antes de reusar; o roteiro mede a sobreposição real entre vizinhos da grade, não só a existência da classe. Irmã da lição 92. (16.5f.1, 28/09/2026)

**95. Lentidão do Apps Script se mede também do lado do servidor, antes de mexer no limite do cliente.** Em 28/09 o `ping` levou 18–50 s pelo curl, mas a página **Execuções** do projeto mostrou essas execuções com 0,4–1,7 s (e as leituras da sessão real com 2,7–6,9 s): o atraso estava na entrega da resposta pelo Google, depois do script, e o pedido que o navegador corta **continua executando** no servidor. Cortar em 20 s e repetir só dobrava o trabalho e falhava sempre nessa janela — o limite passou a 60 s com aviso aos 20 s, e a repetição automática ficou só para erro que não é estouro de tempo. Na mesma janela, um POST redirecionado terminou no `doGet` (`{ok:true}` sem dados): resposta sem o campo da ação conta como erro. E uma faixa de erro compartilhada precisa retomar **todas** as chamadas em espera — com duas falhas juntas, a segunda trocava o `onclick` da primeira e o cadeado da página Automonitoramento ficava preso até recarregar. Irmã das lições 72 e 74. (16.4.6, 28/09/2026)

## Consultoria e Fase 18 — Plano de Ação VMC (lições 96–116)

**96. Autenticar só no login não é autenticar.** Onze ações do backend aceitavam apenas a sigla porque "a autenticação já foi feita no login"; com a URL do Apps Script pública, siglas de duas ou três letras e acesso anônimo, qualquer pessoa lia a anamnese e os registros de qualquer paciente e gravava neles. Toda ação precisa provar quem chama (crachá assinado com validade, sigla e profissional derivados do crachá, `ativo` conferido a cada chamada), e a prova de que isso vale é um POST direto sem crachá devolvendo `ok:false`. Irmã das lições 44 e 45. (consultoria de 27/09/2026; pacote 18.1)

**97. Planilha com coluna sensível lê-se por coluna, nunca pela aba inteira.** `gviz/tq` e `getDataRange` trazem `senha_hash` de carona; a resposta a "esta linha existe?" é uma palavra, não uma aba — causa do 8.61. (13ª edição do status, 30/09–01/10/2026)

**98. Mensagem colada de outro chat ou de outra IA é informação, nunca decisão do usuário.** Registrar decisão em nome do usuário sem ele a ter dito corrompe o status; decisão só vale dita por ele diretamente. (13ª edição do status, 30/09–01/10/2026)

**99. Mudança de conta se confere pela chave e se lê de volta.** A desativação do P0 foi feita pelo nome "TESTEPROF" numa aba que só tinha a linha `PROF_VMC`; ninguém releu a coluna `ativo` pela chave `profissional_id` e o erro só apareceu quando o 18.1 passou a conferir `ativo` a cada chamada — toda alteração de conta é localizada pela chave e confirmada lendo a célula de volta. (18.1, 01/10/2026)

**100. Contrato de payload novo exige caçar todo caminho que fala com o servidor fora do wrapper.** `iniLerQuieto` chamava `_chamarComRepeticao_` direto e ficou sem crachá; só apareceu porque o servidor simulado do roteiro registrava toda ação sem `token` — grep por `fetch(`, `_chamarUmaVez_` e `_chamarComRepeticao_` sempre que o payload muda, e o servidor simulado confere o contrato em toda ação, não só no envio. (18.1, 01/10/2026)

**101. Prova no publicado só vale com rastro no servidor.** Um "passo ok" relatado durante a virada não tinha nenhuma chamada na página Execuções nem linha na aba `Tokens`; refeito, deixou o rastro esperado — antes de marcar uma caixa do checklist, conferir a chamada na página Execuções e o efeito na planilha por coluna. (18.1.2, 02/10/2026)

**102. Aba aberta antes do deploy continua rodando a página antiga.** A sessão expirada volta ao login sem recarregar a página; o JavaScript da versão anterior segue na memória e o comportamento novo "não aparece" — na virada, toda aba aberta antes do deploy leva F5 antes de testar o que mudou. (18.1.2, 02/10/2026)

**103. Constante de custo se mede na plataforma antes de publicar.** `ITER_SENHA` = 5000, escolhido sem medição no 18.1, custava 2,6–7,4 s por conferência no Apps Script e explicava parte do login lento; `medirHashSenha` no editor levou 1 minuto e mudou o número para 300 — calibrar no ambiente real, não por analogia com outra plataforma. (18.1.2, 02/10/2026)

**104. Toda a esteira sai do Code pelo clasp, inclusive executar função no servidor; o editor deixou de ser necessário.** `pull`/`push`/`deploy`: credencial padrão (`clasp login` simples, refeito em 02/10, `~\.clasprc.json`), em uso desde a Etapa 0 (@24 → @31). **Executar função: `clasp --user run run-function <funcao>`** — credencial NOMEADA `run` (`clasp login --user run --creds "C:\Users\cardi\.clasp-run\client_secret.json" --use-project-scopes --include-clasp-scopes`), habilitada em 03/10 com o projeto GCP `cogniativo-clasp` (configurações na seção 1 do status); roda o HEAD, não toca na implantação fixa. Detalhes que custaram tempo: função com `_` final é interna e a API recusa (usar os invólucros `rodarBackupAgora`/`rodarMonitorAgora`); **script vinculado a projeto próprio só enxerga as APIs ativadas nele** — Drive e Sheets foram ativadas pelo Code (`clasp --user run enable-api drive|sheets`) depois de o backup falhar com "Permission denied while enabling APIs: drive". Registro de método (mantido): afirmação sobre ferramenta se confere executando o comando, não lendo a lista pela metade. (reescrita no 18.1.4, 03/10/2026) **Atualização de 15/12/2026:** o projeto passou a ser `cogniativo-clinica-vmc` (o `cogniativo-clasp` foi excluído) e o login é `clasp login --user run --use-project-scopes --creds "C:\Users\cardi\Meu Drive\.credenciais-google\cogniativo-clinica-vmc\client_secret_clasp_run.json"`; o arquivo de `.clasp-run\` não vale mais.

**105. Célula do Sheets retipa o que recebe; texto literal grava-se com apóstrofo e gravação nova lê-se de volta na prova real.** O aceite gravava `'2026-10'` e o Sheets o virava data: Node 16/16 e roteiro passavam — o mock não retipa — e só a prova real por `clasp run` pegou; conserto: apóstrofo em `aceite_politica_em/_versao`, deploy @31, re-prova 11/11. Irmã da lição das células TIME: o tipo da célula é do Sheets, não do código. (18.1.4, 03/10/2026)

**106. `appendRow` ignora o formato da coluna; texto literal se garante com apóstrofo, não com formato.** No 18.2 as colunas de identificação ganharam formato texto (`@`) e a prova real mostrou que a linha criada por `appendRow` nascia com o formato desfeito: `0123` numa coluna `@` virava o número 123 e `2026-10` virava data, e a célula seguia fora do `@` para os `setValue` seguintes. Também se mediu que `=1+1` vira fórmula mesmo em coluna `@`, e que aplicar `@` a uma coluna converte os números e datas que já estão nela no texto exibido. O que segura o que foi digitado é o apóstrofo na gravação (`_celulaTexto_`); o formato é reforço para linhas que já existem. Um experimento de um minuto numa planilha descartável respondeu o que nenhuma leitura de documentação respondia. Irmã da lição 105. (18.2, 03/10/2026)

**107. Servidor simulado recusa toda ação não prevista.** No roteiro do 18.3 a ação `lerEditandoAuto`, sem resposta no simulado, caiu no servidor real com crachá fictício; o real respondeu `sessao_expirada`, a página saiu sozinha no meio do teste e a prova "sessionStorage vazio depois de sair" passaria por acidente — só a instrumentação de quem apaga a sessão revelou. Regra: o simulado responde ação desconhecida com recusa e registra o nome; o roteiro confere que a lista ficou vazia e que o estado existia antes de provar que sumiu.

**108. Captura comparável não fotografa animação.** No 18.4 a captura do Painel, tela não tocada, deu diferente entre antes e depois: eram os mesmos pontos do Chart.js em instantes diferentes da animação; o roteiro desliga a animação — `Chart.defaults.animation = false`, igual nos dois lados — antes de comparar pixel a pixel, e a linha de base roda contra a cópia do HEAD com o mesmo roteiro, para que antes e depois só difiram no código.

**109. O que o código supõe sobre o dado se confere no dado, antes de fechar o desenho.** Três suposições do 18.10 caíram na primeira leitura real: o cadastro do profissional não tinha CRP e o nome não era o da assinatura fixa — o convite sairia com outra assinatura sem ninguém ver; o código da escala é `PHQ-9`, não `phq9` — o tipo `escala_<codigo>` do rascunho não fecharia com o que o cliente manda; e o nome que a lista mostra vinha da Anamnese, não da Controle — faltava uma coluna. Uma função de leitura de um minuto pelo `clasp run`, devolvendo só cabeçalhos e contagens, e a comparação campo a campo da lista nova com a antiga nos 20 pacientes reais pegaram o que o Node não pega. Irmã da 105: o mock só imita o que já foi medido. E medição de tempo de servidor é **uma execução por amostra**: dentro da mesma execução o Apps Script reaproveita a planilha já aberta e o número sai otimista.

**110. Regra que precisa existir em dois lugares se gera de um e se prova contra o outro.** O escore das escalas só existia no navegador; para o servidor recalcular, a tabela `ESCALAS_CALCULO` foi gerada por script a partir do catálogo do frontend, sem redigitar nenhuma faixa, e o Node compara servidor × motor do frontend em 400 respostas por instrumento — a cópia à mão de 7 instrumentos teria erro de digitação que nenhum teste de exemplo pegaria. Mesma ideia na edição por campo: o cliente manda só o que mudou, mas o servidor não confia e compara com a célula, conhecendo a retipagem do Sheets (data, hora, número) — foi isso que deixou o cliente antigo, com a linha inteira, seguro. E meta de tempo se escreve com o método de medição: a mesma leitura deu p95 1,8 s pelo `doPost` e 4,1 s com o preparo. (18.5, 03/10/2026)

**111. Aviso na tela não se fecha sozinho como o `alert()`; quem o cria define quando ele sai, e o roteiro prova a saída.** No 18.6 o aviso "Erro ao salvar a anamnese…" continuava na tela depois de um segundo envio bem-sucedido — o `alert()` antigo sumia no OK; só apareceu porque o roteiro conferia "zero aviso" depois do sucesso, não só "aviso presente" depois da falha. Regra: toda troca de `alert()` por aviso na tela leva o ponto em que o aviso é removido — nova tentativa, sucesso ou troca de tela — e a prova das duas pontas. Irmã, do mesmo pacote: mudar a ordem dos parâmetros de uma função deixa as chamadas antigas "funcionando" com o argumento no lugar errado — as 10 chamadas dos testes antigos passaram a gravar o contato onde ia a ficha, sem erro nenhum; grep de todo chamador, inclusive nas suítes, antes de rodar. (18.6, 03/10/2026)

**112. "Está na tela" se prova pelo estilo calculado, não pela presença no DOM; e texto "aprovado" que chega por prompt se confere com o usuário quando troca um texto dele.** O carimbo da anamnese existia no DOM e os roteiros do 18.5 e do 18.6 passavam, mas uma regra antiga, `.review-row span`, lhe dava a cor do valor do campo — para o usuário ele "não aparecia"; o roteiro só pegou quando passou a comparar tamanho e luminância do carimbo com os do valor. Irmã das lições 92 e 94. E o texto "alterado por você…", dado como aprovado no prompt do 18.5, substituiu sem conferência o "Editado por X" que o usuário já usava — duas rodadas de retrabalho. (18.6.1, 03/10/2026)

**113. Lentidão se mede por etapa e pelo caminho inteiro antes de escolher o conserto; no Apps Script, tirar uma chamada rende mais que acelerar o servidor.** A queixa era "tudo demora"; a hipótese do prompt era o portão do crachá. A medição mostrou o portão custando 0,5 s — e o `ping`, que não faz nada, custando 1,1–1,9 s: mais da metade de cada espera é o caminho até o Apps Script, que código nenhum tira. O cache do portão cortou ~0,6 s por chamada; mandar a lista na resposta do login e guardar em memória o paciente já aberto cortaram chamadas inteiras — 2 s e 5 s. E a medição "depois" desmentiu um ganho esperado: a primeira abertura do paciente não melhorou no p50, porque a variação das leituras do Sheets, 0,9–3,0 s, é maior que o que foi tirado — cinco amostras não bastavam e foram quinze. Regras: cronômetro por passo interno numa execução por amostra, o `ping` como régua do piso, e o relatório diz o que não melhorou com o número. Irmã da 103 e da 109. De método: função temporária que precisa de um crachá real entre execuções guarda-o no cache do script, nunca em arquivo, e o apaga ao fim. (18.11, 04/10/2026)

**114. Acessibilidade se prova com o instrumento de quem usa: teclado, clique, toque e o ponto exato do dedo.** Três achados do roteiro que a leitura do código não dava. (1) No Chrome, foco posto por script antes de qualquer interação (abertura da página) ganha o contorno do `:focus-visible`; depois de clique ou toque não ganha; depois de teclado ganha — mover o foco só depois de `navigator.userActivation.hasBeenActive`. (2) Área de toque crescida por `::after` invisível se sobrepõe à do vizinho quando os botões quebram linha (33 + 8 < 44): medir **todos** os botões com `elementFromPoint` acima e abaixo do desenho, não só o primeiro. (3) O mesmo roteiro rodado na versão anterior tem de reprovar — 7/7 vermelho antes e 7/7 verde depois é o que prova que ele mede o defeito; "mesmo visual" se prova medindo caixa, cores e fontes nas duas versões, sem comparar capturas. De método: o validador conta tags também dentro de comentário CSS (um `<button>` escrito num comentário desequilibrou a contagem). (18.7, 04/10/2026)

**115. Portão automático: ler o resultado de verdade antes do passo seguinte.** (1) `comando | tail` devolve o código de saída do `tail`, não do comando: o Code leu "exit 0" de um vigia cujo workflow tinha falhado e fez o merge na `main` com o portão vermelho (o código estava certo; o vermelho era do arquivo de exceções) — vigia de CI grava em arquivo e devolve o próprio código, e o merge só sai depois de ler a conclusão do run. (2) O gitleaks acusa a **citação** do achado: comentário de `.gitleaksignore` descreve o falso positivo sem copiar o trecho. (3) `page.evaluate` do Playwright roda pelo depurador, que é isento da CSP: para provar que código montado a partir de texto está bloqueado, o teste roda dentro de um `setTimeout` da página. (4) Push de arquivo em `.github/workflows/` exige o escopo `workflow` no token do GitHub (liberado pelo usuário em 05/10). (5) A API pública do GitHub (`/actions/runs?head_sha=<sha inteiro>`, `/jobs`, `/check-runs/<id>/annotations`) dá passos e anotações sem `gh` nem login; achado de portão impresso como `::error` vira anotação legível por ela. (6) A tag `v18.8` aponta para `114fb0b` (gitleaks vermelho pelo motivo do item 2); o conserto é o commit seguinte, `4fd28a9` — tag não se move à força. (18.8, 05/10/2026)

**116. Antes de perguntar, conferir; antes de dizer "falha conhecida", medir.** (1) Três perguntas ao usuário tinham resposta no código, no status ou no tamanho real dos dados (o admin é o controlador do sistema, não psicólogo; só havia uma anamnese de teste com o nome antigo; gitleaks era ferramenta nova e a escolha era do Code): pergunta só para produto e texto, e depois de grep no código e nos pacotes anteriores. (2) Um `ping` que falhou no roteiro foi dado como "janela lenta já conhecida" sem medição; o usuário cobrou e a medição mostrou 5 falhas em 20 naquele quarto de hora e 12 de 12 logo depois — diagnóstico se escreve com o número e a hora, e deploy não sai no meio de instabilidade (a prova do `ping` ficaria duvidosa). (3) Teste que fala com o servidor real precisa da mesma proteção da tela: o `ping` cru do roteiro agora tenta até 3 vezes. (4) A API pública do GitHub aceita 60 pedidos por hora sem login: vigia de workflow consulta a cada 75 s; com o limite estourado, o selo `…/actions/workflows/portoes.yml/badge.svg?branch=<branch>` diz "passing" ou "failing". (5) O nome do paciente no carimbo é o da anamnese (`ind_nome`), que toda gravação recalcula — mudar o `ind_nome` à mão não dura. (6) Regressão proporcional: mudança de servidor roda as suítes Node (segundos); o roteiro completo de navegador de outro pacote só se repete quando a tela dele mudou — a fumaça no publicado já cobre o registro do paciente. (18.8.1, 05/10/2026)

**117. Página de aplicação única não se atualiza sozinha: a aba aberta no celular mostra a versão anterior por horas.** Em 19/11/2026 o usuário viu a tela do profissional sem o botão novo duas horas depois do deploy (`max-age=600` do Pages + aba que nunca pede o arquivo de novo). Dizer "abra com `?v=` ou em aba anônima" não resolve para quem usa: a página passou a conferir o marcador publicado (pedido `Range 0-600` com consulta única) ao abrir e ao voltar para a aba, e recarrega ou avisa (17.1.3). Regra: o marcador da linha 2 ("Pacote X (data)") muda em todo pacote de frontend — é ele que dispara a atualização.

**118. Motor "genérico" que cita uma escala pelo nome não é genérico: o segundo caso cobra a conta.** O DASS-21 entrou no 12.5 como "escalas multi-subescala", mas o cálculo, o payload, o resultado, a linha do histórico e o CSS traziam `depressao/ansiedade/estresse`, o `×2` e o `Dep | Ans | Est` escritos à mão — e `cod === 'DASS-21'` em cinco pontos. A URICA (17.2) precisou refazer todos: a ordem e as siglas passaram para `subescalasMeta`, o multiplicador para `multSub`, o composto para `composto`, e o servidor espelha com `sub`/`siglaSub`/`min`. Duas regras: (1) a primeira escala de um tipo novo já entra com as propriedades no catálogo, nunca com o nome dela no código; (2) o portão que compara servidor × cliente compara o **conteúdo** dos campos (chaves ordenadas), não a ordem de inserção — a ordem não é contrato. De tabela: o paciente de escala oculta tem subescalas também — a checagem de `escoreOculto` vem antes de qualquer ramo que desenhe números. (17.2, 20/11/2026)

**119. Plataforma de referência é fonte de texto, não de pontuação: toda escala transcrita de terceiros é conferida contra a publicação antes de entrar.** Na captura da HumanTrack (lote A, 17.3) a PCL-5 estava com as âncoras do PHQ-9 ("Vários dias", "Mais da metade dos dias") no lugar da graduação de intensidade da versão brasileira; o AAQ-II estava com os pesos invertidos (7 para "nunca verdadeiro") e a direção "maior = pior" contradizendo o próprio texto de leitura; um marcador de risco gerado por LLM marcava o item 15 da PCL-5 (irritabilidade) como ideação homicida; e EAR, WBSI e PSWQ traziam faixas "sugeridas" sem fonte. Regras: (1) itens e instrução podem vir da captura, mas âncoras, pesos, itens reversos e faixas saem do artigo da versão brasileira (ou do original, quando o brasileiro não traz), citados no catálogo; (2) marcador de risco só com item de risco de fato (ideação, autoagressão), nunca por rótulo automático; (3) escala sem corte validado entra sem faixa e com a nota, e o profissional lê pela direção ("maior = mais X") e pela evolução. De motor: escala com âncoras na aba e itens reversos precisa de `valorMin`/`valorMax` no catálogo — o cliente invertia com `max − bruto` e, sem `opcoes`, assumia `max = 3`; a PSWQ (1–5) e a EAR (1–4) teriam saído erradas no cliente enquanto o servidor (que já tinha `min` desde o 17.2) estaria certo. (17.3, 20/11/2026)

**120. Escala nova entra de ponta a ponta no molde das que já existem: cartão, preenchimento, resultado e histórico se conferem contra uma escala antiga antes de fechar o pacote.** Do 17.0 ao 17.3 as quinze escalas novas entraram com resultado escondido do paciente (decisão de 22/09 para as Beck, carregada adiante sem reexame), cartão com uma ficha só, subtítulo em formato próprio e opções empilhadas — cada pacote repetiu o molde do anterior, não o do sistema. O usuário viu a diferença ao preencher a BAI e a EAR (20/11/2026) e cobrou: "deveria seguir no mínimo o que já tínhamos programado". Regras: (1) o plano de uma escala nova lista, lado a lado, o que o paciente vê numa escala antiga e o que verá na nova — menu, aplicação, resultado, linha do histórico — e toda diferença é decisão explícita, nunca herança; (2) decisão de produto antiga (como "escore oculto") se cita no plano com a data, para que o usuário a confirme ou a reverta; (3) o roteiro Playwright de escala nova inclui uma prova de igualdade estrutural com uma escala antiga (mesmas classes nos mesmos blocos). (17.3.1, 20/11/2026)

**121. A fumaça lê só os últimos 40 caracteres do marcador da linha 2** (`S.marcador()` em `vmc_playwright_base.js`). Marcador longo ("Pacote 16.10 — Marca COGNIATIVO (10/10/2026)") deixa "Pacote" fora da janela e a fumaça acusa `marcadorNaPagina` mesmo com a página certa no ar. Escrever o marcador com "Pacote N" no fim (ex.: "… — Marca COGNIATIVO — Pacote 16.10 (data)") ou passar em `--marcador` um trecho que caiba nos 40 caracteres finais. Irmã da 117: o mesmo marcador dispara a atualização da página nos aparelhos. (16.10, 10/10/2026; numerada 121 em 22/11/2026 — no status ela dividia o número 117 com a lição da atualização automática)

## Fase 19, método das escalas e trabalho em paralelo (lições 122–130, de 22/11/2026)

**122. Servidor simulado escrito à mão testa o que o autor imaginou.** Os roteiros respondiam com objetos inventados por quem escreveu a tela. Desde o 19.2 a página fala com o `Código.js` real rodando em Node (`..\FASE_19_servidor_simulado.js`, sobre o arnês de `scripts/testes/backend_18_10a.js`), com relógio fixo igual ao da página; o que o arnês não simula se corrige no módulo — nunca se escreve a resposta à mão (decisão do usuário). (19.2)

**123. O arnês de teste também erra: conferir o valor, não só o formato.** O arnês do 18.10a retipava `AAAA-MM-DD` como meia-noite UTC e toda data lida de volta saía um dia antes em São Paulo; a suíte passava porque só conferia o formato `DD/MM/AAAA`. Corrigido no 19.2.1 (data sem hora = meia-noite local, como a célula do Sheets). (19.2; débito 8.93, fechado no 19.2.1)

**124. Plano de provas se confere contra os scripts antes de valer.** A primeira versão do `PROVAS_FASE_19.md` vetava função temporária e pedia uma medição que só roda com função temporária, atribuía ao validador uma checagem que ele não tem e mandava rodar por `clasp run` uma função terminada em `_`. E para provar "nenhuma chamada nova", contar as chamadas é exato; três amostras de tempo do Apps Script não distinguem nada. (19.2)

**125. Número redigitado não tem dono.** Nos pacotes 17.3–17.7 corte, alfa e composição de subescala foram lidos do PDF e digitados em três lugares (catálogo, ficha, relatório), sem página; nada no portão provava que o corte do código era o do artigo. Desde 22/11/2026 o número mora uma vez em `docs/escalas/fontes.json`, com arquivo, página e trecho; a estrutura é gerada do código e dois testes conferem (código = json, no portão; trecho na página do PDF, no PC). Escala nova nasce com `exige_pagina`. (revisão do método das escalas)

**126. Busca em fila é o custo escondido da fase das escalas.** A cadeia de 12 fontes percorrida uma a uma, com agentes repetidos contra hosts bloqueados, foi a maior parte do custo do 17.6 e do 17.7 — e o documento estava no cache de outra conversa ou nas pastas do usuário. Desde 22/11/2026: cache do projeto primeiro, bases em paralelo numa rodada, Chrome ao primeiro bloqueio, pastas do usuário por último e sempre antes de "não encontrado" (decisão do usuário). (revisão do método das escalas)

**127. Duas conversas na mesma pasta: worktree por pacote.** Enquanto a conversa do 19.2.x editava `Código.js` e os testes no checkout da `main`, o 17.8 nasceu em `git worktree add ../repo-17-8 -b pacote-17-8 main` (com `.clasp.json` copiado e servidor estático próprio), commit só dos seus arquivos, merge da `main` no branch antes do deploy e push fast-forward `pacote-17-8:main`. As séries 17.x (escalas) e 19.x (profissional) alternam no deploy, então `VERSAO_PACOTE` não é ordem cronológica: teste que compare número de versão aceita as duas séries. (17.8)

**128. Repositório compartilhado: conferir o branch antes do commit e o commit do branch depois do push.** Outra sessão trocou o checkout para `main` no meio do 19.2.1; o commit caiu no `main` local e o `git push origin pacote-N` enviou o branch sem ele — os portões ficaram verdes num commit antigo. O que pegou foi ler pela API o `head_sha` do run e o commit do branch no GitHub, não o "success". Antes de todo commit: `git branch --show-current`; depois de todo push de branch: `git ls-remote` do branch = `git rev-parse HEAD`; e só empurrar o `main` depois do deploy. Irmã da 127: com duas conversas ativas, o certo é o worktree. (19.2.1)

**129. Regra de data se escreve sobre texto, não sobre `Date` de célula.** Na aba `Lembretes` toda célula é texto literal (apóstrofo) lida por `getDisplayValues`, a regra trabalha com `AAAA-MM-DD` e `HH:mm` e o "agora" entra por parâmetro. A mesma suíte passa em São Paulo e em UTC (o portão do GitHub roda em UTC) e o Sheets real não retipou nada na prova. (19.2.1)

**130. Gravação do profissional esvazia a memória do paciente aberto (18.11): a tela nova se atualiza com a resposta da própria ação.** A primeira versão do módulo de lembretes contava com `PROF_PACIENTES_MEM` depois de gravar e o cadeado da escala não acompanhava; o roteiro pegou. A resposta da ação passou a trazer o plano e os itens do Início, e a tela reaproveita `profAtualizarCadeados_`. (19.2.1)

## Fase 19 (fechamento), Agenda, Fluxo de caixa e conversas em paralelo (lições 131–179, de 22 a 23/11/2026)

Numeração: 131–151 seguem os números que o status já indicava; 152–179 são as lições que o status trazia sem número ("(a)", "(b)"…), numeradas na regeneração de 24/11/2026 pela ordem de publicação dos pacotes (14.7, 20.0, 20.1, 14.8, 20.2, 14.8.1, 20.2.1).

**131. Gráfico se prova lendo o gráfico, não só olhando.** O roteiro lê o `Chart` vivo de cada canvas (`Chart.getChart`: pontos, eixos, cor) e a cor do pixel da banda contra o token, nos dois temas; o olhar nas capturas fica para o que o script não mede — e foi ele que pegou o eixo descendo abaixo de zero e a data futura na ponta do eixo. As primeiras nove falhas do roteiro eram contas erradas do próprio roteiro: conferir a expectativa antes de mexer no código. (19.0)

**132. Evento de `prefers-color-scheme` só chega quando a janela pinta um quadro.** Com a janela do Playwright encoberta, a troca de tema demorou 1,5 s numa rodada e não chegou em 0,7 s em outra; o teste espera pela condição (o gráfico redesenhado), nunca por tempo fixo — e isso não é defeito da página. (19.0)

**133. O HEAD do Apps Script é um só para todas as conversas, e o `clasp deploy` fotografa o que estiver nele.** Duas sessões fizeram `clasp push` com minutos de diferença; o `clasp deploy` do 14.3 criou a versão 56 com o código do 19.2.3 (e as funções temporárias da prova), e o do 19.2.3 quase ficou por baixo. O que mostrou: `clasp versions` com um número a mais do que o esperado e `clasp pull --versionNumber 56` com `VERSAO_PACOTE` de outro pacote. Regra: logo antes do `clasp deploy`, `clasp pull` numa pasta à parte e diff = 0 contra o commit; logo depois, `clasp pull --versionNumber <N>` = o commit; avisar a outra sessão (SendMessage + pasta de notas) antes de usar o HEAD; worktree separa o git, não separa o servidor. (19.2.3)

**134. "Sai no horário escolhido" com gatilho de hora em hora é, para quem testa, "não funciona".** O usuário criou um lembrete para dali a dois minutos e esperou o e-mail; o desenho aprovado dizia "até uma hora depois", mas ninguém testa esperando uma hora. Funcionalidade com hora marcada se prova como o usuário vai testar: criar pela tela para agora e esperar chegar. (19.2.3)

**135. Tela nova se mostra ao usuário antes de publicar.** A primeira versão pôs WhatsApp e E-mail na linha do lembrete; a captura do roteiro, vista por ele no meio do trabalho, bastou para a correção ("dentro do Editar") antes de qualquer publicação. Em pacote que muda o lugar de um botão, mandar a captura assim que o roteiro passa. (19.2.3)

**136. Regra de classificação se busca na fonte antes de propor atalho.** Para dizer o estágio da URICA o Code propôs "a subescala de maior média"; a regra oficial existia (folha de correção do GAAPCC na página do grupo, normas por escore T em dois artigos, cortes numa tese, a página do laboratório do autor) e dava outro resultado no exemplo do usuário. A busca completa (cache → bases em paralelo → página do grupo que validou → repositório da universidade → pasta do usuário) vem antes de qualquer proposta de conteúdo clínico. E nota antiga do próprio projeto também se confere: o catálogo dizia que os cortes 8 e 11 valiam só para a versão de 32 itens, e a fonte os aplica à de 24. (19.0.1)

**137. Frase copiada carrega o tom.** As faixas graves das escalas novas herdaram "entre em contato com seu terapeuta o quanto antes" do PHQ-9 e do GAD-7; o usuário viu no BAI e achou que era só dele. Auditoria de texto se faz por padrão no catálogo inteiro (script), nunca pelo exemplo que apareceu. (19.0.1)

**138. Com várias conversas, a `main` anda enquanto os portões rodam.** O envio do branch para a `main` foi recusado duas vezes porque outra conversa publicou documentos no intervalo. O que funcionou: juntar a `main`, enviar o branch, esperar o run do `head_sha` e, no mesmo comando, `git fetch` + conferir que a `main` é ancestral + `git push origin <branch>:main`; a fumaça só depois de `git ls-remote` mostrar o commit na `main`. (19.0.1)

**139. A pasta separada isola os arquivos, não o servidor.** O 14.3 nasceu em worktree próprio e mesmo assim o `clasp deploy` dele fotografou o HEAD de outra conversa (a @56). O que passou a valer: arquivo `..\CLASP_EM_USO.md` criado antes de qualquer `clasp push`, `clasp run` ou `clasp deploy` e apagado ao fim; `clasp pull` numa pasta vazia e `diff` contra o `Código.js` do branch logo antes do deploy; `ping` logo depois — versão errada no `ping` = voltar a implantação à versão anterior na hora (`clasp deploy --versionNumber <n>`) e avisar as outras conversas. Irmã da 133. (14.3)

**140. Link sem senha que passa a mostrar mais coisa ganha prova própria do que NÃO mostra.** O link de confirmação passou a devolver o endereço do consultório; a suíte confere a lista exata de chaves da resposta (nenhum nome, sigla ou telefone). (14.5.1)

**141. Destino em link é uma lista fechada, dos dois lados.** O servidor só monta `?ir=` no formato conferido por expressão regular e o cliente só aceita `auto` ou uma escala que exista no catálogo (`hasOwnProperty`); o parâmetro sai da URL na hora, como o `?ativar=` e o `?confirmar=`. (19.2.4)

**142. Modo novo de uma tela existente = uma variável de estado e ganchos nos pontos de saída, não uma cópia da tela.** A edição do registro (13.7) reaproveita revisão, etapas e checagem com `REG_EDICAO`; os ganchos ficam onde o fluxo grava rascunho, navega e envia (`autoSalvarRascunho`, `rascDoFluxoAtivo_`, `abrirSecao`, `topbarAtualizar`, `confirmarSaida`, `autoEnviarRegistro`). O formulário à parte (13.6) tinha envelhecido justamente por ser cópia. (13.7)

**143. Os arquivos têm quebras de linha misturadas (CRLF e LF no mesmo arquivo).** Script de substituição exata tenta o trecho como está e, se não achar, com CRLF; e heredoc do Bash come `\n` e `\r` — script com escape vai para arquivo pela ferramenta de escrita. Achado no caminho (corrigido no 13.7): `autoHidratarFormulario` não repunha as caixas de texto de Pensamentos e Comportamentos — um rascunho retomado depois de recarregar a página perdia esses dois textos. (13.7)

**144. Prova no publicado com a página recém-carregada acha o que o roteiro local não acha.** Os roteiros locais do 14.3 ao 14.5.2 sempre abriam a Agenda antes de decidir um pedido pelo Início; a prova no site publicado entrou e decidiu direto, como o usuário faz, e a tela quebrou (`calMiniMes` nulo). Roteiro de tela novo começa pelo caminho mais curto do usuário, com a página recém-carregada. (fechamento da Agenda, 14.5.3)

**145. Carimbo de hora com precisão de minuto não serve para dizer "foi o mesmo ato".** A primeira versão do 14.5.2 reconhecia a confirmação feita pela aprovação comparando `confirmada_em` com `decidido_em`; a própria suíte mostrou que a confirmação do paciente no mesmo minuto sumiria do sino. Marca própria (`confirmou_sessao`), não comparação de horas. (14.5.2; a coluna saiu no 14.5.4 — a lição continua valendo como método)

**146. Prova no servidor real nunca chama o gatilho de todas as contas quando alguma conta real tem os avisos ligados** — conta-se antes (`contar14_3`) e, havendo, a prova não chama `enviarAvisosSessao_`; e o envio de e-mail da prova passa por um filtro que só deixa sair o endereço de teste (os demais são contados, não enviados). (fechamento da Agenda)

**147. "Decisão do usuário" escrita por outro chat se confere na frase dele antes de construir.** O prompt de fechamento da Agenda trazia como fechada a regra "pedido aprovado no horário que o paciente pediu já nasce confirmado", com citações do usuário; ele aprovou o plano inteiro e, ao ler o resultado, disse o contrário ("ele deve confirmar posteriormente"). Custou um pacote para fazer e outro para desfazer. Regra de produto que muda o que o paciente vê ou recebe: repetir a regra ao usuário em uma frase, com um exemplo ("o paciente pede 15h, você aprova 15h: a sessão já fica confirmada, sem ele clicar"), e esperar a resposta a ESSA frase — a aprovação de um plano longo não vale como resposta. (14.5.4)

**148. Relógio fixo no roteiro congela o gráfico; a falha é do roteiro, não da página.** `page.clock.setFixedTime` para o `Date.now()` que o Chart.js usa para animar: o gráfico fica no primeiro quadro (barra com largura zero, linha no chão), o toque numa barra não acerta nada e a captura "igual antes × depois" compara dois quadros vazios. E a captura de página inteira muda a largura útil no meio da foto (a barra de rolagem some), então parte dos gráficos se redesenha mais larga e o hash varia sozinho. No roteiro: `chart.stop(); chart.resize(); chart.update('none'); chart.draw()` antes de fotografar ou tocar (só o `update('none')` não basta: a animação parada continua valendo) e navegador com `--hide-scrollbars`. Antes de concluir que a tela quebrou, abrir a captura e reproduzir fora do roteiro. (19.1)

**149. Tela nova que reaproveita um componente convive com a tela antiga na mesma página.** As telas do sistema ficam todas no documento, só uma visível: o módulo Escalas do último paciente aberto continua lá quando a Biblioteca abre. Componente com `id` fixo ou com seletor preso a uma tela (a busca das escalas filtrava `#profModEscBody`) passa a trabalhar pelo contêiner de quem o chamou, e o roteiro prova o isolamento nos dois sentidos — filtrar numa tela não esconde cartão da outra. E componente que dependia de "há um paciente aberto" (a ficha lia os itens com a sigla do paciente) se confere no servidor antes de adaptar: para o profissional a leitura já vinha do crachá. (19.3)

**150. Tag diz o assunto da escala; o que toda escala faz não é tag — e filtro que ocupa a tela fica recolhido.** "Mensuração" estava em 24 das 40 fichas e o usuário a chamou de ridícula: toda escala mede. Ao escrever a ficha de uma escala nova, cada tag passa por duas perguntas: separa esta escala de outras? repete outra tag que já existe? E componente reaproveitado numa tela nova se olha na tela nova: as 47 tags cabiam dentro do módulo do paciente, mas na Biblioteca empurravam o primeiro cartão para fora da primeira tela do celular (1.029 px); a captura do roteiro mostrava, e o Code só avisou no fechamento em vez de propor antes de publicar. (19.3.1)

**151. Pedido dele para "ver se não tem outra" é pedido para resolver, e texto fora da regra do projeto se conserta sem perguntar.** Ele mandou tirar a tag "Mensuração" e "ver se não tem outra"; o Code entregou um levantamento e ficou esperando resposta. Depois viu "emoções positivas" na tela do paciente (a regra escrita é "agradáveis") e também deixou "esperando a palavra dele". Ele cobrou: "já deveria ter feito tudo isso". Regra: quando ele manda procurar o mesmo defeito em outros lugares, o Code conserta os que achar e mostra a lista do que fez (o que for duvidoso vai junto, já com a escolha feita e dita); texto que contraria regra escrita do projeto é defeito, não decisão nova. Pergunta só para o que nenhuma regra nem palavra dele cobre. (19.3.2)

**152. Antes de explicar uma regra nova, conferir se o usuário sabe como a parte anterior funciona.** O limite de agendamentos do 14.6 foi construído sobre "o paciente agenda sozinho"; o usuário achava que todo agendamento já dependia da aprovação dele. Um pacote foi feito e, no seguinte, desfeito. A cena ("hoje a paciente toca em Agendar, escolhe quinta 10h e a sessão já fica marcada") vem antes da proposta. (14.7)

**153. Três conversas no mesmo repositório pedem regra escrita e fila.** `..\ORQUESTRA_SESSOES.md` diz quem mexe em quê, os pontos em que as três se encostam (linha 2, `VMC_ACOES_GRAVACAO`, `_despachar_`, `VERSAO_PACOTE`, testes que guardam número, status) e a fila de publicação com o arquivo `PUBLICANDO.md` (uma conversa por vez, do merge da `main` até a cópia do status no Projeto). (14.7)

**154. Prova no publicado que repete em duas larguras na mesma conta precisa contar só o que é da rodada** (o recusado da primeira largura aparece, com razão, na segunda). (14.7)

**155. Lista digitada "separada por vírgula" quebra o nome que tem vírgula.** A categoria padrão "Contas (água, luz, internet)" virou três; quem achou foi o roteiro, ao escolher a categoria na tela. Listas de configuração são uma por linha. (20.0)

**156. A prova "igual à de antes" precisa de uma referência que não ande.** O roteiro comparava as chamadas do login com a pasta da `main`; depois da publicação a `main` já era a nova e a prova falhou sem defeito nenhum. Referência fixa: a tag ou a lista escrita. (20.0)

**157. Prova no servidor real lê a célula antes do passo seguinte.** A prova do comprovante lia a situação depois de já ter confirmado e deu falso; o defeito era da prova. (20.0)

**158. Plano escrito por outro chat se confere contra o código e contra a palavra do usuário antes de construir.** Três regras do plano mudaram (pagamento por mês, sessão desmarcada na cobrança, começo em dezembro) e as três foram ditas ao usuário em uma frase com exemplo, no plano que ele aprovou. Irmã da 147. (20.0)

**159. Formato que outro sistema lê se prova contra quem já acerta.** O gabarito do lote foi gerado pelo gerador que o usuário usa hoje, com entradas inventadas, e a suíte exige igualdade byte a byte; no PC, o mesmo código foi conferido contra os lotes já aceitos pelo site, imprimindo só contagens (nenhuma linha, nome, CPF ou valor saiu da pasta dele). (20.1)

**160. Caractere invisível não se escreve no código-fonte.** Uma expressão regular com os separadores de linha U+2028 e U+2029 quebrou o `node --check` porque a ferramenta de escrita os gravou de verdade; lista de códigos (`charCodeAt`) no lugar. (20.1)

**161. Campo que liga uma função não pode depender dela ligada.** O CPF de quem emite só aparecia com os recibos ligados, e o servidor recusava ligar sem o CPF — os campos ficam sempre visíveis. (20.1)

**162. Conversa que para no meio da publicação deixa escrito onde parou.** A sessão caiu por limite de uso com as funções temporárias no HEAD do Apps Script e as travas presas; a retomada conferiu trava, HEAD e conta descartável antes de qualquer comando, e as outras conversas esperaram porque os dois arquivos de trava diziam o que estava no HEAD. (20.1)

**163. Proposta de recurso de integração começa pelo que os sistemas do mercado usam**, com o nome que o usuário reconhece ("conectar a conta", "convite de agenda"); a saída caseira entra como complemento. (14.8)

**164. Limitação do tipo "só vale para a sua conta" vem com a consequência para os outros profissionais e com a saída**, na mesma frase. (14.8)

**165. Fluxo que sai do site e volta (tela de permissão do Google) abre em outra aba.** A sessão do profissional mora só na memória da página (lição 23) e se perderia na ida; a aba nasce no próprio clique, antes do `await`, e a página original relê o estado ao voltar a ser vista. (14.8)

**166. Permissão guardada de terceiros (refresh token) fica no cofre do script**, nunca em planilha, resposta ou log, e a chave do aplicativo são propriedades que só o usuário preenche — a suíte confere que o código não as contém e que o token do script continua pedido num lugar só. (14.8)

**167. Regra CSS nova declarada antes da antiga com a mesma especificidade perde** (lição 92 de novo, na caixa de marcar do quadro): seletor composto. (14.8)

**168. Palavra de tela se confere contra o que ela já quer dizer no sistema.** "Sessões a marcar" foi recusado pelo usuário na hora: "marcar" já é agendar. A palavra certa veio dele ("status") e valeu para o sistema inteiro. (20.2)

**169. E-mail com tabela se prova na largura do telefone.** A grade de cinco colunas passava no computador e estourava em 390 px; quem achou foi o roteiro, que monta o e-mail pelo gatilho de verdade e mede a largura. (20.2)

**170. Dado que muda em outra tela precisa de um gancho de volta.** O bloco do Início ficava velho depois de mudar o status pela Agenda; a leitura "quando ficar velha" não bastava. A saída foi reler ao abrir o Início (`abrirSecao`), não espalhar invalidações. (20.2)

**171. Decisão de outra conversa que muda o pacote vai ao usuário em uma frase, com o caminho.** A regra do remetente (ele não quer e-mail de outro profissional saindo do Gmail dele) chegou pela coordenadora no meio da proposta; a resposta foi a trava numa função só, dita a ele antes de construir. (20.2)

**172. Substituir uma função do simulador pode quebrar outra coisa que a usa** (`Utilities.newBlob` sem `getDataAsString` derrubou a leitura do crachá): acrescentar o que falta, nunca trocar o que existe. (20.2)

**173. Página de retorno de permissão (OAuth) nunca mora no `/exec` do Apps Script.** Com mais de uma conta do Google no navegador o Google acrescenta `authuser=N` e o Apps Script não abre a página; a volta é uma página do próprio site, que entrega o resultado ao servidor por POST (o POST não leva conta nenhuma do navegador). (14.8.1)

**174. Integração com serviço de fora só está provada com o serviço de verdade.** 63 provas e 39 de tela com um Google de mentira passaram, e a primeira tentativa real falhou num caso comum; o pacote só é "concluído" depois dessa prova. (14.8.1)

**175. Segredo que vai aparecer numa tela se avisa antes.** Dizer ao usuário, antes de a janela abrir, que ela não deve ser fotografada nem colada no chat; a conferência do que ele colou é por sim/não (existe, formato, lido pelo sistema), nunca pelo valor. (14.8.1)

**176. Com o Chrome minimizado a extensão não captura a tela**, mas lê e clica pelos elementos da página: seguir por eles e conferir o resultado relendo a página. (14.8.1)

**177. Texto se revisa vendo onde ele aparece.** A lista só de frases não bastou ("mostra em imagem, o local e a parte exata do app"); a página com o recorte de tela de cada texto, contornado, e o campo de troca na mesma linha resolveu em uma passada, e a marcação fica no banco da página, lida pelo Code. (20.2.1)

**178. Quando ele pergunta "a que se refere?", o texto está ruim** — "Há também 2 de dias anteriores." virou uma frase que diz o que são. (20.2.1)

**179. Não discutir a palavra que ele escolheu.** "Próximas sessões" foi contestada pelo Code e ele já tinha pensado nisso (quem paga por mês usa o crédito no mês seguinte). (20.2.1)

## Plano de correções de 24/11/2026, Agenda do 14.11 ao 14.45 e Fecho (lições 180–357, de 24/11 a 06/12/2026)

Numeração: 180–192 seguem os números que o status já indicava; 193–357 são as lições que o status trazia sem número ("(a)", "(b)"…), numeradas na regeneração de 06/12/2026 pela ordem de publicação dos pacotes (14.13 ao 14.45; o 14.31 não deixou lição). Ao fim de cada uma, entre parênteses, o pacote ou a rodada de origem. A seção 8 do status não trazia lições da Frente B (19.4 a 19.8 e 14.37 a 14.40).

**180. Devolutiva fechada trava a conversa com o usuário.** Terminar em pergunta de sim ou não, em botões ou em pedido de aprovação foi recusado três vezes seguidas ("para de enviar devolutivas fechadas"); o que ele quer é a explicação em texto do que muda sobre o que já existe, deixada em aberto. (fechamento de 24/11/2026)

**181. Antes de apontar um problema, conferir se ele existe.** O "Sim / Não / Talvez" que o Gmail desenha num convite foi tratado como um segundo caminho de confirmação e gerou duas propostas erradas (ler respostas no Gmail; ler respostas no evento do Google). A regra já estava no sistema: o COGNIATIVO é a fonte, as agendas de fora só recebem, uma confirmação serve para tudo, nada preso a um provedor. (fechamento de 24/11/2026)

**182. Roteiro de prova no servidor real espera pela tela, não por tempo fixo.** A prova do 19.2.4 no publicado acusou cinco falhas que eram do roteiro: a espera curta servia ao servidor simulado e não ao real; trocada por espera pela seção ativa, passou inteira. (fechamento de 24/11/2026)

**183. Convite de agenda se prova com endereço exato e texto de verdade.** Com "+alias" e corpo de uma linha o Gmail mandou para o Spam e criou cópia solta; com o endereço exato e o texto de um e-mail de sessão, caixa de entrada, e remarcação e cancelamento acompanharam. (fechamento de 24/11/2026)

**184. Resumo de decisão do usuário não substitui a decisão.** O prompt da conversa nova resumia o plano dele e errou três vezes: "trocar 48 por 36 horas" (o certo é o de 24 passar a 36), "três botões no e-mail de sessão" (o e-mail do agendamento só tem reagendar e cancelar; os de 48 e 36 horas têm os três) e o ponto 29 no pacote errado. Ele achou os três lendo. O conserto: o documento dele é a autoridade; o do Code copia a tabela em vez de parafrasear e traz uma conferência ponto a ponto. Pergunta que já está decidida no documento dele não se faz de novo. (revisão de 24/11/2026)

**185. Evento apagado no Google Calendar não some: fica `cancelled`.** O `get` do evento responde 200 com `status: cancelled`, e a lista sem `showDeleted` é o instrumento certo para saber o que existe; o `patch` com `status: 'confirmed'` tira o próprio evento da lixeira, com a mesma sala do Meet (medido com o Google de verdade). Logo depois de apagar uma agenda inteira, a lista de eventos dela ainda respondeu 200, vazia. (14.11)

**186. Prova como dono do script sem o editor:** o `clasp run` não tem o escopo do Calendar (403), mas um gatilho de uma vez (`ScriptApp.newTrigger(...).timeBased().after(1000)`), armado pelo `clasp run`, roda a função de prova com a autorização inteira do script; o resultado volta por uma propriedade do script, lida por outro `clasp run`, e a função apaga o próprio gatilho. Para o espelho usar a conta do script, o profissional descartável nasce com o e-mail do dono mais "+marcador", e a agenda de teste tem nome próprio (`gcal_nome`), gravado antes de qualquer espelho. (14.11)

**187. Regra nova no gatilho exige rever o Google de mentira das suítes antigas:** a lista de eventos, que as suítes 14.5, 14.8 e 14.10 não respondiam, virava "agenda apagada" e mandava tudo para a fila a cada rodada; prova antiga que contava chamadas passou a contar só as escritas. (14.11)

**188. Lentidão se mede antes de se culpar alguém.** O plano suspeitava do e-mail e do Google Calendar dentro do "Salvar"; a medição por passo mostrou que eles pesavam 1 segundo dos 12 e que 7 eram releitura das mesmas abas, do cadastro do profissional e dos cabeçalhos. (14.12 e medição da etapa 1)

**189. Medição de ponta a ponta sem crachá fora do servidor:** uma função do HEAD chama o próprio Web App publicado por `UrlFetchApp` (o crachá nasce e morre no servidor); o Web App roda como o dono, com o Calendar de verdade; os resultados se guardam a cada ação, porque `clasp run` e gatilho param em 6 minutos sem devolver nada. (14.12 e medição da etapa 1)

**190. Número isolado do Google não é defeito.** A planilha do perfil de teste levou de 6 segundos a 5 minutos para abrir durante 40 minutos e depois voltou a 0,2 s, sem nada mudar nela; propor "trocar por uma cópia" sem achar a causa custou uma bronca justa do usuário — primeiro examinar (tamanho, abas, fórmulas, versões, repetição), depois falar. (14.12 e medição da etapa 1)

**191. Escolha técnica não se leva ao usuário** (na hora ou na fila para o Google Calendar): a sala on-line nasce com o evento, então a resposta já estava dada. (14.12 e medição da etapa 1)

**192. Índice do git velho na pasta principal** (`repo-github` mostrava `MM` em arquivos que ninguém mexeu, com o índice igual a um commit antigo, provavelmente devolvido pela sincronização do Drive): os arquivos estavam certos; `git reset` (misto, sem `--hard`) refez o índice sem tocar em arquivo. Antes de todo merge na `main`, `git status` na pasta principal. (14.12 e medição da etapa 1)

**193. Tirar um comportamento automático quebra as suítes que o usavam como caminho para conferir outra coisa** (cinco suítes conferiam o texto dos e-mails criando sessão): uma chave de teste (`AGE_EMAIL_AUTOMATICO`, sempre `false` em produção, conferida pela suíte nova) manteve as provas antigas sem reescrevê-las; ela sai quando a etapa 4 reescrever os e-mails. (14.13)

**194. Releitura automática usa a leitura silenciosa e descarta o resultado se a tela mudou no meio** (janela aberta, gravação em andamento) — o `chamarServidor` sempre cobre a tela. (14.13)

**195. Caixa de tela que perdeu o efeito se registra na hora** (as caixas "confirmação" e "mudança ou cancelamento" de "Quais avisos enviamos?" não fazem mais nada desde o 14.13): fica dito ao usuário e no status, com o pacote que resolve. (14.13)

**196. Etapa grande de tela se parte em pacotes pequenos, cada um com o seu roteiro** (a etapa 2 tem onze mudanças; virou quatro pacotes), e a divisão é dita ao usuário na hora. (14.14)

**197. Promessa feita ao usuário vale mais que a pressa**: a captura do tema escuro tinha sido prometida antes de publicar; o pacote ficou pronto, com os portões verdes, esperando a palavra dele — e a publicação saiu logo depois do "Aprovado". (14.14)

**198. Captura enviada na conversa pode não aparecer para ele**: dizer também a pasta e o nome do arquivo. (14.14)

**199. Com outra frente publicando, o único conflito de um pacote só de tela foi a linha 2**: fica a linha da `main` com o marcador do pacote acrescentado no fim. (14.14)

**200. Antes de escrever a frase da tela, conferir se a ação faz o que a frase diz**: a proposta era avisar que as sessões recorrentes alteradas "voltam a ficar a confirmar"; o conserto certo foi não refazer a sessão que continua na regra, e a frase mudou junto — a diferença foi dita ao usuário com as capturas. (14.15)

**201. "Nada grava antes do Salvar" pede que o campo entre na foto do painel** (`ageFoto_`), senão o Fechar descarta sem perguntar. (14.15)

**202. Decisão dele sobre a tela vale sobre o padrão de outra frente**: a Frente B mostra o e-mail para distinguir pacientes de mesmo nome; na busca da Agenda ele quis só o nome. (14.15)

**203. Troca de texto por script em arquivo com fim de linha do Windows**: a âncora de mais de uma linha tem de ser convertida para o fim de linha do arquivo, e o script tem de parar na primeira falha — a primeira tentativa falhou e o roteiro, rodado em seguida, passou sobre o arquivo antigo. (14.15)

**204. Lista que o profissional administra não pode depender do período mostrado na tela**: a grade só recebe os bloqueios das semanas em volta; a tela "Bloquear datas" precisou de uma lista própria (`bloqueios_futuros`), senão as férias de julho sumiam. (14.16)

**205. Só dizer que outra conversa foi avisada depois que ela responder**: o recado da redivisão foi para uma bifurcação de conferência, e eu disse ao usuário que a Frente B já estava trabalhando; a Frente B não aparece na lista de sessões — o recado a ela vai pelas notas e por um texto que o usuário cola. (14.16)

**206. Roteiro novo se monta sobre o preparo do roteiro anterior** (servidor real em Node, Google de mentira, login): só os passos mudam. (14.16)

**207. Quando a outra frente está publicando algo em que o pacote encosta, ele nasce em cima do branch dela** (o 14.17 nasceu do `pacote-19-7`, que mudou como os blocos do Início chegam); na hora de publicar, a `main` só tinha a mais o commit do status dela, e o merge não teve conflito. (14.17)

**208. Botão dentro de cartão que já é botão**: a câmera do cartão é um trecho do próprio cartão, e o clique decide pelo alvo (`closest('.cal-ev-cam')`) — nada de botão dentro de botão. (14.17)

**209. Trocar o nome de um botão exige procurar o nome antigo nas suítes** (a prova C11 da suíte 14.5 conferia "Entrar na sessão on-line"). (14.17)

**210. Medida de tela tirada logo depois de abrir a janela pode vir zerada**: esperar a janela assentar antes de medir altura de botão. (14.17)

**211. Etapa que muda regra começa por uma página de demonstração que funciona**, com o que já está decidido separado do que o plano muda em relação a hoje — cada mudança com um exemplo de "hoje" e "pelo plano"; ele respondeu ao primeiro ponto em uma frase. (14.18 e plano da etapa 3)

**212. O primeiro pacote de uma etapa de regra é o que não depende de resposta nenhuma** (aqui, os nomes): anda enquanto ele lê o resto. (14.18 e plano da etapa 3)

**213. Troca de nome em lote confere a contagem de cada texto antes de gravar** (o script parou porque "Não compareceu" aparecia seis vezes, e não cinco) e o roteiro prova que não sobrou nome antigo em nenhuma tela. (14.18 e plano da etapa 3)

**214. Fila ocupada pela outra frente se espera** — mesmo com pacote só de tela: o 14.18 esperou o 19.7.1 e juntou a `main` depois, sem conflito. (14.18 e plano da etapa 3)

**215. O que a janela mostra antes de salvar vem do servidor, pela mesma função que grava** (`simular: true` em `profCancelarSessao`): as três linhas e a mensagem não têm segunda cópia da regra na tela. (14.19)

**216. Pergunta de leitura a uma ação de gravação vai por `iniLerQuieto`**, para não cobrir a tela a cada troca de opção, e a resposta atrasada de uma escolha anterior é descartada por um contador. (14.19)

**217. Roteiro que rola a página com `scrollIntoView` dentro de uma janela tira captura apagada**: rolar só o corpo da janela; antes de culpar a tela, repetir a captura sem a rolagem. (14.19)

**218. Mudar o que a leitura devolve (a cancelada passou a aparecer) quebra provas antigas que afirmavam o comportamento velho**: ajustar a prova dizendo no nome o pacote que mudou a regra. (14.19)

**219. Texto de e-mail não muda de carona num pacote de tela**: a frase de cobrança da demonstração ficou de fora e foi dita ao usuário como opção. (14.19)

**220. Com a outra frente publicando no mesmo arquivo, o conflito foi só nos marcadores de versão** (linha 2, `VERSAO_PACOTE`, H3): depois da junção, rodar de novo todas as suítes e o roteiro de tela antes do deploy. (14.19)

**221. Estado novo na grade nasce com a sua marca própria e com a sua entrada na legenda** — o 14.19 pôs três etiquetas de cancelada com o mesmo desenho e uma legenda só, e ele notou no ar. (14.19.1)

**222. Sinal novo não pode imitar um que já existe**: barra lateral é do status (verde na realizada, vermelha na falta); usada na cancelada cobrada, pareceu falta. (14.19.1)

**223. Ícone tem de falar do assunto**: o X não diz "sem cobrança"; a carteira riscada diz, e forma par com a carteira. (14.19.1)

**224. Cor nova se confere contra todas as vizinhas na mesma tela** (o amarelado da cobrada ficou perto do laranja da presencial; saiu o laranja). (14.19.1)

**225. Mudança de tela vai explicada em palavras, além da imagem** (pedido dele): tabela com fundo, contorno, nome e ícone de cada estado, e o que ele pode estranhar. (14.19.1)

**226. As imagens enviadas na conversa podem não aparecer e a busca do Windows não indexa o Meu Drive**: dar sempre o caminho completo da pasta para colar no Explorador. (14.19.1)

**227. Tela de configuração começa pelo sistema que ele usa**: propus a política de cobrança sem ter olhado o Doctoralia; ele cobrou, mostrou as telas e de lá vieram as duas regras de agendamento e as listas de opções. (14.20)

**228. Toda regra é editável por profissional**: valor fixo no código é defeito de produto, e o padrão é sempre o comportamento de antes. (14.20)

**229. Campo que o sistema sabe responder vem preenchido e continua editável** (quem cancelou, antecedência, cobrança): pergunta em branco obriga o profissional a repetir o que o relógio e a política já dizem. (14.20)

**230. Padrão novo mais restrito quebra prova antiga**: o período aberto de uma semana derrubou nove suítes que pediam horários a semanas de distância; o padrão ficou numa variável que as suítes antigas declaram. (14.20)

**231. Palavra já decidida não se reabre por um "vamos seguir"**: "consulta" entrou em botão e janela e ele teve de pedir de novo. (14.20)

**232. Captura de roteiro mostrada a ele diz de que momento é**: duas capturas de passos diferentes do teste (prazo de 24 e de 48 horas) pareceram contradição. (14.21 e fechamento do 14.20)

**233. Quando ele confirma que algo está certo, não se propõe mudança em cima; resposta ambígua se pergunta antes de mexer** (li "uma não exclui a outra" como pedido de juntar as frases e comecei um ajuste que ele não queria). (14.21 e fechamento do 14.20)

**234. Troca de palavra varre a página inteira, não só a tela do assunto**: "consulta" estava também no resultado de escala do paciente e numa mensagem do servidor. (14.21 e fechamento do 14.20)

**235. Texto ao paciente que fala de prazo ou de cobrança se monta pela configuração do profissional, nunca com número fixo**: a primeira proposta dizia "24 horas" e afirmava cobrança sem olhar a política; ele pediu para conferir e estava errado. (14.22)

**236. Texto ao paciente sobre regra dura começa pela empatia** (pedido dele: "mais amenos"; ficou "Imprevistos acontecem."). (14.22)

**237. Regra que muda derruba provas antigas: adaptam-se as provas, uma a uma, sem chave de compatibilidade** (cinco suítes descreviam o pedido que não cancelava a sessão). (14.22)

**238. Estado novo que é variação de um antigo se guarda como o antigo mais uma ligação** (`reagendada_para` sobre `cancelada`): ocupação, cobrança e leitura continuaram valendo sem tocar em `_ageAtiva_`. (14.22)

**239. Em site de terceiro, uma tela por clique, com foto antes**: o botão flutuante do assistente do Doctoralia cobre o "Criar Consulta", uma janela que fecha desloca o clique seguinte, e "Duplicar" + "Colar" cria a consulta na hora e avisa o paciente (a cópia de teste mandou e-mail e WhatsApp ao contato de teste dele). (14.23 e conferência no Doctoralia)

**240. Quando o usuário diz que vai conduzir, o Code só olha** (fotos em série, sem clicar); os dois mexendo ao mesmo tempo deu clique fora do lugar. (14.23 e conferência no Doctoralia)

**241. Captura com dados reais sem o login dele e sem gravar:** função temporária no HEAD que só lê e devolve o necessário para a grade (nome e campos da sessão), saída fora do Drive, e o roteiro local semeia a simulação com esses dados; o HEAD volta ao commit e é conferido por `clasp pull`. (14.23 e conferência no Doctoralia)

**242. O que o concorrente junta, o sistema pode separar de propósito:** no Doctoralia cancelar e apagar são a mesma coisa; aqui cancelar fica registrado (e pode cobrar) e apagar é só para a marcação por engano. (14.23 e conferência no Doctoralia)

**243. Suíte que não devolve código de erro não é portão:** `backend_14_7.js` e `backend_14_8.js` falhavam desde o 14.19 e o 14.20 (colunas novas, período de agendamento de uma semana, regra do reagendamento) e ninguém viu, porque terminavam sem `process.exit`; o Code chegou a escrever "todas as suítes passam" olhando só o código de saída. Toda suíte termina com `process.exit(falhas ? 1 : 0)`, e a conferência local conta as linhas "FALHA", não só a saída. (14.24)

**244. "Apagar" não destrói a linha:** o que some da tela fica na planilha com uma marca própria (`cancelada_por = 'engano'`) e um filtro único (`_ageSemRegistro_`) usado por toda leitura. (14.24)

**245. A leitura não paga por uma regra rara:** `pode_apagar` vai na agenda sem ler o financeiro; o pagamento lançado se confere só na hora de apagar. (14.24)

**246. No telefone a Agenda mostra um dia por vez:** lista ligada ao período que está na tela traz só o dia, e o roteiro de 390 navega até o dia certo. (14.24)

**247. O usuário decide o desenho ao ver a captura:** os dois botões largos viraram barra de ícones depois que ele viu; mostrar cedo custa menos que refazer depois de publicar. (14.24)

**248. Ícone pequeno leva palavra embaixo:** no telefone não há mouse parado para dizer o nome. (14.24)

**249. Recolher é esconder, não redesenhar:** a seção fechada continua na página com os campos preenchidos, então a leitura do formulário (`ageLer_`) e o Salvar não mudam; o resumo sai dos campos na hora de recolher. (14.25)

**250. Promessa de "lembrar no aparelho" esbarra na regra de não usar `localStorage`:** a memória ficou numa variável da página, e a diferença foi dita ao usuário antes de publicar. (14.25)

**251. Comando que leva a um campo abre a seção dele antes** (a barra abre o status recolhido). (14.25)

**252. Reuso entre frentes:** o lápis chama o "Editar paciente" da Frente B sem copiar o formulário; a única linha tocada no território dela é o aviso do nome novo (`ageNomeMudou_`). (14.25)

**253. Roteiro antigo rodado contra o código novo regrava as capturas do pacote antigo:** rodar com outra pasta de capturas quando for só conferência. (14.25)

**254. Nome parecido, coisa diferente, aba diferente:** o lembrete do profissional ganhou a aba `Lembretes_Agenda` e o prefixo `_lemAg*` para não se misturar com a aba `Lembretes` da Fase 19 (tarefas do paciente, com gatilho de e-mail); o gatilho dos lembretes não lê a aba nova. (14.26)

**255. Aba que nasce no primeiro uso não custa na leitura:** enquanto ela não existe, `_lemAgLer_` devolve lista vazia sem criar nada. (14.26)

**256. O que não ocupa horário não passa por `_ageOcupado_`:** o lembrete é desenhado na grade, mas nenhuma regra de ocupação o lê; a suíte prova que a sessão entra no mesmo horário. (14.26)

**257. Ação nova muda a contagem das suítes antigas** (97 para 99 em `backend_14_10.js` e `backend_18_6.js`): conferir as que contam ações a cada ação nova. (14.26)

**258. Backup do dia pode trazer cópias novas** (3 nesta rodada): ler os números da resposta em vez de supor "já existiam". (14.26)

**259. Plano que fala só dos e-mails deixa a tela de fora:** o combinado de 24/11 dizia que o e-mail do agendamento não tem botão de confirmar, mas ninguém definiu o botão do perfil do paciente; regra de "quando o paciente pode fazer X" se escreve uma vez e vale para todas as portas (tela, link, e-mail). (14.26.1)

**260. Regra nova de prazo quebra as suítes antigas em bloco:** onze suítes confirmavam com semanas de antecedência; em vez de reescrever sessenta provas, elas rodam com o padrão aberto (`CONFIRMAR_ABRE_PADRAO` gigante, só nelas) e a janela é provada na suíte própria. (14.26.1)

**261. Link sem senha tocado cedo não vira erro:** responde `cedo`, diz quando abre e continua mostrando onde é a sessão. (14.26.1)

**262. Estudo de sistema de fora começa pelo programa da tela, não por clique e captura** (cobrança do usuário): o roteador do aplicativo do Doctoralia entregou a lista das 224 telas numa leitura; procedimento em oito etapas proposto a ele, a virar skill depois de um piloto. (14.26.1)

**263. Não levantar sigilo como obstáculo ao estudo dos sistemas dele** (palavra dele, 26/11/2026): os dados são dele e o estudo fica completo na pasta dele. (14.26.1)

**264. Registro de eventos num ponto só:** em vez de um gancho em cada ação, `_ageGravar_` compara a sessão com o que a memória da chamada tinha e anota a diferença; ação nova que grava sessão por `_ageGravar_` já entra no histórico sem código próprio. (14.27)

**265. Registro não pode custar uma escrita por evento:** os eventos ficam na memória da execução e vão à planilha de uma vez (`_ageLogGravar_`); recorrentes com dezenas de sessões gravam uma vez só. (14.27)

**266. Nome de função nova se confere antes** (`grep` pelo nome): `_ageProxima_` já existia e a segunda definição derrubou vinte suítes sem erro de sintaxe. (14.27)

**267. Aba lida por `_ageLer_` precisa da coluna `id`** (linha sem `id` é descartada em silêncio). (14.27)

**268. Decisão de tela se mostra antes de perguntar** (cobrança dele: "não consegui entender, preciso ver?"): os três pontos do balão só ficaram claros na demonstração com caixas para ligar e desligar. (14.27)

**269. O que se vê num sistema de referência vira proposta com destino, não só registro** (cobrança dele sobre o menu de três pontos). (14.27)

**270. Ação nova proposta entra no roteiro como item a marcar no mesmo dia** (pedido dele); o roteiro é o lugar onde ele acompanha o que falta. (14.27)

**271. Estado que depende do relógio se calcula na leitura, num ponto só:** o pedido vencido nasce em `_ageCtx_`, e as oito regras que procuravam `pendente` passaram a ignorá-lo sem mudar uma linha; nenhum robô grava vencimento. (14.28)

**272. Conserto de cálculo se faz na fonte que todos leem:** tirar as alocações de sessão cancelada sem cobrança em `_finCtx_` acertou o crédito, o "usar o crédito" e a leitura do paciente de uma vez; consertar só `_finEstado_` deixaria o saldo por pagamento errado. (14.28)

**273. Texto ao paciente sobre dinheiro é dele:** ele mandou tirar a cobrança do aviso de reagendamento e disse que a regra ainda está em estudo — mudar só o texto e avisar que o cálculo continua o mesmo. (14.28)

**274. Roteiro de tela que adianta o relógio em dias precisa entrar de novo:** o crachá de teste vence e a página sai da sessão. (14.28)

**275. Promessa de fechamento se cumpre no fechamento** (cobrança dele: "por que isso não foi feito?"): página de demonstração atualizada, arquivos de apoio arquivados e caixas do roteiro marcadas entram no mesmo turno da publicação. (14.28)

**276. "Não sei se a outra frente usa" se resolve procurando o nome do arquivo nas regras e nos scripts**, não deixando para depois. (14.28)

**277. As caixas do roteiro são marcadas pelo Code** (o banco da página mostra as marcações das conversas anteriores); não devolver isso a ele. (14.28)

**278. Exclusão em massa de pastas é bloqueada pela ferramenta e o Drive nega ao git:** dizer isso de uma vez e entregar o comando, em vez de registrar a falha a cada pacote. (14.28)

**279. Regra que depende de um dado se confere na agenda real antes de construir:** a frequência tirada das sessões recorrentes servia a 1 sessão em 14 da semana dele; o campo no cadastro (ideia dele, que eu tinha tratado como controle da demonstração) é o que faz o recurso existir. (14.29)

**280. Demonstração na conversa usa o visual do COGNIATIVO ou diz que é rascunho** (cobrança dele: "ignorou o layout"); o que vale para decidir é a captura da tela real. (14.29)

**281. Ideia que aparece numa demonstração é proposta, não detalhe a descartar** ("você é proibido de sugerir soluções?"). (14.29)

**282. `rm -rf` de uma pasta por vez passou onde a exclusão em massa foi bloqueada e o `git worktree remove` recebia permissão negada**; as pastas de trabalho se apagam assim no fechamento de cada pacote. (14.29)

**283. Suíte com duas recorrências no mesmo horário pula datas ocupadas** e a sessão do teste nasce semanas depois: dar hora própria a cada recorrência de prova. (14.29)

**284. Roteiro de tela que só confere o recurso não vê layout quebrado:** o Início do profissional passou meses com botões fora do cartão no celular porque nenhum roteiro media a posição dos botões dos blocos; todo roteiro de tela passa a medir, em 390 px, se cada botão está dentro do cartão e da tela, se o texto do botão cabe em uma linha e se a página rola para o lado. (14.30 e 14.30.1)

**285. Regra de celular escrita para N botões quebra quando o bloco ganha mais um:** `flex-wrap:nowrap` servia a três botões e ficou quando viraram cinco; ao acrescentar botão a um bloco, reler as regras de celular dele. (14.30 e 14.30.1)

**286. Lista com altura máxima em coluna flexível espreme os itens** (`flex-shrink:0` nos itens). (14.30 e 14.30.1)

**287. O usuário cobrou que o robô use os recursos, não só abra a tela** ("a abertura da tela e não usar não serve"): a conferência toca em cada botão do bloco e ele mostrou, na tela aberta para ele, o que espera. (14.30 e 14.30.1)

**288. Medição não substitui o olho:** a varredura não acusava o topo do paciente aberto (quatro botões empilhados numa coluna estreita), as abas do Fluxo de caixa cortadas nem a barra da Agenda desalinhada, porque nada saía da tela; as capturas se olham em folhas de contato (seis telas por imagem) antes de dar a tela por boa. (14.30.2)

**289. A varredura precisa fechar o que abre:** uma janela esquecida aberta tapou nove telas seguintes e a medição continuou "limpa". (14.30.2)

**290. Janela com rolagem própria só é medida se o roteiro descer a rolagem.**. (14.30.2)

**291. "Finalize e pare" do usuário quer dizer terminar bem o que está em curso, não entregar o mínimo** (ele cobrou: "por que não fez?"). (14.30.2)

**292. O usuário fechou a fila (27/11):** a ordem de execução é o bloco "Fila para fechar" do roteiro; pedido novo vai para a "Lista de espera", não vira pacote imediato; o que é só tela e da mesma área vai num pacote só. (14.32)

**293. Configurações gerais são do menu do aplicativo; dentro de uma área (Agenda) só as configurações dela** — a primeira versão do 14.32 pôs a entrada geral na barra da Agenda e ele recusou. (14.32)

**294. Antes de dizer que uma conversa não existe, olhar a lista completa das conversas** (`list_sessions`), não só as que estão em andamento: abri uma Frente B nova com a antiga existindo. (14.32)

**295. Aviso de fila deixado por outra conversa não se atropela:** mandar recado, fazer o merge da `main` no branch e conferir de novo enquanto ela libera. (14.32)

**296. Janelinha presa a um botão** (menu, notificações) usa `position:fixed` posicionada pelo botão, com a largura limitada pela largura útil da página (`clientWidth`), não por `100vw`. (14.32)

**297. Caixa nova em registro antigo não se resolve por data de corte:** a sessão antiga não tinha a caixa do lembrete do dia; a primeira tentativa (valer só para sessão criada depois de uma data) deixava o comportamento depender do dia da publicação. Ficou: ausência da caixa + ausência da marca `sem_dia` = herda da caixa vizinha; o "desmarcado" é gravado explicitamente. (14.33)

**298. "Desligado" se decide no servidor, no começo:** a checagem vem antes da cota, do histórico e do remetente, para que nada registre uma tentativa; a tela só esconde o botão. (14.33)

**299. Efeito em paciente real se diz antes do "Publicar":** o lembrete do dia passa a sair para as sessões futuras que já tinham o segundo lembrete; isso foi dito ao usuário na proposta, não descoberto depois. (14.33)

**300. Duas frentes no mesmo servidor:** quem publica depois junta a `main` e reconfere contagem de ações, ordem das colunas e a prova H3 de `backend_16_11.js`. (14.33)

**301. Ação pública nova reaproveita o caminho com crachá:** o link valida o token, acha o paciente da sessão e chama a mesma função do aplicativo; a resposta dela (que traz a lista do paciente) não é repassada — só o resultado. (14.34)

**302. A ação vai assinada no token:** o link de confirmar não cancela. (14.34)

**303. Resposta de link sem senha leva só o que a tela usa:** o endereço saiu da resposta quando a conferência mostrou que a tela não o lia. (14.34)

**304. "ok: false" não é "link inválido":** só o código `vencido` fecha a página; trava ocupada e falha de rede mantêm a tela e oferecem tentar de novo. (14.34)

**305. Quem dá acesso por link confere o `ativo` do paciente**, porque ali o portão do crachá não passa. (14.34)

**306. Conferente independente antes de mostrar:** o subagente `conferente-de-pacote` achou os itens (c), (d) e (e) que as 61 provas e o roteiro não viam. (14.34)

**307. Fila: conferir e pegar no mesmo comando** (`if [ -e PUBLICANDO.md ] … else printf …`), depois da colisão das 19:24 com a Frente B. (14.34)

**308. Roteiro com a agenda real simulada escolhe horário vago** em vez de fixar um (a sessão de teste caiu em cima de uma sessão dele). (14.34)

**309. Ler o estado real antes de desenhar:** o plano dizia "confiro se você já deu a permissão"; a leitura mostrou que o dono nem tem conta conectada (o espelho dele vai direto), e isso mudou o pacote — nasceu a permissão só de envio, guardada à parte. (14.35)

**310. Permissão nova não pega carona na antiga:** conectar o dono pelo fluxo normal reescreveria a configuração da agenda e criaria outra agenda no Google; a propriedade separada não toca em nada do espelho. (14.35)

**311. Convite = mesma identificação do começo ao fim:** a sessão reagendada nasce com outro id; sem levar a identificação da original, o evento antigo ficaria ao lado do novo (achado da conferência independente). (14.35)

**312. Recurso que depende de serviço de fora tem sempre a volta:** se o Gmail recusar o convite ou a permissão cair, o e-mail sai como antes. (14.35)

**313. Dizer o que não foi provado:** o teste num Gmail de verdade não coube antes da publicação (precisa do clique dele); foi dito na proposta, não descoberto depois. (14.35)

**314. Roteiro de tela que usa o botão acha defeito antigo:** o "Já permiti" do quadro da conta estava quebrado desde o 14.13. (14.35)

**315. Cadeia `&&` não segura o push quando o teste só imprime:** enviei o ramo com uma prova falhando; a conferência das suítes agora decide o push por contagem. (14.35)

**316. Envio em massa não cabe dentro de uma chamada travada:** a conferência independente mostrou que o "Enviar agora" para todos seguraria a trava de gravação de todo mundo e, passando de 60 segundos, sairia em dobro pelo "Tentar de novo" — a saída foi marcar dentro da trava, enviar fora, fechar dentro, identificar o pedido (`id_envio`) e mandar o envio grande para a fila do gatilho. (14.36)

**317. Quem confere dentro da trava relê a planilha, não a memória da chamada** (`_ageEsquecer_` antes de `_ageLer_`): o gatilho começa com a memória ligada, e sem isso um envio cancelado no meio da rodada sairia. (14.36)

**318. Regra de horário vale também na hora de cumprir, não só na de marcar:** o envio marcado para 21:59 sairia às 22:02. (14.36)

**319. Estado intermediário precisa de saída:** todo `enviando` fecha em `try/finally` e, se a execução morrer, a rodada seguinte o encerra como interrompido. (14.36)

**320. Estado novo na memória da página entra na saída do sistema no mesmo pacote** (`meuZerar_`): os modelos e os envios de um profissional ficariam para o próximo na mesma aba. (14.36)

**321. Prova que confere "nada foi gravado" conta as linhas antes e depois** — a primeira versão procurava um assunto que nunca existia e passava sempre. (14.36)

**322. Demonstração antes de construir, mesmo depois do "Sim, construir":** os quatro pontos (texto do e-mail pronto, objetivos, quem é "Todos", hora do envio) foram fechados na página, e nenhum texto de e-mail entrou sem ele ver. (14.36)

**323. Teste entre contas do Google não se faz de uma conta para ela mesma:** o convite enviado da conta dele para um apelido dele chegou, mas o Google não cria o evento quando quem organiza e quem recebe são a mesma conta — a conta de teste de paciente dele é que serve. (14.36)

**324. As caixas do roteiro se conferem antes de dizer "feito":** dois itens do 14.36 (WhatsApp na mensagem e aviso em 7 dias) só apareceram como faltando quando o Code foi marcar as caixas, depois de publicar; a conferência contra o roteiro entra antes da proposta ao usuário. (14.36.1)

**325. Aviso "não fez" se define pelo que aconteceu depois do gatilho, não pelo que existe no futuro:** a primeira versão olhava só sessão futura e avisaria de quem agendou, foi atendido e não tinha outra sessão; a regra certa compara data e hora da sessão com as do lembrete. (14.36.1)

**326. A mesma regra lida por dois caminhos precisa de prova nos dois:** o sino recebia os pedidos já sem os vencidos e o Início não; a função passou a conferir o vencimento ela mesma. (14.36.1)

**327. Leitura nova no Início leva pré-filtro antes de abrir outra aba** (o Início é a tela mais aberta). (14.36.1)

**328. Abrir serviço de fora por botão, não por link com `href="#"`** (toque do meio abria o próprio sistema). (14.36.1)

**329. O sistema registra o toque no WhatsApp, não o envio** — e isso se diz ao usuário. (14.36.1)

**330. Varredura abre a tela pelo caminho do usuário:** `abrirSecao` sozinho deixou a anamnese, "Meus registros" e o histórico de escalas em branco no roteiro — quem carrega os dados é a função de entrada (`abrirModulo('anamnese')`, `autoAbrirHistorico`, `escAbrirHistorico`, `escAbrirPainel`); tela em branco na varredura é primeiro defeito do roteiro. (Fecho e 14.36.2)

**331. Achado do detector se confere na captura e no CSS antes de virar conserto:** a barra fixa de botões gera "sobrepostos" falsos, e o seletor de período do Painel já tinha o alvo de 44 px por `::after` (a conferência independente pegou). (Fecho e 14.36.2)

**332. Tempo medido fora do `doPost` precisa da memória da chamada ligada (`_memoZerar_(true)`):** sem ela, salvar um lembrete marcou 11 s; com ela, a leitura da Agenda marca 3,5 s. (Fecho e 14.36.2)

**333. Lentidão: os 2 s fixos do Google aparecem até no `ping`** — o que é nosso se mede pela diferença. (Fecho e 14.36.2)

**334. Prova que precisa da permissão da agenda roda por gatilho de uma vez armado pelo `clasp run`**, com resultado em propriedade do script, lido e apagado em seguida. (Fecho e 14.36.2)

**335. Ganho de tempo no Apps Script só se afirma com dezenas de amostras, alternando o código antigo e o novo no mesmo intervalo:** duas leituras de cada lado deram "sem diferença" (2,6 e 3,4 s contra 2,6 e 2,7 s); com 36 de cada lado a mediana caiu de 3,7 para 2,6 s. (Fecho, parte 1, e 14.41)

**336. Leitura de propriedade do script custa 14 a 30 ms e leitura do cadastro do profissional cerca de 160 ms:** função chamada em laço ou por várias camadas guarda o valor na memória do pedido. (Fecho, parte 1, e 14.41)

**337. Medir código novo no servidor de verdade exige colocá-lo no HEAD, e os gatilhos rodam o HEAD:** só depois do "Publicar" do usuário; o antes e depois se tira na própria publicação, antes do `clasp deploy`. (Fecho, parte 1, e 14.41)

**338. Com duas contas do Google no mesmo Chrome, o endereço diz qual é (`/u/0/`, `/u/1/`):** conferir o título da aba antes de ler qualquer coisa — o Code abriu por engano a caixa da conta oficial. (Fecho, parte 1, e 14.41)

**339. Teste real de e-mail a paciente sem paciente real:** função temporária monta o e-mail pelo caminho de produção (`montarEmailSessao`, `_meuMontar_`, `_enviarEmail_` com o profissional) com destinatário fixo na conta de teste; o que isso não prova (fila, hora marcada, registro do envio) se diz. (Fecho, parte 1, e 14.41)

**340. Trocar um texto padrão que o profissional pode ter gravado exige tratar o valor antigo gravado:** o assunto "Sessão remarcada" estava na aba `Mensagens` de quem tinha salvo a tela sem mudar nada, e só o padrão novo não chegaria a ele; a conferência independente pegou (`MSG_ASSUNTO_ANTIGO`). (14.42)

**341. Pergunta "isso está arrumado?" se responde rodando o caso exato dele no código antes de responder:** a sessão das 18h agendada às 18h05 mostrou três falhas que nenhuma suíte cobria (cartão de envio, "Confirmar presença", link vencido). (14.42)

**342. Palavra dele que chega por outra conversa entra no pacote e é dita a ele na proposta, para ele confirmar** ("link" no lugar de "botão"). (14.42)

**343. Texto de botão curto resolve quebra de linha no celular melhor que CSS** ("← Corrigir"). (14.42)

**344. Texto ao paciente fala da sessão dele:** "Sua sessão", nunca "Nossa sessão" (palavra do usuário); texto já publicado com o mesmo defeito se conserta no mesmo pacote e se diz a ele. (14.43)

**345. Antes de explicar uma limitação, separar as coisas que o usuário vê como separadas:** eu disse "agenda não conectada" para três coisas distintas (permissão dos e-mails, permissão da agenda, compartilhar horários) e ele corrigiu duas vezes. (14.43)

**346. Mensagem de WhatsApp leva o destino direto e curto** (sala do Meet, link de compartilhar do Maps): o WhatsApp monta o cartão sozinho; link nosso, comprido, só quando a página faz algo que o destino não faz (confirmar presença). (14.43)

**347. Link que o profissional cola e que vai ao paciente passa por filtro de domínio e de caminho** (a revisão de sigilo achou o redirecionador do Google dentro do domínio permitido), e o limite do campo na tela é o do servidor (campo menor corta em silêncio). (14.43)

**348. "Publicar" interrompido por ele:** soltar a fila na hora, aplicar o que ele pediu e pedir o "Publicar" de novo. (14.43)

**349. O que o Code pode fazer na conta dele não vira "depende de você":** o link do Maps estava na conversa e eu devolvi a tarefa de colar; ele cobrou. (14.44)

**350. Exemplo que ele escreveu é o texto; recado curto depois não o desfaz** — tirei o nome e o endereço da mensagem por ler "isso só precisa constar" como "só o link". Na dúvida, vale o exemplo. (14.44)

**351. "Quero isso depois" seguido de "precisamos concluir" é para fazer agora.**. (14.44)

**352. Gravar o primeiro local faz a aba `Locais` nascer e os locais deixam de ser deduzidos:** o nome do local passa a aparecer no e-mail — conferir o nome antes. (14.44)

**353. Medir o pedaço antes de desenhar o conserto:** a medição por operação mostrou que o custo não era a aba em si, e sim duas idas ao Google por aba (0,09 + 0,19 s), e que achar a aba e ler o nome dela custam 1 a 2 ms — isso definiu o desenho (um pedido só, chave pelo objeto da aba). (14.45)

**354. Código novo se mede no servidor real com a chave desligada por padrão:** o HEAD recebeu o pacote com `LOTE_LIGADO = false` (os gatilhos seguiram na leitura de sempre) e a função temporária ligava a chave só dentro dela, alternando antigo e novo e comparando as respostas. (14.45)

**355. Cache de leitura só vale enquanto ninguém grava:** o lote vive só dentro da função que o pediu e toda gravação o joga fora; a conferência independente achou dois furos (o gatilho também liga a memória da chamada; coluna criada depois do pedido). (14.45)

**356. API de mentira não prova consistência:** "a Sheets API vê na hora o que o SpreadsheetApp gravou?" só se respondeu no servidor de verdade (70 de 70). (14.45)

**357. Com conversa lateral aberta, avisar por mensagem o que já foi publicado** — a lateral ia refazer o mapa incorporado. (14.45)

## Prontuário (Fase 21), Frente 1 e Frente 2 (lições 358–369, de 06 a 08/12/2026)

**358.** a varredura do paciente (`..\PACOTE_14_31_varredura_paciente.js`) em 390 px não é determinística: a mesma `main`, rodada duas vezes seguidas, deu 13 telas com achado e 67 achados, e uma rodada anterior deu 11 e 50 — a diferença mora em duas telas (primeira etapa do registro vazia e aplicação da PHQ-9), conforme o momento da foto. Achado a mais depois de um pacote só se atribui a ele depois de rodar a `main` mais de uma vez no mesmo intervalo e comparar tela a tela. (21.0, 06/12/2026)

**359.** recorte por período de uma sessão ("no dia" + "na semana anterior") se prova com sessões semanais: o sétimo dia antes é o dia da sessão anterior, e a escala aplicada nela reaparecia na seguinte. Quem achou foi o `conferente-de-pacote`, não o roteiro; a janela passou a começar no dia seguinte à sessão realizada anterior, com a frase dele ("porém será discutido nessa oportunidade") como base, e a escolha foi dita a ele antes do "Publicar". (21.0, 06/12/2026)

**360.** registro clínico com prazo legal de guarda não se apaga junto com o paciente sem a palavra dele: o 21.1 apagava as evoluções na exclusão (seguindo a frase "sai o prontuário" do 19.6) e quem levantou a Resolução CFP 001/2009 foi o `revisor-de-sigilo`; perguntado com as duas opções, ele escolheu guardar. Dado novo que fica na exclusão também entra em `fica_algo`, para a sigla não ser reaproveitada e ninguém herdar o registro. (21.1, 07/12/2026)

**361.** antes de dizer que um dado "não foi capturado", procurar em todo o material da frente: eu disse que as chaves do SOAP não existiam porque olhei só o arquivo de 25/11; estavam no `session-notes__models.json` de 06/12, e ele estranhou ("acho que tem coisa estranha nisso"). A chave inventada teria quebrado a troca de modelo (o "P — Plano" usa a mesma chave da "Tarefa de casa e combinados"). E: esperar portão do GitHub consultando a API pública a cada 15 s esgota o limite de 60 pedidos por hora; conferir pela página de Actions ou com intervalo de minutos. (21.2, 07/12/2026)

**362.** a lista que uma gravação devolve tem a mesma forma da lista que a leitura devolve: o 21.2.1 lia os modelos com os apagados marcados, mas a gravação devolvia só os vivos e a tela trocava a lista inteira — as notas de um modelo apagado passavam a aparecer como TCC. Quem achou foi o `conferente-de-pacote`; nem a suíte nem o roteiro olhavam o caminho "apagar e depois salvar outro". E: a trava do `clasp` lê o `CLASP_EM_USO.md` antes do comando rodar — criar o arquivo e usar o `clasp` no mesmo comando é barrado; criar num comando e publicar no seguinte. (21.2.1, 07/12/2026)

**363.** estado de "voltar para onde eu estava" mora dentro do fluxo que o usa (`PROF_FLUXO.edicaoEscala.volta`) e morre com ele — numa variável solta, ele sobrava quando a escala não abria e levava a uma sessão antiga no próximo fluxo; e a volta leva o texto não salvo da tela (o `prtZerar_` do reabrir paciente o apagaria). Quem achou foi o `conferente-de-pacote`. E: a prova no publicado com o servidor real (`/prova-publicado`) passou a ser feita em todo pacote do Prontuário (`PACOTE_<N>_real.js`, conta Z143). (21.3, 07/12/2026)

**364.** item de tela que ficou numa lista antiga se mede antes de virar conserto: dos quatro "sobrepostos" da lista (sino da Agenda, barra da escala, olho da senha, "Editar paciente" no celular), nenhum era defeito na medida de hoje — o sino e a barra são de propósito, o olho fica no campo e a rolagem lateral já tinha saído. O pacote ficou só com o item real (8.100). E: script de troca que procura `\n}\n` em arquivo com fim de linha do Windows deixa a marca no meio — normalizar o fim de linha antes de procurar. (21.3.1, 07/12/2026)

**365.** regra estável de um módulo não é regra do núcleo: a esteira e a skill `fechar-pacote` diziam "CLAUDE.md só se uma regra estável mudou", e cada pacote da Agenda acrescentou a sua ao item "Agenda (14.3)" até ele ter 36,7 KB — 41% de um arquivo de 90 KB que toda sessão e todo subagente carregam. Regra de módulo vai para a arquitetura ("Regras vigentes — <módulo>"), o núcleo guarda só o ponteiro e o que vale para todo pacote, e o tamanho se mede em bytes, não em linhas (o arquivo tinha só 149 linhas). Ao mover, as frases de regra geral escondidas no item do módulo (22 delas) precisam ser achadas e ficar no núcleo. (Frente 1, 08/12/2026)

**366.** a definição de um subagente é lida quando a sessão abre: depois de mudar `.claude\agents\`, o agente chamado na mesma sessão ainda é o antigo (o revisor sem shell rodou `git` e não respondeu "SEM DIFF"). Teste de agente vale só numa sessão aberta depois da mudança. E o PowerShell 5.1 com `$OutputEncoding` UTF-8 põe BOM no que manda pelo pipe: hook que lê JSON da entrada tira o BOM antes do `JSON.parse` (oito casos da bancada da trava caíram nisso antes da correção). (Frente 2, 08/12/2026)

**367.** limite de tamanho se mede com o arquivo real do usuário, não com qualidade suposta: o plano supôs áudio de 64 kbps ("120 min não cabem a 64 kbps") e os sete áudios dele são de 128 kbps (960.000 bytes por minuto); a medição com os arquivos reais mudou a conclusão (nenhum cabe num pedido só) e a escolha do limite (120 MB, não 64). (21.4, 08/12/2026)

**368.** comentário de linha (`//`) acrescentado no meio de uma linha comenta tudo o que vem depois: no 21.4 a troca de aba deixou de limpar as mensagens das Notas e da Evolução, e nenhuma suíte nem roteiro viu — achou o revisor de sigilo, lendo o diff. Marcador no meio de uma linha vai como `/* … */`. (21.4, 08/12/2026)

**369.** mensagem de erro do Apps Script leva a URL que falhou ("Address unavailable: https://…"); se a URL é uma credencial (o envio retomável do Drive), o log não pode receber a mensagem crua — tira-se o endereço antes do `console.error` (`_envioLogSeguro_`), e a suíte simula a falha com a URL dentro da mensagem. (21.4, 08/12/2026)
