/* Pacote 21.25.0 (@170 · 220a edicao — Nova Tela Meus Pacientes #sec-prof-pacientes em Caixa de E-mail Clinica de 3 Colunas
   + Painel de Leitura Longitudinal 360 em 0 ms + 4 Micro-Ajustes Clinicos @vmc-supervisor + P2-01/P2-02 de 21.24.0):
   Uso: node scripts/testes/backend_21_25_0_pacientes_mailbox_360.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
// 2027-01-01 = sexta-feira (semana corrente Seg 2026-12-28 .. Dom 2027-01-03)
let AGORA = new Real(2027, 0, 1, 14, 0, 0).getTime();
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
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf })');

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
global.ScriptApp.getOAuthToken = () => 'tok-script-21250';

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
  throw new Error('Fechamento nao encontrado para: ' + nome);
}

function mkEl(id) {
  return {
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    checked: true,
    disabled: false,
    placeholder: '',
    isConnected: true,
    dataset: {},
    attributes: {},
    style: {},
    classList: {
      _s: new Set(),
      add(...cs) { cs.forEach(c => this._s.add(c)); },
      remove(...cs) { cs.forEach(c => this._s.delete(c)); },
      toggle(c, f) {
        const on = f === undefined ? !this._s.has(c) : !!f;
        if (on) this._s.add(c); else this._s.delete(c);
        return on;
      },
      contains(c) { return this._s.has(c); }
    },
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
    removeAttribute(k) { delete this.attributes[k]; },
    getBoundingClientRect() { return { left: 920, right: 1080, top: 140, bottom: 184, width: 160, height: 44 }; },
    getClientRects() { return [{ width: 120, height: 44 }]; },
    closest(sel) {
      if (this._closestHit && sel.includes(this._closestHit)) return this;
      return null;
    },
    querySelector() { return { focus() {} }; },
    querySelectorAll() { return []; },
    focus() { this._focou = (this._focou || 0) + 1; }
  };
}

(async function main() {
  console.log('=== Pacote 21.25.0 — Meus Pacientes Caixa Clinica 3 Colunas + Painel 360 em 0 ms + Micro-Ajustes @vmc-supervisor + P2-01/P2-02 ===');

  // =========================================================================
  // BLOCO A — Paridade de versao 21.25.0, invariantes estruturais e CSS responsivo
  // =========================================================================
  await tentaAsync('A. Paridade 21.25.0, invariantes e layout contextual largo', async () => {
    const ping = h.post({ acao: 'ping' });
    const linha2 = linhasHtml[1] || '';
    const mDoPost = srcCodigo.slice(srcCodigo.indexOf('function doPost('), srcCodigo.indexOf('function _rotearAcao_(') > 0 ? srcCodigo.indexOf('function _rotearAcao_(') : srcCodigo.length);
    const acoesCase = (srcCodigo.match(/case\s+'[a-zA-Z0-9_]+'\s*:/g) || []);
    const mLotePrt = /function _loteProntuario_\([\s\S]*?return\s*\[([\s\S]*?)\];/.exec(srcCodigo);
    const abasPrt = mLotePrt ? mLotePrt[1].split(',').map(s => s.trim()).filter(Boolean) : [];
    void mDoPost;

    ok('A1. VERSAO_PACOTE === 21.25.0.1 no ping, linha 2 de index-dev.html termina em Pacote 21.25.0.1 (01/01/2027) -->, 0 acoes novas e 12 abas em _loteProntuario_()',
      ping && ping.ok === true && ping.versao_pacote === '21.25.0.1' &&
      linha2.endsWith('— Pacote 21.25.0.1 (01/01/2027) -->') &&
      acoesCase.length >= 153 && abasPrt.length === 12,
      { ping, fimLinha2: linha2.slice(-60), abasPrt: abasPrt.length });

    const fimStyle = html.indexOf('</style>');
    const css = html.slice(0, fimStyle);
    const srcAbrirSecao = extrairFuncaoIndex('abrirSecao');

    ok('A2. Layout contextual largo 1340px ativado apenas em #sec-prof-pacientes (abrirSecao), 3 colunas desktop, 2 colunas 900..1079px, mobile <900px, VAC-029 zero background var(--c-action) e polimento .prof-hub-grid <=440px',
      css.includes('max-width:1340px') &&
      css.includes('.pac-mailbox') &&
      css.includes('@media (max-width:1079px)') &&
      css.includes('@media (max-width:899px)') &&
      css.includes('@media (max-width:440px)') &&
      /max-width:440px[\s\S]{0,80}\.prof-hub-grid\{grid-template-columns:1fr;\}/.test(css) &&
      !/background(?:-color)?\s*:\s*var\(--c-action(?:-hover|-press|-ring)?\)/.test(css) &&
      srcAbrirSecao.includes("idSecao === 'sec-prof-pacientes'") &&
      srcAbrirSecao.includes("'vmc-pac-largo'"));

    ok('A3. Invariante de fronteira: Ficha Individual Completa (#sec-prof-paciente) preserva 100% seus 10 cartoes verticais PAC_FICHA_ABAS fechados por padrao e #profBtnNovoPaciente sem + duplicado',
      html.includes('id="sec-prof-paciente"') &&
      html.includes('var PAC_FICHA_ABAS = [') &&
      html.includes('id="profBtnNovoPaciente"') &&
      />[\s]*<svg[^>]*><use href="#i-plus-circle"\/><\/svg>\s*Cadastrar novo paciente<\/button>/.test(html));
  });

  // =========================================================================
  // BLOCO B — Absorcao dos 2 P2 da Auditoria 4-Olhos de 21.24.0 (P2-01 e P2-02)
  // =========================================================================
  await tentaAsync('B. Absorcao obrigatoria P2-01 (foco Hub/#profCadModal) e P2-02 (profEvHtml_ sem data-sigla/onclick sob LGPD)', async () => {
    const elsB = {
      profHubBtnAgenda: mkEl('profHubBtnAgenda'),
      profHubBtnPacientes: mkEl('profHubBtnPacientes'),
      profHubBtnRegistros: mkEl('profHubBtnRegistros'),
      pacBtnAplicarRecurso: mkEl('pacBtnAplicarRecurso'),
      profBtnNovoPaciente: mkEl('profBtnNovoPaciente'),
      profCadModal: mkEl('profCadModal'),
      profCadNome: mkEl('profCadNome'),
      profCadEmail: mkEl('profCadEmail'),
      profCadTel: mkEl('profCadTel'),
      profCadGenero: mkEl('profCadGenero'),
      profCadErro: mkEl('profCadErro'),
      profCadCampos: mkEl('profCadCampos'),
      profCadFeito: mkEl('profCadFeito'),
      profCadBtnEnviar: mkEl('profCadBtnEnviar'),
      profCadBtnCancelar: mkEl('profCadBtnCancelar')
    };
    const subCardDetached = mkEl('profAtalhoNovo');
    subCardDetached.isConnected = false; // desconectado por profHubFechar_(false) -> subEl.innerHTML = ''
    subCardDetached._closestHit = '.prof-hub-subcard';

    const ctxP2 = vm.createContext({
      PROF_HUB_ABERTO: 'pacientes',
      PROF_HUB_ULTIMO_BOTAO_ID: '',
      PROF_CONVITE: { cad: { sigla: '', telefone: '', link: '' } },
      VMC_OVERLAY_STACK: [],
      PRT: { ocultarDados: false },
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      prtSensivel_: () => '****',
      profHomonimo_: () => 'ana@clinica.test',
      profHubFechar_: () => { ctxP2.PROF_HUB_ABERTO = ''; },
      profAbrirModalCadastro: () => {},
      profConviteAtualizar_: () => {},
      profConviteMsg_: () => {},
      document: {
        getElementById: id => elsB[id] || null
      }
    });

    ['profHubBotaoIdDe_', 'profHubAcionarSub_', 'vmcOverlayFallbackAcionador_', 'vmcOverlayRestaurarFocoEntry_', 'profEvHtml_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxP2);
    });

    // Simula clique em Hub Pacientes -> Cadastrar novo paciente (subcard desconectado pelo fechamento do Hub)
    ctxP2.profHubAcionarSub_('novo');
    const fallbackHubPac = ctxP2.vmcOverlayFallbackAcionador_(subCardDetached);
    ctxP2.vmcOverlayRestaurarFocoEntry_({ acionador: subCardDetached, acionadorFallback: fallbackHubPac });

    // Simula abertura direta por #profBtnNovoPaciente em Meus Pacientes
    ctxP2.vmcOverlayRestaurarFocoEntry_({ acionador: elsB.profBtnNovoPaciente, acionadorFallback: null });

    const srcSair = extrairFuncaoIndex('sairDoSistema');
    const srcAbrirCad = extrairFuncaoIndex('profAbrirModalCadastro');
    const srcFecharCad = extrairFuncaoIndex('profFecharModalCadastro');

    ok('B1. P2-01: profHubAcionarSub_ memoriza PROF_HUB_ULTIMO_BOTAO_ID antes de profHubFechar_(false), vmcOverlayFallbackAcionador_ resolve #profHubBtnPacientes mesmo com subcard desconectado, restaura foco a #profHubBtnPacientes ou #profBtnNovoPaciente e limpa no logout',
      ctxP2.PROF_HUB_ULTIMO_BOTAO_ID === 'profHubBtnPacientes' &&
      fallbackHubPac === elsB.profHubBtnPacientes &&
      elsB.profHubBtnPacientes._focou === 1 &&
      elsB.profBtnNovoPaciente._focou === 1 &&
      srcSair.includes("PROF_HUB_ULTIMO_BOTAO_ID = ''") &&
      srcAbrirCad.includes("vmcOverlayAbrir_({ id: 'profCadModal'") &&
      srcFecharCad.includes('vmcOverlayReconciliarFechamentosSincrono_()'));

    const pacEv = { sigla: 'P_SIG_SECRETA', nome_completo: 'Helena Vasconcelos', email: 'ana@clinica.test' };
    ctxP2.PRT.ocultarDados = false;
    const evClaro = ctxP2.profEvHtml_(pacEv, 'escala', 'PHQ-9: Leve', 'Hoje', false);
    ctxP2.PRT.ocultarDados = true;
    const evOculto = ctxP2.profEvHtml_(pacEv, 'escala', '****', '****', true);

    ok('B2. P2-02 (VAC-030/VAC-032): sob PRT.ocultarDados === true, profEvHtml_ renderiza <button disabled aria-disabled="true"> omitindo 100% data-sigla, onclick e e-mail homonimo do DOM',
      evClaro.includes('data-sigla="P_SIG_SECRETA"') &&
      evClaro.includes('onclick="profAbrirPaciente(this.dataset.sigla)"') &&
      !evOculto.includes('data-sigla') &&
      !evOculto.includes('P_SIG_SECRETA') &&
      !evOculto.includes('onclick=') &&
      !evOculto.includes('Helena') &&
      !evOculto.includes('ana@clinica.test') &&
      evOculto.includes('disabled aria-disabled="true"'),
      { evOculto });
  });

  // =========================================================================
  // BLOCO C — 8 Pastas Clinicas, 6 Modos de Ordenacao (Cascata Anti-Abandono TCC #4) e Matriz Etica VAC-010 + BSS #3
  // =========================================================================
  await tentaAsync('C. 8 Pastas Clinicas, 6 Ordenacoes (Cascata Anti-Abandono TCC), GAS 3 Cores (#1), Banner Dedicado Faixa 2 (#2) e BSS escoreOculto (#3)', async () => {
    const dom = {};
    ['profPacientesConteudo', 'pacListaSwDados', 'profPacMenuPop', 'pacMailboxSubtitulo',
     'pacMailboxRoot', 'pacMailboxNav', 'pacMailboxCount', 'pacMailboxList', 'pacMailboxDetail',
     'profBuscaPaciente', 'profOrdemPacientes', 'pacBtnVoltarLista', 'pacBtnAplicarRecurso',
     'pacItem-0', 'pacItem-1', 'pacItem-2'].forEach(id => { dom[id] = mkEl(id); });

    // 7 pacientes cobrindo 100% das 8 pastas, 6 ordenacoes e 4 micro-ajustes clinicos
    const carteira = [
      {
        // 1) Risco critico ativo nao visto + escala concomitante leve (testa @vmc-supervisor #2: banner vermelho dedicado no topo sem pintar card inteiro)
        sigla: 'P_RISCO', nome_completo: 'Daniela Risco Ativo', email: 'daniela@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-06-10', data_anamnese: '12/06/2026', aceite_em: '11/06/2026', tem_senha: true, tem_telefone: true,
        ind_primeira_sessao_data: '2026-06-15', ind_sessoes_realizadas: 14, ind_evo_pendentes: 0,
        ind_ultima_sessao: { id: 's-r1', data: '2026-12-29', hora: '15:00', modalidade: 'online', tem_evo: true, tem_notas: true },
        ind_proxima_sessao: { id: 's-r2', data: '2027-01-02', hora: '15:00', modalidade: 'online', confirmada: true },
        ind_ultima_escala_nome: 'GAD-7', ind_ultima_escala_faixa: 'Leve', ind_ultima_escala_data: '2026-12-29', ind_total_escalas: 5,
        ind_alertas: [{ id_alerta: 'P_RISCO|PHQ-9|item_09|2026-12-29', instrumento: 'PHQ-9', item: 'item_09', data: '29/12/2026' }],
        ind_total_auto: 8, ind_ultimo_auto: { data: '2026-12-29', hora: '20:00', humor: 3 },
        ind_lembretes_ativos: { total: 0, auto: false, escalas: 0, metas: false, quadros: false },
        escalas_liberadas: [], lembretes: [], valor_sessao: '280'
      },
      {
        // 2) Risco real de abandono (dropout TCC @vmc-supervisor #4): 19 sessoes realizadas, SEM proxima sessao, 203 dias desde auto SEM plano diario (VAC-010: ZERO vermelho e ZERO "Ultimo registro: 203 dias"!)
        sigla: 'P_DROPOUT', nome_completo: 'Eduardo Veterano Sem Agenda', email: 'eduardo@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-03-01', data_anamnese: '03/03/2026', aceite_em: '02/03/2026', tem_senha: true, tem_telefone: true,
        ind_primeira_sessao_data: '2026-03-05', ind_sessoes_realizadas: 19, ind_evo_pendentes: 0,
        ind_ultima_sessao: { id: 's-d1', data: '2026-12-18', hora: '18:00', modalidade: 'presencial', tem_evo: true, tem_notas: false },
        ind_proxima_sessao: null,
        ind_dias_desde_auto: 203, ind_total_auto: 2, ind_ultimo_auto: { data: '2026-06-12', hora: '10:00', humor: 4 },
        ind_lembretes_ativos: { total: 0, auto: false, escalas: 0, metas: false, quadros: false },
        ind_ultima_escala_nome: 'PSS-10', ind_ultima_escala_faixa: 'Estresse moderado', ind_ultima_escala_data: '2026-12-18', ind_total_escalas: 4,
        metas_gas: [{ id: 'gas-edu', titulo: 'Regulacao emocional', status: 'ativo', metas_ativas_count: 3, t_inicial: 35, t_atual: 54, delta_t: 19, data_alvo: '2027-02-28', ultimos_t: [{ data: '2026-10-01', t_score: 35 }, { data: '2026-11-15', t_score: 46, parcial: true }, { data: '2026-12-18', t_score: 54 }] }],
        ind_alertas: [], escalas_liberadas: [], lembretes: []
      },
      {
        // 3) Triagem / onboarding (0 sessoes realizadas, sem proxima sessao, !tem_senha -> @vmc-supervisor #4 deve vir DEPOIS de P_DROPOUT na ordenacao risco!)
        sigla: 'P_TRIAGEM', nome_completo: 'Amanda Triagem Inicial', email: 'amanda@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-12-30', data_anamnese: '', aceite_em: '', tem_senha: false, tem_telefone: false,
        ind_primeira_sessao_data: '', ind_sessoes_realizadas: 0, ind_evo_pendentes: 0,
        ind_ultima_sessao: null, ind_proxima_sessao: null,
        ind_dias_desde_auto: 55, ind_total_auto: 0, ind_ultimo_auto: null,
        ind_lembretes_ativos: { total: 0, auto: false, escalas: 0, metas: false, quadros: false },
        ind_alertas: [], escalas_liberadas: ['PHQ-9'], lembretes: []
      },
      {
        // 4) BSS respondida sem alerta ativo + GAS em partida (T=42 < 50 com delta_t=+4 >= 0 -> INDIGO @vmc-supervisor #1) + quadro colaborativo aberto
        sigla: 'P_BSS', nome_completo: 'Beatriz Escala BSS', email: 'beatriz@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-09-10', data_anamnese: '12/09/2026', aceite_em: '10/09/2026', tem_senha: true, tem_telefone: true,
        ind_primeira_sessao_data: '2026-09-14', ind_sessoes_realizadas: 10, ind_evo_pendentes: 0,
        ind_ultima_sessao: { id: 's-b1', data: '2026-12-23', hora: '11:00', modalidade: 'online', tem_evo: true, tem_notas: true },
        ind_proxima_sessao: { id: 's-b2', data: '2027-01-01', hora: '16:00', modalidade: 'online', confirmada: true },
        ind_ultima_escala_nome: 'BSS', ind_ultima_escala_faixa: '', ind_ultima_escala_data: '2026-12-28', ind_total_escalas: 2,
        metas_gas: [{ id: 'gas-bia', status: 'ativo', metas_ativas_count: 2, t_inicial: 38, t_atual: 42, delta_t: 4, ultimos_t: [{ data: '2026-11-01', t_score: 38 }, { data: '2026-12-23', t_score: 42 }] }],
        quadros_clinicos: { total_ativos: 2, abertos_paciente: 1, preenchidos_paciente: 1, pendentes_revisao: 0, ultimo_titulo: 'Registro de Pensamentos' },
        ind_lembretes_ativos: { total: 2, auto: true, escalas: 0, metas: false, quadros: true },
        ind_total_auto: 12, ind_ultimo_auto: { data: '2026-12-31', hora: '21:00', humor: 4 },
        ind_alertas: [], escalas_liberadas: [], lembretes: []
      },
      {
        // 5) GAS em regressao (delta_t = -6 < 0 -> AMBAR @vmc-supervisor #1) + 2 evolucoes pendentes -> Tier 4 da cascata
        sigla: 'P_GASNEG', nome_completo: 'Caio Regressao GAS', email: 'caio@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-07-01', data_anamnese: '05/07/2026', aceite_em: '02/07/2026', tem_senha: true, tem_telefone: true,
        ind_primeira_sessao_data: '2026-07-08', ind_sessoes_realizadas: 11, ind_evo_pendentes: 2,
        ind_ultima_sessao: { id: 's-c1', data: '2026-12-26', hora: '10:00', modalidade: 'presencial', tem_evo: false, tem_notas: true },
        ind_proxima_sessao: { id: 's-c2', data: '2027-01-08', hora: '10:00', modalidade: 'presencial', confirmada: false },
        metas_gas: { id: 'gas-caio', status: 'ativo', metas_ativas_count: 2, t_inicial: 44, t_atual: 38, delta_t: -6, ultimos_t: [{ data: '2026-11-10', t_score: 44 }, { data: '2026-12-26', t_score: 38 }] },
        ind_lembretes_ativos: { total: 1, auto: true, escalas: 0, metas: false, quadros: false },
        lembretes: [{ id: 'lem-caio-1', tipo: 'auto', atrasado: '2026-12-27' }],
        ind_dias_desde_auto: 10, ind_total_auto: 4, ind_ultimo_auto: { data: '2026-12-21', hora: '19:00', humor: 2 },
        ind_alertas: [], escalas_liberadas: []
      },
      {
        // 6) Paciente com alerta ja arquivado em PROF_CAIXA_VISTOS (nao deve entrar em risco nem exibir vermelho!)
        sigla: 'P_ESTAVEL', nome_completo: 'Fernanda Estavel', email: 'fernanda@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-11-01', data_anamnese: '02/11/2026', aceite_em: '01/11/2026', tem_senha: true, tem_telefone: true,
        ind_primeira_sessao_data: '2026-11-05', ind_sessoes_realizadas: 6, ind_evo_pendentes: 0,
        ind_ultima_sessao: { id: 's-f1', data: '2026-12-20', hora: '09:00', modalidade: 'online', tem_evo: true, tem_notas: false },
        ind_proxima_sessao: { id: 's-f2', data: '2027-01-09', hora: '09:00', modalidade: 'online', confirmada: true },
        ind_alertas: [{ id_alerta: 'P_ESTAVEL|PHQ-9|item_09|2026-11-10', instrumento: 'PHQ-9', item: '9', data: '10/11/2026' }],
        ind_ultima_escala_nome: 'PHQ-9', ind_ultima_escala_faixa: 'Mínimo', ind_ultima_escala_data: '2026-12-20', ind_total_escalas: 3,
        ind_lembretes_ativos: { total: 0, auto: false, escalas: 0, metas: false, quadros: false },
        ind_alertas_vistos_teste: true, escalas_liberadas: [], lembretes: []
      },
      {
        // 7) Alta / Desativado
        sigla: 'P_ALTA', nome_completo: 'Gustavo Alta Terapeutica', email: 'gustavo@exemplo.test', ativo: 'Nao',
        data_cadastro: '2026-01-10', data_anamnese: '12/01/2026', aceite_em: '10/01/2026', tem_senha: true, tem_telefone: true,
        ind_primeira_sessao_data: '2026-01-15', ind_sessoes_realizadas: 24, ind_evo_pendentes: 0,
        ind_alertas: [], escalas_liberadas: [], lembretes: []
      }
    ];

    let chamadasSwr = [];
    let usarDomVivo = false;
    let routerEventos = [];
    let copAbertoPara = null;
    const htmlLf = html.replace(/\r\n/g, '\n');
    const iniEsc = htmlLf.indexOf('const ESC_ESCALAS = {');
    const fimEsc = htmlLf.indexOf('\n};\n', iniEsc) + 3;
    const ctx = vm.createContext({
      Date: DataFixa, Math, Number, String, Boolean, Array, Object, Set, Map, RegExp, JSON, parseInt, parseFloat, isNaN, isFinite, Infinity,
      setTimeout, clearTimeout,
      PROF_SESSAO: { profissional_id: 'PROF_NP' },
      VMC_GERACAO_SESSAO: 1,
      PROF_PAC_PASTAS_DEF: undefined,
      PROF_PAC_ESTADO: { pasta: 'ativos', filtro: 'ativos', busca: '', ordem: 'az', selSigla: '', mobileDetalheAberto: false, recursosPopAberto: false, menuAbertoNoPointerdown: false, swrTimer: null, swrSeq: 0 },
      PROF_PAC_VISIVEIS_MEM: [],
      PROF_PAC_DETALHE_SIGLA_MEM: '',
      PROF_PACIENTES_MEM: {},
      PROF_LISTA: carteira,
      PRT: { ocultarDados: false },
      vmcHojeIsoBrt_: () => '2027-01-01',
      secaoAtivaId: () => 'sec-prof-pacientes',
      profPreVersao_: sig => '0:' + sig,
      profPreBuscar_: sig => {
        chamadasSwr.push(sig);
        return Promise.resolve({ ok: true, resp: null });
      },
      profCaixaVistosMapa_: () => ({ 'P_ESTAVEL|PHQ-9|item_09|2026-11-10': true }),
      vmcRouterAoAbrirOverlay_: id => { routerEventos.push('abrir:' + id); },
      vmcRouterAoFecharOverlay_: id => { routerEventos.push('fechar:' + id); },
      copAbrirPaciente_: (sig, orig) => { copAbertoPara = { sig, orig }; },
      vmcPacMemPorSigla_: sig => ctx.PROF_PACIENTES_MEM[sig] || null,
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      prtSensivel_: v => (ctx.PRT.ocultarDados ? '****' : String(v == null ? '' : v)),
      profSemPacientesHtml_: () => '<div>sem-pacientes</div>',
      document: {
        activeElement: null,
        getElementById: id => {
          if (!usarDomVivo && ['profBuscaPaciente', 'pacMailboxRoot', 'pacMailboxNav', 'pacMailboxCount', 'pacMailboxList', 'pacMailboxDetail', 'profOrdemPacientes'].includes(id)) {
            return null;
          }
          return dom[id] || null;
        }
      },
      window: { innerWidth: 1360, matchMedia: () => ({ matches: false }) }
    });

    vm.runInContext(htmlLf.slice(iniEsc, fimEsc) + '\nthis.ESC_ESCALAS = ESC_ESCALAS;', ctx);
    vm.runInContext(
      html.slice(html.indexOf('var PROF_PAC_PASTAS_DEF = ['), html.indexOf('function profPacNormalizarPasta_(')),
      ctx
    );
    ['profEscHtml_', 'profNormalizar_', 'profHomonimo_', 'vmcNumeroDoItem_', 'profIdAlertaDe_', 'profChaveAtrasoDe_',
     'profPacNormalizarPasta_', 'profPacNormalizarOrdem_', 'profPacZerarEstado_',
     'profPacEhViewportMobile_', 'profPacDetalheMobileEstaAberto_', 'profPacFecharDetalheMobile_',
     'profFiltrarPacientes_', 'profPacLimparBusca_', 'profPacMudarOrdem_', 'profPacMudarFiltro_',
     'profPacMenuEstaAberto_', 'profPacPosicionarMenu_', 'profPacInstalarMenuPop_', 'profPacMenuFechar_', 'profPacMenuAlternar_',
     'profPacAcaoDetalhe_', 'profPacHidratarSelecionadoSwr_', 'profPacSelecionarPorIdx_', 'profPacListaKeydown_', 'profPacResumoGas_',
     'profRenderPacientes_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctx);
    });

    // 1) Verifica classificacao exata nas 8 pastas + disparo SWR silencioso de APENAS 1 paciente (Zero N+1!)
    ctx.profRenderPacientes_();
    const htmlInicial = dom.profPacientesConteudo.innerHTML;
    const swrNoRenderInicial = chamadasSwr.slice();

    const porPasta = {};
    ['ativos', 'risco', 'semana', 'sem_proxima', 'tarefas', 'gas', 'onboarding', 'inativos'].forEach(pid => {
      ctx.profPacMudarFiltro_(pid);
      porPasta[pid] = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    });

    ok('C1. As 8 pastas clinicas de #pacMailboxNav classificam exatamente cada carteira (ativos=6, risco=1 filtrando caixa_vistos, semana=2 Seg..Dom, sem_proxima=2, tarefas=3, gas=3, onboarding=1, inativos=1)',
      porPasta.ativos.length === 6 &&
      JSON.stringify(porPasta.risco) === JSON.stringify(['P_RISCO']) &&
      JSON.stringify(porPasta.semana) === JSON.stringify(['P_BSS', 'P_RISCO']) &&
      JSON.stringify(porPasta.sem_proxima) === JSON.stringify(['P_TRIAGEM', 'P_DROPOUT']) &&
      JSON.stringify(porPasta.tarefas) === JSON.stringify(['P_TRIAGEM', 'P_BSS', 'P_GASNEG']) &&
      JSON.stringify(porPasta.gas) === JSON.stringify(['P_BSS', 'P_GASNEG', 'P_DROPOUT']) &&
      JSON.stringify(porPasta.onboarding) === JSON.stringify(['P_TRIAGEM']) &&
      JSON.stringify(porPasta.inativos) === JSON.stringify(['P_ALTA']),
      porPasta);

    ok('C2. Zero tempestade N+1: renderizar carteira de 7 pacientes dispara hidratacao SWR silenciosa SOMENTE para o 1 paciente selecionado inicialmente',
      swrNoRenderInicial.length === 1 && swrNoRenderInicial[0] === 'P_TRIAGEM' &&
      dom.pacMailboxSubtitulo.textContent === '6 ativos · 2 com sessão nesta semana',
      { swrNoRenderInicial, subtitulo: dom.pacMailboxSubtitulo.textContent });

    // 2) Verifica os 6 modos de ordenacao na pasta ativos, especialmente Cascata Anti-Abandono TCC (@vmc-supervisor #4)
    ctx.profPacMudarFiltro_('ativos');
    ctx.profPacMudarOrdem_('risco');
    const ordRiscoCascata = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    ctx.profPacMudarOrdem_('prox');
    const ordProx = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    ctx.profPacMudarOrdem_('tempo');
    const ordTempo = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    ctx.profPacMudarOrdem_('ult');
    const ordUlt = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    ctx.profPacMudarOrdem_('gas');
    const ordGas = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    ctx.profPacMudarOrdem_('az');
    const ordAz = ctx.PROF_PAC_VISIVEIS_MEM.slice();

    ok('C3. Cascata anti-abandono TCC (@vmc-supervisor #4) e todos os 6 modos de ordenacao: 1o risco ativo (P_RISCO) -> 2o sem proxima sessao com >=1 sessoes (P_DROPOUT) -> 3o triagem 0 sessoes (P_TRIAGEM) -> 4o evo pendente / GAS ΔT<0 (P_GASNEG) -> demais A-Z',
      JSON.stringify(ordRiscoCascata) === JSON.stringify(['P_RISCO', 'P_DROPOUT', 'P_TRIAGEM', 'P_GASNEG', 'P_BSS', 'P_ESTAVEL']) &&
      ordProx[0] === 'P_BSS' && ordProx[1] === 'P_RISCO' &&
      ordTempo[0] === 'P_DROPOUT' &&
      ordUlt[0] === 'P_RISCO' && ordUlt[1] === 'P_GASNEG' &&
      JSON.stringify(ordGas.slice(0, 3)) === JSON.stringify(['P_DROPOUT', 'P_BSS', 'P_GASNEG']) &&
      ordAz[0] === 'P_TRIAGEM',
      { ordRiscoCascata, ordProx, ordTempo, ordUlt, ordGas });

    // 3) Matriz Etica VAC-010 + Micro-Ajustes #1 (GAS 3 cores), #2 (Banner dedicado Faixa 2) e #3 (BSS sem undefined/faixa)
    const htmlAtivos = dom.profPacientesConteudo.innerHTML;
    const pilulasVermelhasLista = (htmlAtivos.match(/pac-pill-risco/g) || []).length;

    // Seleciona P_DROPOUT (GAS T 54 >= 50 -> teal pac-pill-pos, 203 dias sem auto sem plano ativo -> 0 "Ultimo registro" e 0 vermelho, sparkline SVG + legenda SVG VAC-015)
    ctx.PROF_PAC_ESTADO.selSigla = 'P_DROPOUT';
    ctx.profRenderPacientes_();
    const htmlDropout = dom.profPacientesConteudo.innerHTML;

    // Seleciona P_RISCO (alerta PHQ-9 item 9 + GAD-7 Leve -> banner .pac-360-risk-banner no topo da Faixa 2, card #pac360Faixa2 NAO tem classe vermelha e GAD-7 Leve permanece teal!)
    ctx.PROF_PAC_ESTADO.selSigla = 'P_RISCO';
    ctx.profRenderPacientes_();
    const htmlRiscoDet = dom.profPacientesConteudo.innerHTML;

    // Seleciona P_BSS em 0 ms e depois hidratado em PROF_PACIENTES_MEM com escore bruto 14/38
    ctx.PROF_PAC_ESTADO.selSigla = 'P_BSS';
    ctx.profRenderPacientes_();
    const htmlBss0ms = dom.profPacientesConteudo.innerHTML;
    ctx.PROF_PACIENTES_MEM.P_BSS = {
      ok: true,
      escalas: [{ instrumento: 'BSS', escore_total: 14, data: '2026-12-28' }]
    };
    ctx.profRenderPacientes_();
    const htmlBssHidratado = dom.profPacientesConteudo.innerHTML;

    ok('C4. Matriz Etica VAC-010 + GAS 3 cores (@vmc-supervisor #1): apenas 1 pilula vermelha na carteira inteira (P_RISCO), 0 "Ultimo registro: X dias" para 55/203 dias sem plano ativo, e GAS usa teal (T>=50), indigo (T<50 & ΔT>=0) e ambar (ΔT<0)',
      pilulasVermelhasLista === 1 &&
      !/Último registro:\s*\d+\s*dias/i.test(htmlAtivos) &&
      !htmlAtivos.includes('203 dias') &&
      !htmlAtivos.includes('55 dias') &&
      htmlAtivos.includes('pac-pill-pos"><svg class="ico" aria-hidden="true"><use href="#i-target"/></svg> GAS T 54 (+19) · 3 metas') &&
      htmlAtivos.includes('pac-pill-acao"><svg class="ico" aria-hidden="true"><use href="#i-target"/></svg> GAS T 42 (+4) · 2 metas') &&
      htmlAtivos.includes('pac-pill-warn"><svg class="ico" aria-hidden="true"><use href="#i-target"/></svg> GAS T 38 (-6) · 2 metas'),
      { pilulasVermelhasLista });

    ok('C5. Micro-Ajuste #2 (@vmc-supervisor) + Sparkline GAS VAC-015: Faixa 2 exibe banner vermelho dedicado no topo sem tingir o card #pac360Faixa2 nem GAD-7: Leve (teal), e Faixa 3 desenha sparkline SVG com T 50 + legenda SVG real sem prosa geometrica',
      htmlRiscoDet.includes('class="pac-360-band" id="pac360Faixa2"') &&
      htmlRiscoDet.includes('class="pac-360-risk-banner"') &&
      htmlRiscoDet.includes('pac-pill-pos"><svg class="ico" aria-hidden="true"><use href="#i-clipboard"/></svg> GAD-7: Leve (29/12/2026)') &&
      htmlDropout.includes('class="pac-gas-spark"') &&
      htmlDropout.includes('Referência esperada (T = 50)') &&
      htmlDropout.includes('Avaliação parcial') &&
      !/Losango\s*=|Círculo\s*=|Linha tracejada\s*=/i.test(htmlDropout));

    ok('C6. Micro-Ajuste #3 (@vmc-supervisor — BSS escoreOculto): zero "undefined" e zero faixa inventada; exibe "BSS respondida · 28/12" em 0 ms e "BSS: 14/38 (28/12/2026 · pontuação bruta, acompanhamento intraindividual)" quando hidratado',
      !htmlBss0ms.includes('undefined') &&
      !htmlBssHidratado.includes('undefined') &&
      htmlBss0ms.includes('BSS respondida · 28/12') &&
      htmlBss0ms.includes('BSS respondida em 28/12/2026') &&
      htmlBssHidratado.includes('BSS: 14/38 (28/12/2026 · pontuação bruta, acompanhamento intraindividual)'));

    // 4) Navegacao por teclado ArrowDown/ArrowUp + Popover VAC-027 + Blindagem LGPD 100% nas 3 colunas
    ctx.PROF_PAC_ESTADO.selSigla = ordAz[0];
    ctx.profRenderPacientes_();
    let prevDefaultChamado = false;
    ctx.profPacListaKeydown_({ key: 'ArrowDown', preventDefault() { prevDefaultChamado = true; } });
    const selAposArrowDown = ctx.PROF_PAC_DETALHE_SIGLA_MEM;

    ctx.profPacMenuAlternar_(dom.pacBtnAplicarRecurso);
    const menuAbriu = ctx.PROF_PAC_ESTADO.recursosPopAberto === true &&
      dom.pacBtnAplicarRecurso.getAttribute('aria-expanded') === 'true' &&
      dom.profPacMenuPop.innerHTML.includes('Liberar / Aplicar Escala') &&
      dom.profPacMenuPop.innerHTML.includes('Novo Mapa Terapêutico') &&
      dom.profPacMenuPop.innerHTML.includes('Plano de Metas GAS') &&
      dom.profPacMenuPop.innerHTML.includes('Plano de Lembretes') &&
      dom.profPacMenuPop.innerHTML.includes('Editar cadastro');

    // Liga mascara LGPD (com paciente de risco + GAS selecionado para provar mascara em banner, contadores e SVG!)
    ctx.PROF_PAC_ESTADO.selSigla = 'P_DROPOUT';
    ctx.PROF_PAC_ESTADO.busca = 'Eduardo';
    ctx.PRT.ocultarDados = true;
    ctx.profRenderPacientes_();
    const htmlLgpdDropout = dom.profPacientesConteudo.innerHTML;

    ctx.PROF_PAC_ESTADO.selSigla = 'P_RISCO';
    ctx.profRenderPacientes_();
    const htmlLgpdRisco = dom.profPacientesConteudo.innerHTML;

    const termosProibidosLgpd = [
      'Daniela', 'Eduardo', 'Amanda', 'Beatriz', 'Caio', 'Fernanda', 'Gustavo',
      'daniela@', 'eduardo@', 'PHQ-9', 'GAD-7', 'PSS-10', 'BSS', '14/38',
      '29/12/2026', '18/12/2026', '15/06/2026', '280,00', 'T 54', 'ΔT +19',
      'data-sigla', 'pac-360-risk-banner', 'pac-pill-risco', 'pac-mb-badge-risco', 'pac-mb-item-risco'
    ];
    const vazamentos = termosProibidosLgpd.filter(t => htmlLgpdDropout.includes(t) || htmlLgpdRisco.includes(t) || dom.pacMailboxSubtitulo.textContent.includes(t));

    // Limpeza no logout / profPacZerarEstado_
    ctx.profPacZerarEstado_();
    const limpouMem = ctx.PROF_PAC_VISIVEIS_MEM.length === 0 && ctx.PROF_PAC_DETALHE_SIGLA_MEM === '' && ctx.PROF_PAC_ESTADO.busca === '';

    void htmlInicial;
    void usarDomVivo;

    ok('C7. Teclado ArrowDown/ArrowUp navega com aria-selected e atualiza Painel 360 em 0 ms; Aplicar Recurso (popover="auto" VAC-027) expoe os 5 atalhos clinicos + acoes cadastrais',
      prevDefaultChamado && selAposArrowDown === ordAz[1] && menuAbriu,
      { selAposArrowDown, esperado: ordAz[1], menuAbriu });

    ok('C8. Blindagem LGPD 100% (VAC-014/030/032/036): sob PRT.ocultarDados === true, 0 vazamentos nas 3 colunas (contadores, badges, datas, escalas, valores, banner de risco, <text>/aria-label do SVG GAS), 0 [data-sigla] no DOM, botoes de mutacao desabilitados e memoria zerada em profPacZerarEstado_()',
      vazamentos.length === 0 &&
      dom.pacMailboxSubtitulo.textContent === '****' &&
      htmlLgpdDropout.includes('aria-label="Gráfico GAS protegido"') &&
      htmlLgpdDropout.includes('>•••</text>') &&
      htmlLgpdRisco.includes('id="pacBtnAgendarSessao" disabled aria-disabled="true"') &&
      htmlLgpdRisco.includes('id="pacBtnAplicarRecurso"') &&
      htmlLgpdRisco.includes('id="pacBtnCopiloto"') &&
      limpouMem,
      { vazamentos, sub: dom.pacMailboxSubtitulo.textContent, limpouMem });

    // 5) Mobile (<900px) vista dedicada + Voltar a lista + VMC_ROUTER + guarda anti-corrida SWR (swrSeq + profPreVersao_)
    ctx.PRT.ocultarDados = false;
    ctx.window.innerWidth = 390;
    ctx.window.matchMedia = () => ({ matches: true });
    routerEventos = [];
    let resolverAntigo = null;
    ctx.profPreBuscar_ = sig => new Promise(res => {
      if (sig === 'P_TRIAGEM' && !resolverAntigo) resolverAntigo = res;
      else res({ ok: true, resp: null });
    });
    ctx.profRenderPacientes_();
    // Toca no 2o paciente no mobile (abre detalhe mobile, empilha VMC_ROUTER e invalida swrSeq anterior)
    ctx.profPacSelecionarPorIdx_(1, true);
    const abriuMob = ctx.profPacDetalheMobileEstaAberto_() === true &&
      dom.pacBtnVoltarLista._focou === 1 &&
      routerEventos.includes('abrir:pacMailboxDetail');
    const siglaMob = ctx.PROF_PAC_DETALHE_SIGLA_MEM;
    if (resolverAntigo) resolverAntigo({ ok: true, resp: { ok: true } });
    await Promise.resolve();
    const manteveSelecionadoSemCorrida = ctx.PROF_PAC_DETALHE_SIGLA_MEM === siglaMob;
    dom['pacItem-1']._focou = 0;
    ctx.profPacFecharDetalheMobile_(true);
    const fechouMobRestaurouFoco = ctx.profPacDetalheMobileEstaAberto_() === false &&
      dom['pacItem-1']._focou === 1 &&
      routerEventos.includes('fechar:pacMailboxDetail');

    ok('C9. Mobile (<900px) abre Painel 360 em vista dedicada com VMC_ROUTER (abrir/fechar pacMailboxDetail), foco em "Voltar à lista", restaura foco ao item ao fechar (Escape 1:1) e swrSeq descarta resposta SWR atrasada',
      abriuMob && manteveSelecionadoSemCorrida && fechouMobRestaurouFoco,
      { abriuMob, manteveSelecionadoSemCorrida, fechouMobRestaurouFoco, routerEventos });

    // =========================================================================
    // BLOCO D: Endurecimento Red-Team /claude-review (P1-1, P1-2, P1-3 e P2-1..P2-5)
    // =========================================================================
    ctx.window.innerWidth = 1360;
    ctx.window.matchMedia = () => ({ matches: false });
    ctx.profPacZerarEstado_();

    // D1: P1-1 (profChaveAtrasoDe_(p.sigla, l.id, l.atrasado) + !l.email_hoje) + quadros abertos_preencher + auto semanal sem >7d fixo
    const chaveCaioReal = ctx.profChaveAtrasoDe_('P_GASNEG', 'lem-caio-1', '2026-12-27');
    ctx.profCaixaVistosMapa_ = () => ({
      'P_ESTAVEL|PHQ-9|item_09|2026-11-10': true,
      [chaveCaioReal]: true
    });
    // Adiciona quadro somente historico preenchido (abertos_paciente: 0, preenchidos_paciente: 2) + auto semanal 11 dias sem atraso real
    const pEst = carteira.find(x => x.sigla === 'P_ESTAVEL');
    pEst.quadros_clinicos = { total_ativos: 1, abertos_paciente: 0, preenchidos_paciente: 2 };
    pEst.ind_lembretes_ativos = { total: 1, auto: true, escalas: 0, metas: false, quadros: false };
    pEst.ind_dias_desde_auto = 11;
    pEst.ind_total_auto = 5;
    pEst.ind_ultimo_auto = { data: '2026-12-21', hora: '20:00', humor: 4 };
    pEst.lembretes = [{ id: 'lem-est-env', tipo: 'auto', atrasado: '2026-12-30', email_hoje: true }];

    ctx.profPacMudarFiltro_('tarefas');
    const tarefasAposDispensa = ctx.PROF_PAC_VISIVEIS_MEM.slice();
    ctx.profPacMudarFiltro_('ativos');
    ctx.PROF_PAC_ESTADO.selSigla = 'P_ESTAVEL';
    ctx.profRenderPacientes_();
    const htmlEstavel = dom.profPacientesConteudo.innerHTML;

    ok('D1. P1-1 + Entre sessoes + Automonitoramento: profChaveAtrasoDe_(p.sigla, l.id, l.atrasado) e email_hoje excluem atrasos ja dispensados/notificados, quadros apenas historicos (abertos_paciente=0) nao inflam Entre sessoes, e plano semanal (11d sem atraso) nao gera falso "Automonitoramento pendente"',
      chaveCaioReal === 'P_GASNEG|lem_atraso|lem-caio-1|2026-12-27' &&
      !tarefasAposDispensa.includes('P_GASNEG') &&
      !tarefasAposDispensa.includes('P_ESTAVEL') &&
      !htmlEstavel.includes('Automonitoramento pendente') &&
      !htmlEstavel.includes('Lembrete em atraso') &&
      !htmlEstavel.includes('em atraso'),
      { chaveCaioReal, tarefasAposDispensa });

    // D2: P1-2 (ESC_ESCALAS real faixaObj.cor nas 40 escalas + data_aplicacao + valor_sessao BR com milhar "1.200,00")
    const casosEscalas = [
      { nome: 'GAD-7', faixa: 'Ansiedade leve', esperado: 'pac-pill-pos' },
      { nome: 'GAD-7', faixa: 'Leve', esperado: 'pac-pill-pos' },
      { nome: 'SWLS', faixa: 'Um pouco abaixo da média', esperado: 'pac-pill-warn' },
      { nome: 'SWLS', faixa: 'Satisfação muito alta', esperado: 'pac-pill-pos' },
      { nome: 'PSWQ', faixa: 'Abaixo do corte clínico', esperado: 'pac-pill-pos' },
      { nome: 'AUDIT', faixa: 'Provável dependência', esperado: 'pac-pill-warn' },
      { nome: 'PCL-5', faixa: 'Sugestivo de TEPT', esperado: 'pac-pill-warn' },
      { nome: 'SWLS', faixa: 'Extremamente insatisfeito', esperado: 'pac-pill-warn' },
      { nome: 'DASS-21', faixa: 'Normal', esperado: 'pac-pill-pos' },
      { nome: 'DASS-21', faixa: 'Leve', esperado: 'pac-pill-pos' },
      { nome: 'DASS-21', faixa: 'Moderado', esperado: 'pac-pill-warn' }
    ];
    const falhasEsc = [];
    casosEscalas.forEach(ce => {
      pEst.ind_ultima_escala_nome = ce.nome;
      pEst.ind_ultima_escala_faixa = ce.faixa;
      pEst.ind_ultima_escala_data = '2026-12-30';
      ctx.PROF_PAC_ESTADO.selSigla = 'P_ESTAVEL';
      ctx.profRenderPacientes_();
      const hCe = dom.profPacientesConteudo.innerHTML;
      if (!hCe.includes(ce.esperado + '"><svg class="ico" aria-hidden="true"><use href="#i-clipboard"/></svg> ' + ce.nome + ': ' + ce.faixa)) {
        falhasEsc.push(ce);
      }
      if (hCe.includes('pac-pill-risco"><svg class="ico" aria-hidden="true"><use href="#i-clipboard"/>')) {
        falhasEsc.push({ erroVac010: ce });
      }
    });
    pEst.valor_sessao = '1.200,00';
    ctx.PROF_PACIENTES_MEM.P_ESTAVEL = {
      ok: true,
      escalas: [
        { instrumento: 'SWLS', escore_total: 31, classificacao: 'Satisfação muito alta', data_aplicacao: '2026-12-30' },
        { instrumento: 'PSWQ', escore_total: 38, classificacao: 'Abaixo do corte clínico', data_aplicacao: '2026-12-15' }
      ]
    };
    ctx.PROF_PAC_ESTADO.selSigla = 'P_ESTAVEL';
    ctx.profRenderPacientes_();
    const htmlValorEDataAplic = dom.profPacientesConteudo.innerHTML;

    ok('D2. P1-2 + data_aplicacao + valor_sessao BR: ESC_ESCALAS resolve faixaObj.cor real (SWLS/PSWQ/AUDIT/PCL-5/DASS-21 sem falso ambar/indigo e zero vermelho VAC-010), prioriza data_aplicacao no historico hidratado e formata "1.200,00" como "R$ 1.200,00"',
      falhasEsc.length === 0 &&
      htmlValorEDataAplic.includes('Sessão: R$ 1.200,00') &&
      !htmlValorEDataAplic.includes('R$ 1,20') &&
      htmlValorEDataAplic.includes('SWLS 31 (Satisfação muito alta) · 30/12'),
      { falhasEsc });

    // D3: P1-3 (profEnviarConviteEmail_ retorna { ok, email_enviado, erro } e profPacEnviarConviteParaSigla_ nao exibe toast falso em falha)
    let respServidorConvite = { ok: false, erro: 'Cota diária de e-mails atingida.' };
    const toastsConv = [];
    let acaoConfirmarModal = null;
    const ctxConv = vm.createContext({
      PROF_SESSAO: { profissional_id: 'PROF_NP' },
      PRT: { ocultarDados: false },
      PROF_LISTA: [{ sigla: 'P_CONV', ativo: 'Sim', email: 'conv@exemplo.test', telefone: '11999990000' }],
      PROF_CONVITE: { ficha: { sigla: 'P_CONV', telefone: '', link: '' } },
      PROF_PACIENTE_SEL: null,
      document: { getElementById: () => null },
      profConviteBtnEmailId_: () => 'btnConv',
      profConviteMsg_: () => {},
      profLinkGuardado_: () => '',
      profGuardarLink_: () => {},
      profConviteAtualizar_: () => {},
      profPacMenuFechar_: () => {},
      fecharModalConfirma: () => {},
      abrirModalConfirma: cfg => { acaoConfirmarModal = cfg.aoConfirmar; },
      mostrarToast: (msg, tipo) => { toastsConv.push({ msg, tipo }); },
      chamarServidor: async () => respServidorConvite
    });
    ['profEnviarConviteEmail_', 'profPacEnviarConviteParaSigla_'].forEach(fn => vm.runInContext(extrairFuncaoIndex(fn), ctxConv));

    ctxConv.profPacEnviarConviteParaSigla_('P_CONV');
    await acaoConfirmarModal();
    const toastFalha = toastsConv[0];

    respServidorConvite = { ok: true, link: 'https://exemplo.test/conv', email: 'conv@exemplo.test', telefone: '11999990000', enviado: true };
    ctxConv.profPacEnviarConviteParaSigla_('P_CONV');
    await acaoConfirmarModal();
    const toastSucesso = toastsConv[1];

    ok('D3. P1-3: profEnviarConviteEmail_ retorna { ok, email_enviado, erro } e profPacEnviarConviteParaSigla_ exibe toast de erro em falha (jamais "Convite enviado por e-mail" falso) e sucesso apenas quando enviado',
      toastsConv.length === 2 &&
      toastFalha.tipo === 'erro' &&
      toastFalha.msg.includes('Cota diária') &&
      toastSucesso.tipo === 'sucesso' &&
      toastSucesso.msg === 'Convite enviado por e-mail.',
      { toastsConv });

    // D4: P2-1/P2-2/P2-5 (Debounce 180 ms SWR anti-rajada, toggle 2o clique com pointerdown, LGPD rotulos de pastas legiveis + filtro oculto fora de ativos + Copiloto sob mascara)
    delete ctx.PROF_PACIENTES_MEM.P_TRIAGEM;
    delete ctx.PROF_PACIENTES_MEM.P_BSS;
    delete ctx.PROF_PACIENTES_MEM.P_GASNEG;
    delete ctx.PROF_PACIENTES_MEM.P_RISCO;
    chamadasSwr = [];
    ctx.profPreBuscar_ = sig => {
      chamadasSwr.push(sig);
      return Promise.resolve({ ok: true, resp: null });
    };
    usarDomVivo = true;
    ['profBuscaPaciente', 'pacMailboxRoot', 'pacMailboxNav', 'pacMailboxCount', 'pacMailboxList', 'pacMailboxDetail', 'profOrdemPacientes'].forEach(id => {
      if (!dom[id]) dom[id] = mkEl(id);
    });
    ctx.PRT.ocultarDados = false;
    ctx.profPacZerarEstado_();
    ctx.profRenderPacientes_();
    chamadasSwr = []; // limpa o 1o disparo da abertura inicial
    // Rajada rapida de 3 ArrowDown seguidos (<180 ms): ZERO chamadas imediatas!
    ctx.profPacListaKeydown_({ key: 'ArrowDown', preventDefault() {} });
    ctx.profPacListaKeydown_({ key: 'ArrowDown', preventDefault() {} });
    ctx.profPacListaKeydown_({ key: 'ArrowDown', preventDefault() {} });
    const chamadasDuranteRajada = chamadasSwr.length;
    const alvoFinalRajada = ctx.PROF_PAC_DETALHE_SIGLA_MEM;
    await new Promise(r => setTimeout(r, 220));
    const chamadasAposDebounce = chamadasSwr.slice();

    // Toggle 2o clique real (com menuAbertoNoPointerdown = true simulando light-dismiss no pointerdown do botao)
    ctx.profPacMenuAlternar_(dom.pacBtnAplicarRecurso);
    const aberto1oClique = ctx.PROF_PAC_ESTADO.recursosPopAberto === true;
    ctx.PROF_PAC_ESTADO.menuAbertoNoPointerdown = true;
    ctx.PROF_PAC_ESTADO.recursosPopAberto = false; // simula light-dismiss nativo antes do click
    ctx.profPacMenuAlternar_(dom.pacBtnAplicarRecurso);
    const fechado2oClique = ctx.PROF_PAC_ESTADO.recursosPopAberto === false && dom.pacBtnAplicarRecurso.getAttribute('aria-expanded') === 'false';

    // LGPD: rotulos das 8 pastas legiveis com badge '•', mas pasta 'risco' oculta contagem de cartoes + Copiloto acessivel sob mascara
    ctx.PRT.ocultarDados = true;
    ctx.profPacMudarFiltro_('ativos');
    const siglaAtivaMascara = ctx.PROF_PAC_DETALHE_SIGLA_MEM;
    copAbertoPara = null;
    ctx.profPacAcaoDetalhe_('copiloto');
    const copilotoAbriuSobMascara = !!(copAbertoPara && copAbertoPara.sig === siglaAtivaMascara && copAbertoPara.orig === 'sec-prof-pacientes');

    ctx.profPacMudarFiltro_('risco');
    const navHtmlMascara = dom.pacMailboxNav.innerHTML;
    const listHtmlRiscoMascara = dom.pacMailboxList.innerHTML;
    const zeroVazamentoContagemRisco = ctx.PROF_PAC_VISIVEIS_MEM.length === 0 &&
      listHtmlRiscoMascara.includes('Desligue o modo de privacidade (Dados do paciente) para inspecionar esta pasta.') &&
      navHtmlMascara.includes('Alerta de risco') &&
      navHtmlMascara.includes('Entre sessões') &&
      !navHtmlMascara.includes('************************');

    ok('D4. P2-1/P2-2/P2-5: Debounce 180 ms impede rajada N+1 no ArrowDown (0 durante rajada -> 1 apos 180 ms), 2o clique fecha #profPacMenuPop, Copiloto abre sob mascara LGPD, pastas mantem rotulos legiveis com "•" e pasta risco nao vaza contagem de cartoes',
      chamadasDuranteRajada === 0 &&
      chamadasAposDebounce.length === 1 &&
      chamadasAposDebounce[0] === alvoFinalRajada &&
      aberto1oClique &&
      fechado2oClique &&
      copilotoAbriuSobMascara &&
      zeroVazamentoContagemRisco,
      { chamadasDuranteRajada, chamadasAposDebounce, alvoFinalRajada, aberto1oClique, fechado2oClique, copilotoAbriuSobMascara, zeroVazamentoContagemRisco });

    // =========================================================================
    // BLOCO E — Micro-Hotfix 21.25.0.1 (@171): Fechamento dos P2-01, P2-02 e P2-03 da Auditoria 4-Olhos
    // =========================================================================

    // E1 (P2-01): recChips na Faixa 2 com escore_total: null em BSS e PHQ-9 (isFinite(Number(null)) === true!)
    ctx.PRT.ocultarDados = false;
    usarDomVivo = false;
    ctx.profPacZerarEstado_();
    ctx.PROF_PACIENTES_MEM.P_BSS = {
      ok: true,
      escalas: [
        { instrumento: 'BSS', escore_total: null, data_aplicacao: '2026-12-01' },
        { instrumento: 'PHQ-9', escore_total: null, classificacao: 'Depressão leve', data_aplicacao: '2026-12-10' },
        { instrumento: 'BSS', escore_total: 14, data_aplicacao: '2026-12-28' }
      ]
    };
    ctx.PROF_PAC_ESTADO.selSigla = 'P_BSS';
    ctx.profRenderPacientes_();
    const htmlRecNull = dom.profPacientesConteudo.innerHTML;

    ok('E1. P2-01 (recChips escore_total === null): BSS com escore_total null renderiza "BSS respondida · 01/12" (jamais "BSS 0/38") e PHQ-9 com escore_total null omite o numero sem "null" ou "0"',
      htmlRecNull.includes('BSS respondida · 01/12') &&
      !htmlRecNull.includes('BSS 0/38') &&
      htmlRecNull.includes('PHQ-9 (Depressão leve) · 10/12') &&
      !htmlRecNull.includes('PHQ-9 null') &&
      !htmlRecNull.includes('PHQ-9 0 '),
      { htmlRecNull: htmlRecNull.slice(htmlRecNull.indexOf('pac360Faixa2'), htmlRecNull.indexOf('pac360Faixa3')) });

    // E2 (P2-02): .prof-placeholder:has(.pac-mailbox) remove os 20px de padding lateral e reduz padding superior de 40px para 12px
    const cssStyle = html.slice(0, html.indexOf('</style>'));
    ok('E2. P2-02 (.prof-placeholder:has(.pac-mailbox)): remove padding lateral de 20px quando a Caixa Clinica esta montada (+40 px uteis no mobile e topo 12px no desktop), preservando .prof-placeholder centralizado para .prof-pac-empty',
      /\.prof-placeholder:has\(\.pac-mailbox\)\s*\{\s*padding:12px 0 0 0;\s*text-align:left;\s*\}/.test(cssStyle));

    // E3 (P2-03 + bonus LGPD profRenderAlertas_): #pacMailboxFiltroOcultoAviso sem frase duplicada + #profBtnToggleArquivados mascarando contagem (•) sob LGPD
    ctx.PRT.ocultarDados = true;
    ctx.PROF_PAC_ESTADO.pasta = 'risco';
    ctx.PROF_PAC_ESTADO.filtro = 'risco';
    ctx.profRenderPacientes_();
    const htmlAvisoSemDup = dom.profPacientesConteudo.innerHTML;
    const ocorrenciasTituloOculto = (htmlAvisoSemDup.match(/Filtro clínico oculto/g) || []).length; // 1 na Col 2 + 1 na Col 3 (apenas nos titulos!)

    const ctxAl = vm.createContext({
      PRT: { ocultarDados: true },
      PROF_CAIXA_VER_ARQUIVADOS: true,
      profCaixaVistosMapa_: () => ({ 'PA1|PHQ-9|9|01/12/2026': true, 'PA2|PHQ-9|9|02/12/2026': true }),
      profIdAlertaDe_: (p, a) => a.id_alerta,
      profDiasDesdeBR_: () => 3,
      vmcNumeroDoItem_: s => String(s || ''),
      prtSensivel_: () => '****',
      profHomonimo_: () => '',
      iniTextoDias: () => 'há 3 dias',
      profOrdenarEv_: arr => arr,
      profEvHtml_: () => '<div>ev</div>',
      esc: s => String(s == null ? '' : s)
    });
    vm.runInContext(extrairFuncaoIndex('profRenderAlertas_'), ctxAl);
    const htmlAlertasOculto = ctxAl.profRenderAlertas_([
      { sigla: 'PA1', nome_completo: 'Pac A1', ind_alertas: [{ id_alerta: 'PA1|PHQ-9|9|01/12/2026', instrumento: 'PHQ-9', item: '9', data: '01/12/2026' }] },
      { sigla: 'PA2', nome_completo: 'Pac A2', ind_alertas: [{ id_alerta: 'PA2|PHQ-9|9|02/12/2026', instrumento: 'PHQ-9', item: '9', data: '02/12/2026' }] }
    ]);

    ok('E3. P2-03 + #profBtnToggleArquivados: #pacMailboxFiltroOcultoAviso elimina frase repetida ("Desligue o modo de privacidade...") e profRenderAlertas_ mascara contagem de arquivados para (•) sob PRT.ocultarDados',
      ocorrenciasTituloOculto === 2 &&
      !htmlAvisoSemDup.includes('Filtro clínico oculto enquanto Dados do paciente') &&
      htmlAvisoSemDup.includes('Desligue o modo de privacidade (Dados do paciente) para inspecionar esta pasta.') &&
      htmlAlertasOculto.includes('Ocultar arquivados (•)') &&
      htmlAlertasOculto.includes('Ciência já confirmada (•)') &&
      !htmlAlertasOculto.includes('(2)'),
      { ocorrenciasTituloOculto, htmlAlertasOculto });
  });

  console.log('\n' + passo + ' verificacoes · ' + falhas + ' falha(s)');
  if (falhas > 0) process.exitCode = 1;
})();
