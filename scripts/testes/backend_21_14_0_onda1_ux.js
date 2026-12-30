/* Pacote 21.14.0 (@153 · 203ª edição — Onda 1 UX Completa: OS-UX-01, OS-UX-02, OS-UX-03 e OS-UX-04):
   Suíte determinística e adversarial (backend + contratos/motores puros do frontend):
   - A: Paridade de versão (21.14.0), 151 ações no doPost, 12 abas em _loteProntuario_() e zero regressão CSP;
   - B: OS-UX-01 — Landmark <div class="app" role="main" id="conteudoPrincipal">, #calAvisoGrade > button,
        Chart.js defer + guardas typeof Chart, alvos >= 44px (.hist-btn-lupa e label.fin-opcao[for]) e
        WCAG 2.5.3 Label in Name nos 40/40 cartões de ESC_ESCALAS (80 estados Fechada/Aberta);
   - C: OS-UX-02 — Pilha 1:1 VMC_OVERLAY_STACK, reconciliação segura de inert na cadeia de irmãos ancestrais,
        restauração exata de foco ao acionador (inclusive fechamento legado) e consolidação de Escape;
   - D: OS-UX-03 — Grafo VMC_NAV_MEM nas 9 origens profissionais (incluindo FIN.aba e scrollY), retorno direto
        em 1 clique de sesProfAbrirProntuario_ -> prtVoltarLista_ + botão #prtBtnVerFicha, e roteador History API
        opaco VMC_ROUTER ({ vmcNonce, idx }, zero hash/sigla/sessaoId na URL ou em history.state, bloqueio pós-logout);
   - E: OS-UX-04 — Rascunho contínuo 450 ms por whitelist estrita (Anamnese e Automonitoramento), 0 bytes clínicos
        em localStorage, bloqueio total sob PROF_FLUXO e REG_EDICAO, e round-trip real com salvarRascunho no Código.js.
   Uso: node scripts/testes/backend_21_14_0_onda1_ux.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-30T10:00:00-03:00').getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(AGORA); else super(...a); }
  static now() { return AGORA; }
}

let falhas = 0, passo = 0;
function ok(nome, cond, det) {
  passo++;
  if (cond) console.log('  ok   ' + nome);
  else {
    falhas++;
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 700) : ''));
  }
}
function tenta(bloco, fn) {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
const logServidor = [];
console.error = (...a) => logServidor.push(a.join(' '));
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));

const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairBlocoEntre(inicioStr, fimStr) {
  const i = html.indexOf(inicioStr);
  if (i === -1) throw new Error('Não achou início: ' + inicioStr);
  const j = html.indexOf(fimStr, i);
  if (j === -1) throw new Error('Não achou fim: ' + fimStr);
  return html.slice(i, j);
}

console.log('Pacote 21.14.0.1 — Onda 1 UX Completa + Hotfix VAC-026 (OS-UX-01..04)');

/* ============================================================
   A. PARIDADE DE VERSÃO E CONTRATOS GERAIS
   ============================================================ */
tenta('A. Paridade de versão e contratos', () => {
  const ping = h.post({ acao: 'ping' });
  ok('A1. VERSAO_PACOTE >= 21.14.0 no ping do Código.js',
    ping && ping.ok === true && /^(21\.(1[4-9]|[2-9]\d)\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(ping.versao_pacote),
    ping);
  ok('A2. Linha 2 de index-dev.html termina com Pacote <VERSAO_PACOTE> (dd/mm/aaaa) -->',
    new RegExp('Pacote ' + String(ping && ping.versao_pacote || '').replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1].trim()),
    linhasHtml[1].slice(-120));
  const abasLote = S('_loteProntuario_ ? Object.keys(_loteProntuario_(planilhaDe(pastaProfId))) : []');
  ok('A3. Mantidas 12 abas em _loteProntuario_()', Array.isArray(abasLote) && abasLote.length === 12, abasLote);
  const qtdFetch = (html.match(/\bfetch\(/g) || []).length;
  ok('A4. Invariante fetch( <= 3 preservada com suporte keepalive', qtdFetch === 3, qtdFetch);
});

/* ============================================================
   B. FRENTE 1 (OS-UX-01) — A11Y, WCAG 2.5.3, >= 44PX E CHART.JS DEFER
   ============================================================ */
tenta('B. Frente 1 (OS-UX-01)', () => {
  ok('B1. Landmark principal <div class="app" role="main" id="conteudoPrincipal"> presente',
    html.includes('<div class="app" role="main" id="conteudoPrincipal">'));

  const mCalAviso = /<div class="cal-vazio-aviso" id="calAvisoGrade"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  ok('B2. #calAvisoGrade usa <button type="button" class="cal-aviso-acao"> e zero tag <a> sem href',
    !!mCalAviso && /<button type="button" class="cal-aviso-acao"[^>]*>Configurar a Grade de Atendimento<\/button>/.test(mCalAviso[1]) && !/<a\b/i.test(mCalAviso[1]),
    mCalAviso && mCalAviso[1]);

  ok('B3. Chart.js carregado com atributo defer no <head>',
    /<script\s+src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@[^"]+"\s+integrity="[^"]+"\s+crossorigin="anonymous"\s+defer><\/script>/.test(html));

  const mLupa = /\.hist-btn-lupa\{([^}]+)\}/.exec(html);
  ok('B4. .hist-btn-lupa elevado para 44x44px (min-width:44px; min-height:44px)',
    !!mLupa && /min-width:\s*44px/.test(mLupa[1]) && /min-height:\s*44px/.test(mLupa[1]),
    mLupa && mLupa[1]);

  const mFinOp = /\.fin-opcao\{([^}]+)\}/.exec(html);
  ok('B5. .fin-opcao com box-sizing:border-box, inline-flex e min-width/min-height var(--hit-min)',
    !!mFinOp && /display:\s*inline-flex/.test(mFinOp[1]) && /min-height:\s*var\(--hit-min\)/.test(mFinOp[1]) && /min-width:\s*var\(--hit-min\)/.test(mFinOp[1]),
    mFinOp && mFinOp[1]);

  // Executar profCadeadoHtml_ real sobre as 40 escalas do catálogo ESC_ESCALAS
  const blocoEscalas = extrairBlocoEntre('const ESC_ESCALAS = {', 'function escAplicarAvisoPrimeiraVez()');
  const mCadeado = /function profCadeadoHtml_\(cod, aberta\)\s*\{[\s\S]*?\n\}/.exec(html);
  const mFinCorpo = /function finPacCorpoHtml_\(\)\s*\{[\s\S]*?\n\}/.exec(html);
  const ctxB = vm.createContext({
    esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    FIN_ENC_ROTULOS: [['indicacao', 'Indicação']],
    FIN_ENC_TXT: {},
    FIN_ENC_NOME: {},
    FIN_MODOS: [['sessao', 'Por sessão'], ['mensal', 'Mensal']],
    FIN_QUANDO: [['adiantado', 'Adiantado']],
    finEncDef_: () => null,
    finBRL_: v => 'R$ ' + (v / 100).toFixed(2).replace('.', ','),
    finCartao_: () => '',
    finDia_: s => s,
    setTimeout: () => {},
    FIN: { pac: { valor_padrao: 25000, em_aberto: 0, credito: 0, anamnese: { nome: 'Caso P1', cpf: '' }, extrato: [], cadastro: { valor: 25000, enc_item: '', modo: 'sessao', quando: 'adiantado', pagador: 'paciente', pagadores: [], recibo: 'Sim', titular: 'paciente', canal: 'email' } } }
  });
  vm.runInContext(blocoEscalas + '\n' + mCadeado[0] + '\n' + mFinCorpo[0], ctxB);
  const codigos = vm.runInContext('Object.keys(ESC_ESCALAS)', ctxB);
  let okFechadas = 0, okAbertas = 0;
  codigos.forEach(cod => {
    const hF = ctxB.profCadeadoHtml_(cod, false);
    const hA = ctxB.profCadeadoHtml_(cod, true);
    const mLblF = /aria-label="([^"]+)"/.exec(hF);
    const mLblA = /aria-label="([^"]+)"/.exec(hA);
    if (mLblF && mLblF[1].startsWith('Fechada — abrir ') && hF.includes('Fechada</button>')) okFechadas++;
    if (mLblA && mLblA[1].startsWith('Aberta — fechar ') && hA.includes('Aberta</button>')) okAbertas++;
  });
  ok('B6. WCAG 2.5.3 Label in Name em 40/40 escalas de ESC_ESCALAS (Fechada/Aberta)',
    codigos.length === 40 && okFechadas === 40 && okAbertas === 40,
    { total: codigos.length, okFechadas, okAbertas });

  const htmlFin = ctxB.finPacCorpoHtml_();
  ok('B7. finPacCorpoHtml_ associa <label class="fin-opcao" for="..."> aos rádios finPacModo_*, finPacPagador_* e finPacRecibo_*',
    htmlFin.includes('for="finPacModo_0"') && htmlFin.includes('id="finPacModo_0"') &&
    htmlFin.includes('for="finPacPagador_0"') && htmlFin.includes('id="finPacPagador_0"') &&
    htmlFin.includes('for="finPacRecibo_0"') && htmlFin.includes('id="finPacRecibo_0"'));
});

/* ============================================================
   C. FRENTE 2 (OS-UX-02) — PILHA 1:1 VMC_OVERLAY_STACK, INERT E FOCO
   ============================================================ */
tenta('C. Frente 2 (OS-UX-02 — VMC_OVERLAY_STACK)', () => {
  // Conferir que não restam listeners dispersos duplicados de Escape fora do despachante central
  const idxEscListeners = [];
  linhasHtml.forEach((l, i) => {
    if (/document\.addEventListener\(\s*['"]keydown['"]/.test(l)) {
      const trecho = linhasHtml.slice(i, i + 8).join('\n');
      if (/Escape/.test(trecho)) idxEscListeners.push(i + 1);
    }
  });
  ok('C1. Consolidados os listeners globais de Escape em 1 par único (capture + bubble)',
    idxEscListeners.length === 2,
    idxEscListeners);

  // Simular árvore DOM real (body > [#topbar, #loadingOverlay, #sairFolha, div.app > [#sec-prof-paciente, #pacEdModal, #rrSubmodalInterpretar]])
  function criarNo(id, tag, classes, preservarCaseTag) {
    const el = {
      id: id || '',
      tagName: preservarCaseTag ? String(tag || 'div') : (tag || 'DIV').toUpperCase(),
      hidden: false,
      inert: false,
      disabled: false,
      isConnected: true,
      parentElement: null,
      children: [],
      attrs: {},
      _classes: new Set(classes || []),
      classList: null,
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      removeAttribute(k) { delete this.attrs[k]; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
      getClientRects() { return this.hidden ? [] : [{ width: 48, height: 44 }]; },
      contains(other) {
        if (!other) return false;
        if (other === this) return true;
        return this.children.some(c => c.contains(other));
      },
      closest(sel) {
        if (sel === '[inert]') {
          for (let cur = this; cur; cur = cur.parentElement) if (cur.inert) return cur;
          return null;
        }
        if (sel === '.hidden') {
          for (let cur = this; cur; cur = cur.parentElement) if (cur._classes.has('hidden')) return cur;
          return null;
        }
        return null;
      },
      focus() {
        if (this.closest('[inert]')) return; // Comportamento real do HTML inert: ignora focus()
        docSim.activeElement = this;
      },
      querySelectorAll(sel) {
        const res = [];
        const walk = n => {
          n.children.forEach(c => {
            if (sel.includes('button') && c.tagName === 'BUTTON' && !c.disabled) res.push(c);
            walk(c);
          });
        };
        walk(this);
        return res;
      },
      querySelector() { return this.children[0] || null; },
      appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
    };
    el.classList = {
      add: c => el._classes.add(c),
      remove: c => el._classes.delete(c),
      contains: c => el._classes.has(c)
    };
    return el;
  }

  const body = criarNo('body', 'BODY');
  const svgSprite = body.appendChild(criarNo('svgSpriteGlobal', 'svg', [], true));
  const topbar = body.appendChild(criarNo('topbar', 'HEADER'));
  const loadingOv = body.appendChild(criarNo('loadingOverlay', 'DIV'));
  const sairFolha = body.appendChild(criarNo('sairFolha', 'DIV', ['folha-scrim']));
  const btnSairCont = sairFolha.appendChild(criarNo('sairFolhaContinuar', 'BUTTON'));
  const app = body.appendChild(criarNo('conteudoPrincipal', 'DIV', ['app']));
  const secPac = app.appendChild(criarNo('sec-prof-paciente', 'DIV', ['section', 'active']));
  const btnEditar = secPac.appendChild(criarNo('btnAbrirEdicaoPac', 'BUTTON'));
  const pacEdModal = app.appendChild(criarNo('pacEdModal', 'DIV', ['p5-modal-overlay']));
  const btnFecharEd = pacEdModal.appendChild(criarNo('btnFecharEd', 'BUTTON'));
  const btnAbrirSub = pacEdModal.appendChild(criarNo('btnAbrirSub', 'BUTTON'));
  const rrSub = app.appendChild(criarNo('rrSubmodalInterpretar', 'DIV', ['rr-submodal-overlay']));
  const btnFecharSub = rrSub.appendChild(criarNo('btnFecharSub', 'BUTTON'));

  const porId = {};
  [body, topbar, loadingOv, sairFolha, btnSairCont, app, secPac, btnEditar, pacEdModal, btnFecharEd, btnAbrirSub, rrSub, btnFecharSub].forEach(n => { if (n.id) porId[n.id] = n; });

  const docSim = {
    body,
    documentElement: criarNo('html', 'HTML'),
    activeElement: btnEditar,
    getElementById: id => porId[id] || null,
    addEventListener: () => {},
    querySelectorAll(sel) {
      if (sel.includes('data-vmc-inert')) {
        const out = [];
        const walk = n => { if (n.getAttribute('data-vmc-inert') === '1' || n.getAttribute('data-sair-inert') === '1') out.push(n); n.children.forEach(walk); };
        walk(body);
        return out;
      }
      return [];
    },
    querySelector() { return null; }
  };

  const blocoOnda1 = extrairBlocoEntre('var VMC_OVERLAY_STACK = [];', '/* ---- OS-UX-03: Roteador History API Opaco');
  const ctxC = vm.createContext({
    document: docSim,
    window: { addEventListener: () => {}, crypto: { randomUUID: () => crypto.randomUUID() } },
    requestAnimationFrame: fn => fn(),
    CSS: { escape: s => s },
    pacEdFechar: () => pacEdModal.classList.remove('show'),
    rrFecharSubmodalInterpretar_: () => rrSub.classList.remove('show'),
    sairModalFechar: () => sairFolha.classList.remove('show'),
  });
  vm.runInContext(blocoOnda1, ctxC);

  // 1. Abrir #pacEdModal a partir de btnEditar
  pacEdModal.classList.add('show');
  ctxC.vmcOverlayAbrir_('pacEdModal', btnEditar);
  ok('C2. Abrir #pacEdModal aplica inert em #topbar e #sec-prof-paciente, mantendo div.app e #pacEdModal ativos',
    topbar.inert === true && secPac.inert === true && app.inert === false && pacEdModal.inert === false && loadingOv.inert === false && docSim.activeElement === btnFecharEd);

  // 2. Empilhar #rrSubmodalInterpretar sobre #pacEdModal a partir de btnAbrirSub
  docSim.activeElement = btnAbrirSub;
  rrSub.classList.add('show');
  ctxC.vmcOverlayAbrir_('rrSubmodalInterpretar', btnAbrirSub);
  ok('C3. Empilhar submodal torna #pacEdModal inert enquanto o submodal está no topo',
    pacEdModal.inert === true && rrSub.inert === false && docSim.activeElement === btnFecharSub);

  // 3. Fechar topo 1:1 (fecha apenas #rrSubmodalInterpretar e devolve foco a btnAbrirSub)
  ctxC.vmcOverlayFecharTopo_();
  ok('C4. vmcOverlayFecharTopo_() fecha 1:1 só o submodal, desbloqueia #pacEdModal e restaura foco em btnAbrirSub',
    !rrSub.classList.contains('show') && pacEdModal.classList.contains('show') &&
    pacEdModal.inert === false && secPac.inert === true && docSim.activeElement === btnAbrirSub);

  // 4. Fechar #pacEdModal (segundo toque 1:1) e restaurar foco exato a btnEditar com 0 inert residual
  ctxC.vmcOverlayFecharTopo_();
  ok('C5. Segundo fechamento 1:1 fecha #pacEdModal, zera 100% dos inert e restaura foco em btnEditar',
    !pacEdModal.classList.contains('show') && topbar.inert === false && secPac.inert === false &&
    app.inert === false && docSim.activeElement === btnEditar);

  // 5. Fechamento por caminho legado (.classList.remove('show')) nunca deixa a tela inert
  pacEdModal.classList.add('show');
  ctxC.vmcOverlayAbrir_('pacEdModal', btnEditar);
  pacEdModal.classList.remove('show');
  ctxC.vmcOverlayReconciliarFechamentosSincrono_();
  ok('C6. Reconciliação após fechamento legado remove todo inert residual e devolve foco ao acionador',
    topbar.inert === false && secPac.inert === false && docSim.activeElement === btnEditar);

  // 6. Em HTML5, <svg>.tagName é 'svg' minúsculo: jamais deve receber inert quando overlay filho de body abre
  sairFolha.classList.add('show');
  ctxC.vmcOverlayAbrir_('sairFolha', btnEditar);
  const svgPermaneceuAtivo = svgSprite.inert === false && app.inert === true;
  sairFolha.classList.remove('show');
  ctxC.vmcOverlayReconciliarFechamentosSincrono_();
  ok('C7. vmcOverlaySincronizarInert_ preserva <svg> com tagName minúsculo HTML5 sem inert',
    svgPermaneceuAtivo && app.inert === false);

  // 7. VAC-026 (P1): Carga fresca de PRT (sem jamais chamar prtEnvioZerar_()) inicia turnoEditIdx === -1 e retorna camada vazia ''
  const blocoPrtDecl = extrairBlocoEntre('var PRT = {', 'var PRT_DIAS_ANTES =');
  let secFresca = 'sec-anamnese';
  const ctxPrtFresco = vm.createContext({
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    window: { addEventListener: () => {}, crypto: { randomUUID: () => crypto.randomUUID() } },
    secaoAtivaId: () => secFresca,
    requestAnimationFrame: fn => fn(),
    CSS: { escape: s => s }
  });
  vm.runInContext(blocoPrtDecl + '\n' + blocoOnda1, ctxPrtFresco);
  const turnoInicial = vm.runInContext('PRT.envio.turnoEditIdx', ctxPrtFresco);
  const camadaFrescaAnam = ctxPrtFresco.vmcQualCamadaAbertaAcimaFoco_(null);
  vm.runInContext('PRT.envio.turnoEditIdx = 2;', ctxPrtFresco);
  const camadaForaDoPrt = ctxPrtFresco.vmcQualCamadaAbertaAcimaFoco_(null);
  secFresca = 'sec-prof-prontuario';
  const camadaDentroDoPrt = ctxPrtFresco.vmcQualCamadaAbertaAcimaFoco_(null);
  ok('C8. VAC-026: Carga fresca de PRT inicia turnoEditIdx === -1, retorna camada "" na Anamnese e exige sec-prof-prontuario ativa para prt_turno',
    turnoInicial === -1 && camadaFrescaAnam === '' && camadaForaDoPrt === '' && camadaDentroDoPrt === 'prt_turno',
    { turnoInicial, camadaFrescaAnam, camadaForaDoPrt, camadaDentroDoPrt });
});

/* ============================================================
   D. FRENTE 3 (OS-UX-03) — VMC_NAV_MEM, RETORNO 1 CLIQUE E VMC_ROUTER OPACO
   ============================================================ */
tenta('D. Frente 3 (OS-UX-03 — VMC_NAV_MEM e VMC_ROUTER)', () => {
  const blocoNav = extrairBlocoEntre('var PROF_ORIGEM_PACIENTE =', 'var PROF_ATUALIZACOES_DIAS =');
  const blocoRouter = extrairBlocoEntre('/* ---- OS-UX-03: Roteador History API Opaco', '/* ---- OS-UX-04: Rascunho Contínuo 450 ms');

  const histLog = [];
  let histStateAtual = null;
  let secAtual = 'sec-login';
  let sessaoProf = null;
  let scrollYAtual = 0;

  const ctxD = vm.createContext({
    Map,
    window: {
      scrollY: 0,
      pageYOffset: 0,
      scrollTo: (_x, y) => { scrollYAtual = typeof _x === 'object' ? (_x.top || 0) : y; },
      addEventListener: () => {}
    },
    document: { getElementById: () => null },
    history: {
      pushState(st, _t, url) { histStateAtual = st; histLog.push({ op: 'push', st, url }); },
      replaceState(st, _t, url) { histStateAtual = st; histLog.push({ op: 'replace', st, url }); },
      back() { histLog.push({ op: 'back' }); }
    },
    Promise,
    vmcNovoIdEnvio_: () => crypto.randomUUID(),
    vmcOverlayTopoAtivoEl_: () => null,
    vmcOverlayEstaAbertoDom_: () => false,
    vmcRascElegivelContinuo_: () => false,
    vmcRascFlushLocalAgora_: () => false,
    secaoAtivaId: () => secAtual,
    abrirSecao: id => { const ant = secAtual; secAtual = id; ctxD.vmcRouterAoAbrirSecao_(id, ant); },
    carregarSessao: () => null,
    fluxoRegistroTelas: () => ['sec-auto-passo1', 'sec-auto-emo-a'],
    fluxoEmAndamento: () => false,
    vmcQualCamadaAbertaAcimaFoco_: () => '',
    vmcFecharCamadaInternaEscape_: () => false,
    vmcFecharSobreposicoes_: () => {},
    confirmarSaida: fn => fn(),
    profVoltarDashboard: () => { secAtual = ctxD.VMC_NAV_MEM.origemPaciente.secao; },
    prtVoltarLista_: () => { secAtual = ctxD.PRT.origemDiretaSecao; ctxD.PRT.origemDiretaSecao = ''; },
    profAbrirPaciente: () => {},
    finRender_: () => {},
    setTimeout: fn => fn(),
    PROF_SESSAO: null,
    PROF_PACIENTE_SEL: null,
    FIN: { aba: 'recibos' },
    PRT: { origemDiretaSecao: '', origemDiretaScrollY: 0 },
    REG_EDICAO: null,
    PROF_FLUXO: null,
    ANAM_STATE: { editando: false },
    ESC_STATE: { escalaAtual: null, respostas: {} }
  });
  Object.defineProperty(ctxD, 'PROF_SESSAO', { get: () => sessaoProf, set: v => { sessaoProf = v; } });

  vm.runInContext(blocoNav + '\n' + blocoRouter, ctxD);

  ok('D1. VMC_ORIGENS_PROF_PERMITIDAS cobre as 9 telas profissionais (incluindo financeiro e copiloto)',
    ['sec-prof-dashboard', 'sec-prof-pacientes', 'sec-prof-sessoes', 'sec-prof-biblioteca',
     'sec-prof-agenda-cal', 'sec-prof-financeiro', 'sec-prof-copiloto', 'sec-prof-gas', 'sec-prof-quadros']
      .every(s => ctxD.VMC_ORIGENS_PROF_PERMITIDAS.includes(s)));

  secAtual = 'sec-prof-financeiro';
  ctxD.window.scrollY = 340;
  ctxD.FIN.aba = 'recibos';
  ctxD.vmcRegistrarOrigemPaciente_();
  ok('D2. vmcRegistrarOrigemPaciente_ memoriza sec-prof-financeiro + FIN.aba === recibos + scrollY',
    ctxD.VMC_NAV_MEM.origemPaciente &&
    ctxD.VMC_NAV_MEM.origemPaciente.secao === 'sec-prof-financeiro' &&
    ctxD.VMC_NAV_MEM.origemPaciente.finAba === 'recibos' &&
    ctxD.VMC_NAV_MEM.origemPaciente.scrollY === 340,
    ctxD.VMC_NAV_MEM.origemPaciente);

  // Inicializar roteador, autenticar profissional e navegar
  secAtual = 'sec-login';
  ctxD.vmcRouterInit_();
  sessaoProf = { sigla: 'VMC', token: 'tok' };
  const nonceLogin = (() => { ctxD.vmcRouterResetarSessao_('sec-prof-dashboard'); return ctxD.VMC_NONCE_CARGA; })();
  ctxD.abrirSecao('sec-prof-dashboard');
  ctxD.PROF_PACIENTE_SEL = { sigla: 'P01' };
  ctxD.abrirSecao('sec-prof-sessoes');
  ctxD.abrirSecao('sec-prof-prontuario');

  const todosOpacos = histLog.every(e => {
    const s = JSON.stringify(e.st || {});
    return !e.url && !s.includes('P01') && !s.includes('sec-prof') && Object.keys(e.st || {}).sort().join(',') === 'idx,vmcNonce';
  });
  ok('D3. Zero-PII em history.state e zero alteração de URL/hash em todas as transições de VMC_ROUTER',
    todosOpacos && histLog.length >= 3,
    histLog);

  // Simular logout -> invalida VMC_NONCE_CARGA -> popstate antigo mantém em #sec-login
  sessaoProf = null;
  ctxD.PROF_PACIENTE_SEL = null;
  ctxD.vmcRouterResetarSessao_('sec-login');
  secAtual = 'sec-login';
  ctxD.vmcRouterOnPopstate_({ state: { vmcNonce: nonceLogin, idx: 2 } });
  ok('D4. Pós-logout, popstate com vmcNonce da sessão encerrada permanece bloqueado em #sec-login',
    ctxD.VMC_NONCE_CARGA !== nonceLogin && secAtual === 'sec-login' && histStateAtual.idx === 0);

  // Verificar retorno direto em 1 clique e botão #prtBtnVerFicha no código real de prtVoltarLista_ / prtSessaoHtml_
  ok('D5. prtSessaoHtml_ expõe #prtBtnVerFicha condicional a PRT.origemDiretaSecao e prtVoltarLista_ retorna em 1 clique',
    html.includes('id="prtBtnVerFicha"') &&
    html.includes('onclick="prtIrFichaPaciente_()"') &&
    html.includes('if (!(opcoes && opcoes.manterLista) && PRT.origemDiretaSecao)'));

  // Testar idx === 0 modal aberto + fechado por Escape (remove entrada fantasma) e rearme de sentinela
  sessaoProf = { sigla: 'VMC', token: 'tok' };
  ctxD.vmcRouterResetarSessao_('sec-prof-dashboard');
  secAtual = 'sec-prof-dashboard';
  const backsAntes = histLog.filter(x => x.op === 'back').length;
  ctxD.vmcRouterAoAbrirOverlay_('ageModal');
  const idxAposAbrirOv = ctxD.VMC_ROUTER.idxAtual;
  ctxD.vmcRouterAoFecharOverlay_('ageModal');
  // Microtask dispara history.back() com silenciarPopstateDeIdx === idxAposAbrirOv
  return Promise.resolve().then(() => {
    const backsDepois = histLog.filter(x => x.op === 'back').length;
    const silenciandoIdx = ctxD.VMC_ROUTER.silenciarPopstateDeIdx;
    ctxD.vmcRouterOnPopstate_({ state: { vmcNonce: ctxD.VMC_NONCE_CARGA, idx: 0 } });
    const voltouIdxZero = ctxD.VMC_ROUTER.idxAtual === 0 && ctxD.VMC_ROUTER.silenciarPopstateDeIdx === -1;

    // Testar sentinela sujoNoDom no 1º input e rearme após fechar #sairFolha
    secAtual = 'sec-anamnese';
    ctxD.abrirSecao('sec-anamnese');
    ctxD.VMC_ROUTER.sujoNoDom = true;
    ctxD.vmcRouterArmarSentinelaFluxo_();
    const sentinela1 = ctxD.VMC_ROUTER.sentinelaAtiva === true;
    let abriuConfirmarSaida = 0;
    ctxD.confirmarSaida = () => { abriuConfirmarSaida++; ctxD.vmcRouterAoAbrirOverlay_('sairFolha'); };
    ctxD.vmcRouterOnPopstate_({ state: { vmcNonce: ctxD.VMC_NONCE_CARGA, idx: 1 } });
    // Fechar sairFolha permanecendo no formulário -> rearma sentinela substituindo slot de overlay fechado via replaceState
    ctxD.vmcRouterAoFecharOverlay_('sairFolha');
    ctxD.vmcRouterArmarSentinelaFluxo_();
    const sentinela2 = ctxD.VMC_ROUTER.sentinelaAtiva === true;
    ctxD.vmcRouterOnPopstate_({ state: { vmcNonce: ctxD.VMC_NONCE_CARGA, idx: 1 } });

    ok('D6. VAC-026: Modal fechado em idx === 0 limpa entrada fantasma e sentinela rearma abrindo #sairFolha no 1º e no 2º Back',
      idxAposAbrirOv === 1 && backsDepois === backsAntes + 1 && silenciandoIdx === 1 && voltouIdxZero &&
      sentinela1 && sentinela2 && abriuConfirmarSaida === 2,
      { idxAposAbrirOv, backsAntes, backsDepois, silenciandoIdx, voltouIdxZero, sentinela1, sentinela2, abriuConfirmarSaida });
  });
});

/* ============================================================
   E. FRENTE 4 (OS-UX-04) — RASCUNHO 450 MS WHITELIST, 0 LOCALSTORAGE E SERVIDOR
   ============================================================ */
tenta('E. Frente 4 (OS-UX-04 — Rascunho 450 ms + Whitelist + Servidor)', () => {
  // Confirmar estaticamente que localStorage só é escrito para preferências puras de UI (vmc_tema e vmc_cal_lat_recolhida)
  const escritasLocalStorage = html.match(/localStorage\.setItem\([^)]+\)/g) || [];
  ok('E1. Zero escrita clínica em localStorage em todo o index-dev.html (apenas vmc_tema e vmc_cal_lat_recolhida)',
    escritasLocalStorage.length > 0 && escritasLocalStorage.every(x => x.includes("'vmc_tema'") || x.includes("'vmc_cal_lat_recolhida'")),
    escritasLocalStorage);

  const blocoRasc450 = extrairBlocoEntre('/* ---- OS-UX-04: Rascunho Contínuo 450 ms', '/* Fim do Pacote 21.8.2');
  const sessionMem = {};
  const ctxE = vm.createContext({
    Set,
    Date,
    setTimeout: () => 1,
    clearTimeout: () => {},
    document: {
      visibilityState: 'visible',
      addEventListener: () => {},
      querySelectorAll: sel => sel === '[data-grupo]'
        ? [{ getAttribute: () => 'neg_emo_ansiedade' }, { getAttribute: () => 'neg_emo_tristeza' }]
        : []
    },
    window: { addEventListener: () => {} },
    sessionStorage: {
      getItem: k => Object.prototype.hasOwnProperty.call(sessionMem, k) ? sessionMem[k] : null,
      setItem: (k, v) => { sessionMem[k] = String(v); },
      removeItem: k => { delete sessionMem[k]; }
    },
    PROF_FLUXO: null,
    REG_EDICAO: null,
    PROF_SESSAO: null,
    ANAM_STATE: { modoConsulta: false, editando: false, passoAtual: 2, numPessoasConfianca: 1 },
    AUTO_STATE: { dados: {}, preenchido: {}, seqNegAtual: 1, seqPosAtual: 0, primeiraVezNeg: false, primeiraVezPos: false, tipoAtual: 'neg', etapaAtual: 'sec-auto-emo-a' },
    AUTO_RASCUNHO_KEY: 'automon_rascunho_v4',
    AUTO_VERSAO: 4,
    vmcSiglaSessao_: () => 'P01',
    carregarSessao: () => ({ sigla: 'P01', token: 'tok' }),
    secaoAtivaId: () => 'sec-anamnese',
    fluxoRegistroTelas: () => ['sec-auto-passo1', 'sec-auto-emo-a'],
    salvarRascunho: () => {},
    autoColetarSecaoAtiva: () => {},
    autoSalvarRascunho: () => {},
    autoCarregarRascunho: () => null,
    autoHidratarFormulario: () => {},
    rascDoFluxoAtivo_: () => null,
    rascSalvarNoServidor_: () => {},
    vmcRouterSecaoEmFluxoProtegido_: () => true,
    fluxoEmAndamento: () => true,
    vmcRouterArmarSentinelaFluxo_: () => {}
  });
  vm.runInContext(blocoRasc450, ctxE);

  const filtradoAnam = ctxE.vmcAnamFiltrarCamposPermitidos_({
    psicoterapia_anterior: 'Sim',
    tratamentos_anteriores: 'TCC por 8 meses',
    medicacao_psico_sem_status: 'Sertralina',
    token_secreto: 'NAO_PODE',
    senha_atual: '12345678',
    campo_intruso: 'LIXO'
  });
  ok('E2. Whitelist de Anamnese preserva campos clínicos parciais do Passo 2 e bloqueia chaves intrusas/credenciais',
    filtradoAnam.psicoterapia_anterior === 'Sim' &&
    filtradoAnam.tratamentos_anteriores === 'TCC por 8 meses' &&
    filtradoAnam.medicacao_psico_sem_status === 'Sertralina' &&
    Object.keys(filtradoAnam).length === 3,
    filtradoAnam);

  const filtradoAuto = ctxE.vmcAutoFiltrarCamposPermitidos_({
    humor_nivel: 2,
    humor_observacoes: 'Tensão antes de reunião',
    neg_emo_ansiedade: 'Ansioso:4 | Preocupado',
    token: 'NAO_PODE',
    extra_dom: 'BLOQUEADO'
  });
  ok('E3. Whitelist de Automonitoramento preserva Etapa 2 parcial e bloqueia chaves fora do schema/[data-grupo]',
    filtradoAuto.humor_nivel === 2 &&
    filtradoAuto.neg_emo_ansiedade === 'Ansioso:4 | Preocupado' &&
    Object.keys(filtradoAuto).length === 3,
    filtradoAuto);

  ok('E4. vmcRascElegivelContinuo_ ativo para paciente autenticado em Passo 2 da Anamnese',
    ctxE.vmcRascElegivelContinuo_() === true);

  ctxE.PROF_FLUXO = { sigla: 'P01' };
  const blqProfFluxo = ctxE.vmcRascElegivelContinuo_();
  ctxE.PROF_FLUXO = null;
  ctxE.REG_EDICAO = { idx: 0 };
  const blqRegEdicao = ctxE.vmcRascElegivelContinuo_();
  ctxE.REG_EDICAO = null;
  ok('E5. Rascunho contínuo 450 ms estritamente bloqueado quando PROF_FLUXO !== null ou REG_EDICAO !== null',
    blqProfFluxo === false && blqRegEdicao === false);

  // Round-trip real com salvarRascunho / lerRascunhos no Código.js (incluindo proteção _celulaTexto_ e passo parcial)
  const pac = h.novoPaciente('Caso P1 Onda 1', 'p94@exemplo.test');
  const linPac = h.linhaDe(h.abaPac, 'sigla', pac);
  const hPac = S("gerarHashSenha('SenhaForte123!')");
  h.abaPac.getRange(linPac, h.cab(h.abaPac).indexOf('senha_hash') + 1).setValue(hPac);
  S(`_gravarAceitePolitica_('${pac}', 'PROF_NP'); _memoZerar_();`);
  const tokPac = h.cracha('paciente', pac, 'PROF_NP', hPac);
  const rSaveAnam = h.post({
    acao: 'salvarRascunho',
    token: tokPac,
    tipo: 'anamnese',
    dados: { sigla: pac, passo: 2, numPessoasConfianca: 1, dados: filtradoAnam }
  });
  const rSaveAuto = h.post({
    acao: 'salvarRascunho',
    token: tokPac,
    tipo: 'auto_negativo',
    dados: { sigla: pac, tipo: 'neg', etapa: 'sec-auto-emo-a', dados: filtradoAuto }
  });
  const rLer = h.post({ acao: 'lerRascunhos', token: tokPac });
  ok('E6. Round-trip real salvarRascunho + lerRascunhos no Código.js persiste Passo 2 e Etapa 2 parciais',
    rSaveAnam.ok === true && rSaveAuto.ok === true &&
    rLer.ok === true && Array.isArray(rLer.rascunhos) && rLer.rascunhos.length === 2 &&
    rLer.rascunhos.some(x => x.tipo === 'anamnese' && x.dados.passo === 2 && x.dados.dados.tratamentos_anteriores === 'TCC por 8 meses') &&
    rLer.rascunhos.some(x => x.tipo === 'auto_negativo' && x.dados.etapa === 'sec-auto-emo-a' && x.dados.dados.neg_emo_ansiedade === 'Ansioso:4 | Preocupado'),
    rLer);
});

Promise.resolve().then(() => Promise.resolve()).then(() => {
  console.log('\nResultado: ' + (passo - falhas) + '/' + passo + ' provas OK · falhas = ' + falhas);
  process.exit(falhas ? 1 : 0);
});
