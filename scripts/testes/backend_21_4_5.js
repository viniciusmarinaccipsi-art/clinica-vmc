/* Pacote 21.4.5 (1C.2) — Google Meet REST API v2, Consentimento nas salas futuras, Busca em 1 clique,
   Troca de conta com envio em 1 toque (novo_link) e IA em segundo plano (Batch API -50%).
   Uso: node scripts/testes/backend_21_4_5.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fetchComGmail } = require('./_gmail_de_mentira.js');
const GMAIL = [];

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 16, 10, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}
const irPara = (ano, mes, dia, hh, mm) => { AGORA = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('RESULTADO: FALHA — não achei o fim do arnês'); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
const logServidor = [];
console.error = (...a) => { logServidor.push(a.map(String).join(' ')); };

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
const newBlobAntigo = global.Utilities.newBlob;
global.Utilities.newBlob = (b, mime, name) => {
  if (Array.isArray(b)) return newBlobAntigo(b);
  const buf = Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return {
    getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)),
    getDataAsString: () => buf.toString('utf8'),
    mime, name
  };
};
global.HtmlService = { createHtmlOutput: html => ({ html, titulo: '', setTitle(t) { this.titulo = t; return this; } }) };
global.MimeType = { PLAIN_TEXT: 'text/plain' };

const D = { arquivos: {}, docsMd: {}, seq: 0, lixeira: [] };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getBlob: () => ({ getDataAsString: () => (D.arquivos[id] && D.arquivos[id].texto) || '', getBytes: () => Array.from(Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8')) }),
  getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: v => { if (v) D.lixeira.push(id); }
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
    const fid = 'drv-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const G = {
  chamadas: [], contas: {}, spaces: {}, conferences: {}, seq: 0, revogados: [],
  meetFalhaAutoOn: false, meetFalhaTudo: false, meetPatchFalha: false, calFalhaCriar: false,
  batches: {}, geminiModo: 'batch_ok', geminiUrlKey: false, gemChamadas: []
};
const conta = nome => (G.contas[nome] = G.contas[nome] || { agendas: [], eventos: {}, ocupado: [] });
const DONO = 'dono@exemplo.test';
global.Session = { getEffectiveUser: () => ({ getEmail: () => DONO }) };
global.ScriptApp.getOAuthToken = () => 'tok-script';
const resp = (codigo, dados, txt) => ({
  getResponseCode: () => codigo,
  getContentText: () => (txt !== undefined ? txt : JSON.stringify(dados === undefined ? {} : dados)),
  getHeaders: () => ({})
});

const fetchGoogle = (url, o) => {
  const u0 = String(url), metodo = String((o && o.method) || 'get').toLowerCase(), headers = (o && o.headers) || {};
  if (/key=/.test(u0)) G.geminiUrlKey = true;

  // OAuth
  if (u0 === 'https://oauth2.googleapis.com/token') {
    const p = o.payload || {};
    if (p.grant_type === 'authorization_code') {
      const m = /^cod:([^:]+):(full|nocreate)$/.exec(String(p.code));
      if (!m) return resp(400, { error: 'invalid_grant' });
      const esc = 'openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/gmail.send' +
        (m[2] === 'full' ? ' https://www.googleapis.com/auth/meetings.space.created' : '');
      return resp(200, { access_token: 'at-' + m[1] + '-' + (++G.seq), refresh_token: 'rt-' + m[1] + '-' + G.seq, expires_in: 3600, scope: esc,
        id_token: 'cab.' + b64u({ email: m[1], sub: '1' }) + '.assin' });
    }
    if (p.grant_type === 'refresh_token') {
      const m2 = /^rt-(.+)-\d+$/.exec(String(p.refresh_token));
      return m2 ? resp(200, { access_token: 'at-' + m2[1] + '-' + (++G.seq), expires_in: 3600 }) : resp(400, { error: 'invalid_grant' });
    }
    return resp(400, { error: 'unsupported_grant_type' });
  }
  if (u0 === 'https://oauth2.googleapis.com/revoke') { G.revogados.push(o.payload.token); return resp(200, {}); }

  // Gemini API
  if (u0.indexOf('https://generativelanguage.googleapis.com/v1beta/') === 0) {
    const pathG = u0.replace('https://generativelanguage.googleapis.com/v1beta', '');
    const corpoG = o && o.payload ? JSON.parse(o.payload) : null;
    G.gemChamadas.push({ metodo, u: pathG, apiKey: headers['x-goog-api-key'] || '', corpo: corpoG });
    if (!headers['x-goog-api-key']) return resp(401, { error: { message: 'missing key' } });
    if (metodo === 'post' && /:batchGenerateContent$/.test(pathG)) {
      const bid = 'batches/b' + (++G.seq);
      const reqsObj = (corpoG.batch && ((corpoG.batch.inputConfig && corpoG.batch.inputConfig.requests) || (corpoG.batch.input_config && corpoG.batch.input_config.requests) || corpoG.batch.requests)) || {};
      const reqItem = (reqsObj.requests && reqsObj.requests[0] && reqsObj.requests[0].request) || {};
      const gCfg = reqItem.generationConfig || reqItem.generation_config || {};
      const isEvo = /Registro do atendimento|CFP|encaminhamentos/i.test(JSON.stringify(gCfg.responseJsonSchema || gCfg.response_json_schema || {}));
      G.batches[bid] = { done: false, failed: G.geminiModo === 'batch_fail', isEvo, blocosReq: JSON.stringify(reqItem.contents || '') };
      return resp(200, { name: bid, metadata: { state: 'JOB_STATE_PENDING' } });
    }
    const mb = pathG.match(/^\/(batches\/[^/?]+)$/);
    if (mb) {
      const b = G.batches[mb[1]];
      if (metodo === 'delete') { if (b) b.deleted = true; return resp(200, {}); }
      if (!b) return resp(404, {});
      if (b.failed) return resp(200, { name: mb[1], done: true, metadata: { state: 'JOB_STATE_FAILED' }, error: { message: 'batch error' } });
      if (!b.done) return resp(200, { name: mb[1], done: false, metadata: { state: 'JOB_STATE_RUNNING' } });
      const payloadResp = b.isEvo
        ? { registro: 'Sessão on-line de acompanhamento (Batch).', demanda: 'Manejo de ansiedade.', evolucao: 'Paciente relatou semana mais estável [00:05:10].', procedimentos: ['Reestruturação cognitiva'], encaminhamentos: ['Manter diário de pensamentos'] }
        : { blocos: [{ k: 'sintese', h: '<p>Síntese em segundo plano aprovada.</p>' }, { k: 'relato', h: '<p>Relato clínico processado em batch.</p>' }] };
      return resp(200, {
        name: mb[1], done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' },
        response: { inlinedResponses: [{ response: { candidates: [{ content: { parts: [{ text: JSON.stringify(payloadResp) }] } }] } }] }
      });
    }
    return resp(400, {});
  }

  // Meet REST API v2
  const bearer = String(headers.Authorization || '').replace(/^Bearer /, '');
  const mt = /^at-(.+)-\d+$/.exec(bearer);
  const quem = bearer === 'tok-script' ? DONO : (mt ? mt[1] : '');
  if (u0.indexOf('https://meet.googleapis.com/v2') === 0) {
    const um = u0.replace('https://meet.googleapis.com/v2', '');
    const corpoM = o && o.payload ? JSON.parse(o.payload) : null;
    G.chamadas.push({ srv: 'meet', metodo, u: um, corpo: corpoM, quem });
    if (!quem) return resp(401, {});
    if (metodo === 'post' && um === '/spaces') {
      if (G.meetFalhaTudo) return resp(500, { error: { message: 'meet down' } });
      const autoOn = corpoM && corpoM.config && corpoM.config.artifactConfig && corpoM.config.artifactConfig.smartNotesConfig && corpoM.config.artifactConfig.smartNotesConfig.autoSmartNotesGeneration === 'ON';
      if (autoOn && G.meetFalhaAutoOn) return resp(403, { error: { message: 'plan required' } });
      const sid = 'sp' + (++G.seq), spName = 'spaces/' + sid, uri = 'https://meet.google.com/mv2-' + sid;
      G.spaces[spName] = { name: spName, meetingUri: uri, config: corpoM.config };
      return resp(200, G.spaces[spName]);
    }
    const mPatch = um.match(/^\/(spaces\/[^?]+)\?updateMask=config\.artifactConfig$/);
    if (metodo === 'patch' && mPatch) {
      if (G.meetPatchFalha) return resp(503, { error: { message: 'temporarily unavailable' } });
      const sp = G.spaces[mPatch[1]];
      if (!sp) return resp(404, {});
      sp.config = Object.assign({}, sp.config || {}, corpoM.config || {});
      return resp(200, sp);
    }
    const mCr = um.match(/^\/conferenceRecords\?filter=(.+)$/);
    if (metodo === 'get' && mCr) {
      const flt = decodeURIComponent(mCr[1]);
      const ms = /space\.name="([^"]+)"/.exec(flt);
      const recs = ms ? (G.conferences[ms[1]] || []) : [];
      return resp(200, { conferenceRecords: recs.map(r => ({ name: r.name, startTime: r.startTime })) });
    }
    const mSn = um.match(/^\/(conferenceRecords\/[^/]+)\/smartNotes$/);
    if (metodo === 'get' && mSn) {
      const rec = Object.values(G.conferences).flat().filter(x => x.name === mSn[1])[0];
      return resp(200, { smartNotes: (rec && rec.smartNotes) || [] });
    }
    const mTr = um.match(/^\/(conferenceRecords\/[^/]+)\/transcripts$/);
    if (metodo === 'get' && mTr) {
      const rec = Object.values(G.conferences).flat().filter(x => x.name === mTr[1])[0];
      return resp(200, { transcripts: (rec && rec.transcripts) || [] });
    }
    const mEnt = um.match(/^\/(conferenceRecords\/[^/]+\/transcripts\/[^/?]+)\/entries/);
    if (metodo === 'get' && mEnt) {
      const rec = Object.values(G.conferences).flat().filter(x => (x.transcripts || []).some(t => t.name === mEnt[1]))[0];
      return resp(200, { transcriptEntries: (rec && rec.entries) || [] });
    }
    const mPart = um.match(/^\/(conferenceRecords\/[^/]+)\/participants/);
    if (metodo === 'get' && mPart) {
      const rec = Object.values(G.conferences).flat().filter(x => x.name === mPart[1])[0];
      return resp(200, { participants: (rec && rec.participants) || [] });
    }
    return resp(404, {});
  }

  // Drive v3 export (Markdown)
  const mExp = u0.match(/\/drive\/v3\/files\/([^/?]+)\/export\?mimeType=text%2Fmarkdown/);
  if (metodo === 'get' && mExp) {
    const md = D.docsMd[decodeURIComponent(mExp[1])];
    return md !== undefined ? resp(200, null, md) : resp(404, {});
  }

  // Calendar v3
  if (u0.indexOf('https://www.googleapis.com/calendar/v3') === 0) {
    const uc = u0.replace('https://www.googleapis.com/calendar/v3', '');
    const corpoC = o && o.payload ? JSON.parse(o.payload) : null;
    G.chamadas.push({ srv: 'cal', metodo, u: uc, corpo: corpoC, quem });
    if (!quem) return resp(401, {});
    const c = conta(quem);
    if (metodo === 'get' && uc.indexOf('/users/me/calendarList') === 0) return resp(200, { items: c.agendas });
    if (metodo === 'post' && uc === '/calendars') { const a = { id: 'cal-' + (++G.seq), summary: corpoC.summary }; c.agendas.push(a); c.eventos[a.id] = {}; return resp(200, a); }
    const mEv = uc.match(/^\/calendars\/([^/]+)\/events(?:\/([^?]+))?/);
    if (mEv) {
      const evs = c.eventos[decodeURIComponent(mEv[1])];
      if (!evs) return resp(404, {});
      if (metodo === 'post') {
        if (G.calFalhaCriar) return resp(500, {});
        const eid = 'ev-' + (++G.seq), ev = Object.assign({}, corpoC, { id: eid });
        if (corpoC.conferenceData && corpoC.conferenceData.createRequest) ev.hangoutLink = 'https://meet.google.com/cal-' + G.seq;
        evs[eid] = ev;
        return resp(200, ev);
      }
      const eid = decodeURIComponent(mEv[2] || '');
      if (!evs[eid]) return resp(404, {});
      if (metodo === 'get') return resp(200, evs[eid]);
      if (metodo === 'delete') { delete evs[eid]; return resp(204, null); }
      if (metodo === 'patch') { Object.assign(evs[eid], corpoC); if (corpoC.conferenceData === null) delete evs[eid].hangoutLink; return resp(200, evs[eid]); }
    }
    return resp(400, {});
  }

  return resp(400, {});
};
global.UrlFetchApp = { fetch: fetchComGmail(GMAIL, fetchGoogle) };

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, ctrl: ctrl, EMAILS: EMAILS, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS })');
const S = nome => av(nome);
let falhas = 0, passo = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 700) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao, token: tokProf() }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const aba = nome => h.ctrl.getSheetByName(nome);
const cel = (nomeAba, id, col) => h.celula(aba(nomeAba), h.linhaDe(aba(nomeAba), 'id', id), col);
const cfg = () => prof('profLerGrade').config || {};
const par = u => { const q = {}; u.split('?')[1].split('&').forEach(p => { const [k, v] = p.split('='); q[k] = decodeURIComponent(v || ''); }); return q; };
const volta = d => { h.memo(); return h.post(Object.assign({ acao: 'concluirConexaoAgenda' }, d)); };
const gatilho = () => { h.memo(); return av('enviarLembretes_()'); };
const PER = { de: '2026-12-01', ate: '2027-02-28' };

// Setup OAuth, Gemini key & initial patients
h.PROPS.GOOGLE_OAUTH_CLIENT_ID = 'cli-1.test';
h.PROPS.GOOGLE_OAUTH_CLIENT_SECRET = 'segredo-1.test';
h.PROPS.GEMINI_API_KEY = 'AIza-teste-1c2';
const conectar = (email, modo) => {
  const q = par(prof('profAgendaConectar', { periodo: PER }).url);
  return volta({ state: q.state, code: 'cod:' + email + ':' + (modo || 'full') });
};
const P1 = novo('Ana Beatriz Costa', 'ana@pac.test');
const P2 = novo('Bruno Lima Silva', 'bruno@pac.test');

console.log('A. Google Meet REST API v2, 3 degraus e Agenda');
let idOnCom, idOnSem, idTier2, idTier3;
tenta('A', () => {
  conectar('dra.paula@gmail.test', 'full');
  prof('profSalvarConsentimento', { siglaPaciente: P1, dados: { resposta: 'sim', data: '2026-12-16', base: '', id_envio: uuid() } });

  G.chamadas.length = 0;
  idOnCom = uuid();
  let r = prof('profSalvarSessao', { periodo: PER, dados: { id: idOnCom, sigla: P1, data: '2026-12-20', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  const meetCom = G.chamadas.filter(c => c.srv === 'meet' && c.metodo === 'post');
  const calCom = G.chamadas.filter(c => c.srv === 'cal' && c.metodo === 'post' && /\/events(\?|$)/.test(c.u));
  ok('A1 consentimento Sim cria espaço Meet v2 com autoSmartNotes/Transcription ON antes do Calendar, mantendo location = meet_link e sem conferenceData',
    r.ok && meetCom.length === 1 && meetCom[0].corpo.config.accessType === 'TRUSTED' &&
    meetCom[0].corpo.config.artifactConfig.smartNotesConfig.autoSmartNotesGeneration === 'ON' &&
    meetCom[0].corpo.config.artifactConfig.transcriptionConfig.autoTranscriptionGeneration === 'ON' &&
    /^spaces\//.test(cel('Sessoes', idOnCom, 'meet_space')) && cel('Sessoes', idOnCom, 'meet_auto') === 'Sim' &&
    calCom.length === 1 && calCom[0].corpo.location === cel('Sessoes', idOnCom, 'meet_link') && !calCom[0].corpo.conferenceData, { meetCom, calCom, sp: cel('Sessoes', idOnCom, 'meet_space'), lk: cel('Sessoes', idOnCom, 'meet_link'), ma: cel('Sessoes', idOnCom, 'meet_auto') });

  G.chamadas.length = 0;
  idOnSem = uuid();
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: idOnSem, sigla: P2, data: '2026-12-21', hora: '11:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  const meetSem = G.chamadas.filter(c => c.srv === 'meet' && c.metodo === 'post');
  ok('A2 sem consentimento cria espaço Meet v2 com OFF',
    r.ok && meetSem.length === 1 && meetSem[0].corpo.config.artifactConfig.smartNotesConfig.autoSmartNotesGeneration === 'OFF' &&
    cel('Sessoes', idOnSem, 'meet_auto') === 'Nao');

  G.chamadas.length = 0;
  G.meetFalhaAutoOn = true;
  idTier2 = uuid();
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: idTier2, sigla: P1, data: '2026-12-22', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  G.meetFalhaAutoOn = false;
  const calTier2 = G.chamadas.filter(c => c.srv === 'cal' && c.metodo === 'post' && /\/events(\?|$)/.test(c.u));
  ok('A3 degrau 2 (ON recusa 403 → retenta com OFF): cria sala Meet v2 com meet_auto=Nao sem cair no createRequest',
    r.ok && G.chamadas.filter(c => c.srv === 'meet').length === 2 && /^https:\/\/meet\.google\.com\/mv2-/.test(cel('Sessoes', idTier2, 'meet_link')) &&
    cel('Sessoes', idTier2, 'meet_auto') === 'Nao' && calTier2.length === 1 && !calTier2[0].corpo.conferenceData, { meetT2: G.chamadas.filter(c => c.srv === 'meet'), lk: cel('Sessoes', idTier2, 'meet_link'), ma: cel('Sessoes', idTier2, 'meet_auto'), calTier2 });

  G.chamadas.length = 0;
  G.meetFalhaTudo = true;
  idTier3 = uuid();
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: idTier3, sigla: P1, data: '2026-12-23', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  G.meetFalhaTudo = false;
  ok('A4 degrau 3 (Meet API fora): fallback automático ao conferenceData.createRequest garante sala para o paciente',
    r.ok && /^https:\/\/meet\.google\.com\/cal-/.test(cel('Sessoes', idTier3, 'meet_link')) && cel('Sessoes', idTier3, 'meet_space') === '');

  const linkAntes = cel('Sessoes', idOnCom, 'meet_link'), spaceAntes = cel('Sessoes', idOnCom, 'meet_space');
  G.chamadas.length = 0;
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: idOnCom, sigla: P1, data: '2026-12-20', hora: '14:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  const patchCal = G.chamadas.filter(c => c.srv === 'cal' && c.metodo === 'patch')[0];
  ok('A5 sessão que já tem meet_link não cria outra sala ao mudar horário e envia location = meet_link',
    r.ok && G.chamadas.filter(c => c.srv === 'meet').length === 0 && cel('Sessoes', idOnCom, 'meet_link') === linkAntes &&
    cel('Sessoes', idOnCom, 'meet_space') === spaceAntes && patchCal && patchCal.corpo.location === linkAntes);

  G.chamadas.length = 0;
  prof('profSalvarSessao', { periodo: PER, dados: { id: idTier2, sigla: P1, data: '2026-12-22', hora: '10:00', duracao_min: 50, modalidade: 'presencial', valor: '200', notas: '', avisos: [] } });
  const patchPres = G.chamadas.filter(c => c.srv === 'cal' && c.metodo === 'patch')[0];
  ok('A6 mudança online → presencial envia conferenceData: null ao Calendar e limpa meet_link/meet_space',
    patchPres && patchPres.corpo.conferenceData === null && cel('Sessoes', idTier2, 'meet_link') === '' && cel('Sessoes', idTier2, 'meet_space') === '');
});

console.log('B. Consentimento em salas futuras e retry no gatilho');
tenta('B', () => {
  const spCom = cel('Sessoes', idOnCom, 'meet_space');
  G.chamadas.length = 0;
  G.meetPatchFalha = true;
  const histAntes = prof('profLerAgenda', Object.assign({ siglaPaciente: P1 }, PER));
  G.meetPatchFalha = true;
  const baseSim = histAntes.consentimento && histAntes.consentimento.atual ? histAntes.consentimento.atual.id : '';
  const rSimParaNao = prof('profSalvarConsentimento', { siglaPaciente: P1, dados: { resposta: 'nao', data: '2026-12-16', base: baseSim, id_envio: uuid() } });
  const histPend = prof('profLerAgenda', Object.assign({ siglaPaciente: P1 }, PER));
  ok('B1 Sim → Não com falha no Google PATCH salva "nao" primeiro, marca meet_sinc=pendente_nao e devolve salas_pendentes',
    rSimParaNao.ok && rSimParaNao.salas_pendentes === 1 && cel('Sessoes', idOnCom, 'meet_sinc') === 'pendente_nao' &&
    histPend.consentimento_salas_pendentes === 1);

  G.meetPatchFalha = false;
  G.chamadas.length = 0;
  gatilho();
  const histResolvido = prof('profLerAgenda', Object.assign({ siglaPaciente: P1 }, PER));
  ok('B2 gatilho tenta novamente _meetSincPendentes_, atualiza espaço para OFF e zera pendentes',
    G.chamadas.some(c => c.srv === 'meet' && c.metodo === 'patch' && c.u.indexOf(spCom) !== -1) &&
    cel('Sessoes', idOnCom, 'meet_auto') === 'Nao' && cel('Sessoes', idOnCom, 'meet_sinc') === '' &&
    histResolvido.consentimento_salas_pendentes === 0);

  // Check offline Sim -> Não safeguard whenCalendar disconnected
  prof('profAgendaDesconectar', { periodo: PER });
  conectar('dra.paula@gmail.test', 'full');
  const idOff = uuid();
  prof('profSalvarConsentimento', { siglaPaciente: P2, dados: { resposta: 'sim', data: '2026-12-16', base: '', id_envio: uuid() } });
  const rSaveOff = prof('profSalvarSessao', { periodo: PER, dados: { id: idOff, sigla: P2, data: '2026-12-27', hora: '15:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  gatilho();
  prof('profAgendaDesconectar', { periodo: PER });
  const hP2 = prof('profLerAgenda', Object.assign({ siglaPaciente: P2 }, PER));
  const rOff = prof('profSalvarConsentimento', { siglaPaciente: P2, dados: { resposta: 'nao', data: '2026-12-16', base: hP2.consentimento.atual.id, id_envio: uuid() } });
  ok('B3 revogar Sim → Não com conta desconectada ainda sinaliza sala futura como pendente_nao para aviso na tela',
    rOff.ok && rOff.salas_pendentes >= 1 && cel('Sessoes', idOff, 'meet_sinc') === 'pendente_nao', { rSaveOffOk: rSaveOff.ok, rOff, spOff: cel('Sessoes', idOff, 'meet_space'), maOff: cel('Sessoes', idOff, 'meet_auto'), msOff: cel('Sessoes', idOff, 'meet_sinc') });
  conectar('dra.paula@gmail.test', 'full');
});

console.log('C. Troca de conta Google + Enviar o link novo aos pacientes (1 toque)');
let idsLote = [];
tenta('C', () => {
  for (let i = 0; i < 16; i++) {
    const sid = uuid();
    idsLote.push(sid);
    prof('profSalvarSessao', { periodo: PER, dados: { id: sid, sigla: i % 2 === 0 ? P1 : P2, data: '2027-01-' + String(5 + i).padStart(2, '0'), hora: '09:00', modalidade: 'online', avisos: [] } });
  }
  const qAntesEmails = h.EMAILS.length + GMAIL.length;
  conectar('consultorio.novo@gmail.test', 'full');
  const agTroca = prof('profLerAgenda', PER);
  ok('C1 troca de conta limpa meet_link/gcal_evento antigos, marca meet_troca=pendente e NÃO manda e-mail automático',
    (h.EMAILS.length + GMAIL.length) === qAntesEmails && agTroca.agenda_externa.links_novos >= 16 &&
    idsLote.every(id => cel('Sessoes', id, 'meet_troca') === 'pendente' && cel('Sessoes', id, 'meet_link') === ''));

  const idEnv = uuid();
  h.EMAILS.length = 0; GMAIL.length = 0;
  const rL = prof('profEnviarLinksNovos', { dados: { id_envio: idEnv }, periodo: PER });
  const qtResto = idsLote.filter(id => cel('Sessoes', id, 'meet_troca') === 'fila').length;
  const qtPend = idsLote.filter(id => cel('Sessoes', id, 'meet_troca') === 'pendente').length;
  const enviadas = GMAIL.concat(h.EMAILS);
  ok('C2 1 toque envia até 15 imediatos (com novo link no corpo/ICS) e põe o restante na fila automática',
    rL.ok && rL.enviados === 15 && rL.na_fila >= 1 && qtResto === rL.na_fila && qtPend === 0 &&
    enviadas.length === 15 && enviadas.every(e => e.subject.indexOf('Novo link') !== -1 && /https:\/\/meet\.google\.com\//.test(e.body)), { rL, qtResto, qtPend });

  const rDup = prof('profEnviarLinksNovos', { dados: { id_envio: idEnv }, periodo: PER });
  ok('C3 mesmo id_envio devolve resposta reaproveitada sem duplicar e-mails', rDup.ok && rDup.duplicado === true && (GMAIL.length + h.EMAILS.length) === 15);

  gatilho();
  const restandoFila = idsLote.filter(id => cel('Sessoes', id, 'meet_troca') === 'fila' || cel('Sessoes', id, 'meet_troca') === 'pendente').length;
  ok('C4 gatilho drena os demais links da fila automática', restandoFila === 0);
});

console.log('D. Importar transcrição do Meet em 1 clique (profBuscarMeetSessao)');
let idSesReal;
tenta('D', () => {
  idSesReal = uuid();
  prof('profSalvarSessao', { periodo: PER, dados: { id: idSesReal, sigla: P1, data: '2026-12-14', hora: '10:00', modalidade: 'online', avisos: [] } });
  // Put realizacao & meet_space manually since past session is saved as agendada/online:
  const linha = h.linhaDe(aba('Sessoes'), 'id', idSesReal);
  const cIdx = name => h.cab(aba('Sessoes')).indexOf(name) + 1;
  aba('Sessoes').getRange(linha, cIdx('estado')).setValue('realizada');
  aba('Sessoes').getRange(linha, cIdx('meet_space')).setValue('spaces/spReal1');
  D.docsMd['gdoc-smart-1'] = '# Resumo\nTema central.\n\n# Transcrição\n[00:01:12] Terapeuta: Como passou a semana?\n[00:01:20] Paciente: Consegui manter os registros.';
  G.conferences['spaces/spReal1'] = [{
    name: 'conferenceRecords/crReal1', startTime: '2026-12-14T13:00:00Z',
    smartNotes: [{ state: 'FILE_GENERATED', docsDestination: { document: 'gdoc-smart-1' } }]
  }];
  const envMeet = uuid();
  const r1 = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: idSesReal, id_envio: envMeet } });
  const rDup = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: idSesReal, id_envio: envMeet } });
  ok('D1 busca smartNotes -> exporta Google Doc text/markdown -> salva .txt em Envios_Sessao com idempotência',
    r1.ok && r1.importado && r1.envios.length === 1 && r1.envios[0].com_texto === true && rDup.ok && rDup.duplicado === true && rDup.envios.length === 1);

  // Transcript entries fallback
  const idEntries = uuid();
  prof('profSalvarSessao', { periodo: PER, dados: { id: idEntries, sigla: P1, data: '2026-12-13', hora: '10:00', modalidade: 'online', avisos: [] } });
  const l2 = h.linhaDe(aba('Sessoes'), 'id', idEntries);
  aba('Sessoes').getRange(l2, cIdx('estado')).setValue('realizada');
  aba('Sessoes').getRange(l2, cIdx('meet_space')).setValue('spaces/spEnt1');
  G.conferences['spaces/spEnt1'] = [{
    name: 'conferenceRecords/crEnt1', startTime: '2026-12-13T13:00:00Z',
    transcripts: [{ name: 'conferenceRecords/crEnt1/transcripts/tr1' }],
    participants: [{ name: 'conferenceRecords/crEnt1/participants/p1', signedinUser: { displayName: 'Ana' } }],
    entries: [{ participant: 'conferenceRecords/crEnt1/participants/p1', startTime: '2026-12-13T13:02:05Z', text: 'Estou mais tranquila hoje.' }]
  }];
  const r2 = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: idEntries, id_envio: uuid() } });
  ok('D2 fallback para transcripts/entries com nome do participante funciona sem smartNotes', r2.ok && r2.importado && Object.values(D.arquivos).some(a => /Paciente: Estou mais tranquila hoje\./.test(a.texto)));

  // Calendar attachments fallback (Presencial Fazer anotacoes)
  const idPres = uuid();
  prof('profSalvarSessao', { periodo: PER, dados: { id: idPres, sigla: P1, data: '2026-12-15', hora: '10:00', modalidade: 'presencial', avisos: [] } });
  const l3 = h.linhaDe(aba('Sessoes'), 'id', idPres);
  aba('Sessoes').getRange(l3, cIdx('estado')).setValue('realizada');
  aba('Sessoes').getRange(l3, cIdx('gcal_evento')).setValue('ev-pres-doc');
  const calAtual = cfg().gcal_id;
  conta('consultorio.novo@gmail.test').eventos[calAtual]['ev-pres-doc'] = {
    id: 'ev-pres-doc', attachments: [{ fileId: 'gdoc-pres-1', mimeType: 'application/vnd.google-apps.document', title: 'Anotações da sessão' }]
  };
  D.docsMd['gdoc-pres-1'] = '# Fazer anotações (Presencial)\n[00:03:00] Relatou bom progresso no sono.';
  const r3 = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: idPres, id_envio: uuid() } });
  ok('D3 fallback por anexo do evento no Calendar (presencial Fazer anotações) funciona sem meet_space', r3.ok && r3.importado);

  const idVazio = uuid();
  prof('profSalvarSessao', { periodo: PER, dados: { id: idVazio, sigla: P1, data: '2026-12-12', hora: '10:00', modalidade: 'online', avisos: [] } });
  aba('Sessoes').getRange(h.linhaDe(aba('Sessoes'), 'id', idVazio), cIdx('estado')).setValue('realizada');
  const rVazio = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: idVazio, id_envio: uuid() } });
  ok('D4 sem documento no Meet nem no Calendar retorna erro sem_transcricao amigável', rVazio.ok === false && rVazio.codigo === 'sem_transcricao');
});

console.log('E. ia_modo_padrao e Gemini Batch API (-50%)');
tenta('E', () => {
  const grade = prof('profLerGrade');
  ok('E1 Config_Agenda inicia com ia_modo_padrao = agora e salva segundo_plano',
    grade.config.ia_modo_padrao === 'agora' &&
    prof('profSalvarGrade', { grade: grade.grade, config: Object.assign({}, grade.config, { ia_modo_padrao: 'segundo_plano' }) }).ok &&
    prof('profLerGrade').config.ia_modo_padrao === 'segundo_plano');

  // Protect a Privada block before batch run on Notas
  prof('profSalvarNotas', {
    siglaPaciente: P1,
    dados: { sessao_id: idSesReal, base: '', modelo: 'TCC', id_envio: uuid(),
      blocos: [{ k: 'registro_clinico', t: 'Anotação privada', h: '<p>Segredo protegido.</p>', p: true }] }
  });

  G.gemChamadas.length = 0;
  const rBN = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: idSesReal, modelo: 'TCC', modo: 'segundo_plano', id_envio: uuid() } });
  const rBE = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: idSesReal, tipo: 'Acompanhamento', modo: 'segundo_plano', id_envio: uuid() } });
  ok('E2 Notas e Evolução em segundo plano chamam :batchGenerateContent com x-goog-api-key no header e devolvem processando',
    rBN.ok && rBN.estado === 'processando' && rBE.ok && rBE.estado === 'processando' &&
    G.gemChamadas.filter(c => /:batchGenerateContent$/.test(c.u)).length === 2 && !G.geminiUrlKey);

  const dadosFilaSheet = JSON.stringify(aba('Fila_IA').getDataRange().getDisplayValues());
  ok('E3 Fila_IA na planilha NÃO guarda nenhum texto clínico da sessão',
    dadosFilaSheet.indexOf('Consegui manter os registros') === -1 && dadosFilaSheet.indexOf('Segredo protegido') === -1);

  // Flip mock batches to done and collect via trigger
  Object.keys(G.batches).forEach(k => { G.batches[k].done = true; });
  gatilho();
  const hPosTrigger = prof('profLerAgenda', Object.assign({ siglaPaciente: P1 }, PER));
  ok('E4 trigger recolhe Batch concluído para o Drive (estado=pronto em fila_ia) e deleta batch remoto',
    hPosTrigger.fila_ia && hPosTrigger.fila_ia[idSesReal] &&
    hPosTrigger.fila_ia[idSesReal].notas.estado === 'pronto' &&
    hPosTrigger.fila_ia[idSesReal].evo.estado === 'pronto' &&
    Object.values(G.batches).every(b => b.deleted));

  const cN = prof('profConsultarBatchIA', { siglaPaciente: P1, dados: { sessao_id: idSesReal, alvo: 'notas', consumir: true } });
  const cE = prof('profConsultarBatchIA', { siglaPaciente: P1, dados: { sessao_id: idSesReal, alvo: 'evo', consumir: true } });
  ok('E5 profConsultarBatchIA entrega blocos/campos estruturados (nunca inclui bloco Privada) e marca entregue',
    cN.ok && cN.estado === 'pronto' && Array.isArray(cN.blocos) && !cN.blocos.some(b => b.k === 'registro_clinico') &&
    cE.ok && cE.estado === 'pronto' && cE.campos && cE.campos.registro.indexOf('Batch') !== -1 && cE.campos.evolucao.indexOf('[00:05:10]') !== -1);
});

console.log('T. Estrutura, escopos, travas e versão');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const man = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'appsscript.json'), 'utf8'));
  ok('T1 VERSAO_PACOTE >= 21.4.5 e appsscript.json inclui meetings.space.created',
    /^21\.(4\.[5-9]|[5-9]|\d{2})/.test(S('VERSAO_PACOTE')) && man.oauthScopes.indexOf('https://www.googleapis.com/auth/meetings.space.created') !== -1);
  ok('T2 123 ações no doPost; novas fora de ACOES_COM_TRAVA e ACOES_PUBLICAS; profEnviarLinksNovos em ACOES_DA_AGENDA',
    (src.match(/\n      case '/g) || []).length === 143 &&
    ['profBuscarMeetSessao', 'profEnviarLinksNovos', 'profConsultarBatchIA', 'profSalvarConsentimento'].every(a => S('ACOES_COM_TRAVA').indexOf(a) === -1 && S('ACOES_PUBLICAS').indexOf(a) === -1) &&
    S('ACOES_DA_AGENDA').indexOf('profEnviarLinksNovos') !== -1);
  ok('T3 exatamente um ScriptApp.getOAuthToken() em Código.js (dentro de _tokenDoScript_)', (src.match(/ScriptApp\.getOAuthToken\(/g) || []).length === 1);
  ok('T4 zero erro inesperado no servidor', logServidor.length === 0, logServidor);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
