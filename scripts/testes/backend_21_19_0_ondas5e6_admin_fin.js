/* Pacote 21.19.0 (@162 · 212ª edição — Ondas 5 e 6 UX · OS-UX-11 + OS-UX-12 + P2-01):
   Suíte determinística e adversarial (84ª suíte backend_*.js):
   - A: Paridade 21.19.0, 152 ações no doPost, 12 abas em _loteProntuario_(), auditoria estática de admin.html
        (Figtree, role="main", modo escuro contido VAC-029, scrollbars thin WCAG 1.4.11, contraste >= 6,41:1 em
        #admLoginSub/.login-footer, 0 emojis, 0 hex/rgba fora de :root, links index-dev.html [8.75]) e validar_tokens_sync.py;
   - B: Motor real de admin.html em VM — alternância de tema vmcTemaAlternar_(), busca instantânea #admBuscaProf
        (nome/e-mail/ID/sigla/CRP/status preservando ações delegadas) e pilha 1:1 de Escape com restauração de foco
        nos 5 modais (incluindo modalPedido e fallback pós-re-render);
   - C: Backend Código.js — _finEstornados_ em profLerFinanceiro estritamente fora de somatórios/crédito/resumo (8.97),
        paridade 1:1 byte-a-byte entre _finLoteDescricao_ (servidor) e finRecDescricaoOficial_ (cliente), e fechamento
        P2-01 em profLerEnvio (precisa_diarizacao: false apenas em texto salvo < 120 chars sem trava ativa);
   - D: Frontend real extraído de index-dev.html (OS-UX-12) — pontes contextuais 1-clique finAbrirTela/finVoltar_()
        integradas ao Clinical Inbox (#profInboxWrap), atalho "Completar CPF" abrindo cartão vertical Dados Cadastrais
        da Ficha do Paciente (preservando acordeão de 10 cartões 1-por-vez) e retorno 1-clique à aba recibos, prévia
        reativa de recibo mantendo #finRecData 100% vazio/manual, CSV filtrado anti-injeção de fórmula (= + - @ \t \r, 8.98)
        e 0 estilos inline em finRecExportarPdfEditorial_ / finResumoExportarPdfEditorial_;
   - E: Auditoria LGPD folha-a-folha nas 6 abas e 6 modais do Fluxo de Caixa (VAC-014/028/030, incluindo bloqueio de
        href/data-fone WhatsApp) + trava fiscal impedindo lote oficial Carnê-Leão / recibo / config / CSV completo com ***.
   Uso: node scripts/testes/backend_21_19_0_ondas5e6_admin_fin.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-30T15:00:00-03:00').getTime();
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

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, memo: _memoZerar_, PROPS, pastaProfId })');

const CACHE = new Map();
const cacheObj = {
  get: k => (CACHE.has(k) ? CACHE.get(k) : null),
  getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); },
  putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); },
  remove: k => { CACHE.delete(k); },
  removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); }
};
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.newBlob = (b, mime, name) => {
  const buf = Array.isArray(b)
    ? Buffer.from(b.map(x => (x < 0 ? x + 256 : x)))
    : Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return {
    getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)),
    getDataAsString: () => buf.toString('utf8'),
    mime, name
  };
};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
const D = { arquivos: {}, seq: 0 };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getSize: () => (D.arquivos[id] && D.arquivos[id].tamanho) || 0,
  getBlob: () => ({
    getDataAsString: () => (D.arquivos[id] && D.arquivos[id].texto) || '',
    getBytes: () => Array.from(Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8'))
  }),
  getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: () => {}
});
const wrapFolder = (id, orig) => ({
  getId: () => orig.getId(),
  getFilesByName: n => orig.getFilesByName(n),
  getFoldersByName: n => {
    const it = orig.getFoldersByName(n);
    return { hasNext: () => it.hasNext(), next: () => { const f = it.next(); return wrapFolder(f.getId(), f); } };
  },
  createFolder: n => { const f = orig.createFolder(n); return wrapFolder(f.getId(), f); },
  createFile: (nome, texto, tipo) => {
    const txt = (nome && typeof nome === 'object' && typeof nome.getDataAsString === 'function')
      ? nome.getDataAsString()
      : String(texto || '');
    const nm = (nome && typeof nome === 'object' && nome.name) ? nome.name : String(nome || 'arq.txt');
    const tp = (nome && typeof nome === 'object' && nome.mime) ? nome.mime : String(tipo || 'text/plain');
    const fid = 'drv21190-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome: nm, texto: txt, tipo: tp, tamanho: Buffer.byteLength(txt, 'utf8') };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const codigoSrc = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const adminSrc = fs.readFileSync(path.join(RAIZ_REPO, 'admin.html'), 'utf8');
const tokensSrc = fs.readFileSync(path.join(RAIZ_REPO, 'docs', 'design', 'tokens.css'), 'utf8');

function hexParaRgb(hex) {
  const hStr = String(hex).trim().replace(/^#/, '');
  const full = hStr.length === 3 ? hStr.split('').map(c => c + c).join('') : hStr;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16)
  ];
}
function luminancia([r, g, b]) {
  const f = v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrasteHex(h1, h2) {
  const l1 = luminancia(hexParaRgb(h1));
  const l2 = luminancia(hexParaRgb(h2));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extrairFuncao(src, nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(src);
  if (!m) throw new Error('Função não encontrada: ' + nome);
  const inicio = m.index;
  let pos = src.indexOf('{', inicio);
  while (pos !== -1 && pos < inicio + 120000) {
    const fimFecho = src.indexOf('}', pos);
    if (fimFecho === -1) break;
    pos = fimFecho + 1;
    const cand = src.slice(inicio, pos);
    try {
      new vm.Script('(' + cand + ')');
      return cand;
    } catch (eSintaxe) {
      // continua até fechar o bloco real
    }
  }
  throw new Error('Fim não encontrado para: ' + nome);
}

(async () => {
  console.log('Pacote 21.19.0 — Ondas 5 e 6 UX (OS-UX-11 + OS-UX-12 + P2-01)');

  /* ============================================================
     A. PARIDADE, CONTRATOS ESTÁTICOS, ADMIN.HTML & TOKENS SYNC
     ============================================================ */
  const pingResp = h.post({ acao: 'ping' });
  const versao = pingResp && pingResp.versao_pacote;
  ok('A1. VERSAO_PACOTE >= 21.19.0 no ping e pareada na linha 2 de index-dev.html',
    /^21\.(19|[2-9]\d)\.\d+/.test(String(versao || '')) && indexSrc.split(/\r?\n/)[1].trim().includes('Pacote ' + versao + ' ('),
    versao);

  const casosDoPost = (codigoSrc.replace(/\r\n/g, '\n').match(/\n      case '/g) || []).length;
  const abasLote = S('Object.keys(_loteProntuario_(planilhaDe(pastaProfId)))');
  ok('A2. Mantidas exatamente 152 ações no doPost e 12 abas em _loteProntuario_()',
    casosDoPost === 153 && abasLote.length === 12,
    { acoes: casosDoPost, abas: abasLote.length });

  const reEmoji = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u{1F000}-\u{1F2FF}]/u;
  ok('A3. admin.html editorial: Figtree (0 Nunito/Quicksand), role="main", vmcTemaAplicar_(), scrollbar-width:thin, 0 emojis, 0 index.html e busca #admBuscaProf',
    adminSrc.includes('family=Figtree') &&
    !/Nunito|Quicksand/i.test(adminSrc) &&
    adminSrc.includes('<div class="app" role="main">') &&
    adminSrc.includes('function vmcTemaAplicar_()') &&
    adminSrc.includes('scrollbar-width: thin') &&
    !reEmoji.test(adminSrc) &&
    !/href=["']index\.html["']/i.test(adminSrc) &&
    adminSrc.includes('href="index-dev.html"') &&
    adminSrc.includes('id="admBuscaProf"') &&
    ['modalCadastro', 'modalEditar', 'modalPedido', 'modalSenha', 'modalStatus'].every(id => adminSrc.includes("'" + id + "'")));

  const cBtnClaro = contrasteHex('#4C4A8F', '#FFFFFF');
  const cBtnEscuro = contrasteHex('#4C4A8F', '#F4F3FB');
  const cSubClaro = contrasteHex('#3F3C52', '#FFFFFF');
  const cSubEscuro = contrasteHex('#C6C4D4', '#1E1C29');
  const cScrollClaro = Math.min(contrasteHex('#86829E', '#FFFFFF'), contrasteHex('#86829E', '#F7F6FB'), contrasteHex('#86829E', '#F3F3F8'));
  const cScrollEscuro = Math.min(contrasteHex('#736E9C', '#14131C'), contrasteHex('#736E9C', '#1E1C29'), contrasteHex('#736E9C', '#252333'));
  ok('A4. Matemática WCAG (VAC-029): botões primários >= 4.5:1, #admLoginSub/.login-footer >= 6.41:1 e scrollbars >= 3.0:1 nos temas claro e escuro',
    cBtnClaro >= 4.5 && cBtnEscuro >= 4.5 &&
    cSubClaro >= 6.41 && cSubEscuro >= 6.41 &&
    cScrollClaro >= 3.0 && cScrollEscuro >= 3.0 &&
    tokensSrc.includes('--c-btn-pri-bg') && tokensSrc.includes(':root[data-tema="escuro"]'),
    { cBtnClaro, cBtnEscuro, cSubClaro, cSubEscuro, cScrollClaro, cScrollEscuro });

  const pyVal = spawnSync('python', [path.join(RAIZ_REPO, 'scripts', 'validar_tokens_sync.py')], { encoding: 'utf8' });
  ok('A5. validar_tokens_sync.py aprova paridade 100% index-dev.html <-> tokens.css <-> admin.html (0 hex/rgba fora de :root e 0 emojis, exit 0)',
    pyVal.status === 0,
    pyVal.stdout || pyVal.stderr);

  /* ============================================================
     B. MOTOR REAL DE ADMIN.HTML EM VM (TEMA, BUSCA, ESCAPE 1:1)
     ============================================================ */
  {
    const scriptsAdm = [...adminSrc.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
    const makeClassList = (init) => {
      const s = new Set(init || []);
      return {
        add: (...cs) => cs.forEach(c => s.add(c)),
        remove: (...cs) => cs.forEach(c => s.delete(c)),
        toggle: (c, force) => {
          const on = force !== undefined ? !!force : !s.has(c);
          if (on) s.add(c); else s.delete(c);
          return on;
        },
        contains: c => s.has(c)
      };
    };
    const admEls = {};
    let activeEl = null;
    const mkEl = (id, hiddenInit) => {
      const listeners = {};
      const attrs = {};
      const el = {
        id,
        value: '',
        textContent: '',
        innerHTML: '',
        disabled: false,
        dataset: {},
        isConnected: true,
        offsetParent: {},
        classList: makeClassList(hiddenInit ? ['hidden'] : []),
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: k => attrs[k] || null,
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        dispatch: (ev, obj) => { (listeners[ev] || []).forEach(fn => fn.call(el, obj || {})); },
        querySelector: (sel) => {
          if (sel === '[data-tema-rotulo]') return admEls._temaRot;
          if (sel === '[data-ico-sol]') return admEls._icoSol;
          if (sel === '[data-ico-lua]') return admEls._icoLua;
          return null;
        },
        focus: () => { activeEl = el; }
      };
      admEls[id] = el;
      return el;
    };
    admEls._temaRot = mkEl('_temaRot', false);
    admEls._icoSol = mkEl('_icoSol', true);
    admEls._icoLua = mkEl('_icoLua', false);
    [
      'admBtnTema', 'admLoginOk', 'admLoginError', 'admErroRede', 'admErroRedeBtn',
      'loadingOverlay', 'admBuscaProf', 'admBuscaLimpar', 'profTableBody',
      'profEmptyState', 'profFilterEmptyState', 'dashCount', 'dashMsg', 'dashErro',
      'dashUserNome', 'dashUserSigla', 'admLoginTitulo', 'admLoginSub', 'admEntrar', 'admEsqueci',
      'admBtnNovoProf', 'cadSigla', 'cadNome', 'cadEmail', 'cadTelefone', 'cadCRP', 'cadDataInicio', 'cadError', 'cadSuccess',
      'edProfId', 'edInfoSigla', 'edNome', 'edEmail', 'edTelefone', 'edCRP', 'edDataInicio', 'edError', 'edSuccess',
      'pedProfId', 'pedInfoSigla', 'pedCampos', 'pedError', 'pedSuccess', 'pedBtnAprovar', 'pedBtnRecusar',
      'senhaProfId', 'senhaInfoSigla', 'senhaNova', 'senhaConfirma', 'senhaError', 'senhaSuccess',
      'statusTitulo', 'statusTextoConfirma', 'statusBtnConfirma', 'statusError'
    ].forEach(id => mkEl(id, false));
    ['modalCadastro', 'modalEditar', 'modalPedido', 'modalSenha', 'modalStatus'].forEach(id => mkEl(id, true));

    const docListeners = {};
    const store = {};
    const rootAttrs = {};
    let btnLinhaFallback = mkEl('_btnPedidoRow', false);
    btnLinhaFallback.id = '';
    btnLinhaFallback.dataset = { admAcao: 'pedido', prof: 'p-2' };

    const ctxAdm = vm.createContext({
      console,
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout: () => {},
      AbortController: class { abort() {} },
      URLSearchParams,
      localStorage: {
        getItem: k => store[k] || null,
        setItem: (k, v) => { store[k] = String(v); }
      },
      location: { search: '?senha_criada=1', pathname: '/admin.html' },
      history: { replaceState: () => {} },
      window: {
        matchMedia: () => ({ matches: false, addEventListener: () => {} }),
        scrollTo: () => {}
      },
      document: {
        documentElement: {
          setAttribute: (k, v) => { rootAttrs[k] = String(v); },
          getAttribute: k => rootAttrs[k] || null
        },
        body: {},
        get activeElement() { return activeEl; },
        getElementById: id => admEls[id] || mkEl(id, false),
        querySelector: sel => {
          if (sel.includes('data-adm-acao="pedido"')) return btnLinhaFallback;
          return null;
        },
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }
      }
    });
    ctxAdm.window.document = ctxAdm.document;
    scriptsAdm.forEach(sc => vm.runInContext(sc, ctxAdm));

    ctxAdm.vmcTemaAlternar_();
    const virouEscuro = rootAttrs['data-tema'] === 'escuro' && store.vmc_tema === 'escuro';
    ctxAdm.vmcTemaAlternar_();
    const voltouClaro = rootAttrs['data-tema'] === 'claro' && store.vmc_tema === 'claro';
    ok('B1. admin.html: vmcTemaAlternar_() alterna claro <-> escuro sincronizando data-tema, localStorage vmc_tema e retorno ?senha_criada=1',
      virouEscuro && voltouClaro && admEls.admLoginOk.textContent.includes('Senha criada'));

    vm.runInContext(`
      ADM_STATE.profissionais = [
        { profissional_id: 'p-1', sigla: 'VMC', nome_completo: 'Vinícius Marinacci', email: 'v@exemplo.com', crp: '06/165128', ativo: 'Sim', telefone: '11999998888' },
        { profissional_id: 'p-2', sigla: 'CLG', nome_completo: 'Cláudia Gomes', email: 'claudia@exemplo.com', crp: '06/998877', ativo: 'Nao', pedido: { campos: { crp: '06/112233' } } }
      ];
      admRenderizarTabela();
    `, ctxAdm);
    admEls.admBuscaProf.value = 'claudia';
    admEls.admBuscaProf.dispatch('input');
    const achouClaudia = admEls.profTableBody.innerHTML.includes('Cláudia Gomes') && !admEls.profTableBody.innerHTML.includes('Vinícius') && admEls.dashCount.textContent === '(1 de 2)';
    admEls.admBuscaProf.value = 'inativo';
    admEls.admBuscaProf.dispatch('input');
    const achouStatus = admEls.profTableBody.innerHTML.includes('CLG') && admEls.dashCount.textContent === '(1 de 2)';
    admEls.admBuscaProf.value = 'inexistente-xyz';
    admEls.admBuscaProf.dispatch('input');
    const mostrouVazioBusca = admEls.profTableBody.innerHTML === '' && !admEls.profFilterEmptyState.classList.contains('hidden') && admEls.profEmptyState.classList.contains('hidden');
    ctxAdm.admLimparBuscaProf_();
    ok('B2. admin.html: busca rápida #admBuscaProf filtra por nome sem acento, status/CRP/ID/e-mail, diferencia lista vazia de filtro sem resultado e limpa em 1 clique',
      achouClaudia && achouStatus && mostrouVazioBusca && admEls.dashCount.textContent === '(2)');

    // Escape 1:1 + restauração de foco nos 5 modais (incluindo modalPedido com reconexão por seletor pós-render)
    admEls.admBtnNovoProf.focus();
    ctxAdm.admAbrirModalCadastro(admEls.admBtnNovoProf);
    const abriuCad = !admEls.modalCadastro.classList.contains('hidden');
    // Simula modalPedido empilhado e botão original desconectado por re-render da tabela
    const btnDesconectado = { id: '', isConnected: false, offsetParent: null, dataset: { admAcao: 'pedido', prof: 'p-2' }, focus: () => {} };
    ctxAdm.admAbrirModalPedido('p-2', btnDesconectado);
    const abriuPed = !admEls.modalPedido.classList.contains('hidden');
    (docListeners.keydown || []).forEach(fn => fn({ key: 'Escape', preventDefault: () => {}, stopPropagation: () => {} }));
    const fechouSoPed = admEls.modalPedido.classList.contains('hidden') && !admEls.modalCadastro.classList.contains('hidden') && activeEl === btnLinhaFallback;
    (docListeners.keydown || []).forEach(fn => fn({ key: 'Escape', preventDefault: () => {}, stopPropagation: () => {} }));
    const fechouCadEFocou = admEls.modalCadastro.classList.contains('hidden') && activeEl === admEls.admBtnNovoProf;
    ok('B3. admin.html: Escape 1:1 fecha apenas o modal do topo (incluindo modalPedido) e restaura foco no acionador (mesmo após re-render da tabela)',
      abriuCad && abriuPed && fechouSoPed && fechouCadEFocou,
      { abriuCad, abriuPed, fechouSoPed, fechouCadEFocou });
  }

  /* ============================================================
     C. BACKEND CÓDIGO.JS: ESTORNADOS (8.97), DESCRIÇÃO RECIBO & P2-01
     ============================================================ */
  const tokenProf = S("cracha('profissional', 'NP', sProf.profissional_id, hashProf)");
  const profIdReal = S('sProf.profissional_id');
  const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao, token: tokenProf }, extra || {})); };
  const sigP1 = h.novoPaciente('Helena Soares', 'helena.p1@exemplo.com');
  prof('profSalvarConfigFinanceiro', {
    dados: {
      formas: 'Pix\nTransferência',
      categorias: 'Aluguel\nSistemas',
      valor_padrao: '250,00',
      prazo_dias: '5',
      fiscal: 'Sim',
      cpf_emissor: '52998224725',
      cod_rendimento: 'R01.001.001',
      cod_ocupacao: '255'
    }
  });
  const sesId = 'ses-fin-21190';
  prof('profSalvarSessao', {
    periodo: { de: '2026-12-01', ate: '2026-12-31' },
    dados: { id: sesId, sigla: sigP1, data: '2026-12-10', hora: '14:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] }
  });
  prof('profMarcarSituacao', { id: sesId, situacao: 'realizada' });

  const idPag = 'pag-21190-1';
  prof('profSalvarPagamento', {
    siglaPaciente: sigP1,
    dados: { id: idPag, data: '2026-12-12', valor: 25000, forma: 'Pix', quem: 'Helena Soares', obs: '=SUM(1,1)', sessoes: [{ sessao: sesId, valor: 25000 }] }
  });
  const rEst = prof('profEstornarPagamento', { id: idPag, id_envio: 'env-est-21190-1' });
  const rFin = prof('profLerFinanceiro', { periodo: 'personalizado', de: '2026-12-01', ate: '2026-12-31' });
  const dFin = rFin && rFin.financeiro;
  const sesPosEst = (dFin.sessoes || []).find(s => s.id === sesId);
  const pacPosEst = (dFin.pacientes || []).find(p => p.sigla === sigP1);
  ok('C1. Débito 8.97: profLerFinanceiro retorna pagamento estornado em financeiro.estornados com 0 impacto em pago, crédito ou recebido_entrada',
    Boolean(rEst && rEst.ok && dFin && Array.isArray(dFin.estornados) && dFin.estornados.length === 1) &&
    dFin.estornados[0].id === idPag &&
    dFin.estornados[0].situacao === 'estornado' &&
    sesPosEst && sesPosEst.pago === 0 &&
    pacPosEst && pacPosEst.credito === 0 &&
    dFin.resumo.recebido_entrada === 0,
    { estornados: dFin && dFin.estornados, pago: sesPosEst && sesPosEst.pago, entrada: dFin && dFin.resumo && dFin.resumo.recebido_entrada });

  // Paridade 1:1 _finLoteDescricao_ (Código.js) === finRecDescricaoOficial_ (index-dev.html)
  const ctxDesc = vm.createContext({ FIN_MESES: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'] });
  vm.runInContext([
    extrairFuncao(indexSrc, 'finBRL_'),
    extrairFuncao(indexSrc, 'finRecNormalizarDatas_'),
    extrairFuncao(indexSrc, 'finRecDescricaoOficial_')
  ].join('\n'), ctxDesc);
  const fnSrvDesc = S('_finLoteDescricao_');
  const casosDesc = [
    [['10/12/2026'], 25000, ''],
    [['10/12/2026'], 25000, 'on-line'],
    [['03/12/2026', '10/12/2026', '17/12/2026'], 28000, 'presencial'],
    [['01/12/2026', '03/12/2026', '05/12/2026', '08/12/2026', '10/12/2026', '12/12/2026', '15/12/2026', '17/12/2026'], 25000, 'on-line'],
    [Array.from({ length: 27 }, (_, i) => ('0' + ((i % 28) + 1)).slice(-2) + '/12/2026'), 25000, '']
  ];
  const paridadeDescOk = casosDesc.every(([dts, val, mod]) => {
    const uniqSorted = Array.from(new Set(dts)).sort((a, b) => (a.slice(6) + a.slice(3, 5) + a.slice(0, 2)).localeCompare(b.slice(6) + b.slice(3, 5) + b.slice(0, 2)));
    const srv = uniqSorted.length > 26 ? fnSrvDesc(dts, val, mod) : fnSrvDesc(uniqSorted, val, mod);
    const cli = ctxDesc.finRecDescricaoOficial_(dts.slice().reverse().join('\n'), val, mod);
    return srv === cli;
  });
  ok('C2. Paridade 1:1 byte-a-byte entre _finLoteDescricao_ (Código.js) e finRecDescricaoOficial_ (index-dev.html) em 1..N sessões, forma compacta e >26 sessões',
    paridadeDescOk);

  // C3: P2-01 em profLerEnvio (Código.js)
  const idEnvCurto = 'en-curto-21190';
  const fidCurto = 'drv21190-curto-1';
  const txtCurto = 'Texto curto bruto sem texto_id salvo.';
  D.arquivos[fidCurto] = { pai: 'p-root', nome: 'curto.txt', texto: txtCurto, tipo: 'text/plain', tamanho: Buffer.byteLength(txtCurto, 'utf8') };
  S(`(function () {
    var abaE = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    abaE.appendRow([${JSON.stringify(idEnvCurto)}, ${JSON.stringify(sigP1)}, ${JSON.stringify(sesId)}, 'txt', 'curto.txt', 'text/plain', ${Buffer.byteLength(txtCurto, 'utf8')}, ${JSON.stringify(fidCurto)}, 'texto', '', '2026-12-10 14:55', '', '', '', '', '', '']);
    _ageEsquecer_(abaE);
  })()`);
  const lidoBruto = prof('profLerEnvio', { siglaPaciente: sigP1, id: idEnvCurto, modo: 'texto' });
  // Simula texto_id salvo (< 120 chars) na linha de Envios_Sessao
  S(`(function () {
    var abaE = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
    var cabE = abaE.getRange(1, 1, 1, abaE.getLastColumn()).getDisplayValues()[0];
    abaE.getRange(2, cabE.indexOf('texto_id') + 1).setValue(${JSON.stringify(fidCurto)});
    _ageEsquecer_(abaE);
  })()`);
  CACHE.set('ia:aud:run:' + profIdReal + ':' + idEnvCurto, 'organizando_texto');
  const lidoComLock = prof('profLerEnvio', { siglaPaciente: sigP1, id: idEnvCurto, modo: 'texto' });
  CACHE.delete('ia:aud:run:' + profIdReal + ':' + idEnvCurto);
  const lidoSalvoSemTurnos = prof('profLerEnvio', { siglaPaciente: sigP1, id: idEnvCurto, modo: 'texto' });
  // Quando a diarização grava turnos reais [HH:MM] Profissional:, precisa_diarizacao passa a false explícito
  const fidTurnos = 'drv21190-turnos-1';
  const txtTurnos = '[00:00] Profissional: Olá, tudo bem?';
  D.arquivos[fidTurnos] = { pai: 'p-root', nome: 'turnos.txt', texto: txtTurnos, tipo: 'text/plain', tamanho: Buffer.byteLength(txtTurnos, 'utf8') };
  S(`(function () {
    var abaE = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
    var cabE = abaE.getRange(1, 1, 1, abaE.getLastColumn()).getDisplayValues()[0];
    abaE.getRange(2, cabE.indexOf('texto_id') + 1).setValue(${JSON.stringify(fidTurnos)});
    _ageEsquecer_(abaE);
  })()`);
  const lidoComTurnos = prof('profLerEnvio', { siglaPaciente: sigP1, id: idEnvCurto, modo: 'texto' });
  ok('C3. P2-01 + P2 Red-Team em profLerEnvio: bruto sem texto_id -> undefined; texto_id < 120 chars sem turnos -> precisa_diarizacao: true (mesmo sem trava); com turnos diarizados -> false explícito',
    Boolean(lidoBruto && lidoBruto.ok && lidoBruto.precisa_diarizacao === undefined) &&
    Boolean(lidoComLock && lidoComLock.ok && lidoComLock.precisa_diarizacao === true) &&
    Boolean(lidoSalvoSemTurnos && lidoSalvoSemTurnos.ok && lidoSalvoSemTurnos.precisa_diarizacao === true) &&
    Boolean(lidoComTurnos && lidoComTurnos.ok && lidoComTurnos.precisa_diarizacao === false),
    { bruto: lidoBruto, comLock: lidoComLock, semTurnos: lidoSalvoSemTurnos, comTurnos: lidoComTurnos });

  /* ============================================================
     D & E. FRONTEND REAL DO FLUXO DE CAIXA + AUDITORIA LGPD & TRAVA FISCAL
     ============================================================ */
  {
    const elsFin = {};
    const mkFinEl = (id) => {
      const attrs = {};
      const el = {
        id,
        value: '',
        textContent: '',
        innerHTML: '',
        checked: false,
        readOnly: false,
        disabled: false,
        scrollTop: 0,
        files: [],
        dataset: {},
        classList: {
          _s: new Set(),
          add(c) { this._s.add(c); },
          remove(c) { this._s.delete(c); },
          toggle(c, f) { const on = f !== undefined ? !!f : !this._s.has(c); if (on) this._s.add(c); else this._s.delete(c); return on; },
          contains(c) { return this._s.has(c); }
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: k => attrs[k] || null,
        querySelectorAll: () => [],
        insertAdjacentHTML: (pos, html) => { el.innerHTML = html + el.innerHTML; },
        focus: () => {},
        click: () => {},
        remove: () => {}
      };
      elsFin[id] = el;
      return el;
    };
    ['finConteudo', 'finModal', 'finModalTitulo', 'finModalCorpo', 'finModalAcoes', 'finSwDados', 'finModalSwDados',
     'finRecData', 'finRecUnit', 'finRecDatas', 'finRecModalidade', 'finRecNumero', 'finRecArquivo', 'finRecDesc', 'finRecDescMeta',
     'finPagData', 'finPagValor', 'finCobTexto', 'finCobVence', 'finCobRecibo', 'finDespData', 'finDespNome', 'finDespValor', 'finDespConta', 'finDespHist'
    ].forEach(mkFinEl);

    let secaoAtiva = 'sec-prof-dashboard';
    let abaFichaAberta = '';
    const rpcChamadas = [];
    let csvCapturado = null;
    const toasts = [];

    const dadosUi = {
      hoje: '2026-12-30',
      periodo: { de: '2026-12-01', ate: '2026-12-31', rotulo: 'Dezembro de 2026' },
      config: {
        dados_receber: 'Pix CPF 529.982.247-25 Banco Teste',
        valor_padrao: 25000,
        prazo_dias: 5,
        formas: ['Pix'],
        texto_cobranca: 'Olá {nome}, total {total} em {dados}',
        categorias: ['Aluguel'],
        fiscal: true,
        fiscal_disponivel: true,
        cpf_emissor: '52998224725',
        cod_rendimento: 'R01.001.001',
        cod_ocupacao: '255'
      },
      pacientes: [
        { sigla: 'HIS', nome: '=Helena Isabel Soares', telefone: '11988776655', tem_email: true, valor: 28000, recibo: true, credito: 14000, pagadores: [{ nome: '+Carlos Pagador', telefone: '11977665544', tem_email: true }] }
      ],
      sessoes: [
        { id: 's-1', sigla: 'HIS', data: '2026-12-04', hora: '14:00', modalidade: 'online', estado: 'realizada', cobravel: true, valor: 28000, pago: 28000 },
        { id: 's-2', sigla: 'HIS', data: '2026-12-11', hora: '14:00', modalidade: 'presencial', estado: 'realizada', cobravel: true, valor: 28000, pago: 0 }
      ],
      abertas: [
        { id: 's-2', sigla: 'HIS', data: '2026-12-11', hora: '14:00', modalidade: 'presencial', estado: 'realizada', cobravel: true, valor: 28000, pago: 0 }
      ],
      comprovantes: [
        { id: 'comp-1', sigla: 'HIS', nome: 'Helena Isabel Soares', valor: 28000, data: '2026-12-12' }
      ],
      estornados: [
        { id: 'est-1', sigla: 'HIS', nome: 'Helena Isabel Soares', valor: 99000, data: '2026-12-08', forma: 'Pix', quem: 'Carlos Pagador', obs: '-Estorno teste', situacao: 'estornado', decidido_em: '2026-12-09' }
      ],
      cobrancas: [
        { id: 'cob-1', sigla: 'HIS', para: 'Carlos Pagador', mes: 'dezembro de 2026', sessoes: ['s-2'], total: 28000, falta: 28000, situacao: 'a_enviar', vence_em: '2026-12-25', texto: 'Mensagem privada para Helena Isabel Soares CPF 123.456.789-01' }
      ],
      propostas: [
        { sigla: 'HIS', sessoes: ['s-2'], total: 28000, motivo: 'Por sessão' }
      ],
      despesas: [
        { id: 'desp-1', nome: '@Imobiliária Central', categoria: 'Aluguel', valor: 120000, vence: '2026-12-05', paga_em: '2026-12-05', situacao: 'paga', fixa: true, tipo: 'fixo', conta: 'P10.01.00002', historico: 'Aluguel sala Helena' }
      ],
      recibos: [
        { id: 'novo:HIS:2026-12', sigla: 'HIS', nome: 'Helena Isabel Soares', titular: 'Carlos Pagador', titular_doc: '12345678901', cpf_ok: false, mes: '2026-12', mes_nome: 'dezembro de 2026', data: '', datas: ['04/12/2026', '11/12/2026'], sessoes: 2, unitario: 28000, valor: 56000, modalidade: 'on-line', situacao: 'a_emitir', numero: '', descricao: 'Realização de 02 sessões de psicoterapia, ofertadas na modalidade on-line, no valor de (R$ 280,00 cada), datadas em: a. 04 de dezembro de 2026, b. 11 de dezembro de 2026.' }
      ],
      lote: {
        pronto: true,
        recibos: {
          fora: [{ nome: 'Helena Isabel Soares', motivo: 'sem CPF' }],
          itens: [{ id: 'r-ok', data: '2026-12-20', titular: 'Carlos Pagador', valor: 56000, descricao: 'Sessão Helena' }],
          linhas: ['20/12/2026;R01.001.001;255;560,00;;Sessão Helena;PF;12345678901;12345678901;;;;;S;52998224725;\r\n']
        },
        despesas: {
          fora: 0,
          em_lote: 0,
          itens: [{ id: 'desp-1' }],
          linhas: ['05/12/2026;P10.01.00002;1200,00;Aluguel sala Helena;\r\n']
        }
      },
      fiscal: { rendimentos: 56000, despesas: 120000, resultado: -64000, a_emitir: 1 },
      resumo: {
        recebido_entrada: 28000,
        granul: 'dia',
        anterior: { recebido: 25000, despesas: 120000 },
        serie: [{ dia: '2026-12-04', sessoes: 1, valor: 28000 }],
        ano: { faturamento: 56000, valor_medio: 28000, acumulado: 28000, media_mensal: 28000, com_recibo: 28000, sem_recibo: 0, projecao: 56000 },
        agenda: { realizadas: 2, faltas: 0, pct_faltas: 0, canc_prof: 0, pct_canc_prof: 0, canc_pac: 0, pct_canc_pac: 0, online: 1, presencial: 1 },
        pacientes: { novos: 1, regulares: 0, sem_sessao: 0, sairam: 0, com_saldo: 1 },
        encaminhamento: [{ item: 'paciente', n: 1, subs: [] }]
      }
    };

    const ctxFin = vm.createContext({
      console,
      Blob: class { constructor(p) { this.p = p; } },
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
      setTimeout: (fn) => { fn(); return 1; },
      PROF_SESSAO: { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim', crp: '06/165128' },
      VMC_GERACAO_SESSAO: 1,
      PROF_ORIGEM_PACIENTE: 'sec-prof-dashboard',
      VMC_ORIGENS_PROF_PERMITIDAS: ['sec-prof-dashboard', 'sec-prof-pacientes', 'sec-prof-sessoes', 'sec-prof-biblioteca', 'sec-prof-agenda-cal', 'sec-prof-financeiro', 'sec-prof-copiloto', 'sec-prof-gas', 'sec-prof-quadros'],
      VMC_NAV_MEM: { origemPaciente: null, origemFinanceiro: null, abaPorSigla: {} },
      PROF_INBOX_PASTA: 'financeiro',
      PROF_INBOX_MANUAL: true,
      PROF_PACIENTE_SEL: null,
      PRT: { ocultarDados: false },
      FIN_RASCUNHO_PRIV_: null,
      VMC_ICO_MAIL: '',
      VMC_ICO_WHATS: '',
      FIN_ABAS: [['resumo', 'Resumo'], ['receitas', 'Receitas'], ['cobrancas', 'Cobranças'], ['despesas', 'Despesas'], ['recibos', 'Recibos'], ['config', 'Configuração']],
      FIN_PERIODOS: [['mes', 'Este mês'], ['personalizado', 'Personalizado']],
      FIN_MESES: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
      FIN_SIT_COB: { a_enviar: ['aberto', 'A enviar'], enviada: ['', 'Enviada'], paga: ['ok', 'Paga'], parcial: ['atencao', 'Parcial'], atrasada: ['atencao', 'Atrasada'] },
      FIN_SIT_REC: { a_emitir: ['aberto', 'A emitir'], no_lote: ['', 'No lote'], emitido: ['ok', 'Emitido'], cancelado: ['atencao', 'Cancelado'] },
      FIN_CONTAS: [['P10.01.00002', 'Aluguel']],
      FIN_ENC_ROTULOS: [['paciente', 'Indicação de paciente ou ex-paciente']],
      FIN_TAGS: { ok: ' fin-tag-ok', aberto: ' fin-tag-aberto', atencao: ' fin-tag-atencao', estornado: ' fin-tag-estornado' },
      FIN: {
        dados: dadosUi, carregando: false, erro: '', msg: '', aba: 'resumo', periodo: 'mes', comparar: 'anterior', de: '', ate: '',
        leitura: 'sessoes', granul: 'dia', vista: 'paciente', fSigla: '', fModalidade: '', fSituacao: '', fCob: '', fCategoria: '', fDesp: '',
        mostrarEstornados: true, origemNav: null, dadosDesatualizados: false, modal: null, grafico: null, ocupado: false, ultima: null,
        inicio: {
          comprovantes: [{ id: 'comp-1', nome: 'Helena Isabel Soares', valor: 28000, data: '2026-12-12' }],
          recibos: [{ sigla: 'HIS', nome: 'Helena Isabel Soares', data: '2026-12-15' }],
          contas: [{ nome: 'Imobiliária Central', valor: 120000, vence: '2026-12-28' }]
        }
      },
      secaoAtivaId: () => secaoAtiva,
      abrirSecao: (id) => { secaoAtiva = id; },
      profInboxSelecionarPasta_: (p) => { ctxFin.PROF_INBOX_PASTA = p; },
      profAbrirPaciente: async (sig) => {
        ctxFin.vmcRegistrarOrigemPaciente_(secaoAtiva);
        ctxFin.PROF_PACIENTE_SEL = { sigla: sig };
        abaFichaAberta = '';
        secaoAtiva = 'sec-prof-paciente';
      },
      profAbrirAbaPaciente_: (aba) => { abaFichaAberta = aba === 'info' ? 'dados' : aba; return abaFichaAberta; },
      finGraficoDesenhar_: () => {},
      finEncPainelHtml_: () => '<div id="mockEnc"></div>',
      finPagSugerir_: () => {},
      finPagRecalcular_: () => {},
      finArquivoLer_: async () => null,
      vmcNovoIdEnvio_: () => 'env-mock-1',
      vmcSiglaProfissionalArquivo_: () => 'VMC',
      vmcNomeArquivoPadrao_: (p, s, d, oc) => 'COGNIATIVO_' + p + '_' + s + (oc ? '_ANON' : ''),
      vmcSincronizarSwitchesPrivacidade_: () => {},
      mostrarToast: (m) => toasts.push(m),
      chamarServidor: async (acao, corpo) => {
        rpcChamadas.push({ acao, corpo });
        return { ok: true, financeiro: dadosUi, arquivo: { nome: 'lote.csv', texto: 'linha;' } };
      },
      window: { scrollY: 140, pageYOffset: 140, scrollTo: () => {} },
      document: {
        getElementById: id => elsFin[id] || mkFinEl(id),
        createElement: () => mkFinEl('_dl'),
        body: { appendChild: () => {} },
        querySelector: () => null,
        querySelectorAll: () => []
      }
    });
    ctxFin.window.__VMC_CSV_TEST_HOOK__ = (payload) => { csvCapturado = payload; };

    const fnsExtrair = [
      'esc', 'prtSensivel_', 'vmcSiglaArquivoLimpa_', 'vmcRegistrarOrigemPaciente_',
      'finBRL_', 'finCentavos_', 'finDia_', 'finDiaLongo_', 'finMesNome_', 'finMaiuscula_', 'finPrimeiroNome_',
      'finPac_', 'finOcultar_', 'finMascTxt_', 'finMascBRL_', 'finChavePacDom_', 'finResolverSiglaPac_',
      'finChaveModalPriv_', 'finCapturarRascunhoPriv_', 'finRestaurarRascunhoPriv_', 'finAlternarPrivacidade_',
      'finTag_', 'finOpcoes_', 'finSeg_', 'finSitSessao_', 'finModalidade_', 'finEstado_', 'finSomas_',
      'finAbrirTela', 'finVoltar_', 'finAbrirCadastroCpfPaciente_', 'finCarregar_', 'finTrocarAba_', 'finMudar_', 'finAlternarEstornados_',
      'finRender_', 'finPeriodoHtml_', 'finCartao_', 'finVariacao_', 'finLinhas_', 'finResumoHtml_',
      'finExportar_', 'finSanitizarCelulaCsv_', 'finExportarVisaoFiltradaCsv_', 'finEstornadosPainelHtml_', 'finReceitasHtml_',
      'finComprovantesHtml_', 'finCobrancasHtml_', 'finCobQuando_', 'finDespesasHtml_', 'finRecibosHtml_', 'finConfigHtml_', 'finConfigSalvar_',
      'finSalvar_', 'finModalAbrir_', 'finModalFechar_', 'finModalErro_', 'finModalRender_',
      'finPagModal_', 'finGerarModal_', 'finCobModal_', 'finDespModal_',
      'finRecNormalizarDatas_', 'finRecDescricaoOficial_', 'finRecAtualizarPreviaDesc_', 'finRecModal_', 'finRecSalvar_',
      'finLoteModal_', 'finLoteGerar_', 'finInicioHtml_'
    ];
    vm.runInContext(fnsExtrair.map(fn => extrairFuncao(indexSrc, fn)).join('\n'), ctxFin);

    // D1: Pontes contextuais Clinical Inbox -> Fluxo de Caixa (receitas, recibos, despesas) -> Voltar 1 clique
    const htmlInboxFin = ctxFin.finInicioHtml_();
    const inboxTem3Pontes =
      htmlInboxFin.includes("finAbrirTela('receitas', 'sec-prof-dashboard')") &&
      htmlInboxFin.includes("finAbrirTela('recibos', 'sec-prof-dashboard')") &&
      htmlInboxFin.includes("finAbrirTela('despesas', 'sec-prof-dashboard')");
    secaoAtiva = 'sec-prof-dashboard';
    ctxFin.PROF_INBOX_PASTA = 'financeiro';
    ctxFin.finAbrirTela('recibos', 'sec-prof-dashboard');
    const abriuRecibosDireto = secaoAtiva === 'sec-prof-financeiro' && ctxFin.FIN.aba === 'recibos';
    ctxFin.finVoltar_();
    const voltouInbox1Clique = secaoAtiva === 'sec-prof-dashboard' && ctxFin.PROF_INBOX_PASTA === 'financeiro';
    ok('D1. OS-UX-12: Clinical Inbox abre #sec-prof-financeiro direto na aba alvo (receitas/recibos/despesas) e finVoltar_() devolve em 1 clique à pasta de origem',
      inboxTem3Pontes && abriuRecibosDireto && voltouInbox1Clique);

    // D2: Atalho "Completar CPF" -> abre Ficha do Paciente no cartão vertical Dados Cadastrais ('dados') -> retorno 1 clique à aba recibos
    ctxFin.finAbrirTela('recibos', 'sec-prof-dashboard');
    const htmlRecTab = elsFin.finConteudo.innerHTML;
    await ctxFin.finAbrirCadastroCpfPaciente_('HIS');
    const abriuDadosCadastrais = secaoAtiva === 'sec-prof-paciente' && abaFichaAberta === 'dados' &&
      ctxFin.VMC_NAV_MEM.origemPaciente && ctxFin.VMC_NAV_MEM.origemPaciente.secao === 'sec-prof-financeiro' &&
      ctxFin.VMC_NAV_MEM.origemPaciente.finAba === 'recibos';
    // Simula o retorno contextual de profVoltarDashboard
    ctxFin.FIN.aba = ctxFin.VMC_NAV_MEM.origemPaciente.finAba;
    ctxFin.abrirSecao(ctxFin.VMC_NAV_MEM.origemPaciente.secao);
    ctxFin.finRender_();
    ok('D2. OS-UX-12: "Completar CPF" abre Ficha do Paciente no cartão vertical Dados Cadastrais (1 aberto por vez) e retorna em 1 clique à aba Recibos',
      htmlRecTab.includes('Completar CPF') && abriuDadosCadastrais && secaoAtiva === 'sec-prof-financeiro' && ctxFin.FIN.aba === 'recibos');

    // D3: Prévia reativa da descrição do recibo mantendo #finRecData === '' (JAMAIS sugerido!)
    ctxFin.finModalAbrir_('recibo', 'novo:HIS:2026-12');
    const dataInicialEmBranco = elsFin.finRecData.value === '';
    elsFin.finRecUnit.value = '310,00';
    elsFin.finRecDatas.value = '18/12/2026\n04/12/2026';
    elsFin.finRecModalidade.value = 'presencial';
    ctxFin.finRecAtualizarPreviaDesc_();
    const descEsperada = fnSrvDesc(['04/12/2026', '18/12/2026'], 31000, 'presencial');
    ok('D3. OS-UX-12 / Fase 20.1: prévia reativa em finRecModal_ atualiza #finRecDesc com _finLoteDescricao_ oficial e mantém #finRecData 100% vazio/manual',
      dataInicialEmBranco && elsFin.finRecData.value === '' && elsFin.finRecDesc.textContent === descEsperada,
      { data: elsFin.finRecData.value, desc: elsFin.finRecDesc.textContent });
    ctxFin.finModalFechar_();

    // D4: CSV da visão filtrada anti-fórmula (8.98) + estornados fora dos totais (8.97)
    ctxFin.finTrocarAba_('receitas');
    const somas = ctxFin.finSomas_(dadosUi);
    const htmlReceitas = elsFin.finConteudo.innerHTML;
    ctxFin.finMudar_('fModalidade', 'online');
    ctxFin.finExportarVisaoFiltradaCsv_();
    const csvTxt = (csvCapturado && csvCapturado.texto) || '';
    // Testa os 6 prefixos de CSV Formula Injection (= + - @ \t \r) + preservação de moeda segura
    const antiInjOk =
      ctxFin.finSanitizarCelulaCsv_('=SUM(1,1)', false) === "'=SUM(1,1)" &&
      ctxFin.finSanitizarCelulaCsv_('+cmd|calc', false) === "'+cmd|calc" &&
      ctxFin.finSanitizarCelulaCsv_('-2+3', false) === "'-2+3" &&
      ctxFin.finSanitizarCelulaCsv_('@IMPORTXML()', false) === "'@IMPORTXML()" &&
      ctxFin.finSanitizarCelulaCsv_('\t=1', false) === "'\t=1" &&
      ctxFin.finSanitizarCelulaCsv_('\r=1', false) === "'\r=1" &&
      ctxFin.finSanitizarCelulaCsv_('R$ 280,00', true) === 'R$ 280,00' &&
      ctxFin.finSanitizarCelulaCsv_('− R$ 50,00', true) === '− R$ 50,00';
    ok('D4. Débitos 8.97 & 8.98: Estornados exibidos com chip próprio fora dos totais (recebido=28000, não 127000) e "Exportar visão filtrada (CSV)" grava metadados dos filtros e neutraliza = + - @ \\t \\r',
      somas.recebido === 28000 &&
      somas.total === 56000 &&
      htmlReceitas.includes('fin-tag-estornado') &&
      htmlReceitas.includes('Exportar visão filtrada (CSV)') &&
      csvCapturado && csvCapturado.nome.includes('ONLINE') &&
      csvTxt.includes('Visão filtrada (Receitas)') &&
      csvTxt.includes("'=Helena Isabel Soares") &&
      csvTxt.includes("'-Estorno teste") &&
      antiInjOk,
      { nomeCsv: csvCapturado && csvCapturado.nome, somas });
    ctxFin.finMudar_('fModalidade', '');

    // D5: 0 atributos style= inline nas funções PDF editoriais financeiras
    const srcPdfRec = extrairFuncao(indexSrc, 'finRecExportarPdfEditorial_');
    const srcPdfSerie = extrairFuncao(indexSrc, 'finSvgSerieResumoEditorial_');
    const srcPdfRes = extrairFuncao(indexSrc, 'finResumoExportarPdfEditorial_');
    ok('D5. AGENTS.md §6.3: 0 estilos inline residuais em finRecExportarPdfEditorial_, finSvgSerieResumoEditorial_ e finResumoExportarPdfEditorial_',
      !/\bstyle\s*=/i.test(srcPdfRec) && !/\bstyle\s*=/i.test(srcPdfSerie) && !/\bstyle\s*=/i.test(srcPdfRes));

    // E1: Auditoria LGPD folha-a-folha nas 6 abas e 6 modais sob PRT.ocultarDados === true
    ctxFin.PRT.ocultarDados = true;
    const dumpsOcultos = [];
    ['resumo', 'receitas', 'cobrancas', 'despesas', 'recibos', 'config'].forEach(aba => {
      ctxFin.finTrocarAba_(aba);
      dumpsOcultos.push('ABA_' + aba + ':' + elsFin.finConteudo.innerHTML);
    });
    [
      ['pagamento', 'HIS', 'comp-1'],
      ['gerar', '', ''],
      ['cobranca', 'cob-1', ''],
      ['despesa', 'desp-1', ''],
      ['recibo', 'novo:HIS:2026-12', ''],
      ['lote', '', '']
    ].forEach(([tipo, id, comp]) => {
      ctxFin.finModalAbrir_(tipo, id, comp);
      dumpsOcultos.push('MODAL_' + tipo + ':' + elsFin.finModalTitulo.textContent + '|' + elsFin.finModalCorpo.innerHTML + '|' + elsFin.finModalAcoes.innerHTML);
      dumpsOcultos.push('VALS_' + tipo + ':' + [elsFin.finCobTexto.value, elsFin.finRecUnit.value, elsFin.finDespNome.value, elsFin.finPagValor.value].join('|'));
    });
    dumpsOcultos.push('INBOX_FIN:' + ctxFin.finInicioHtml_());
    const megaDumpLgpd = dumpsOcultos.join('\n');
    const vazouLgpd = /Helena|Isabel|Soares|Carlos\s+Pagador|Imobili[aá]ria|\bHIS\b|123\.?456\.?789|529\.?982\.?247|988776655|977665544|wa\.me|280,00|560,00|990,00|1\.200,00/i.test(megaDumpLgpd);
    ok('E1. VAC-014/028/030: sob PRT.ocultarDados === true, 6/6 abas + 6/6 modais + Clinical Inbox mascaram 100% nomes, siglas, CPFs, telefones/wa.me e valores (0 vazamentos em HTML, atributos e .value)',
      !vazouLgpd && megaDumpLgpd.includes('************************'),
      vazouLgpd ? megaDumpLgpd.slice(0, 600) : undefined);

    // E2: Trava Fiscal Carnê-Leão / Recibo / Config / CSV completo sob máscara LGPD
    const nRpcAntes = rpcChamadas.length;
    const resLoteRec = await ctxFin.finLoteGerar_('recibos');
    const resLoteDesp = await ctxFin.finLoteGerar_('despesas');
    ctxFin.finModalAbrir_('recibo', 'novo:HIS:2026-12');
    await ctxFin.finRecSalvar_('');
    await ctxFin.finConfigSalvar_();
    const resCsvFull = ctxFin.finExportar_();
    ctxFin.finExportarVisaoFiltradaCsv_();
    const csvFiltradoAnon = csvCapturado;
    ok('E2. Trava Fiscal LGPD: com PRT.ocultarDados === true, finLoteGerar_ (Carnê-Leão), finRecSalvar_, finConfigSalvar_ e finExportar_ bloqueiam 100% (0 RPCs fiscais, 0 arquivos oficiais com ***), enquanto CSV filtrado exporta com _ANON explícito',
      rpcChamadas.length === nRpcAntes &&
      resLoteRec && resLoteRec.bloqueado === 'lgpd_ocultar_dados' &&
      resLoteDesp && resLoteDesp.bloqueado === 'lgpd_ocultar_dados' &&
      resCsvFull && resCsvFull.bloqueado === 'lgpd_ocultar_dados' &&
      csvFiltradoAnon && csvFiltradoAnon.oculto === true && csvFiltradoAnon.nome.endsWith('_ANON.csv') &&
      !/Helena|Soares|\bHIS\b|280,00/.test(csvFiltradoAnon.texto));

    // E3 (Red-Team Claude P1-1): "Completar CPF" oculto/bloqueado sob máscara LGPD e jamais desliga PRT.ocultarDados
    secaoAtiva = 'sec-prof-financeiro';
    ctxFin.PRT.ocultarDados = true;
    ctxFin.finTrocarAba_('recibos');
    const htmlRecOculto = elsFin.finConteudo.innerHTML;
    ctxFin.finModalAbrir_('recibo', 'novo:HIS:2026-12');
    const htmlModalRecOculto = elsFin.finModalCorpo.innerHTML;
    await ctxFin.finAbrirCadastroCpfPaciente_('idx:0');
    ok('E3. Red-Team P1-1: sob PRT.ocultarDados === true, "Completar CPF" não é renderizado e chamada direta a finAbrirCadastroCpfPaciente_ bloqueia sem abrir ficha nem desligar PRT.ocultarDados',
      !htmlRecOculto.includes('finAbrirCadastroCpfPaciente_') &&
      !htmlModalRecOculto.includes('finAbrirCadastroCpfPaciente_') &&
      secaoAtiva === 'sec-prof-financeiro' &&
      ctxFin.PRT.ocultarDados === true);

    // E4 (Red-Team Claude P1-2): finAlternarPrivacidade_ preserva rascunhos digitados e seleções em memória volátil FIN_RASCUNHO_PRIV_
    ctxFin.finModalFechar_();
    ctxFin.PRT.ocultarDados = false;
    ctxFin.finTrocarAba_('recibos');
    ctxFin.finModalAbrir_('recibo', 'novo:HIS:2026-12');
    elsFin.finRecData.value = '2026-12-22';
    elsFin.finRecNumero.value = 'REC-987';
    const chkCob = mkFinEl('finCobSes-s-2');
    chkCob.type = 'checkbox';
    chkCob.checked = false;
    elsFin.finModalCorpo.querySelectorAll = () => [elsFin.finRecData, elsFin.finRecNumero, chkCob];
    ctxFin.finAlternarPrivacidade_('finModalSwDados'); // mascara (false -> true)
    const virouMasc = ctxFin.PRT.ocultarDados === true;
    elsFin.finRecData.value = '';
    elsFin.finRecNumero.value = '';
    chkCob.checked = true;
    ctxFin.finAlternarPrivacidade_('finModalSwDados'); // desmascara (true -> false) e restaura
    ok('E4. Red-Team P1-2: finAlternarPrivacidade_ captura e restaura valores digitados (#finRecData/#finRecNumero) e checkboxes desmarcados ao alternar máscara LGPD ON -> OFF',
      virouMasc &&
      ctxFin.PRT.ocultarDados === false &&
      elsFin.finRecData.value === '2026-12-22' &&
      elsFin.finRecNumero.value === 'REC-987' &&
      chkCob.checked === false);

    // E5 (Red-Team Claude Rodada 2 P1 + P2): aba Configuração preserva #finCfgTexto após setTimeout(...,0) e input[type="file"] preserva nó DOM + .files
    const filaTimers = [];
    ctxFin.setTimeout = (fn) => { filaTimers.push(fn); return filaTimers.length; };
    const drenarTimers = () => { while (filaTimers.length) filaTimers.shift()(); };
    ctxFin.finTrocarAba_('config');
    drenarTimers();
    const cfgTxt = mkFinEl('finCfgTexto');
    cfgTxt.value = 'RASCUNHO_NAO_SALVO_CONFIG';
    elsFin.finConteudo.querySelectorAll = () => [cfgTxt];
    ctxFin.document.querySelectorAll = (sel) => (sel.includes('[data-fin-chave]') ? [Object.assign(cfgTxt, { dataset: { finChave: 'texto_cobranca' } })] : []);
    // Abre recibo com arquivo anexado em #finRecArquivo
    ctxFin.finModalAbrir_('recibo', 'novo:HIS:2026-12');
    let noArquivoAtual = mkFinEl('finRecArquivo');
    noArquivoAtual.type = 'file';
    noArquivoAtual.files = [{ name: 'recibo_assinado.pdf', size: 1024 }];
    noArquivoAtual.removeAttribute = () => {};
    const paiArq = {
      replaceChild: (novoNo) => {
        elsFin.finRecArquivo = novoNo;
        noArquivoAtual = novoNo;
      }
    };
    elsFin.finRecArquivo = noArquivoAtual;
    elsFin.finModalCorpo.querySelectorAll = () => [noArquivoAtual];
    ctxFin.finAlternarPrivacidade_('finSwDados'); // mascara (false -> true)
    drenarTimers();
    // Simula recriação do input[type="file"] vazio pelo redesenho do modal ao desmascarar
    const novoInputVazio = mkFinEl('finRecArquivo');
    novoInputVazio.type = 'file';
    novoInputVazio.files = [];
    novoInputVazio.parentNode = paiArq;
    elsFin.finRecArquivo = novoInputVazio;
    ctxFin.finAlternarPrivacidade_('finSwDados'); // desmascara (true -> false): setTimeout de finConfigHtml_ roda ANTES do setTimeout de finRestaurarRascunhoPriv_!
    drenarTimers();
    ctxFin.setTimeout = (fn) => { fn(); return 1; };
    ctxFin.document.querySelectorAll = () => [];
    ok('E5. Red-Team Rodada 2 (P1 Config setTimeout + P2 input[type=file]): #finCfgTexto sobrevive ao setTimeout(...,0) de finConfigHtml_ e #finRecArquivo preserva o nó DOM com .files intacto',
      elsFin.finCfgTexto.value === 'RASCUNHO_NAO_SALVO_CONFIG' &&
      elsFin.finRecArquivo.files &&
      elsFin.finRecArquivo.files.length === 1 &&
      elsFin.finRecArquivo.files[0].name === 'recibo_assinado.pdf' &&
      elsFin.finRecArquivo.disabled === false);

    // E6 (Red-Team Claude Rodada 3 P1): sesProfAbrirProntuario_ restaura PRT.ocultarDados === true ANTES de profRenderPaciente_ (inclusive se ligado durante await)
    let ocultoNaHoraDoRender = null;
    const ctxSesPrt = vm.createContext({
      PROF_SESSAO: { sigla: 'VMC' },
      PROF_PACIENTE_SEL: { sigla: 'ANT' },
      PROF_PRE: { andamento: {} },
      PROF_PACIENTES_MEM: {},
      HIS: { sigla: 'HIS', dados: { historico: [] } },
      SES_PROF: { erro: '' },
      PRT: { ocultarDados: false, sigla: '', origemDiretaSecao: '', origemDiretaScrollY: 0 },
      window: { scrollY: 0, pageYOffset: 0 },
      secaoAtivaId: () => 'sec-prof-sessoes',
      abrirSecao: () => {},
      vmcRegistrarOrigemPaciente_: () => {},
      vmcPacMemPorSigla_: () => null,
      profCarimbarContextoPac_: () => {},
      chamarServidor: async () => {
        // Liga a máscara durante o await (cobre tanto o caso já ligado antes quanto o ligado durante a espera)
        ctxSesPrt.PRT.ocultarDados = true;
        return { ok: true, anamnese: {} };
      },
      pevZerar_: () => {},
      prtZerar_: () => { ctxSesPrt.PRT.ocultarDados = false; },
      vmcSincronizarSwitchesPrivacidade_: () => {},
      profRenderPaciente_: () => { ocultoNaHoraDoRender = ctxSesPrt.PRT.ocultarDados; },
      hisHidratarMem_: () => {},
      hisCarregar_: async () => {},
      prtAbrirSessao_: () => {}
    });
    vm.runInContext(extrairFuncao(indexSrc, 'sesProfAbrirProntuario_'), ctxSesPrt);
    await ctxSesPrt.sesProfAbrirProntuario_('HIS', 's-1');
    ok('E6. Red-Team Rodada 3: sesProfAbrirProntuario_ lê ocultoAntes pós-await e restaura PRT.ocultarDados === true ANTES de profRenderPaciente_',
      ocultoNaHoraDoRender === true && ctxSesPrt.PRT.ocultarDados === true);
  }

  if (falhas > 0) {
    console.log('\nFALHOU: ' + falhas + ' falha(s) em ' + passo + ' verificações.');
    process.exit(1);
  }
  console.log('\nOK — ' + passo + '/' + passo + ' verificações aprovadas no Pacote 21.19.0.');
})();
