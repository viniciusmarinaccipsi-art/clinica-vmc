/* Pacote 21.22.0 (@167 · 217a edicao — Onda UX-B: Redesenho Editorial de #sec-prof-pacientes sem Avatares de Sigla,
   Abertura Instantanea SWR da Agenda + Cache 120s de _calOcupados_ + Busca Local na Agenda, Modal Sessao Compactado
   com Cabecalho Rico e Menu Popover no Topo Direito, Blindagem LGPD 100% na Agenda e Coesao de Cabecalhos/#topbar.marca):
   Uso: node scripts/testes/backend_21_22_0_pacientes_agenda_lgpd.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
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
const CACHE_TTLS = new Map();
const cacheObj = {
  get: k => (CACHE.has(k) ? CACHE.get(k) : null),
  getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v, ttl) => { CACHE.set(k, String(v)); CACHE_TTLS.set(k, Number(ttl || 0)); },
  putAll: (o, ttl) => { Object.keys(o || {}).forEach(k => { CACHE.set(k, String(o[k])); CACHE_TTLS.set(k, Number(ttl || 0)); }); },
  remove: k => { CACHE.delete(k); CACHE_TTLS.delete(k); },
  removeAll: ks => { (ks || []).forEach(k => { CACHE.delete(k); CACHE_TTLS.delete(k); }); }
};
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.sleep = () => {};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'dono-script@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script-21220';

const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const G = { chamadasFreeBusy: [], seq: 0, ocupadoPorConta: {} };
const respHttp = (codigo, dados) => ({
  getResponseCode: () => codigo,
  getContentText: () => JSON.stringify(dados === undefined ? {} : dados)
});
global.UrlFetchApp = {
  fetch: (url, o) => {
    const u0 = String(url);
    const metodo = String((o && o.method) || 'get').toLowerCase();
    if (u0 === 'https://oauth2.googleapis.com/token') {
      const p = o.payload || {};
      if (p.grant_type === 'authorization_code') {
        const m = /^cod:([^:]+):(occ|base)$/.exec(String(p.code));
        if (!m) return respHttp(400, { error: 'invalid_grant' });
        return respHttp(200, {
          access_token: 'at-' + m[1] + '-' + (++G.seq),
          refresh_token: 'rt-' + m[1] + '-' + G.seq,
          expires_in: 3600,
          scope: 'openid email https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/meetings.space.created https://www.googleapis.com/auth/gmail.send' +
            (m[2] === 'occ' ? ' https://www.googleapis.com/auth/calendar.freebusy' : ''),
          id_token: 'cab.' + b64u({ email: m[1], sub: '1' }) + '.assin'
        });
      }
      if (p.grant_type === 'refresh_token') {
        const m2 = /^rt-(.+)-\d+$/.exec(String(p.refresh_token));
        return m2 ? respHttp(200, { access_token: 'at-' + m2[1] + '-' + (++G.seq), expires_in: 3600 }) : respHttp(400, { error: 'invalid_grant' });
      }
      return respHttp(400, { error: 'unsupported_grant_type' });
    }
    if (u0 === 'https://oauth2.googleapis.com/revoke') return respHttp(200, {});
    const u = u0.replace('https://www.googleapis.com/calendar/v3', '');
    const bearer = String((o && o.headers && o.headers.Authorization) || '').replace(/^Bearer /, '');
    const mt = /^at-(.+)-\d+$/.exec(bearer);
    const quem = bearer === 'tok-script-21220' ? 'SCRIPT' : (mt ? mt[1] : '');
    if (!quem) return respHttp(401, { error: { status: 'UNAUTHENTICATED' } });
    if (metodo === 'post' && u === '/calendars') {
      return respHttp(200, { id: 'cal-' + (++G.seq), summary: 'COGNIATIVO' });
    }
    if (metodo === 'post' && u === '/freeBusy') {
      G.chamadasFreeBusy.push({ quem, payload: JSON.parse(o.payload || '{}') });
      return respHttp(200, { calendars: { primary: { busy: G.ocupadoPorConta[quem] || [] } } });
    }
    if (u.indexOf('/calendars/') === 0) {
      return respHttp(200, { id: 'ev-' + (++G.seq), items: [] });
    }
    return respHttp(200, {});
  }
};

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

console.log('=== Pacote 21.22.0 — Pacientes Editorial, Agenda SWR < 50 ms, Modal Sessao Compactado e LGPD Agenda ===');

(async function main() {
  // =========================================================================
  // BLOCO A — Versao, Invariantes e Cache 120s de _calOcupados_ (Codigo.js)
  // =========================================================================
  await tentaAsync('A', async () => {
    const ping = h.post({ acao: 'ping' });
    const vp = ping && ping.versao_pacote;
    ok('A1. VERSAO_PACOTE >= 21.22.0 no ping, linha 2 de index-dev.html pareada, 153 acoes no doPost e 12 abas no lote',
      ping && ping.ok === true && /^21\.(2[2-9]|[3-9]\d)\./.test(vp) &&
      new RegExp('Pacote ' + String(vp).replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1] || '') &&
      (srcCodigo.match(/\n      case '/g) || []).length === 153 &&
      S('_loteProntuario_()').length === 12,
      { ping, l2: (linhasHtml[1] || '').slice(-80) });

    h.PROPS.GOOGLE_OAUTH_CLIENT_ID = 'cli-21220.apps.googleusercontent.com';
    h.PROPS.GOOGLE_OAUTH_CLIENT_SECRET = 'segredo-21220';
    const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
    const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf() }, extra || {}));
    const parUrl = url => {
      const o = {};
      String(url).split('?')[1].split('&').forEach(kv => {
        const idx = kv.indexOf('=');
        o[kv.slice(0, idx)] = decodeURIComponent(kv.slice(idx + 1));
      });
      return o;
    };
    const PER = { de: '2026-12-28', ate: '2027-01-03' };

    G.ocupadoPorConta['psi@exemplo.test'] = [
      { start: '2026-12-30T13:00:00-03:00', end: '2026-12-30T14:00:00-03:00' }
    ];
    G.ocupadoPorConta['helena@exemplo.test'] = [
      { start: '2026-12-30T16:00:00-03:00', end: '2026-12-30T17:00:00-03:00' }
    ];

    const rUrl = prof('profAgendaConectar', { periodo: PER });
    const q1 = parUrl(rUrl.url);
    h.post({ acao: 'concluirConexaoAgenda', state: q1.state, code: 'cod:psi@exemplo.test:occ' });
    const rOptOn = prof('profAgendaOpcao', { dados: { ocupado: true }, periodo: PER });

    CACHE.clear();
    CACHE_TTLS.clear();
    G.chamadasFreeBusy.length = 0;

    const rAg1 = prof('profLerAgenda', PER);
    const nApos1 = G.chamadasFreeBusy.length;
    const chaveEsperada = 'gcal_busy:PROF_NP:2026-12-28:2027-01-03';
    const ttlGravado = CACHE_TTLS.get(chaveEsperada);
    const rAg2 = prof('profLerAgenda', PER);
    const nApos2 = G.chamadasFreeBusy.length;

    ok('A2. _calOcupados_ armazena gcal_busy:<profId>:<de>:<ate> com TTL 120s e evita 2a chamada /freeBusy dentro da janela',
      rOptOn.ok === true &&
      rAg1.ok === true && rAg2.ok === true &&
      nApos1 === 1 && nApos2 === 1 &&
      CACHE.has(chaveEsperada) && ttlGravado === 120 &&
      Array.isArray(rAg2.ocupados) && rAg2.ocupados.length === 1 &&
      rAg2.ocupados[0].hora_inicio === '13:00',
      { nApos1, nApos2, ttlGravado, ocupados2: rAg2.ocupados });

    // Prova de isolamento multi-tenant no _calOcupados_ para outro profId (PROF_OUTRO)
    S('_gcalGuardar_')('PROF_OUTRO', { rt: 'rt-helena@exemplo.test-1', conta: 'helena@exemplo.test', escopos: 'https://www.googleapis.com/auth/calendar.freebusy' });
    S('_calOcupados_')('PROF_OUTRO', { google_calendar: 'Sim', agenda_ocupado: 'Sim' }, '2026-12-28', 7);
    const chaveOutro = 'gcal_busy:PROF_OUTRO:2026-12-28:2027-01-03';
    const outroTinhaCache = CACHE.has(chaveOutro);

    // Invalidar PROF_NP via profAgendaOpcao (desliga e religa) e verificar re-fetch sem afetar PROF_OUTRO
    G.ocupadoPorConta['psi@exemplo.test'] = [
      { start: '2026-12-30T15:00:00-03:00', end: '2026-12-30T16:00:00-03:00' }
    ];
    prof('profAgendaOpcao', { dados: { ocupado: false }, periodo: PER });
    const removidoAoMudarOpcao = !CACHE.has(chaveEsperada);
    const outroIntacto = CACHE.has(chaveOutro);

    const antesRefetch = G.chamadasFreeBusy.length;
    const rOptReliga = prof('profAgendaOpcao', { dados: { ocupado: true }, periodo: PER });
    const depoisRefetch = G.chamadasFreeBusy.length;

    // Desconectar tambem invalida gcal_busy de PROF_NP
    prof('profAgendaDesconectar', { periodo: PER });
    const removidoAoDesconectar = !CACHE.has(chaveEsperada);

    ok('A3. profAgendaOpcao e profAgendaDesconectar invalidam gcal_busy:<profId>:* imediatamente com isolamento multi-tenant',
      outroTinhaCache && removidoAoMudarOpcao && outroIntacto &&
      depoisRefetch === antesRefetch + 1 &&
      Array.isArray(rOptReliga.agenda.ocupados) && rOptReliga.agenda.ocupados.length === 1 &&
      rOptReliga.agenda.ocupados[0].hora_inicio === '15:00' &&
      removidoAoDesconectar,
      { outroTinhaCache, removidoAoMudarOpcao, outroIntacto, antesRefetch, depoisRefetch, ocupados3: rOptReliga.agenda && rOptReliga.agenda.ocupados, removidoAoDesconectar });
  });

  // =========================================================================
  // BLOCO B — Redesenho Editorial de #sec-prof-pacientes (ERR-UX-04 + OBS-UX-03)
  // =========================================================================
  await tentaAsync('B', async () => {
    ok('B1. Zero avatares de sigla (.prof-pac-avatar) e zero lixeira externa (.prof-pac-acao.perigo) em todo o index-dev.html',
      !html.includes('prof-pac-avatar') &&
      !html.includes('prof-pac-acao perigo') &&
      !html.includes('.prof-pac-acao.perigo') &&
      html.includes('id="profBtnNovoPaciente"') &&
      html.includes('id="pacListaSwDados"'));

    const domEls = {};
    function mkEl(id) {
      return {
        id,
        innerHTML: '',
        textContent: '',
        value: '',
        checked: true,
        disabled: false,
        placeholder: '',
        dataset: {},
        attributes: {},
        style: {},
        classList: {
          _s: new Set(['hidden']),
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
        getAttribute(k) { return this.attributes[k] || null; },
        removeAttribute(k) { delete this.attributes[k]; },
        querySelector() { return { focus() { domEls.__focouItem = true; } }; },
        querySelectorAll() { return []; },
        focus() { domEls.__focouId = this.id; }
      };
    }
    ['profPacientesConteudo', 'pacListaSwDados', 'profPacMenuPop', 'pacMailboxSubtitulo',
     'pacMailboxRoot', 'pacMailboxNav', 'pacMailboxCount', 'pacMailboxList', 'pacMailboxDetail',
     'profBuscaPaciente', 'profOrdemPacientes',
     'pacEdModal', 'pacExModal', 'p135ModalDesativar', 'p135ModalReativar',
     'p135DesativarNome', 'p135DesativarMotivo', 'p135DesativarErro', 'p135DesativarBtn',
     'p135ReativarNome', 'p135ReativarErro', 'p135ReativarBtn'].forEach(id => { domEls[id] = mkEl(id); });

    const listaPacFixture = [
      {
        sigla: 'P_ZOE', nome_completo: 'Zoe Albuquerque', email: 'zoe.clinica@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-12-01', aceite_em: '2026-12-01', data_anamnese: '2026-12-02', tem_senha: true,
        ind_sessoes_realizadas: 8, ind_ultima_sessao_data: '2026-12-28',
        ind_proxima_sessao: { id: 's-zoe', data: '2027-01-03', hora: '10:00', modalidade: 'online', confirmada: true },
        ind_ultimo_auto: { data: '2026-12-30', hora: '09:00', humor: 4 },
        ind_ultima_escala_modulo: 'PHQ-9', ind_ultima_escala_data: '2026-12-29',
        metas_gas: [{ id: 'g-zoe', status: 'ativo', metas_ativas_count: 3, t_inicial: 36, t_atual: 54, delta_t: 18 }],
        ind_alertas: [], total_escalas: 4, total_auto: 10
      },
      {
        sigla: 'P_ANA1', nome_completo: 'Ana Beatriz Costa', email: 'ana1@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-10-15', aceite_em: '2026-10-16', data_anamnese: '2026-10-16', tem_senha: true,
        ind_sessoes_realizadas: 12, ind_ultima_sessao_data: '2026-12-22',
        ind_proxima_sessao: { id: 's-ana1', data: '2027-01-05', hora: '14:00', modalidade: 'presencial', confirmada: false },
        ind_ultimo_auto: { data: '2026-12-20', hora: '10:00', humor: 3 },
        ind_ultima_escala_modulo: 'BDI-II', ind_ultima_escala_data: '2026-12-22',
        ind_alertas: [{ modulo: 'BDI-II', item: '9' }], total_escalas: 6, total_auto: 15
      },
      {
        sigla: 'P_ANA2', nome_completo: 'Ana Beatriz Costa', email: 'ana2@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-12-28', aceite_em: '', data_anamnese: '', tem_senha: false,
        ind_sessoes_realizadas: 0, ind_ultimo_auto: null, ind_ultima_escala_modulo: '', ind_ultima_escala_data: '',
        ind_alertas: [], total_escalas: 0, total_auto: 0
      },
      {
        sigla: 'P_BRUNO', nome_completo: 'Bruno Damasceno', email: 'bruno@exemplo.test', ativo: 'Sim',
        data_cadastro: '2026-08-10', aceite_em: '2026-08-11', data_anamnese: '2026-08-12', tem_senha: true,
        ind_sessoes_realizadas: 5, ind_ultima_sessao_data: '2026-11-10',
        ind_ultimo_auto: { data: '2026-11-01', hora: '08:00', humor: 3 },
        ind_ultima_escala_modulo: 'GAD-7', ind_ultima_escala_data: '2026-11-05',
        ind_alertas: [], total_escalas: 2, total_auto: 3
      },
      {
        sigla: 'P_INAT', nome_completo: 'Carlos Inativo', email: 'carlos@exemplo.test', ativo: 'Nao',
        data_cadastro: '2026-05-01', aceite_em: '2026-05-02', data_anamnese: '2026-05-02', tem_senha: true,
        ind_sessoes_realizadas: 3, ind_ultimo_auto: { data: '2026-06-01', hora: '09:00', humor: 3 },
        ind_ultima_escala_modulo: '', ind_ultima_escala_data: '',
        ind_alertas: [], total_escalas: 1, total_auto: 1
      }
    ];

    let usarDomInPlace = false;
    const ctxB = vm.createContext({
      Date: DataFixa, Math, Number, String, Boolean, Array, Object, Set, Map, RegExp, JSON, parseInt, parseFloat, isNaN, isFinite, Infinity,
      PROF_PAC_ESTADO: { pasta: 'ativos', filtro: 'ativos', busca: '', ordem: 'az', selSigla: '', mobileDetalheAberto: false, recursosPopAberto: false, swrSeq: 0 },
      PROF_PAC_VISIVEIS_MEM: [],
      PROF_PAC_DETALHE_SIGLA_MEM: '',
      PROF_LISTA: listaPacFixture,
      CAL_SESSOES: [],
      HIS_MEM: null,
      FIN: { inicio: null },
      PRT: { ocultarDados: false },
      MODULO_NOMES: {},
      vmcHojeIsoBrt_: () => '2026-12-31',
      vmcNovoIdEnvio_: () => 'id-env-21220',
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      prtSensivel_: v => (ctxB.PRT.ocultarDados ? '****' : String(v == null ? '' : v)),
      prtMascaraNome_: () => '****',
      prtOcultarAtivo_: function () { return !!(this.PRT && this.PRT.ocultarDados); },
      profIndicadoresCard_: () => '',
      profRenderizarIndicadores_: () => '',
      profSemPacientesHtml_: () => '<div>vazio</div>',
      toast: msg => { ctxB.__ultimoToast = msg; },
      document: {
        activeElement: null,
        body: { appendChild() {} },
        getElementById: id => {
          if (!usarDomInPlace && (id === 'profBuscaPaciente' || id === 'pacMailboxRoot' || id === 'pacMailboxNav' || id === 'pacMailboxCount' || id === 'pacMailboxList' || id === 'pacMailboxDetail' || id === 'profOrdemPacientes')) {
            return null;
          }
          return domEls[id] || null;
        }
      }
    });

    ['profEscHtml_', 'profNormalizar_', 'profHomonimo_', 'profPacNormalizarPasta_', 'profPacNormalizarOrdem_',
     'profPacZerarEstado_', 'profPacMenuEstaAberto_', 'profPacMenuFechar_', 'profPacPosicionarMenu_', 'profPacInstalarMenuPop_', 'profPacMenuAlternar_',
     'profPacMudarOrdem_', 'profPacMudarFiltro_', 'profFiltrarPacientes_', 'profPacResumoGas_', 'pacRedesenhar_', 'profRenderPacientes_',
     'pacEdAbrir', 'pacExAbrir', 'p135AbrirDesativar', 'p135AbrirReativar'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxB);
    });

    ctxB.profRenderPacientes_();
    const ordemAz = ctxB.PROF_PAC_VISIVEIS_MEM.slice();
    ctxB.PROF_PAC_ESTADO.ordem = 'risco';
    ctxB.profRenderPacientes_();
    const ordemRisco = ctxB.PROF_PAC_VISIVEIS_MEM.slice();
    ctxB.PROF_PAC_ESTADO.ordem = 'prox';
    ctxB.profRenderPacientes_();
    const ordemProx = ctxB.PROF_PAC_VISIVEIS_MEM.slice();
    ctxB.PROF_PAC_ESTADO.ordem = 'tempo';
    ctxB.profRenderPacientes_();
    const ordemTempo = ctxB.PROF_PAC_VISIVEIS_MEM.slice();
    ctxB.PROF_PAC_ESTADO.ordem = 'ult';
    ctxB.profRenderPacientes_();
    const ordemUlt = ctxB.PROF_PAC_VISIVEIS_MEM.slice();
    ctxB.PROF_PAC_ESTADO.ordem = 'gas';
    ctxB.profRenderPacientes_();
    const ordemGas = ctxB.PROF_PAC_VISIVEIS_MEM.slice();

    ok('B2. Ordenacao padrao A-Z e todos os 6 modos clinicos de ordenacao (az, risco, prox, tempo, ult, gas) ordenam com precisao',
      ordemAz.length === 4 && ordemAz[0].startsWith('P_ANA') && ordemAz[3] === 'P_ZOE' &&
      ordemRisco[0] === 'P_ANA1' && ordemRisco[1] === 'P_BRUNO' && ordemRisco[2] === 'P_ANA2' &&
      ordemProx[0] === 'P_ZOE' && ordemProx[1] === 'P_ANA1' &&
      ordemTempo[0] === 'P_BRUNO' && ordemTempo[3] === 'P_ANA2' &&
      ordemUlt[0] === 'P_ZOE' && ordemUlt[1] === 'P_ANA1' &&
      ordemGas[0] === 'P_ZOE',
      { ordemAz, ordemRisco, ordemProx, ordemTempo, ordemUlt, ordemGas });

    ctxB.PROF_PAC_ESTADO.ordem = 'az';
    ctxB.profPacMudarFiltro_('risco');
    const fRisco = ctxB.PROF_PAC_VISIVEIS_MEM.slice();

    ctxB.profPacMudarFiltro_('pendente_acesso');
    const fPend = ctxB.PROF_PAC_VISIVEIS_MEM.slice();

    ctxB.profPacMudarFiltro_('sem_proxima');
    const fSemProx = ctxB.PROF_PAC_VISIVEIS_MEM.slice();

    ctxB.profPacMudarFiltro_('desativados');
    const fDesat = ctxB.PROF_PAC_VISIVEIS_MEM.slice();

    ok('B3. As pastas clinicas (ativos, risco, onboarding/pendente_acesso, sem_proxima, inativos/desativados) filtram exatamente os pacientes esperados',
      JSON.stringify(fRisco) === JSON.stringify(['P_ANA1']) &&
      JSON.stringify(fPend) === JSON.stringify(['P_ANA2']) &&
      JSON.stringify(fSemProx) === JSON.stringify(['P_ANA2', 'P_BRUNO']) &&
      JSON.stringify(fDesat) === JSON.stringify(['P_INAT']),
      { fRisco, fPend, fSemProx, fDesat });

    // Busca por e-mail preservando a toolbar in-place (sem recriar #profBuscaPaciente)
    ctxB.profPacMudarFiltro_('ativos');
    const htmlContainerAntes = domEls.profPacientesConteudo.innerHTML;
    usarDomInPlace = true;
    ctxB.document.activeElement = domEls.profBuscaPaciente;
    domEls.profBuscaPaciente.value = 'zoe.clinica@';
    ctxB.profFiltrarPacientes_();
    const fBuscaEmail = ctxB.PROF_PAC_VISIVEIS_MEM.slice();
    const preservouContainerSemRecriarInput = domEls.profPacientesConteudo.innerHTML === htmlContainerAntes;
    usarDomInPlace = false;
    ctxB.document.activeElement = null;
    domEls.profBuscaPaciente.value = '';
    ctxB.PROF_PAC_ESTADO.busca = '';

    ok('B4. #profBuscaPaciente filtra por nome e e-mail atualizando lista e detalhe 360 in-place (zero perda de foco ao digitar)',
      JSON.stringify(fBuscaEmail) === JSON.stringify(['P_ZOE']) && preservouContainerSemRecriarInput,
      { fBuscaEmail, preservouContainerSemRecriarInput });

    // LGPD mask + bloqueio de mutacoes
    ctxB.PRT.ocultarDados = true;
    ctxB.profRenderPacientes_();
    const htmlMascarado = domEls.profPacientesConteudo.innerHTML;
    const vazouPiiPac = ['Zoe Albuquerque', 'Ana Beatriz', 'Bruno Damasceno', 'ana1@exemplo.test', 'ana2@exemplo.test', '2026-12-29', '29/12/2026', '2026-12-30', '30/12/2026']
      .filter(s => htmlMascarado.includes(s));

    ctxB.pacEdAbrir('P_ZOE');
    ctxB.pacExAbrir('P_ZOE');
    ctxB.p135AbrirDesativar('P_ZOE');
    ctxB.p135AbrirReativar('P_INAT');
    const bloqueouMutacoes =
      domEls.pacEdModal.classList.contains('hidden') &&
      domEls.pacExModal.classList.contains('hidden') &&
      domEls.p135ModalDesativar.classList.contains('hidden') &&
      domEls.p135ModalReativar.classList.contains('hidden');

    const srcEsc = extrairFuncaoIndex('vmcFecharCamadaInternaEscape_');
    ok('B5. Sob PRT.ocultarDados === true, #sec-prof-pacientes tem 0 vazamentos de nome/data/e-mail homonimo, bloqueia mutacoes e registra #profPacMenuPop no Escape 1:1',
      vazouPiiPac.length === 0 &&
      htmlMascarado.includes('****') &&
      bloqueouMutacoes &&
      srcEsc.includes('profPacMenuEstaAberto_()') &&
      srcEsc.includes('profPacMenuFechar_(true)'),
      { vazouPiiPac, bloqueouMutacoes });
  });

  // =========================================================================
  // BLOCO C — Abertura Instantanea SWR da Agenda (< 50 ms) & Busca Local
  // =========================================================================
  await tentaAsync('C', async () => {
    const domC = {};
    function mkElC(id) {
      return {
        id, innerHTML: '', textContent: '', value: '', checked: true, disabled: false, placeholder: '',
        style: {}, attributes: {},
        classList: {
          _s: new Set(['hidden']),
          add(...cs) { cs.forEach(c => this._s.add(c)); },
          remove(...cs) { cs.forEach(c => this._s.delete(c)); },
          toggle(c, f) { const on = f === undefined ? !this._s.has(c) : !!f; if (on) this._s.add(c); else this._s.delete(c); return on; },
          contains(c) { return this._s.has(c); }
        },
        setAttribute(k, v) { this.attributes[k] = String(v); },
        getAttribute(k) { return this.attributes[k] || null; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        scrollIntoView() {}
      };
    }
    ['calBuscaCampo', 'calBuscaRes', 'calBuscaFiltroBar', 'calSwDados', 'calGrid'].forEach(id => { domC[id] = mkElC(id); });

    let chamadasServidorBloqueantes = 0;
    const chamadasQuietas = [];
    let foiParaSecao = '';
    let abriuFichaSurpresa = false;

    const ctxC = vm.createContext({
      Date: DataFixa, Math, Number, String, Boolean, Array, Object, Set, Map, RegExp, JSON, parseInt, parseFloat, isNaN,
      window: { innerWidth: 1280 },
      setTimeout: fn => { ctxC.__timerFn = fn; return 77; },
      clearTimeout: () => {},
      VMC_GERACAO_SESSAO: 1,
      PROF_SESSAO: { profId: 'PROF_NP', token: 'tok-prof' },
      PROF_GRADE_MEM: {
        ok: true,
        grade: [{ dia_semana: 3, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }],
        config: { duracao_slot_min: 50, intervalo_min: 10, antecedencia_min_horas: 24, agendar_ultimo: '4s' }
      },
      PROF_LISTA: [
        { sigla: 'P1', nome_completo: 'Mariana Campos', ativo: 'Sim' },
        { sigla: 'P2', nome_completo: 'Rafael Silveira', ativo: 'Sim' }
      ],
      CAL_SESSOES: [],
      CAL_BUSCA_FILTRO: null,
      HIS_MEM: { P2: { dados: { historico: [{ data: '2026-12-10', hora: '10:00', estado: 'realizada' }] } } },
      PRT: { ocultarDados: false },
      calDataRef: null,
      calMiniMes: null,
      calVisao: 'semana',
      AGE: { agenda: null, lendo: null, lidoEm: 0, msgRelogio: 0 },
      AGE_SWR_MEM: { periodos: {}, ordem: [], timerPre: null, vooGrade: null, vooAgenda: null },
      vmcNovoIdEnvio_: () => 'id-env-21220',
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      prtSensivel_: v => (ctxC.PRT.ocultarDados ? '****' : String(v == null ? '' : v)),
      lemDataBR_: iso => String(iso || '').split('-').reverse().join('/'),
      vmcHojeIsoBrt_: () => '2026-12-31',
      ageIso_: d => {
        const dt = d instanceof DataFixa || d instanceof Real ? d : new DataFixa();
        const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, '0'), day = String(dt.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + day;
      },
      agePeriodo_: () => ({ de: '2026-12-27', ate: '2027-01-03' }),
      calMudarVisao: v => { ctxC.calVisao = v; },
      calSincronizarLateralDom_: () => {},
      calAplicarGradeResp_: () => { ctxC.__aplicouGrade = (ctxC.__aplicouGrade || 0) + 1; },
      calRender: () => { ctxC.__desenhouGrade = (ctxC.__desenhouGrade || 0) + 1; },
      calRenderMini: () => {},
      agePedidosRender_: () => {},
      ageSinoRender_: () => {},
      profRenderInicio_: () => {},
      ageContaDepois_: () => {},
      ageRenderLinksNovosBanner_: () => {},
      ageMsg_: () => {},
      secaoAtivaId: () => foiParaSecao,
      abrirSecao: id => { foiParaSecao = id; },
      profAbrirPaciente: () => { abriuFichaSurpresa = true; },
      profNormalizar_: s => String(s || '').toLowerCase(),
      chamarServidor: async acao => { chamadasServidorBloqueantes++; return { ok: true, acao }; },
      iniLerQuieto: async (acao, corpo) => {
        chamadasQuietas.push({ acao, corpo });
        if (acao === 'profLerGrade') return ctxC.PROF_GRADE_MEM;
        if (acao === 'profLerAgenda' && corpo && corpo.siglaPaciente) {
          return { ok: true, historico: [{ id: 'S-P2', sigla: corpo.siglaPaciente, nome: 'Rafael Silveira', data: '2027-01-12', hora: '10:00', estado: 'agendada' }] };
        }
        return {
          ok: true,
          de: (corpo && corpo.de) || '2026-12-13',
          ate: (corpo && corpo.ate) || '2027-02-13',
          sessoes: [{ id: 'SES-1', sigla: 'P1', nome: 'Mariana Campos', data: '2026-12-30', hora: '14:00', duracao_min: 50, estado: 'agendada' }],
          bloqueios: [], lembretes: [], pedidos: [], ocupados: []
        };
      },
      document: {
        getElementById: id => domC[id] || null,
        querySelector: () => null,
        querySelectorAll: () => []
      }
    });

    ['calSegundaDaSemana_', 'ageSwrZerar_', 'ageSwrGuardarPeriodo_', 'ageSwrBuscarPeriodo_', 'ageDentro_', 'ageAplicar_',
     'profLerGradeQuieto_', 'agePreAquecerSwr_', 'ageAgendarPreAquecimentoSwr_', 'ageCarregar_',
     'calAbrirTela', 'calBuscaLimpar_', 'calBuscaSincronizarPrivacidade_', 'calBuscaSessaoMaisProxima_',
     'calBuscaRenderFiltroBar_', 'calBuscaLimparFiltro_', 'calBuscaIrParaDataSessao_',
     'calBuscaEscolher_', 'calBuscaFiltrar_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxC);
    });

    // P2-03: ageDentro_ com AGE.agenda === null ou sem de/ate nao pode lancar erro
    const dentroSemAgenda = ctxC.ageDentro_();
    ctxC.AGE.agenda = {};
    const dentroAgendaVazia = ctxC.ageDentro_();
    ctxC.AGE.agenda = null;

    ok('C1. ageDentro_() possui guarda defensiva quando AGE.agenda e nulo ou sem de/ate (fechando P2-03 de 21.21.0)',
      dentroSemAgenda === false && dentroAgendaVazia === false);

    // Pre-aquecimento silencioso pos-login
    await ctxC.agePreAquecerSwr_(1);
    const temSwrAquecido = !!ctxC.ageSwrBuscarPeriodo_({ de: '2026-12-27', ate: '2027-01-03' });
    ctxC.AGE.agenda = null; // simula antes da 1a visita a Agenda, apenas com AGE_SWR_MEM aquecido
    chamadasQuietas.length = 0;
    chamadasServidorBloqueantes = 0;

    const t0 = Real.now();
    await ctxC.calAbrirTela();
    const dtMs = Real.now() - t0;

    ok('C2. Com AGE_SWR_MEM aquecido, calAbrirTela() renderiza a Agenda em < 50 ms com 0 chamadas bloqueantes (#loadingOverlay = 0) e revalida via iniLerQuieto',
      temSwrAquecido &&
      dtMs < 50 &&
      chamadasServidorBloqueantes === 0 &&
      foiParaSecao === 'sec-prof-agenda-cal' &&
      ctxC.__desenhouGrade >= 1 &&
      chamadasQuietas.some(c => c.acao === 'profLerAgenda'),
      { temSwrAquecido, dtMs, chamadasServidorBloqueantes, foiParaSecao, chamadasQuietas });

    // Busca local na Agenda sem expulsar para a Ficha
    await ctxC.calBuscaEscolher_('P1');
    const ficouNaAgenda = !abriuFichaSurpresa && ctxC.CAL_BUSCA_FILTRO && ctxC.CAL_BUSCA_FILTRO.sigla === 'P1';
    const barraHtml = domC.calBuscaFiltroBar.innerHTML;
    const barraVisivel = !domC.calBuscaFiltroBar.classList.contains('hidden');

    // Escolher P2 (cuja sessao remota esta em 2027-01-12 fora da semana atual) navega para 2027-01-12 na propria Agenda
    await ctxC.calBuscaEscolher_('P2');
    const dataRefP2 = ctxC.ageIso_(ctxC.calDataRef);
    const saltouParaDataP2 = !abriuFichaSurpresa && dataRefP2 === '2027-01-12' && ctxC.CAL_BUSCA_FILTRO && ctxC.CAL_BUSCA_FILTRO.sigla === 'P2';
    ctxC.calBuscaLimparFiltro_();
    const limpouFiltro = ctxC.CAL_BUSCA_FILTRO === null && domC.calBuscaFiltroBar.classList.contains('hidden');

    const srcSair = extrairFuncaoIndex('sairDoSistema');
    const srcPre = extrairFuncaoIndex('profPreCarregar_');
    ok('C3. #calBusca filtra/navega dentro da propria Agenda com barra #calBuscaFiltroBar + botao Abrir ficha (sem expulsar da tela) e AGE_SWR_MEM e limpo em sairDoSistema()',
      ficouNaAgenda && barraVisivel && barraHtml.includes('Mariana Campos') && barraHtml.includes('Abrir ficha') &&
      saltouParaDataP2 && limpouFiltro &&
      srcSair.includes('ageSwrZerar_()') &&
      srcPre.includes('ageAgendarPreAquecimentoSwr_('),
      { ficouNaAgenda, barraVisivel, dataRefP2, saltouParaDataP2, limpouFiltro });
  });

  // =========================================================================
  // BLOCO D — Modal Sessao (#ageModal) Compactado + Cabecalho Rico + Menu ...
  // =========================================================================
  await tentaAsync('D', async () => {
    ok('D1. #ageModal removeu #ageBtnMais central e bloco .age-mais, adicionou #ageBtnMaisTopo + #ageMaisPop + #ageBtnFecharTopo e subiu .tem-3-acoes para @media(max-width:440px)',
      !html.includes('id="ageBtnMais"') &&
      !html.includes('class="age-mais"') &&
      html.includes('id="ageBtnMaisTopo"') &&
      html.includes('id="ageMaisPop"') &&
      html.includes('id="ageBtnFecharTopo"') &&
      html.includes('@media(max-width:440px){.age-card .p5-modal-acoes.tem-3-acoes'));

    function extrairBlocoEntre(ini, fim) {
      const i0 = html.indexOf(ini);
      if (i0 === -1) throw new Error('Marcador inicial nao encontrado: ' + ini);
      const i1 = html.indexOf(fim, i0);
      if (i1 === -1) throw new Error('Marcador final nao encontrado: ' + fim);
      return html.slice(i0, i1);
    }

    const domD = {};
    function mkElD(id) {
      return {
        id, innerHTML: '', textContent: '', value: '', checked: false, style: {}, attributes: {},
        selectedIndex: 0, options: [{ textContent: 'Agendada' }],
        offsetWidth: 480, clientWidth: 480,
        classList: {
          _s: new Set(['hidden']),
          add(...cs) { cs.forEach(c => this._s.add(c)); },
          remove(...cs) { cs.forEach(c => this._s.delete(c)); },
          toggle(c, f) { const on = f === undefined ? !this._s.has(c) : !!f; if (on) this._s.add(c); else this._s.delete(c); return on; },
          contains(c) { return this._s.has(c); }
        },
        setAttribute(k, v) { this.attributes[k] = String(v); },
        getAttribute(k) { return this.attributes[k] || null; },
        focus() { domD.__focou = this.id; },
        querySelector() { return { focus() {} }; },
        querySelectorAll() { return []; }
      };
    }
    ['ageModal', 'ageIcone', 'ageSobretitulo', 'ageTitulo', 'ageMaisWrap', 'ageMaisPop', 'ageBtnMaisTopo',
     'ageCorpo', 'ageAcoes', 'ageErro', 'ageSecRes_pac', 'ageSecRes_quando', 'ageSecRes_status', 'ageSecRes_det', 'ageSecRes_avisos',
     'ageSec_pac', 'ageSec_quando', 'ageSec_status', 'ageSec_det', 'ageSec_avisos',
     'ageBtnCancelar', 'ageBtnReagendar', 'ageSit', 'ageSitBox', 'ageAvisosBox'].forEach(id => {
      domD[id] = mkElD(id);
      if (id.indexOf('ageSec_') === 0) domD[id].classList._s.clear();
    });

    const ctxD = vm.createContext({
      Date: DataFixa, Math, Number, String, Boolean, Array, Object, Set, Map, RegExp, JSON, parseInt, parseFloat, isNaN,
      requestAnimationFrame: fn => fn(),
      PROF_LISTA: [{ sigla: 'P1', nome_completo: 'Clara Monteiro', email: 'clara@exemplo.test', ativo: 'Sim', ind_sessoes_realizadas: 14 }],
      CAL_SESSOES: [
        { id: 'SES-99', sigla: 'P1', nome: 'Clara Monteiro', data: '2026-12-30', hora: '09:00', duracao_min: 50, modalidade: 'online', estado: 'agendada', valor: '250', avisos: [], meet_link: 'https://meet.google.com/abc-defg-hij', pode_apagar: true }
      ],
      HIS_MEM: { P1: { dados: { historico: [{ id: 'S-OLD', data: '2026-12-16', hora: '09:00', estado: 'realizada' }] } } },
      PRT: { ocultarDados: false },
      AGE_AVISOS: [['confirmacao', 'Confirmacao'], ['lembrete', 'Lembrete']],
      AGE_DIAS_CURTOS: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'],
      CAL_LOCAIS: [],
      CAL_GRADE_CFG: { duracao_slot_min: 50 },
      AGE: {
        p: null, vista: 'painel', sim: null,
        agenda: { sessoes: [], pedidos: [], lembretes: [], bloqueios: [] }
      },
      vmcNovoIdEnvio_: () => 'id-env-21220',
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      prtSensivel_: v => (ctxD.PRT.ocultarDados ? '****' : String(v == null ? '' : v)),
      lemDataBR_: iso => String(iso || '').split('-').reverse().join('/'),
      lemDiaDaSemana_: () => 3,
      ageDiaNome_: () => 'Quarta-feira',
      ageQuandoCurto_: (d, hStr) => d.split('-').reverse().join('/') + ' · ' + hStr,
      ageQuandoFaixa_: () => 'Quarta 30/12 as 9h',
      ageMin_: hStr => { const p = String(hStr || '09:00').split(':'); return (+p[0]) * 60 + (+(p[1] || 0)); },
      ageHora_: m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'),
      ageModNome_: m => (m === 'online' ? 'On-line' : 'Presencial'),
      ageMoeda_: v => (v ? 'R$ 250,00' : ''),
      ageSitDe_: s => (!s || s.estado === 'agendada' ? '' : s.estado),
      ageSaindo_: p => p.sit === 'cancelada' || p.sit === 'reagendada',
      locDe_: () => null,
      locOpcoes_: () => '',
      locPainelPadrao_: () => {},
      locSeletorHtml_: () => '',
      ageFoto_: p => JSON.stringify({ sigla: p.sigla, data: p.data, hora: p.hora }),
      ageAvisoMsg_: () => null,
      ageAvisoRotulo_: a => a[1],
      ageFase_: () => 'antes',
      ageAvisoTipo_: () => 'confirmacao',
      ageWhatsBotao_: () => '',
      ageRepPintar_: () => {},
      ageLivresRender_: () => {},
      ageBuscar_: () => {},
      ageMsgLigada_: () => true,
      ageMsgPainelHtml_: () => '',
      ageCancHtml_: () => '<div id="mockCanc"></div>',
      ageAvisosPainel_: () => {},
      ageSitPintar_: () => {},
      ageSitMudou_: () => {},
      ageLer_: () => {},
      ageCampo_: (r, hStr) => '<div>' + r + hStr + '</div>',
      ageBtn_: (t, fn, prim, id) => '<button class="p5-btn"' + (id ? ' id="' + id + '"' : '') + '>' + t + '</button>',
      document: {
        getElementById: id => domD[id] || (domD[id] = mkElD(id))
      }
    });

    const blocoOnde = extrairBlocoEntre('function ageOndePartes_(', '/* 14.17 — bloco "Sessões de hoje"');
    const blocoPainel = extrairBlocoEntre('function agePainelNovo_(', 'function ageAbrirNovo_(');
    const blocoRender = extrairBlocoEntre('function ageSincronizarGutterRodape_(', '/* 14.25: o lápis abre');
    vm.runInContext(
      blocoOnde + '\n' +
      blocoPainel + '\n' +
      blocoRender + '\n' +
      extrairFuncaoIndex('agePainelDe_') + '\n' +
      extrairFuncaoIndex('ageMaisPopItensHtml_') + '\n' +
      extrairFuncaoIndex('ageMaisTopoEstaAberto_') + '\n' +
      extrairFuncaoIndex('ageMaisTopoFechar_') + '\n' +
      extrairFuncaoIndex('ageMaisTopoAlternar_') + '\n' +
      extrairFuncaoIndex('ageStatusAbrir_') + '\n' +
      extrairFuncaoIndex('ageRender_'),
      ctxD
    );

    // 1) Sessao existente (!!p.sessao): 5 secoes iniciam FECHADAS por padrao + cabecalho rico + barra rapida
    const sExist = ctxD.CAL_SESSOES[0];
    ctxD.ageMostrar_(ctxD.agePainelDe_(sExist));
    const todas5Fechadas = ['pac', 'quando', 'status', 'det', 'avisos'].every(id => ctxD.AGE_SEC_FECHADAS[id] === true);
    const titExist = domD.ageTitulo.textContent;
    const sobreHtml = domD.ageSobretitulo.innerHTML;
    const maisVisivel = !domD.ageMaisWrap.classList.contains('hidden');
    const temAbrirProntTopo = domD.ageCorpo.innerHTML.includes('id="ageBtnAbrirProntuario"');
    const temItensMenuPop = domD.ageMaisPop.innerHTML.includes('ageMaisHist') && domD.ageMaisPop.innerHTML.includes('ageMaisApagar');

    // Reagendar abre automaticamente quando + status
    ctxD.ageStatusAbrir_('reagendada');
    const abriuQuandoStatus = !ctxD.AGE_SEC_FECHADAS.quando && !ctxD.AGE_SEC_FECHADAS.status && ctxD.AGE_SEC_FECHADAS.pac === true;

    // 2) Nova sessao (!p.sessao): pac e quando iniciam ABERTAS, det e avisos FECHADAS
    ctxD.ageMostrar_(ctxD.agePainelNovo_('2026-12-30', '10:00'));
    const novaPacQuandoAbertas = ctxD.AGE_SEC_FECHADAS.pac === false && ctxD.AGE_SEC_FECHADAS.quando === false &&
      ctxD.AGE_SEC_FECHADAS.det === true && ctxD.AGE_SEC_FECHADAS.avisos === true;

    ok('D2. Sessao existente abre com 5 secoes compactadas + cabecalho rico (paciente, horario, realizadas) + Abrir prontuario no topo + menu ...; Reagendar e Nova sessao abrem secoes pertinentes',
      todas5Fechadas &&
      titExist === 'Clara Monteiro' &&
      sobreHtml.includes('30/12/2026') && sobreHtml.includes('09:00') && sobreHtml.includes('14 realizadas') &&
      maisVisivel && temAbrirProntTopo && temItensMenuPop &&
      abriuQuandoStatus && novaPacQuandoAbertas,
      { todas5Fechadas, titExist, sobreHtml, maisVisivel, temAbrirProntTopo, temItensMenuPop, abriuQuandoStatus, novaPacQuandoAbertas });

    // 3) LGPD no cabecalho rico, resumos e vista apagarSessao (P2-02 de 21.20.0.2)
    ctxD.PRT.ocultarDados = true;
    ctxD.ageMostrar_(ctxD.agePainelDe_(sExist));
    const titMask = domD.ageTitulo.textContent;
    const resPacMask = domD.ageSecRes_pac.textContent;
    const resDetMask = domD.ageSecRes_det.textContent;

    ctxD.AGE.vista = 'apagarSessao';
    ctxD.ageRender_();
    const htmlApagarMask = domD.ageCorpo.innerHTML;
    const srcEsc = extrairFuncaoIndex('vmcFecharCamadaInternaEscape_');

    ok('D3. Sob PRT.ocultarDados === true, #ageModal mascara #ageTitulo, resumos (incluindo R$ ****), vista apagarSessao (P2-02) e registra #ageMaisPop no Escape 1:1',
      titMask === '****' &&
      resPacMask === '****' &&
      resDetMask.includes('R$ ****') &&
      !htmlApagarMask.includes('Clara Monteiro') && htmlApagarMask.includes('****') &&
      srcEsc.includes('ageMaisTopoEstaAberto_()') && srcEsc.includes('ageMaisTopoFechar_(true)'),
      { titMask, resPacMask, resDetMask, htmlApagarMask });
  });

  // =========================================================================
  // BLOCO E — Blindagem LGPD 100% na Agenda, Coesao de Cabecalhos & Polimentos
  // =========================================================================
  await tentaAsync('E', async () => {
    const filhosColuna = [];
    const colMock = {
      appendChild: el => filhosColuna.push(el),
      addEventListener: () => {},
      getBoundingClientRect: () => ({ top: 0 })
    };
    const elsE = {};
    const ctxE = vm.createContext({
      Date: DataFixa, Math, Number, String, Boolean, Array, Object, Set, Map, RegExp, JSON, parseInt, parseFloat, isNaN,
      PRT: { ocultarDados: true },
      CAL_BUSCA_FILTRO: null,
      CAL_FILTRO: {},
      CAL_HORA_INI: 7, CAL_HORA_FIM: 22, CAL_ALT_HORA: 48,
      CAL_BALAO_OK: true,
      AGE_AVISO_NOME: {},
      CAL_SESSOES: [
        { id: 'S1', sigla: 'P1', nome: 'Fernanda Vasconcelos', telefone: '(11) 98888-7777', data: '2026-12-30', hora: '10:00', duracao_min: 50, modalidade: 'online', estado: 'agendada', valor: '300' },
        { id: 'S2', sigla: 'P1', nome: 'Fernanda Vasconcelos', telefone: '(11) 98888-7777', data: '2026-12-30', hora: '11:00', duracao_min: 50, modalidade: 'presencial', estado: 'cancelada', cobrada: 'Nao' }
      ],
      AGE: {
        agenda: {
          de: '2026-12-28', ate: '2027-01-03',
          sessoes: [
            { id: 'S1', sigla: 'P1', nome: 'Fernanda Vasconcelos', telefone: '(11) 98888-7777', data: '2026-12-30', hora: '10:00', duracao_min: 50, modalidade: 'online', estado: 'agendada', valor: '300' },
            { id: 'S2', sigla: 'P1', nome: 'Fernanda Vasconcelos', telefone: '(11) 98888-7777', data: '2026-12-30', hora: '11:00', duracao_min: 50, modalidade: 'presencial', estado: 'cancelada', cobrada: 'Nao' }
          ],
          bloqueios: [{ id: 'B1', data_inicio: '2026-12-30', data_fim: '2026-12-30', hora_inicio: '12:00', hora_fim: '13:00', nome: 'Supervisao particular confidencial' }],
          lembretes: [{ id: 'L1', sigla: 'P1', nome: 'Cobrar TCLE assinado da Fernanda', data: '2026-12-30', hora: '09:00', comentario: 'Trazer recibo da Fernanda' }],
          ocupados: []
        }
      },
      calVisao: 'semana',
      calDiasVisiveis_: () => [new DataFixa('2026-12-30T12:00:00-03:00')],
      ageIso_: () => '2026-12-30',
      vmcNovoIdEnvio_: () => 'id-env-21220',
      esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      prtSensivel_: v => (ctxE.PRT.ocultarDados ? '****' : String(v == null ? '' : v)),
      ageMin_: hStr => { const p = String(hStr || '09:00').split(':'); return (+p[0]) * 60 + (+(p[1] || 0)); },
      ageHora_: m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'),
      ageModNome_: m => (m === 'online' ? 'On-line' : 'Presencial'),
      ageTelefone_: t => t || '',
      ageQuandoCurto_: (d, hStr) => d.split('-').reverse().join('/') + ' · ' + hStr,
      lemDataBR_: d => String(d || '').split('-').reverse().join('/'),
      ageCarimboCurto_: s => String(s || ''),
      ageEtiquetaCanc_: () => 'Cancelada',
      locDe_: () => null,
      calBalaoEsconder_: () => {},
      arrPreparar_: () => {},
      arrMarcarDestino_: () => {},
      window: { innerWidth: 1280, innerHeight: 800 },
      document: {
        body: { appendChild: el => { elsE[el.id] = el; } },
        createElement: tag => ({
          tagName: tag.toUpperCase(),
          type: '', className: '', innerHTML: '', textContent: '', title: '',
          dataset: {}, style: {}, attributes: {},
          offsetWidth: 200, offsetHeight: 100,
          classList: { _s: new Set(), add(...cs) { cs.forEach(c => this._s.add(c)); }, remove(...cs) { cs.forEach(c => this._s.delete(c)); }, toggle() {}, contains(c) { return this._s.has(c); } },
          setAttribute(k, v) { this.attributes[k] = String(v); },
          removeAttribute(k) { delete this.attributes[k]; },
          addEventListener() {},
          getBoundingClientRect: () => ({ left: 100, right: 260, top: 100, bottom: 140 })
        }),
        getElementById: id => {
          if (!elsE[id]) elsE[id] = {
            id, innerHTML: '', textContent: '', style: {},
            offsetWidth: 200, offsetHeight: 100,
            classList: { _s: new Set(), add() {}, remove() {}, toggle() {}, contains() { return false; } }
          };
          return elsE[id];
        }
      }
    });

    ['ageDesenharDia_', 'calBalaoEl_', 'calBalaoLinhas_', 'calBalaoMostrar_', 'calCancRender_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxE);
    });

    ctxE.ageDesenharDia_(colMock, '2026-12-30');
    const htmlGradeDia = filhosColuna.map(el => el.innerHTML + ' ' + (el.attributes['aria-label'] || '') + ' ' + (el.title || '')).join(' | ');
    ctxE.calBalaoMostrar_(filhosColuna[0] || ctxE.document.createElement('div'), ctxE.CAL_SESSOES[0]);
    const htmlBalao = elsE.calBalao ? elsE.calBalao.innerHTML : '';
    ctxE.calCancRender_([new DataFixa('2026-12-30T12:00:00-03:00')]);
    const htmlCanc = elsE.calCanc ? elsE.calCanc.innerHTML : '';

    const vazouAgenda = ['Fernanda Vasconcelos', '98888-7777', 'Cobrar TCLE', 'Trazer recibo', 'Supervisao particular']
      .filter(s => htmlGradeDia.includes(s) || htmlBalao.includes(s) || htmlCanc.includes(s));
    const srcSyncSw = extrairFuncaoIndex('vmcSincronizarSwitchesPrivacidade_');

    ok('E1. Blindagem LGPD 100% na Agenda: #calSwDados sincronizado e 0 vazamentos em ageDesenharDia_, calBalaoMostrar_ (nome + telefone), lembretes, bloqueios e calCancRender_',
      html.includes('id="calSwDados"') &&
      srcSyncSw.includes("'calSwDados'") &&
      srcSyncSw.includes("'pacListaSwDados'") &&
      vazouAgenda.length === 0 &&
      htmlBalao.includes('<strong>****</strong>') &&
      htmlBalao.includes('(**) *****-****') &&
      htmlGradeDia.includes('****') &&
      htmlCanc.includes('****'),
      { vazouAgenda, htmlBalao: htmlBalao.slice(0, 220), htmlCanc: htmlCanc.slice(0, 220) });

    // Coesao de cabecalhos, #topbar.marca, card morto Endereco, #2 Prontuario sem duplicata, Anamnese e #sec-menu
    const srcTopbar = extrairFuncaoIndex('topbarAtualizar');
    const srcFicha = extrairFuncaoIndex('prtCorpoFichaHtml_');
    const qtdCardsFicha = (html.match(/\bcardModulo\('/g) || []).length;
    const secMenuFat = html.slice(html.indexOf('id="sec-menu"'), html.indexOf('id="sec-anamnese"'));

    ok('E2. Cabecalhos .prof-sec-topo padronizados (0 "Voltar ao Inicio"), #topbar.marca ativa para PROF_SESSAO em auto/escalas, card Endereco removido, 10 cards na Ficha sem duplicar botoes do topo e Anamnese/#sec-menu limpos',
      !html.includes('Voltar ao Início') &&
      srcTopbar.includes("idSecao === 'sec-auto-painel' || idSecao === 'sec-escalas-painel'") &&
      !html.includes('>Endereço</h3>') &&
      qtdCardsFicha === 10 &&
      !srcFicha.includes('id="prtModBtnRegistros"') &&
      !srcFicha.includes('id="prtModBtnCopiloto"') &&
      srcFicha.includes('id="prtModBtnConsolidado"') &&
      html.includes('id="sec-anamnese" data-barra-titulo="Anamnese"') &&
      !secMenuFat.includes('class="tema-escolha"'),
      { qtdCardsFicha });

    // Polimentos de 21.21.0: chevron rotate(180deg) e TTL de 20s em finInicioRever_
    const chev180 = html.includes('.prof-hub-card[aria-expanded="true"] .prof-hub-chev{transform:rotate(180deg);}');
    let chamadasFinInicio = 0;
    let agoraSim = 1000000;
    const ctxFin = vm.createContext({
      Date: { now: () => agoraSim },
      PROF_SESSAO: { token: 'tok-prof' },
      FIN: { inicio: { totais: {} }, inicioFalhou: false, inicioLido: 0 },
      FIN_INICIO_TTL_MS: 20000,
      profRenderInicio_: () => {},
      finInicioCarregar_: () => { chamadasFinInicio++; ctxFin.FIN.inicioLido = agoraSim; }
    });
    vm.runInContext(extrairFuncaoIndex('finInicioRever_'), ctxFin);
    ctxFin.finInicioRever_(); // 1a leitura grava inicioLido = 1000000
    agoraSim += 5000; // +5s (< 20s): nao deve chamar servidor
    ctxFin.finInicioRever_();
    const apos5s = chamadasFinInicio;
    agoraSim += 20000; // +25s (> 20s): deve chamar servidor
    ctxFin.finInicioRever_();
    const apos25s = chamadasFinInicio;
    agoraSim += 2000; // +2s, mas invalidado por gravacao (FIN.inicioLido = 0): deve chamar servidor imediatamente
    ctxFin.FIN.inicioLido = 0;
    ctxFin.finInicioRever_();
    const aposInvalidacao = chamadasFinInicio;
    const srcChamar = extrairFuncaoIndex('chamarServidor');

    ok('E3. Chevron expandido de #profHubModulos usa rotate(180deg) e finInicioRever_() respeita TTL de 20s com invalidacao imediata em gravacoes (P2-01 de 21.21.0)',
      chev180 &&
      apos5s === 1 && apos25s === 2 && aposInvalidacao === 3 &&
      srcChamar.includes('FIN.inicioLido = 0'),
      { chev180, apos5s, apos25s, aposInvalidacao });
  });

  // =========================================================================
  // BLOCO F — Hardening Pos-Claude Review (P0-1, P1-2..P1-6 e P2-1..P2-5)
  // =========================================================================
  await tentaAsync('F', async () => {
    // F1: P0-1 — Zero referencias a ageCopiarSala_ e botao [data-sala="copiar"] usa ageCopiarLink_(this)
    const srcRenderInt = extrairFuncaoIndex('ageRenderInterno_');
    ok('F1. Hardening P0-1: zero ageCopiarSala_ inexistente; botao Copiar link para o paciente usa ageCopiarLink_(this) com .age-btn-rot',
      !html.includes('ageCopiarSala_') &&
      srcRenderInt.includes('onclick="ageCopiarLink_(this)"') &&
      srcRenderInt.includes('<span class="age-btn-rot">Copiar link para o paciente</span>'));

    // F2: P1-6a + P2-5 — listarPacientesDoProfissional envia ind_ultima_sessao_data (apenas estado === realizada) e tem_senha booleano
    const sigAtiv = h.novoPaciente('Helena Atividade Realizada', 'helena.ativ@exemplo.test');
    const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
    const rSesReal = h.post({
      acao: 'profSalvarSessao', token: tokProf(),
      periodo: { de: '2026-12-01', ate: '2026-12-31' },
      dados: { id: 'ses-real-21220', sigla: sigAtiv, data: '2026-12-27', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] }
    });
    h.post({
      acao: 'profSalvarSessao', token: tokProf(),
      periodo: { de: '2026-12-01', ate: '2026-12-31' },
      dados: { id: 'ses-real-21220', sigla: sigAtiv, data: '2026-12-27', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [], situacao: 'realizada' }
    });
    // Cria tambem uma falta mais recente (2026-12-29): NAO pode contar como ind_ultima_sessao_data!
    h.post({
      acao: 'profSalvarSessao', token: tokProf(),
      periodo: { de: '2026-12-01', ate: '2026-12-31' },
      dados: { id: 'ses-falta-21220', sigla: sigAtiv, data: '2026-12-29', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] }
    });
    h.post({
      acao: 'profSalvarSessao', token: tokProf(),
      periodo: { de: '2026-12-01', ate: '2026-12-31' },
      dados: { id: 'ses-falta-21220', sigla: sigAtiv, data: '2026-12-29', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [], situacao: 'falta', cobrar: false }
    });

    const listaEnx = h.post({ acao: 'profListarPacientes', token: tokProf(), enxuta: true });
    const itemHel = (listaEnx.pacientes || []).find(p => p.sigla === sigAtiv);
    ok('F2. Hardening P1-6a + P2-5: profListarPacientes devolve ind_ultima_sessao_data (apenas sessao realizada, ignorando falta) e tem_senha booleano sem expor hash',
      rSesReal.ok === true &&
      !!itemHel &&
      itemHel.ind_sessoes_realizadas === 1 &&
      itemHel.ind_ultima_sessao_data === '2026-12-27' &&
      typeof itemHel.tem_senha === 'boolean' &&
      itemHel.tem_senha === false &&
      JSON.stringify(itemHel).indexOf('senha_hash') === -1,
      itemHel);

    // F3: P1-3, P1-4, P1-5 — profAbrirPaciente preserva PRT.ocultarDados, profIdAlertaDe_(p, a) filtra vistos e copAbrirPaciente_ aceita sec-prof-pacientes
    const srcAbrirPac = extrairFuncaoIndex('profAbrirPaciente');
    const srcRenderPac = extrairFuncaoIndex('profRenderPacientes_');
    const srcCopAbrir = extrairFuncaoIndex('copAbrirPaciente_');
    const srcCopVoltar = extrairFuncaoIndex('copVoltar_');
    ok('F3. Hardening P1-3 + P1-4 + P1-5: profAbrirPaciente preserva PRT.ocultarDados, profRenderPacientes_ chama profIdAlertaDe_(p, a) e Copiloto volta para sec-prof-pacientes',
      srcAbrirPac.includes('ocultoAntesFicha') && srcAbrirPac.includes('PRT.ocultarDados = true') &&
      srcRenderPac.includes('profIdAlertaDe_(p, a)') && !srcRenderPac.includes('profIdAlertaDe_(p.sigla, a)') &&
      srcCopAbrir.includes("'sec-prof-pacientes'") && srcCopVoltar.includes("destino === 'sec-prof-pacientes'"));

    // F4: P1-2 — ageLer_ nao sobrescreve valor/notas/motivo/lembrete/bloqueio com '****' sob PRT.ocultarDados, e sub-vistas Avisar/Lembrete/Bloqueios mascaram PII
    const srcAgeLer = extrairFuncaoIndex('ageLer_');
    const srcAvisar = extrairFuncaoIndex('ageRenderAvisar_');
    const srcLemb = extrairFuncaoIndex('ageRenderLembrete_');
    const srcBloqs = extrairFuncaoIndex('ageRenderBloqueios_');
    ok('F4. Hardening P1-2: ageLer_ protege campos sensiveis sob PRT.ocultarDados e sub-vistas ageRenderAvisar_/ageRenderLembrete_/ageRenderBloqueios_ mascaram 100% de PII',
      srcAgeLer.includes('!ocultarLer && v(\'ageValor\')') &&
      srcAgeLer.includes('!ocultarLer && v(\'ageNotas\')') &&
      srcAgeLer.includes('!ocultarLer && v(\'ageCMotivo\')') &&
      srcAgeLer.includes('!ocultarLer && v(\'ageLNome\')') &&
      srcAgeLer.includes('if (!ocultarLer) b.nome =') &&
      srcAvisar.includes('prtSensivel_(a.msg)') && srcAvisar.includes("ocultar ? '****' : s.nome") &&
      srcLemb.includes("ocultar ? '****' : l.paciente") &&
      srcBloqs.includes('prtSensivel_(b.nome)'));

    // F5: P1-6b — Corrida SWR da Agenda: resposta antiga em voo iniciada antes de AGE.seqMutacao++ e descartada e nao sobrescreve gravacao nova
    let resolverLeituraAntiga = null;
    const ctxRace = vm.createContext({
      Date: DataFixa, Math, Number, String, Boolean, Array, Object, Set, Map, RegExp, JSON, parseInt, parseFloat, isNaN,
      VMC_GERACAO_SESSAO: 1,
      PROF_SESSAO: { profId: 'PROF_NP', token: 'tok' },
      calDataRef: new DataFixa('2026-12-30T12:00:00-03:00'),
      calMiniMes: new DataFixa('2026-12-01T12:00:00-03:00'),
      calVisao: 'semana',
      CAL_SESSOES: [],
      AGE: { agenda: null, carregando: false, carregandoChave: '', seqLeitura: 0, seqAplicada: 0, seqMutacao: 0, pendenteSwrResp: null, p: null, vista: '', sim: null, ocupado: false },
      AGE_SWR_MEM: { periodos: {}, ordem: [], timerPre: null, vooGrade: null, vooAgenda: null },
      PROF_LISTA: [],
      ageIso_: d => {
        const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + day;
      },
      agePeriodo_: () => ({ de: '2026-12-14', ate: '2027-02-15' }),
      calRender: () => {},
      calBuscaRenderFiltroBar_: () => {},
      agePedidosRender_: () => {},
      ageSinoRender_: () => {},
      profRenderInicio_: () => {},
      ageContaDepois_: () => {},
      ageMsg_: () => {},
      chamarServidor: async () => ({ ok: true }),
      iniLerQuieto: () => new Promise(res => { resolverLeituraAntiga = res; }),
      document: { getElementById: () => null }
    });
    ['calSegundaDaSemana_', 'ageSwrGuardarPeriodo_', 'ageSwrBuscarPeriodo_', 'ageDentro_', 'ageAplicar_', 'ageCarregar_'].forEach(fn => {
      vm.runInContext(extrairFuncaoIndex(fn), ctxRace);
    });

    // Dispara releitura SWR em voo (mutIni = 0)
    const vooAntigo = ctxRace.ageCarregar_(true, true);
    // Enquanto esta em voo, ocorre uma gravacao nova (seqMutacao -> 1) que aplica sessao NOVA-GRAVADA
    ctxRace.AGE.seqMutacao++;
    ctxRace.ageAplicar_({
      agenda: { de: '2026-12-14', ate: '2027-02-15', sessoes: [{ id: 'NOVA-GRAVADA', data: '2026-12-30', hora: '15:00' }], pedidos: [], eventos: [] }
    });
    // Agora a leitura antiga chega atrasada com dado velho (VELHA-SWR)
    resolverLeituraAntiga({
      ok: true, de: '2026-12-14', ate: '2027-02-15', sessoes: [{ id: 'VELHA-SWR', data: '2026-12-30', hora: '10:00' }], pedidos: [], eventos: []
    });
    await vooAntigo;

    ok('F5. Hardening P1-6b: releitura SWR atrasada iniciada antes de gravacao e descartada por AGE.seqMutacao e NAO sobrescreve o estado novo salvo',
      ctxRace.CAL_SESSOES.length === 1 && ctxRace.CAL_SESSOES[0].id === 'NOVA-GRAVADA',
      ctxRace.CAL_SESSOES);
  });

  console.log('\n' + passo + ' verificacoes · ' + falhas + ' falha(s)');
  if (falhas > 0) process.exit(1);
})();
