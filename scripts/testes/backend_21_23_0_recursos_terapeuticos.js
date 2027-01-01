/* Pacote 21.23.0 (@168 · 218a edicao — Onda UX-C: Escalas e Inventarios em 2 Sub-Abas sem N+1 e com #bibConteudo
   sempre montado, Nova Central Transversal Automonitoramento + Plano de Lembretes multi-recurso via lembretes_plano,
   Nova Central Intervencoes Cognitivas e Comportamentais com 8 Protocolos Interativos TCC + 6 Guias Editoriais A4,
   e Polimentos Frente C4 P2-01..P2-03 + VAC-010 + Grid .age-topo-rapido + Datas DD/MM/AAAA):
   Uso: node scripts/testes/backend_21_23_0_recursos_terapeuticos.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
// 2026-12-31 = quinta-feira (dow = 4)
let AGORA = new Real('2026-12-31T14:00:00-03:00').getTime();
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
async function tentaAsync(bloco, fn) {
  try { await fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (excecao) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca nao encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, escala, registro, semMemo, salvarEscala, salvarAutomonitoramento, EMAILS, PROPS })');

const CACHE = new Map();
const cacheObj = {
  get: k => (CACHE.has(k) ? CACHE.get(k) : null),
  getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); },
  putAll: o => { Object.keys(o || {}).forEach(k => { CACHE.set(k, String(o[k])); }); },
  remove: k => { CACHE.delete(k); },
  removeAll: ks => { (ks || []).forEach(k => { CACHE.delete(k); }); }
};
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.sleep = () => {};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'dono-script@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script-21230';

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairFuncaoIndex(nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(html);
  if (!m) throw new Error('Funcao nao encontrada em index-dev.html: ' + nome);
  let p = html.indexOf('(', m.index);
  let par = 0;
  for (; p < html.length; p++) {
    if (html[p] === '(') par++;
    else if (html[p] === ')') { par--; if (par === 0) break; }
  }
  let i = html.indexOf('{', p);
  let prof = 0, aspas = '', escCh = false;
  for (; i < html.length; i++) {
    const c = html[i];
    if (aspas) {
      if (escCh) { escCh = false; continue; }
      if (c === '\\') { escCh = true; continue; }
      if (c === aspas) aspas = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { aspas = c; continue; }
    if (c === '/' && html[i + 1] === '/') {
      const nl = html.indexOf('\n', i + 2);
      i = nl === -1 ? html.length : nl;
      continue;
    }
    if (c === '/' && html[i + 1] === '*') {
      const fim = html.indexOf('*/', i + 2);
      i = fim === -1 ? html.length : fim + 1;
      continue;
    }
    if (c === '{') prof++;
    else if (c === '}') {
      prof--;
      if (prof === 0) return html.slice(m.index, i + 1);
    }
  }
  throw new Error('Bloco nao fechado para funcao: ' + nome);
}

function extrairVarLiteralIndex(nomeVar) {
  const rx = new RegExp('var\\s+' + nomeVar + '\\s*=\\s*([\\[{])');
  const m = rx.exec(html);
  if (!m) throw new Error('Variavel nao encontrada em index-dev.html: ' + nomeVar);
  const abre = m[1], fecha = abre === '[' ? ']' : '}';
  let i = m.index + m[0].length - 1;
  let prof = 0, aspas = '', escCh = false;
  for (; i < html.length; i++) {
    const c = html[i];
    if (aspas) {
      if (escCh) { escCh = false; continue; }
      if (c === '\\') { escCh = true; continue; }
      if (c === aspas) aspas = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { aspas = c; continue; }
    if (c === '/' && html[i + 1] === '/') {
      const nl = html.indexOf('\n', i + 2);
      i = nl === -1 ? html.length : nl;
      continue;
    }
    if (c === '/' && html[i + 1] === '*') {
      const fim = html.indexOf('*/', i + 2);
      i = fim === -1 ? html.length : fim + 1;
      continue;
    }
    if (c === abre) prof++;
    else if (c === fecha) {
      prof--;
      if (prof === 0) return html.slice(m.index, i + 1) + ';';
    }
  }
  throw new Error('Literal nao fechado para variavel: ' + nomeVar);
}

(async function main() {
  console.log('=== Pacote 21.23.0 — Onda UX-C: Escalas 2 Sub-Abas, Automonitoramento + Plano de Lembretes, Intervencoes TCC e Polimentos C4 ===');

  // ---- BLOCO A: Contratos de versao, 153 acoes no doPost, 12 abas e lembretes_plano na Controle sem N+1 ----
  const ping = h.post({ acao: 'ping' });
  const mDoPost = srcCodigo.match(/case\s+'([^']+)'\s*:/g) || [];
  const fnDoPost = srcCodigo.slice(srcCodigo.indexOf('function doPost('), srcCodigo.indexOf('function _processarAcao_(') > 0 ? srcCodigo.indexOf('function _processarAcao_(') : undefined);
  const casesDoPost = (fnDoPost.match(/case\s+'[A-Za-z0-9_]+'\s*:/g) || []);
  const mLotePrt = srcCodigo.match(/function _loteProntuario_\(\)\s*\{\s*return\s*\[([^\]]+)\]/);
  const abasLotePrt = mLotePrt ? mLotePrt[1].split(',').map(s => s.trim()).filter(Boolean) : [];

  const vp = String((ping && ping.versao_pacote) || '');
  ok('A1. VERSAO_PACOTE >= 21.23.0 no ping, linha 2 de index-dev.html pareada, 153 acoes no doPost e 12 abas em _loteProntuario_()',
    ping && ping.ok === true && /^21\.(2[3-9]|[3-9]\d)\./.test(vp) &&
    new RegExp('Pacote ' + vp.replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1].trim()) &&
    casesDoPost.length === 153 && abasLotePrt.length === 12,
    { ping, nCases: casesDoPost.length, nAbas: abasLotePrt.length });

  const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
  const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf() }, extra || {}));

  const sigSem = h.novoPaciente('Marina Costa', 'marina@exemplo.test');
  const sigDia = h.novoPaciente('Bruno Alves', 'bruno@exemplo.test');
  const sigSemUp = String(sigSem).trim().toUpperCase();
  // Hoje e quinta-feira 2026-12-31 (dow = 4). Criamos um lembrete recorrente em segunda/quarta (dias [1, 3]) para sigSem:
  // ele NAO ocorre hoje (s.hoje === false) e NAO esta atrasado se inicia hoje 2026-12-31, logo p.lembretes de Inicio e vazio,
  // mas lembretes_plano DEVE traze-lo sem abrir planilha individual!
  const rSaveSem = prof('profSalvarLembrete', {
    siglaPaciente: sigSem,
    dados: {
      itens: [
        { id: 'lem-23a-1', tipo: 'auto', instrumento: '', texto: '' },
        { id: 'lem-23a-2', tipo: 'metas', instrumento: '', texto: '' }
      ],
      recorrencia: 'recorrente',
      periodicidade: 'dias_semana',
      dias_semana: [1, 3],
      data_inicio: '2026-12-31',
      data_termino: '',
      hora: '09:00'
    }
  });
  const rFinIni = prof('profLerFinanceiro', { so: 'inicio', por_paciente: true });
  const slotP23A = rFinIni && rFinIni.por_paciente && rFinIni.por_paciente[sigSemUp];

  ok('A2. _inicioPorPaciente_ (profLerFinanceiro so=inicio) hidrata lembretes_plano com todos os combinados ativos (inclusive dias_semana fora de hoje) sem quebrar p.lembretes',
    !!sigDia && rSaveSem && rSaveSem.ok === true && rSaveSem.salvos === 2 &&
    rFinIni && rFinIni.ok === true && !!slotP23A &&
    slotP23A.lembretes === undefined &&
    Array.isArray(slotP23A.lembretes_plano) && slotP23A.lembretes_plano.length === 2 &&
    slotP23A.lembretes_plano.some(x => x.id === 'lem-23a-1' && x.tipo === 'auto' && x.periodicidade === 'dias_semana') &&
    slotP23A.lembretes_plano.some(x => x.id === 'lem-23a-2' && x.tipo === 'metas'),
    { rSaveSem, slotP23A });

  // ---- BLOCO B: Frente C1 — Escalas e Inventarios em 2 Sub-Abas (#bibConteudo sempre montado, 0 N+1, LGPD #bibSwDados) ----
  await tentaAsync('B. Frente C1 Escalas e Inventarios', async () => {
    ok('B1. HTML de #sec-prof-biblioteca possui #bibSwDados, role="tablist" (#bibTabResultados/#bibTabCatalogo) e mantem #bibConteudo montado em #bibPainelCatalogo',
      html.includes('id="bibSwDados"') &&
      html.includes('id="bibSubAbas" role="tablist"') &&
      html.includes('id="bibTabResultados"') &&
      html.includes('id="bibTabCatalogo"') &&
      html.includes('id="bibPainelResultados" role="tabpanel"') &&
      html.includes('id="bibPainelCatalogo" role="tabpanel"') &&
      /<div id="bibPainelCatalogo"[^>]*>\s*<div id="bibConteudo"><\/div>\s*<\/div>/.test(html));

    const mkEl = id => ({
      id,
      innerHTML: '',
      textContent: '',
      value: '',
      hidden: id === 'bibPainelCatalogo',
      disabled: false,
      tabIndex: 0,
      attrs: {},
      classList: {
        _s: new Set(),
        add(c) { this._s.add(c); },
        remove(c) { this._s.delete(c); },
        toggle(c, f) { if (f === undefined ? !this._s.has(c) : !!f) this._s.add(c); else this._s.delete(c); },
        contains(c) { return this._s.has(c); }
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] || null; },
      focus() { docBib.activeElement = this; }
    });
    const elsBib = {};
    ['bibSwDados', 'bibTabResultados', 'bibTabCatalogo', 'bibPainelResultados', 'bibPainelCatalogo', 'bibConteudo', 'bibModal', 'bibTitulo', 'bibCorpo', 'escpConteudo'].forEach(id => { elsBib[id] = mkEl(id); });
    const docBib = {
      activeElement: null,
      getElementById: id => elsBib[id] || null,
      querySelectorAll: () => []
    };
    let chamadasSrvBib = [];
    let secBib = 'sec-prof-dashboard';
    const ctxBib = {
      PROF_SESSAO: { profissional_id: 'prof-1', nome_completo: 'Vinicius' },
      PRT: { ocultarDados: false },
      PROF_LISTA: [
        {
          sigla: 'P1', nome_completo: 'Alice Ribeiro', email: 'alice@exemplo.test', ativo: 'Sim',
          ind_total_escalas: 4, ind_ultima_escala_nome: 'PHQ-9', ind_ultima_escala_faixa: 'Moderado',
          ind_ultima_escala_data: '2026-12-30',
          ind_alertas: [{ instrumento: 'PHQ-9', item: 'PHQ9_item9', valor: '2', data: '2026-12-30' }]
        },
        {
          sigla: 'P2', nome_completo: 'Carlos Mendes', email: 'carlos@exemplo.test', ativo: 'Sim',
          ind_total_escalas: 0, ind_ultima_escala_nome: '', ind_ultima_escala_faixa: '',
          ind_ultima_escala_data: '', ind_alertas: []
        }
      ],
      PROF_PACIENTES_MEM: {},
      PROF_PRE: { andamento: {} },
      VMC_GERACAO_SESSAO: 1,
      VMC_NAV_MEM: { origemPaciente: null, abaPorSigla: {} },
      PROF_ORIGEM_PACIENTE: 'sec-prof-dashboard',
      PROF_PACIENTE_SEL: null,
      ESC_HIST_ORDEM: ['phq9', 'gad7'],
      ESC_ESCALAS: {
        phq9: { instrumentoId: 'phq9', nomeCurto: 'PHQ-9', subtitulo: 'Depressao', corPrefix: 'esc-c1', itens: [1, 2, 3], ficha: { tempo: '3 min', tags: ['Afeto'] } },
        gad7: { instrumentoId: 'gad7', nomeCurto: 'GAD-7', subtitulo: 'Ansiedade', corPrefix: 'esc-c2', itens: [1, 2], ficha: { tempo: '2 min', tags: ['Ansiedade'] } }
      },
      ESC_HIST_STATE: { visaoProfissional: false, registros: [], sigla: '', nome: '' },
      ESCP_STATE: { sigla: '', nome: '', origem: '', periodo: 'tudo' },
      document: docBib,
      window: { scrollTo: () => {} },
      secaoAtivaId: () => secBib,
      abrirSecao: s => { secBib = s; },
      vmcRegistrarOrigemPaciente_: orig => { ctxBib.PROF_ORIGEM_PACIENTE = orig; ctxBib.VMC_NAV_MEM.origemPaciente = { secao: orig, scrollY: 0, finAba: '' }; },
      vmcSincronizarSwitchesPrivacidade_: () => {},
      profCarimbarContextoPac_: () => {},
      escPainelRenderizar: () => {},
      escPainelDestruir_: () => {},
      profAbrirPaciente: async () => {},
      profAbrirAbaPaciente_: () => {},
      profBuscaHtml_: p => '<div id="' + p + 'Busca"><input id="' + p + 'BuscaCampo"></div>',
      escNomeHtml_: (d, c) => d.nomeCurto || c,
      fichaHtmlBotao_: c => '<button data-ficha="' + c + '">Ficha</button>',
      escapeHtmlAuto: s => String(s == null ? '' : s),
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      prtSensivel_: () => '************************',
      profHomonimo_: () => '',
      profNormalizar_: s => String(s || '').toLowerCase(),
      lemDataBR_: s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? (m[3] + '/' + m[2] + '/' + m[1]) : ''; },
      vmcNumeroDoItem_: s => { const m = String(s || '').match(/(\d+)$/); return m ? m[1] : ''; },
      chamarServidor: async (acao, dados) => {
        chamadasSrvBib.push({ acao, dados });
        return { ok: true, anamnese: { nome_completo: 'Alice Ribeiro' }, escalas: [{ instrumento: 'PHQ-9', escore_total: 12, data_aplicacao: '30/12/2026' }], escalas_liberadas: ['phq9'] };
      }
    };
    vm.createContext(ctxBib);
    [
      'vmcFormatarDataBR_', 'vmcSubAbaKeydown_', 'vmcObterDadosPacienteSobDemanda_',
      'bibZerarVisao_', 'bibModalAberto_', 'bibAlternarPrivacidade_', 'bibSincronizarSubAbasDom_',
      'bibMudarAba_', 'bibRenderVisaoGeral_', 'profAbrirBiblioteca', 'bibDataParaIsoOrd_',
      'bibResFiltrar_', 'bibResMudarFiltro_', 'bibResMudarOrdem_', 'bibRenderResultados_',
      'bibVerResultadosPaciente_', 'bibAbrirParaPaciente_', 'bibPassoEscolherEscala_',
      'bibFiltrarEscalasModal_', 'bibEscolherEscalaModal_', 'bibRender_', 'bibMetaHtml_',
      'bibNomeEscala_', 'bibPaciente_', 'bibAbrir_', 'bibFechar_', 'bibPasso1_', 'bibPasso2_',
      'escPainelVoltar'
    ].forEach(fn => vm.runInContext(extrairFuncaoIndex(fn), ctxBib));
    vm.runInContext("var BIB = { cod: '', sigla: '', modoPacFixo: false }; var BIB_VIEW = { aba: 'resultados', busca: '', filtro: 'todos', ordem: 'recente' }; var _BIB_VER_SEQ = 0;", ctxBib);

    ctxBib.profAbrirBiblioteca();
    const htmlAba1 = elsBib.bibPainelResultados.innerHTML;
    const htmlCatMontado = elsBib.bibConteudo.innerHTML;

    ok('B2. profAbrirBiblioteca() abre Aba 1 (Aplicacoes e Resultados) com 0 chamadas N+1, datas DD/MM/AAAA, 0 quadrado de sigla e mantem #bibConteudo montado no painel oculto da Aba 2',
      secBib === 'sec-prof-biblioteca' &&
      chamadasSrvBib.length === 0 &&
      elsBib.bibPainelResultados.hidden === false &&
      elsBib.bibPainelCatalogo.hidden === true &&
      htmlCatMontado.includes('id="bibBuscaCampo"') &&
      htmlCatMontado.includes('data-esc="phq9"') &&
      htmlAba1.includes('Alice Ribeiro') &&
      htmlAba1.includes('30/12/2026') &&
      !htmlAba1.includes('2026-12-30') &&
      !htmlAba1.includes('prof-pac-avatar'));

    // Navegacao por teclado ArrowRight entre as 2 sub-abas
    ctxBib.vmcSubAbaKeydown_({ key: 'ArrowRight', currentTarget: elsBib.bibTabResultados, preventDefault: () => {} }, ['resultados', 'catalogo'], ctxBib.bibMudarAba_, 'bibTab');
    const mudouParaCat = elsBib.bibPainelCatalogo.hidden === false && elsBib.bibPainelResultados.hidden === true && docBib.activeElement === elsBib.bibTabCatalogo;
    ctxBib.vmcSubAbaKeydown_({ key: 'ArrowLeft', currentTarget: elsBib.bibTabCatalogo, preventDefault: () => {} }, ['resultados', 'catalogo'], ctxBib.bibMudarAba_, 'bibTab');

    // Ponte 1-clique Ver resultados -> #sec-escalas-painel (1 chamada unitaria) -> escPainelVoltar -> #sec-prof-biblioteca
    await ctxBib.bibVerResultadosPaciente_('P1');
    const abriuPainelEsc = secBib === 'sec-escalas-painel' && chamadasSrvBib.length === 1 && ctxBib.ESCP_STATE.origem === 'sec-prof-biblioteca';
    ctxBib.escPainelVoltar();
    const voltou1Clique = secBib === 'sec-prof-biblioteca';

    // Mascara LGPD em #sec-prof-biblioteca
    ctxBib.PRT.ocultarDados = true;
    ctxBib.bibRenderVisaoGeral_();
    const htmlMasc = elsBib.bibPainelResultados.innerHTML;
    ctxBib.bibAbrirParaPaciente_('P1'); // deve ser bloqueado sob mascara!

    ok('B3. Teclado ArrowRight/ArrowLeft alterna sub-abas, Ver resultados carrega apenas 1 paciente e volta em 1 clique, e PRT.ocultarDados mascara 100% de PII/datas/alertas e bloqueia #bibModal',
      mudouParaCat && abriuPainelEsc && voltou1Clique &&
      !htmlMasc.includes('Alice Ribeiro') &&
      !htmlMasc.includes('30/12/2026') &&
      !htmlMasc.includes('PHQ-9') &&
      !elsBib.bibModal.classList.contains('show'));
  });

  // ---- BLOCO C: Frente C2 — Central Automonitoramento (Adesao + Plano de Lembretes + Rascunho LGPD) ----
  await tentaAsync('C. Frente C2 Automonitoramento e Plano de Lembretes', async () => {
    const mkEl = id => ({
      id, innerHTML: '', textContent: '', value: '', hidden: false, disabled: false,
      attrs: {},
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { if (f === undefined ? !this._s.has(c) : !!f) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] || null; },
      focus() {},
      scrollIntoView() {}
    });
    const elsAuto = {};
    ['autoProfConteudo', 'autoProfSwDados', 'autoProfBtnNovoLem', 'pevConteudo', 'pevModal'].forEach(id => { elsAuto[id] = mkEl(id); });
    let secAuto = 'sec-prof-dashboard';
    let srvAuto = [];
    const ctxAuto = {
      PROF_SESSAO: { profissional_id: 'prof-1' },
      PRT: { ocultarDados: false },
      FIN: { inicio: {}, inicioFalhou: false },
      PROF_LISTA: [
        {
          sigla: 'P23A', nome_completo: 'Marina Costa', email: 'marina@exemplo.test', ativo: 'Sim',
          ind_total_auto: 7, ind_ultimo_auto_data: '30/12/2026', ind_dias_desde_auto: 1, ind_ultimo_humor: 4,
          ind_ultimo_auto: { data: '30/12/2026', hora: '21:15', humor: 4, tipo: 'agradavel' },
          lembretes: [],
          lembretes_plano: slotP23A ? slotP23A.lembretes_plano : []
        }
      ],
      PROF_PACIENTES_MEM: {},
      PROF_PRE: { andamento: {} },
      PROF_PACIENTE_SEL: null,
      VMC_GERACAO_SESSAO: 1,
      PEV_STATE: { visaoProfissional: false, sigla: '', nome: '', origem: '', registros: [] },
      ESC_HIST_ORDEM: ['phq9'],
      ESC_ESCALAS: { phq9: { nomeCurto: 'PHQ-9', subtitulo: 'Depressao', nomeCompleto: 'PHQ-9 — Depressao' } },
      LEM_DIAS: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'],
      LEM_REPETIR: { diaria: 'Todo dia', semanal: 'Toda semana' },
      VMC_ICO_MAIL: '<svg></svg>',
      VMC_ICO_WHATS: '<svg></svg>',
      document: { activeElement: null, getElementById: id => elsAuto[id] || null, querySelectorAll: () => [] },
      window: { scrollTo: () => {} },
      secaoAtivaId: () => secAuto,
      abrirSecao: s => { secAuto = s; },
      vmcSincronizarSwitchesPrivacidade_: () => {},
      vmcGuardarEmissorPac_: () => {},
      profCarimbarContextoPac_: () => {},
      profRenderInicio_: () => {},
      finInicioCarregar_: () => {},
      vmcNovoIdEnvio_: () => 'novo-id-lem-23',
      vmcHumorIcone: n => '<svg class="ico ico-humor-' + n + '"><use href="#i-humor-' + n + '"/></svg>',
      vmcHumorNivel_: n => Number(n) || 0,
      profHomonimo_: () => '',
      profNormalizar_: s => String(s || '').toLowerCase(),
      lemHojeIso_: () => '2026-12-31',
      lemDataBR_: s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? (m[3] + '/' + m[2] + '/' + m[1]) : ''; },
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      prtSensivel_: () => '************************',
      chamarServidor: async (acao, dados, opcoes) => {
        srvAuto.push({ acao, dados, opcoes });
        return { ok: true, anamnese: { nome_completo: 'Marina Costa' }, automonitoramento: [{ data_registro: '30/12/2026', neg_preenchido: 'nao', pos_preenchido: 'sim' }] };
      }
    };
    vm.createContext(ctxAuto);
    [
      'vmcFormatarDataBR_', 'bibDataParaIsoOrd_', 'vmcObterDadosPacienteSobDemanda_',
      'pevZerar_', 'pevGuardar_', 'pevVoltar', 'lemOQue_', 'lemRegra_',
      'intProfPacientesAtivosAz_', 'autoProfZerar_', 'autoLemCapturarRascunhoPriv_',
      'autoProfSincronizarPrivacidade_', 'autoProfAbrirVisaoGeral', 'autoProfMudarAba_',
      'autoProfRotuloTipoUltimo_', 'autoProfLembretesAtivosDoPac_', 'autoProfRender_',
      'autoProfAbrirPainelPaciente_', 'autoProfRenderAbaLembretes_'
    ].forEach(fn => vm.runInContext(extrairFuncaoIndex(fn), ctxAuto));
    vm.runInContext(extrairVarLiteralIndex('AUTO_PROF') + ' var AUTO_LEM_RASCUNHO_PRIV_ = null; var _AUTO_PAINEL_SEQ = 0; var _AUTO_LEM_PAC_SEQ = 0;', ctxAuto);

    ctxAuto.autoProfAbrirVisaoGeral();
    const htmlAdesao = elsAuto.autoProfConteudo.innerHTML;

    ok('C1. Aba 1 de Automonitoramento exibe 4 KPIs, face SVG #i-humor-4 (zero emojis), vocabulario "aspecto agradavel", 0 quadrado de sigla e 0 chamadas N+1',
      secAuto === 'sec-prof-automonitoramento' &&
      srvAuto.length === 0 &&
      htmlAdesao.includes('Marina Costa') &&
      htmlAdesao.includes('#i-humor-4') &&
      htmlAdesao.includes('Registro de aspecto agradável') &&
      !htmlAdesao.includes('prof-pac-avatar'));

    await ctxAuto.autoProfAbrirPainelPaciente_('P23A');
    const abriuPev = secAuto === 'sec-auto-painel' && srvAuto.length === 1 && ctxAuto.PEV_STATE.origem === 'sec-prof-automonitoramento';
    ctxAuto.pevVoltar();
    const voltouAuto = secAuto === 'sec-prof-automonitoramento';

    ctxAuto.autoProfMudarAba_('lembretes');
    const htmlLem = elsAuto.autoProfConteudo.innerHTML;

    ctxAuto.PRT.ocultarDados = true;
    ctxAuto.autoProfRender_();
    const htmlLemMasc = elsAuto.autoProfConteudo.innerHTML;

    ok('C2. Painel de Evolucao carrega apenas 1 paciente sob demanda e volta em 1 clique; Aba 2 lista combinados transversais (auto + metas GAS) e mascara 100% sob PRT.ocultarDados',
      abriuPev && voltouAuto &&
      htmlLem.includes('Automonitoramento') &&
      htmlLem.includes('Metas Terapêuticas (GAS)') &&
      !htmlLemMasc.includes('Marina Costa'));
  });

  // ---- BLOCO D: Frente C3 — Intervencoes Cognitivas e Comportamentais (8 Protocolos + 6 Guias TCC, vocabulario §5) ----
  await tentaAsync('D. Frente C3 Intervencoes Cognitivas e Comportamentais', async () => {
    const ctxCat = {};
    vm.createContext(ctxCat);
    vm.runInContext(
      extrairVarLiteralIndex('QDR_MODELOS') + '\n' +
      extrairVarLiteralIndex('INT_DOMINIOS') + '\n' +
      extrairVarLiteralIndex('INT_PROTOCOLOS_TCC') + '\n' +
      extrairVarLiteralIndex('INT_GUIAS_CATALOGO'),
      ctxCat
    );

    const slugsEsperados = ['rpd', 'ativacao_comportamental', 'escada_exposicao', 'resolucao_problemas', 'insonia_3p', 'balanca_decisao', 'pensamento_emocao_corpo_acao', 'como_ansiedade_funciona'];
    const slugsAtuais = ctxCat.INT_PROTOCOLOS_TCC.map(x => x.slug);
    const todosExistemEmQdr = slugsEsperados.every(s => slugsAtuais.includes(s) && !!ctxCat.QDR_MODELOS[s]);

    const serialGuias = JSON.stringify(ctxCat.INT_GUIAS_CATALOGO) + ' ' + JSON.stringify(ctxCat.INT_PROTOCOLOS_TCC);
    const temConsultaProibida = /\bconsultas?\b/i.test(serialGuias);
    const temEmojiProibido = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2702}-\u{27B0}]/u.test(serialGuias);
    const guiasCompletos = ctxCat.INT_GUIAS_CATALOGO.length === 6 && ctxCat.INT_GUIAS_CATALOGO.every(g =>
      g.id && g.titulo && Array.isArray(g.conceito) && g.conceito.length >= 2 &&
      g.diagrama && Array.isArray(g.diagrama.nos) && g.diagrama.nos.length === 4 &&
      g.caso && Array.isArray(g.passos) && g.passos.length >= 4 &&
      g.pratica && Array.isArray(g.pratica.blocos) && g.pratica.blocos.length >= 4
    );

    ok('D1. INT_PROTOCOLOS_TCC conecta os 8 protocolos TCC homologados em QDR_MODELOS e INT_GUIAS_CATALOGO traz 6 guias completos com 0 "consulta" e 0 emojis (AGENTS.md §5)',
      ctxCat.INT_PROTOCOLOS_TCC.length === 8 && todosExistemEmQdr && guiasCompletos && !temConsultaProibida && !temEmojiProibido,
      { nProt: ctxCat.INT_PROTOCOLOS_TCC.length, nGuias: ctxCat.INT_GUIAS_CATALOGO.length, temConsultaProibida, temEmojiProibido });

    ok('D2. Aplicar protocolo chama profSalvarQuadro com { silencioso: true } e retorno 1-clique para sec-prof-intervencoes (assim como prtVoltarDeArquivos_)',
      /chamarServidor\('profSalvarQuadro'[\s\S]{0,420}\{\s*silencioso:\s*true\s*\}\)/.test(extrairFuncaoIndex('intProfConfirmarAplicarProtocolo_')) &&
      extrairFuncaoIndex('intProfConfirmarAplicarProtocolo_').includes("{ secao: 'sec-prof-intervencoes' }") &&
      extrairFuncaoIndex('prtVoltarDeArquivos_').includes("v === 'sec-prof-intervencoes'"));
  });

  // ---- BLOCO E: Frente C4 — Polimentos P2-01, P2-02, P2-03, Grid .age-topo-rapido, VAC-010 e Datas DD/MM/AAAA ----
  await tentaAsync('E. Frente C4 Polimentos 21.22.0', async () => {
    // P2-01 + Polimento #1 + Polimento #2 (regras CSS estaticas determinísticas)
    const pillHitMin = /\.prof-pac-pill\{[^}]*min-height:var\(--hit-min\)/.test(html);
    const perigoSemVermelho = /\.prof-pac-menu-item\.perigo-item\{color:var\(--c-ink-2\);\}/.test(html) &&
      !/\.prof-pac-menu-item\.perigo-item\{color:var\(--c-risk-ink\);\}/.test(html);
    const gridTopoRapido = /\.age-topo-rapido\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(html) &&
      (/\.age-topo-rapido\.age-topo-n3\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);\}/.test(html) ||
       /\.age-topo-rapido\.age-topo-n3\s*>\s*:first-child\{grid-column:1\s*\/\s*-1;\}/.test(html)) &&
      /@media\(max-width:380px\)\{\.age-topo-rapido(?:,\.age-topo-rapido\.age-topo-n3)?\{grid-template-columns:minmax\(0,1fr\);\}\}/.test(html);

    ok('E1. P2-01 (.prof-pac-pill >= --hit-min 44px), Polimento #1 (.age-topo-rapido CSS Grid 2x2 / 3 col / 1fr <=380px sem botao orfao) e Polimento #2 (VAC-010 sem vermelho em repouso em .perigo-item)',
      pillHitMin && perigoSemVermelho && gridTopoRapido,
      { pillHitMin, perigoSemVermelho, gridTopoRapido });

    // P2-02: ageCarregar_() guarda anti-loop quando profLerAgenda devolve janela parcial que nao cobre perPedido
    let nChamadasAge = 0;
    const ctxLoop = {
      PROF_SESSAO: { profissional_id: 'prof-1' },
      VMC_GERACAO_SESSAO: 1,
      calDataRef: new Real('2026-12-31T12:00:00-03:00'),
      calMiniMes: new Real('2026-12-01T12:00:00-03:00'),
      calVisao: 'semana',
      CAL_SESSOES: [],
      AGE: { agenda: null, carregando: false, carregandoChave: '', seqLeitura: 0, seqAplicada: 0, seqMutacao: 0, pendenteSwrResp: null, p: null, vista: '', sim: null, ocupado: false },
      AGE_SWR_MEM: { periodos: {}, ordem: [] },
      PROF_LISTA: [],
      ageIso_: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
      agePeriodo_: () => ({ de: '2026-12-01', ate: '2027-01-31' }),
      calRender: () => {},
      calBuscaRenderFiltroBar_: () => {},
      agePedidosRender_: () => {},
      ageSinoRender_: () => {},
      profRenderInicio_: () => {},
      ageContaDepois_: () => {},
      ageMsg_: () => {},
      // Servidor devolve janela menor (2026-12-15..2026-12-20) que NAO cobre agePeriodo_()!
      chamarServidor: async () => { nChamadasAge++; return { ok: true, de: '2026-12-15', ate: '2026-12-20', sessoes: [], pedidos: [], eventos: [] }; },
      iniLerQuieto: async () => { nChamadasAge++; return { ok: true, de: '2026-12-15', ate: '2026-12-20', sessoes: [], pedidos: [], eventos: [] }; },
      document: { getElementById: () => null }
    };
    vm.createContext(ctxLoop);
    ['calSegundaDaSemana_', 'ageSwrGuardarPeriodo_', 'ageSwrBuscarPeriodo_', 'ageDentro_', 'ageAplicar_', 'ageCarregar_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxLoop);
    });
    await ctxLoop.ageCarregar_(false, false);

    ok('E2. P2-02: quando profLerAgenda devolve janela que nao cobre perPedido (!ageDentro_()), ageCarregar_() executa 1 unica chamada sem recursao infinita',
      nChamadasAge === 1 && !ctxLoop.ageDentro_(),
      { nChamadasAge });

    // P2-03: AGE_RASCUNHO_PRIV_ preserva rascunho digitado no DOM de #ageModal antes de mascarar e restaura ao desmascarar
    const camposDom = {
      ageModal: { classList: { contains: c => c === 'show', remove: () => {} } },
      ageValor: { value: '320,00' },
      ageNotas: { value: 'Rascunho vivo antes do switch LGPD' },
      ageData: { value: '2026-12-31' },
      ageHoraCampo: { value: '15:00' },
      ageDur: { value: '50' }
    };
    const ctxDraft = {
      PRT: { ocultarDados: false },
      AGE: {
        vista: 'painel',
        _domMascarado: false,
        p: {
          aba: 'consulta', data: '2026-12-31', hora: '14:00', dur: 60, modalidade: 'online',
          valor: '250,00', notas: 'Nota antiga', busca: '', canc: { motivo: '' }, lem: {}, bloq: {}
        },
        pendenteSwrResp: null,
        seqMutacao: 0
      },
      AGE_AVISOS: [],
      secaoAtivaId: () => 'sec-prof-agenda-cal',
      calDataRef: null,
      calMiniMes: null,
      calBuscaSincronizarPrivacidade_: () => {},
      calBalaoEsconder_: () => {},
      ageMaisTopoFechar_: () => {},
      ageSincronizarGutterRodape_: () => {},
      ageRender_: () => {
        const oc = !!ctxDraft.PRT.ocultarDados;
        ctxDraft.AGE._domMascarado = oc;
        camposDom.ageValor.value = oc ? '****' : ctxDraft.AGE.p.valor;
        camposDom.ageNotas.value = oc ? '****' : ctxDraft.AGE.p.notas;
      },
      document: { getElementById: id => camposDom[id] || null }
    };
    vm.createContext(ctxDraft);
    ['ageLer_', 'ageCapturarRascunhoPriv_', 'ageRestaurarRascunhoPriv_', 'calRepintarPrivacidade_', 'ageFecharDeVez_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxDraft);
    });
    vm.runInContext('var AGE_RASCUNHO_PRIV_ = null;', ctxDraft);

    // Simula clique no switch LGPD: PRT.ocultarDados vira true ANTES de calRepintarPrivacidade_() rodar!
    ctxDraft.PRT.ocultarDados = true;
    ctxDraft.calRepintarPrivacidade_();
    const mascarouDom = camposDom.ageValor.value === '****' && camposDom.ageNotas.value === '****';

    // Desmascara: PRT.ocultarDados volta para false -> restaura rascunho vivo ('320,00' e 'Rascunho vivo antes do switch LGPD')!
    ctxDraft.PRT.ocultarDados = false;
    ctxDraft.calRepintarPrivacidade_();
    const restaurouVivo = camposDom.ageValor.value === '320,00' &&
      camposDom.ageNotas.value === 'Rascunho vivo antes do switch LGPD' &&
      ctxDraft.AGE.p.hora === '15:00';

    ctxDraft.ageFecharDeVez_();
    const limpouAoFechar = vm.runInContext('AGE_RASCUNHO_PRIV_ === null', ctxDraft);

    ok('E3. P2-03 (VAC-028 parity): alternar PRT.ocultarDados (false -> true -> false) com #ageModal aberto captura o rascunho vivo do DOM antes de mascarar, restaura ao desmascarar e limpa ao fechar',
      mascarouDom && restaurouVivo && limpouAoFechar,
      { mascarouDom, restaurouVivo, limpouAoFechar, valorFinal: camposDom.ageValor.value, notaFinal: camposDom.ageNotas.value });

    // Polimento Visual #3: datas ISO AAAA-MM-DD em #sec-prof-pacientes (Anamnese, Inclusao, Alerta) formatadas como DD/MM/AAAA
    const ctxDt = {
      PRT: { ocultarDados: false },
      esc: s => String(s == null ? '' : s),
      prtSensivel_: () => '****',
      vmcHumorIcone: () => '<svg></svg>',
      vmcNumeroDoItem_: () => '9',
      lemDataBR_: s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? (m[3] + '/' + m[2] + '/' + m[1]) : ''; }
    };
    vm.createContext(ctxDt);
    ['profEscHtml_', 'vmcFormatarDataBR_', 'profRenderizarIndicadores_'].forEach(fn => vm.runInContext(extrairFuncaoIndex(fn), ctxDt));
    const indHtml = ctxDt.profRenderizarIndicadores_({
      ind_total_auto: 0,
      ind_ultima_escala_nome: 'PHQ-9',
      ind_ultima_escala_faixa: 'Leve',
      ind_ultima_escala_data: '2026-12-28',
      ind_alertas: [{ instrumento: 'PHQ-9', item: '9', data: '2026-12-28' }]
    });

    ok('E4. Polimento Visual #3: vmcFormatarDataBR_ e profRenderizarIndicadores_ formatam datas ISO AAAA-MM-DD para DD/MM/AAAA preservando datas ja em DD/MM/AAAA',
      ctxDt.vmcFormatarDataBR_('2026-12-28') === '28/12/2026' &&
      ctxDt.vmcFormatarDataBR_('28/12/2026') === '28/12/2026' &&
      indHtml.includes('(28/12/2026)') &&
      indHtml.includes('· 28/12/2026') &&
      !indHtml.includes('2026-12-28'),
      { indHtml });
  });

  // ---- BLOCO F: Hardening /claude-review (P0-1, P1-2, P1-3, P1-4, P2-5..P2-9) ----
  await tentaAsync('F. Hardening /claude-review 9/9', async () => {
    const srcSyncSw = extrairFuncaoIndex('vmcSincronizarSwitchesPrivacidade_');
    const srcPevVoltar = extrairFuncaoIndex('pevVoltar');
    const srcEscVoltar = extrairFuncaoIndex('escPainelVoltar');
    const srcAplicarProt = extrairFuncaoIndex('intProfConfirmarAplicarProtocolo_');
    const srcCompGuia = extrairFuncaoIndex('intProfConfirmarCompartilharGuia_');
    const srcQualEsc = extrairFuncaoIndex('vmcQualCamadaAbertaAcimaFoco_');
    const srcFechaEsc = extrairFuncaoIndex('vmcFecharCamadaInternaEscape_');
    const srcObterPac = extrairFuncaoIndex('vmcObterDadosPacienteSobDemanda_');
    const srcModalFechar = extrairFuncaoIndex('intProfModalFechar_');

    ok('F1. Hardening P0-1: vmcSincronizarSwitchesPrivacidade_ repinta Biblioteca/Intervencoes/Automonitoramento mesmo em segundo plano e pevVoltar/escPainelVoltar repintam no retorno',
      srcSyncSw.includes('bibRenderVisaoGeral_()') &&
      !srcSyncSw.includes("secaoAtivaId() === 'sec-prof-biblioteca' && typeof PROF_SESSAO") &&
      srcPevVoltar.includes("autoProfRender_()") &&
      srcEscVoltar.includes("bibRenderVisaoGeral_()"));

    ok('F2. Hardening P1-2 + P2-5: #autoLemForm permanece intocado em atualizacao in-place da busca/filtros/Encerrar e possui simetria Escape 1:1 (auto_lem_encerrar -> auto_lem_form)',
      !extrairFuncaoIndex('autoProfRenderAbaLembretes_').includes('&& !AUTO_PROF.formAberto') &&
      srcQualEsc.includes("return 'auto_lem_encerrar'") &&
      srcQualEsc.includes("return 'auto_lem_form'") &&
      srcFechaEsc.includes('autoLemCancelarEncerrar_(true)') &&
      srcFechaEsc.includes('autoLemFecharForm_(true)'));

    ok('F3. Hardening P1-3 + P1-4 + P2-7 + P2-8 + P2-9: id_envio idempotente + guarda modalAindaAberto, guardas secaoAtivaId pos-await, profPreVersao_, zero "modo consulta" e limpeza de tem-3-acoes',
      srcAplicarProt.includes('INT_PROF_MODAL.idEnvio') &&
      srcAplicarProt.includes('if (!modalAindaAberto') &&
      !srcAplicarProt.includes('modo consulta') &&
      srcCompGuia.includes('!PROF_PACIENTES_MEM[sig]') &&
      srcObterPac.includes('profPreVersao_') &&
      srcModalFechar.includes("remove('tem-3-acoes')"));
  });

  console.log('\n' + passo + ' verificacoes · ' + falhas + ' falha(s)');
  if (falhas > 0) process.exit(1);
})();
