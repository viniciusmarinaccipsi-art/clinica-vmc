/* Pacote 21.5.2 — Unescape completo do Meet, normalizacao cirilica de interjeicoes e preservacao das 3 guias (resumo_meet).
   Uso: node scripts/testes/backend_21_5_2.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 16, 21, 30, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);

console.error = () => {};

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
  return { getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)), getDataAsString: () => buf.toString('utf8'), mime, name };
};
global.MimeType = { PLAIN_TEXT: 'text/plain' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script';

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

const G = { conferences: {}, gemPayloads: [] };
const resp = (codigo, dados, txt) => ({
  getResponseCode: () => codigo,
  getContentText: () => (txt !== undefined ? txt : JSON.stringify(dados === undefined ? {} : dados)),
  getHeaders: () => ({})
});

global.UrlFetchApp = {
  fetch: (url, o) => {
    const u0 = String(url), metodo = String((o && o.method) || 'get').toLowerCase();
    if (u0 === 'https://oauth2.googleapis.com/token') return resp(200, { access_token: 'at-np-1', expires_in: 3600 });
    if (u0.indexOf('https://meet.googleapis.com/v2') === 0) {
      const um = u0.replace('https://meet.googleapis.com/v2', '');
      const mCr = um.match(/^\/conferenceRecords\?filter=(.+)$/);
      if (metodo === 'get' && mCr) {
        const ms = /space\.name="([^"]+)"/.exec(decodeURIComponent(mCr[1]));
        const recs = ms ? (G.conferences[ms[1]] || []) : [];
        return resp(200, { conferenceRecords: recs.map(r => ({ name: r.name, startTime: r.startTime })) });
      }
      const mSn = um.match(/^\/(conferenceRecords\/[^/]+)\/smartNotes$/);
      if (metodo === 'get' && mSn) {
        const rec = Object.values(G.conferences).flat().filter(x => x.name === mSn[1])[0];
        return resp(200, { smartNotes: (rec && rec.smartNotes) || [] });
      }
      return resp(404, {});
    }
    const mExp = u0.match(/\/drive\/v3\/files\/([^/?]+)\/export\?mimeType=text%2Fmarkdown/);
    if (metodo === 'get' && mExp) {
      const md = D.docsMd[decodeURIComponent(mExp[1])];
      return md !== undefined ? resp(200, null, md) : resp(404, {});
    }
    if (u0.indexOf('https://generativelanguage.googleapis.com/v1beta/') === 0) {
      const corpo = o && o.payload ? JSON.parse(o.payload) : {};
      G.gemPayloads.push(JSON.stringify(corpo));
      const out = { blocos: [{ k: 'summary', texto: '**Síntese:** Sessão revisada.' }] };
      return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] });
    }
    return resp(404, {});
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS })');
const S = nome => av(nome);
let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  -> ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 600)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };

h.PROPS.GEMINI_API_KEY = 'AIza-chave-teste-2152';
av(`(function () {
  var vals = abaProfs.getDataRange().getValues(), cab = vals[0], colId = cab.indexOf('id'), colNome = cab.indexOf('nome_completo');
  for (var r = 1; r < vals.length; r++) {
    if (vals[r][colId] === 'PROF_NP') { abaProfs.getRange(r + 1, colNome + 1).setValue('Bruno Terapeuta Silva'); break; }
  }
  PROPS.GCAL_CON_PROF_NP = JSON.stringify({ email: 'bruno@exemplo.test', rt: 'rt-np-1', at: 'at-np-1', exp: Date.now() + 3600000, meet: true });
})()`);

const PAC = h.novoPaciente('Ana Prova', 'ana.prova@exemplo.test');
h.memo(); h.aceite(PAC, 'PROF_NP'); h.memo();

const DOC_3_GUIAS_2152 = [
  'Por favor, [avalie a nova guia "Notas rápidas"](https://google.qualtrics.com/jfe/form/SV_teste).',
  '',
  '16 de dez. de 2026',
  '## **Sessão Clínica — Ana Prova**',
  '* Planejamento financeiro de R\\$ 100.000 e item 7\\. concluído.',
  '## **Próximas etapas**',
  '* \\[Tarefa\\] Revisar metas \\(semana\\)\\!',
  '**Quer ver mais?** [Ver as anotações completas](#h.abc123)',
  '### **Anexos**',
  '[Evento do Google Agenda](https://www.google.com/calendar/event?eid=xyz)',
  '',
  '16 de dez. de 2026',
  '### **Resumo**',
  'GUIA2_COMPLETA_RESUMO: organização de reserva de R\\$ 100.000.',
  '### **Detalhes**',
  '* **Organização:** alinhamento do item 7\\. ([00:01:20](#00:01:20)).',
  '*Revise as anotações do Gemini para confirmar precisão.*',
  '*Como está a qualidade da transcrição? [Saiba mais](https://support.google.com/meet)*',
  '',
  '## **Sessão Clínica — Ana Prova \\- Transcrição**',
  '### **00:00:05** {#00:00:05}',
  '**Bruno Terapeuta Silva:** Bom dia\\! Conseguimos revisar o item 7\\. e a meta de R\\$ 100.000 \\(líquidos\\) \\[meta\\] \\+ bônus \\- taxas \\_fixas\\_ \\*ok\\* \\#1?',
  '### **00:00:12** {#00:00:12}',
  '**Ana Prova:** Угу.',
  '### **00:00:18** {#00:00:18}',
  '**Bruno Terapeuta Silva:** М.',
  '### **00:00:25** {#00:00:25}',
  '**Ana Prova:** Так.',
  '### **00:00:31** {#00:00:31}',
  '**Bruno Terapeuta Silva:** А.',
  '### **00:00:40** {#00:00:40}',
  '**Ana Prova:** У.',
  '### **00:01:20** {#00:01:20}',
  '**Ana Prova:** M.'
].join('\n');

const DOC_2_GUIAS_2152 = [
  '## **Observações**',
  '### **Resumo**',
  'OBS_2GUIAS_LIMPA: foco em rotina de sono e item 3\\..',
  '*Revise as anotações do Gemini para confirmar precisão.*',
  '## **Sessão \\- Transcrição**',
  '### **00:02:10** {#00:02:10}',
  '**Bruno Silva:** Como passou a semana?',
  '**Ana Prova:** Угуm.'
].join('\n');

console.log('A. Unescape Markdown, normalizacao cirilica e extracao das 3/2 guias');
tenta('A', () => {
  const fnDes = S('_meetDesescaparMd_');
  const fnInt = S('_meetLimparInterjeicao_');
  const fnParse = S('_meetParseMarkdown_');

  ok('A1 _meetDesescaparMd_ remove barras invertidas dos 12 escapes do Google Docs',
    fnDes('R\\$ 100.000 · 7\\. · \\[a\\] · \\(b\\) · \\! · \\+ · \\- · \\_ · \\* · \\#') ===
    'R$ 100.000 · 7. · [a] · (b) · ! · + · - · _ · * · #');

  ok('A2 _meetLimparInterjeicao_ converte ruidos cirilicos/curtos do Meet para portugues',
    fnInt('Угу.') === 'Uhum.' && fnInt('угуm') === 'Uhum.' &&
    fnInt('М.') === 'Hm.' && fnInt('M.') === 'Hm.' &&
    fnInt('Так.') === 'Tá.' && fnInt('А.') === 'Ah.' &&
    fnInt('У.') === 'Hum.' && fnInt('Fala normal.') === 'Fala normal.');

  const p3 = fnParse(DOC_3_GUIAS_2152, 'Bruno Terapeuta Silva');
  ok('A3 _meetParseMarkdown_ extrai 3 guias (notas_rapidas + notas_completas) higienizadas e turnos unescaped/normalizados',
    p3 && p3.diarizacao && p3.diarizacao.turnos.length === 7 &&
    p3.diarizacao.turnos[0].texto === 'Bom dia! Conseguimos revisar o item 7. e a meta de R$ 100.000 (líquidos) [meta] + bônus - taxas _fixas_ *ok* #1?' &&
    p3.diarizacao.turnos[1].texto === 'Uhum.' &&
    p3.diarizacao.turnos[2].texto === 'Hm.' &&
    p3.diarizacao.turnos[3].texto === 'Tá.' &&
    p3.diarizacao.turnos[4].texto === 'Ah.' &&
    p3.diarizacao.turnos[5].texto === 'Hum.' &&
    p3.diarizacao.turnos[6].texto === 'Hm.' &&
    p3.resumo_meet &&
    p3.resumo_meet.notas_rapidas.indexOf('R$ 100.000 e item 7.') !== -1 &&
    p3.resumo_meet.notas_rapidas.indexOf('[Tarefa] Revisar metas (semana)!') !== -1 &&
    p3.resumo_meet.notas_rapidas.indexOf('qualtrics') === -1 &&
    p3.resumo_meet.notas_rapidas.indexOf('Quer ver mais') === -1 &&
    p3.resumo_meet.notas_rapidas.indexOf('calendar/event') === -1 &&
    p3.resumo_meet.notas_completas.indexOf('GUIA2_COMPLETA_RESUMO: organização de reserva de R$ 100.000.') !== -1 &&
    p3.resumo_meet.notas_completas.indexOf('(00:01:20)') !== -1 &&
    p3.resumo_meet.notas_completas.indexOf('](#') === -1 &&
    p3.resumo_meet.notas_completas.indexOf('support.google.com') === -1 &&
    p3.texto.indexOf('GUIA2_COMPLETA_RESUMO') === -1,
    p3);

  const p2 = fnParse(DOC_2_GUIAS_2152, 'Bruno Terapeuta Silva');
  ok('A4 _meetParseMarkdown_ em doc antigo de 2 guias coloca Observacoes em notas_completas e limpa interjeicao',
    p2 && p2.resumo_meet && p2.resumo_meet.notas_rapidas === '' &&
    p2.resumo_meet.notas_completas.indexOf('OBS_2GUIAS_LIMPA: foco em rotina de sono e item 3..') !== -1 &&
    p2.resumo_meet.notas_completas.indexOf('Gemini') === -1 &&
    p2.diarizacao && p2.diarizacao.turnos[1].texto === 'Uhum.' &&
    p2.texto.indexOf('OBS_2GUIAS_LIMPA') === -1,
    p2);
});

console.log('B. Fluxo completo profBuscarMeetSessao, profLerEnvio (novo + legado + 21.5.1) e profSalvarTranscricaoEnvio');
tenta('B', () => {
  const SES1 = uuid();
  prof('profSalvarSessao', { periodo: { de: '2026-12-01', ate: '2026-12-31' }, dados: { id: SES1, sigla: PAC, data: '2026-12-16', hora: '14:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  av(`(function () {
    var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a);
    var l = _ageLer_(a).filter(function(x){ return x.id === '${SES1}'; })[0];
    _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada', meet_space: 'spaces/sp2152' });
  })()`);
  D.docsMd['gdoc-2152'] = DOC_3_GUIAS_2152;
  G.conferences['spaces/sp2152'] = [{ name: 'conferenceRecords/cr2152', startTime: '2026-12-16T14:00:00Z', smartNotes: [{ state: 'FILE_GENERATED', docsDestination: { document: 'gdoc-2152' } }] }];

  const rImp = prof('profBuscarMeetSessao', { siglaPaciente: PAC, dados: { sessao_id: SES1, id_envio: uuid() } });
  const envNovo = av(`_ageLer_(_ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function(x){ return x.sessao_id === '${SES1}'; })[0]`);
  const rLerNovo = prof('profLerEnvio', { siglaPaciente: PAC, id: envNovo.id, modo: 'texto' });
  ok('B1 importacao nova devolve resumo_meet (notas_rapidas + notas_completas) e turnos limpos em profLerEnvio',
    rImp.ok === true && rLerNovo.ok === true && rLerNovo.resumo_meet &&
    rLerNovo.resumo_meet.notas_rapidas.indexOf('R$ 100.000') !== -1 &&
    rLerNovo.resumo_meet.notas_completas.indexOf('GUIA2_COMPLETA_RESUMO') !== -1 &&
    rLerNovo.diarizacao.turnos[1].texto === 'Uhum.' &&
    rLerNovo.texto.indexOf('GUIA2_COMPLETA_RESUMO') === -1,
    rLerNovo);

  // Salvar edicao num turno mantem origem='meet' e resumo_meet intactos
  const turnosEd = rLerNovo.diarizacao.turnos.slice();
  turnosEd[0] = { ts: turnosEd[0].ts, falante: 'Profissional', texto: 'Turno 0 revisado pelo profissional.' };
  const rSalv = prof('profSalvarTranscricaoEnvio', {
    siglaPaciente: PAC,
    dados: { envio_id: envNovo.id, id_envio: uuid(), diarizacao: { estatisticas: rLerNovo.diarizacao.estatisticas, turnos: turnosEd, recalcular_estatisticas: true } }
  });
  const rLerPosSalv = prof('profLerEnvio', { siglaPaciente: PAC, id: envNovo.id, modo: 'texto' });
  ok('B2 profSalvarTranscricaoEnvio preserva origem=meet e resumo_meet mesmo quando cliente nao reenvia resumo_meet',
    rSalv.ok === true && rLerPosSalv.ok === true &&
    rLerPosSalv.diarizacao.origem === 'meet' &&
    rLerPosSalv.diarizacao.turnos[0].texto === 'Turno 0 revisado pelo profissional.' &&
    rLerPosSalv.resumo_meet && rLerPosSalv.resumo_meet.notas_completas.indexOf('GUIA2_COMPLETA_RESUMO') !== -1,
    rLerPosSalv);

  // Fallback 1: sessao legada pre-21.5.1 (ex.: Thiago/Caetano, so arquivo_id bruto)
  const idLegPre = 'en-' + uuid();
  D.arquivos['drv-leg-pre2151'] = { pai: av('pastaPacId'), nome: PAC + '_meet_bruto.txt', texto: DOC_3_GUIAS_2152, tipo: 'text/plain' };
  av(`(function () {
    var aba = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    aba.appendRow(['${idLegPre}', '${PAC}', '${SES1}', 'txt', 'Transcrição do Meet (16/12/2026).txt', 'text/plain', 900, 'drv-leg-pre2151', 'texto', '', '2026-12-16 17:10', '', '', '', '', '', '']);
    _ageEsquecer_(aba);
  })()`);
  const rLegPre = prof('profLerEnvio', { siglaPaciente: PAC, id: idLegPre, modo: 'texto' });
  ok('B3 fallback pre-21.5.1 (Thiago/Caetano) limpa R$ 100.000, cirilico e devolve resumo_meet na hora',
    rLegPre.ok === true && rLegPre.reparo_meet === true &&
    rLegPre.diarizacao.turnos[0].texto.indexOf('R$ 100.000') !== -1 &&
    rLegPre.diarizacao.turnos[1].texto === 'Uhum.' &&
    rLegPre.resumo_meet && rLegPre.resumo_meet.notas_rapidas.indexOf('R$ 100.000') !== -1 &&
    rLegPre.resumo_meet.notas_completas.indexOf('GUIA2_COMPLETA_RESUMO') !== -1,
    rLegPre);

  // Fallback 2: sessao ja gravada no 21.5.1 (com diarizacao_id contendo R\$ e Угу.)
  const idLeg2151 = 'en-' + uuid();
  D.arquivos['drv-txt-2151'] = { pai: av('pastaPacId'), nome: PAC + '_t.txt', texto: 'Transcrição antiga R\\$ 100.000', tipo: 'text/plain' };
  D.arquivos['drv-diar-2151'] = {
    pai: av('pastaPacId'), nome: PAC + '_d.json', tipo: 'text/plain',
    texto: JSON.stringify({ origem: 'meet', estatisticas: { profissional_pct: 50, paciente_pct: 50, silencio_pct: 0 }, turnos: [{ ts: '00:00:05', falante: 'Profissional', texto: 'Valor de R\\$ 100.000 e 7\\.' }, { ts: '00:00:10', falante: 'Paciente', texto: 'Угу.' }] })
  };
  av(`(function () {
    var aba = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, 0, {
      id: '${idLeg2151}', sigla: '${PAC}', sessao_id: '${SES1}', tipo: 'txt',
      nome: 'Transcrição do Meet (16/12/2026).txt', mime: 'text/plain', tamanho: '400',
      arquivo_id: 'drv-txt-2151', estado: 'texto', enviado_em: '2026-12-16 18:15',
      texto_id: 'drv-txt-2151', diarizacao_id: 'drv-diar-2151', transcrito_em: '2026-12-16 18:15'
    });
    _ageEsquecer_(aba);
  })()`);
  const rLeg2151 = prof('profLerEnvio', { siglaPaciente: PAC, id: idLeg2151, modo: 'texto' });
  ok('B4 fallback em sessao ja persistida no 21.5.1 limpa R$ 100.000 e Угу. -> Uhum. automaticamente na leitura',
    rLeg2151.ok === true &&
    rLeg2151.diarizacao.turnos[0].texto === 'Valor de R$ 100.000 e 7.' &&
    rLeg2151.diarizacao.turnos[1].texto === 'Uhum.' &&
    rLeg2151.texto.indexOf('R$ 100.000') !== -1 && rLeg2151.texto.indexOf('Uhum.') !== -1,
    rLeg2151);

  // IA continua recebendo apenas os turnos da Transcricao
  const rIa = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES1, envio_id: envNovo.id, modelo: 'TCC', blocos: [{ k: 'summary', t: 'Síntese da sessão' }], modo: 'agora', id_envio: uuid() } });
  ok('B5 profGerarNotasIA recebe apenas os turnos da Transcricao (sem resumo_meet no prompt)',
    rIa.ok === true && G.gemPayloads.length === 1 && G.gemPayloads[0].indexOf('GUIA2_COMPLETA_RESUMO') === -1,
    G.gemPayloads);
});

console.log('T. Versao e estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE >= 21.5.2 e 146 casos no doPost', /^(21\.5\.[2-9]|21\.([6-9]|\d{2})\b|2[2-9]\.)/.test(S('VERSAO_PACOTE')) && (src.match(/\n      case '/g) || []).length === 153);
});

console.log('\nTotal: ' + passo + ' passo(s), ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
