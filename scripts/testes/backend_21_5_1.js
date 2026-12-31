/* Pacote 21.5.1 — Limpeza da transcricao do Meet em turnos, reparo legado e metadados de bloco em Notas (o/tg).
   Uso: node scripts/testes/backend_21_5_1.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 16, 14, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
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

const G = { spaces: {}, conferences: {}, seq: 0, gemPayloads: [] };
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const resp = (codigo, dados, txt) => ({
  getResponseCode: () => codigo,
  getContentText: () => (txt !== undefined ? txt : JSON.stringify(dados === undefined ? {} : dados)),
  getHeaders: () => ({})
});

global.UrlFetchApp = {
  fetch: (url, o) => {
    const u0 = String(url), metodo = String((o && o.method) || 'get').toLowerCase(), headers = (o && o.headers) || {};
    if (u0 === 'https://oauth2.googleapis.com/token') {
      const p = o.payload || {};
      if (p.grant_type === 'refresh_token') return resp(200, { access_token: 'at-np-1', expires_in: 3600 });
      if (p.grant_type === 'authorization_code') {
        return resp(200, { access_token: 'at-np-1', refresh_token: 'rt-np-1', expires_in: 3600, scope: 'openid email https://www.googleapis.com/auth/meetings.space.created https://www.googleapis.com/auth/calendar.app.created',
          id_token: 'cab.' + b64u({ email: 'np@exemplo.test', sub: '1' }) + '.assin' });
      }
      return resp(400, {});
    }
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
      const out = { blocos: [{ k: 'summary', h: '<p>Resumo limpo baseado na transcrição.</p>' }] };
      return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 } });
    }
    return resp(404, {});
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS, abaProfs: abaProfs })');
const S = nome => av(nome);
let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  -> ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 600)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const aba = nome => h.ctrl.getSheetByName(nome);
const linhas = nome => { const a = aba(nome); return a ? Math.max(a.getLastRow() - 1, 0) : -1; };

h.PROPS.GEMINI_API_KEY = 'AIza-chave-teste-2151';
// Ajustar nome completo do profissional PROF_NP para Bruno Terapeuta Silva e conectar OAuth Meet
av(`(function () {
  var vals = abaProfs.getDataRange().getValues(), cab = vals[0], colId = cab.indexOf('id'), colNome = cab.indexOf('nome_completo');
  for (var r = 1; r < vals.length; r++) {
    if (vals[r][colId] === 'PROF_NP') { abaProfs.getRange(r + 1, colNome + 1).setValue('Bruno Terapeuta Silva'); break; }
  }
  PROPS.GCAL_CON_PROF_NP = JSON.stringify({ email: 'bruno@exemplo.test', rt: 'rt-np-1', at: 'at-np-1', exp: Date.now() + 3600000, meet: true });
})()`);

const PAC = h.novoPaciente('Ana Prova', 'ana.prova@exemplo.test');
h.memo(); h.aceite(PAC, 'PROF_NP'); h.memo();

const DOC_3_ABAS = [
  'Por favor, [avalie a nova guia Anotações](https://google.qualtrics.com/jfe/form/SV_exemplo).',
  '',
  '## **Sessão Clínica - 2026-12-16**',
  '### **Resumo**',
  'NOTAS_SEGREDO_RESUMO: paciente relatou melhora parcial do sono.',
  '## **Próximas etapas**',
  '* Praticar respiração diafragmática diariamente.',
  '**Quer ver mais?**',
  'Dica: você pode acessar o arquivo completo no Google Drive.',
  '### **Detalhes**',
  'NOTAS_SEGREDO_DETALHE: discussão sobre rotina matinal.',
  '*Revise as anotações do Gemini para confirmar precisão.*',
  '*Como está a qualidade da transcrição?*',
  '',
  '16 de dez. de 2026',
  '## **Sessão de Psicoterapia — Ana Prova \\- Transcrição**',
  '',
  '### **00:00:05** {#00:00:05}',
  '',
  '**Bruno Terapeuta Silva:** Bom dia, Ana. ([00:00:05](#00:00:05)) Como você chegou hoje?',
  '',
  '### **00:01:20** {#00:01:20}',
  '',
  '**Ana Prova:** Cheguei bem mais tranquila nesta semana.',
  'Consegui dormir melhor em quatro noites.',
  '',
  '### **A transcrição foi encerrada após 00:50:12**'
].join('\n');

const DOC_2_ABAS = [
  '## **Observações**',
  '### **Resumo**',
  'NOTAS_2ABAS_DESCARTAR: tópico principal de planejamento.',
  '## **Reunião \\- Transcrição**',
  '### **00:04:10** {#00:04:10}',
  '**Bruno Silva:** Vamos revisar o registro de pensamentos?',
  '**Ana Prova:** Sim, trouxe as anotações feitas na terça.'
].join('\n');

const DOC_INLINE = [
  '# Transcrição da sessão',
  '[00:02:15] **Bruno Terapeuta Silva:** Como foi o exercício entre as sessões?',
  '[00:03:00] **Ana Prova:** Consegui realizar duas vezes sem evitar a situação.'
].join('\n');

const DOC_SEM_TURNOS = [
  'Por favor, avalie a nova guia Anotações.',
  '## **Acompanhamento \- Transcrição**',
  'Texto corrido de transcrição sem identificação de falantes {#00:01:00}.',
  'Segundo parágrafo limpo sobre rotina de sono.'
].join('\n');

console.log('A. Parser do Google Meet (_meetParseMarkdown_)');
tenta('A', () => {
  const fn = S('_meetParseMarkdown_');
  const p3 = fn(DOC_3_ABAS, 'Bruno Terapeuta Silva');
  ok('A1 export de 3 abas descarta notas/boilerplates/ancoras e gera turnos com origem=meet',
    p3 && p3.diarizacao && p3.diarizacao.origem === 'meet' &&
    p3.diarizacao.estatisticas.silencio_pct === 0 &&
    p3.diarizacao.turnos.length === 2 &&
    p3.diarizacao.turnos[0].falante === 'Profissional' && p3.diarizacao.turnos[0].ts === '00:00:05' &&
    p3.diarizacao.turnos[1].falante === 'Paciente' && p3.diarizacao.turnos[1].ts === '00:01:20' &&
    p3.diarizacao.turnos[1].texto.indexOf('quatro noites.') !== -1 &&
    p3.texto.indexOf('NOTAS_SEGREDO') === -1 && p3.texto.indexOf('avalie a nova guia') === -1 &&
    p3.texto.indexOf('Quer ver mais') === -1 && p3.texto.indexOf('Revise as') === -1 &&
    p3.texto.indexOf('{#') === -1 && p3.texto.indexOf('](#') === -1 && p3.texto.indexOf('Silêncio —') !== -1,
    p3);

  const p2 = fn(DOC_2_ABAS, 'Bruno Terapeuta Silva');
  ok('A2 export de 2 abas descarta Observacoes/Resumo e separa turnos pelo primeiro+ultimo nome do profissional',
    p2 && p2.diarizacao && p2.diarizacao.origem === 'meet' && p2.diarizacao.turnos.length === 2 &&
    p2.diarizacao.turnos[0].falante === 'Profissional' && p2.diarizacao.turnos[1].falante === 'Paciente' &&
    p2.texto.indexOf('NOTAS_2ABAS_DESCARTAR') === -1 && p2.texto.indexOf('{#') === -1,
    p2);

  const pIn = fn(DOC_INLINE, 'Bruno Terapeuta Silva');
  ok('A3 entradas inline [HH:MM:SS] **Nome:** viram turnos exatos',
    pIn && pIn.diarizacao && pIn.diarizacao.turnos.length === 2 &&
    pIn.diarizacao.turnos[0].ts === '00:02:15' && pIn.diarizacao.turnos[0].falante === 'Profissional' &&
    pIn.diarizacao.turnos[1].ts === '00:03:00' && pIn.diarizacao.turnos[1].falante === 'Paciente',
    pIn);

  const pSem = fn(DOC_SEM_TURNOS, 'Bruno Terapeuta Silva');
  ok('A4 markdown sem turnos devolve diarizacao=null e texto limpo sem pesquisa nem {#',
    pSem && pSem.diarizacao === null && pSem.texto.indexOf('avalie a nova guia') === -1 &&
    pSem.texto.indexOf('{#') === -1 && pSem.texto.indexOf('Segundo parágrafo limpo') !== -1,
    pSem);
});

const SES1 = uuid();
const rSes = prof('profSalvarSessao', { periodo: { de: '2026-12-01', ate: '2026-12-31' }, dados: { id: SES1, sigla: PAC, data: '2026-12-16', hora: '11:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
if (!rSes.ok) throw new Error('Falha ao criar sessao: ' + JSON.stringify(rSes));
av(`(function () {
  var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a);
  var l = _ageLer_(a)[0];
  _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada', meet_space: 'spaces/sp2151' });
})()`);
D.docsMd['gdoc-meet-2151'] = DOC_3_ABAS;
G.conferences['spaces/sp2151'] = [{ name: 'conferenceRecords/cr2151', startTime: '2026-12-16T11:00:00Z', smartNotes: [{ state: 'FILE_GENERATED', docsDestination: { document: 'gdoc-meet-2151' } }] }];

console.log('B. Importacao do Meet e reparo de importacao legada');
let idLegado = '', idMeetNovo = '';
tenta('B', () => {
  const rImp = prof('profBuscarMeetSessao', { siglaPaciente: PAC, dados: { sessao_id: SES1, id_envio: uuid() } });
  const envRow = av(`_ageLer_(_ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function(x){ return x.sessao_id === '${SES1}'; })[0]`);
  idMeetNovo = envRow && envRow.id;
  ok('B1 profBuscarMeetSessao grava texto_id e diarizacao_id limpos sem notas nem codigo',
    rImp.ok === true && rImp.importado === true && envRow && envRow.texto_id && envRow.diarizacao_id &&
    D.arquivos[envRow.texto_id] && D.arquivos[envRow.texto_id].texto.indexOf('NOTAS_SEGREDO') === -1 &&
    JSON.parse(D.arquivos[envRow.diarizacao_id].texto).origem === 'meet',
    { rImp, envRow });

  // Simular importacao legada do Meet (so arquivo_id bruto, sem texto_id nem diarizacao_id)
  idLegado = 'en-' + uuid();
  D.arquivos['drv-legado-meet'] = { pai: av('pastaPacId'), nome: PAC + '_legado_meet.txt', texto: DOC_3_ABAS, tipo: 'text/plain' };
  av(`(function () {
    var aba = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    aba.appendRow(['${idLegado}', '${PAC}', '${SES1}', 'txt', 'Transcrição do Meet (15/12/2026).txt', 'text/plain', 500, 'drv-legado-meet', 'texto', '', '2026-12-15 18:00', '', '', '', '', '', '']);
    _ageEsquecer_(aba);
  })()`);
  const linhasAntes = linhas('Envios_Sessao');
  const rLer = prof('profLerEnvio', { siglaPaciente: PAC, id: idLegado, modo: 'texto' });
  const legPos = av(`_ageLer_(_ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function(x){ return x.id === '${idLegado}'; })[0]`);
  ok('B2 profLerEnvio em legado devolve reparo_meet=true e turnos limpos sem gravar nada na planilha',
    rLer.ok === true && rLer.reparo_meet === true && rLer.diarizacao && rLer.diarizacao.origem === 'meet' &&
    rLer.diarizacao.turnos.length === 2 && rLer.texto.indexOf('NOTAS_SEGREDO') === -1 &&
    linhas('Envios_Sessao') === linhasAntes && !legPos.texto_id && !legPos.diarizacao_id,
    { rLer, legPos });

  const rSalv = prof('profSalvarTranscricaoEnvio', {
    siglaPaciente: PAC,
    dados: { envio_id: idLegado, id_envio: uuid(), diarizacao: { origem: 'meet', estatisticas: { profissional_pct: 50, paciente_pct: 50, silencio_pct: 0 }, turnos: [{ ts: '00:00:05', falante: 'Paciente', texto: 'Turno ajustado.' }], recalcular_estatisticas: true } }
  });
  const legDep = av(`_ageLer_(_ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function(x){ return x.id === '${idLegado}'; })[0]`);
  ok('B3 profSalvarTranscricaoEnvio grava texto_id e diarizacao_id em importacao legada do Meet',
    rSalv.ok === true && rSalv.diarizacao && rSalv.diarizacao.origem === 'meet' && legDep && !!legDep.texto_id && !!legDep.diarizacao_id,
    { rSalv, legDep });

  // Novo legado nao salvo: _iaLerTextoSessao_ + profGerarNotasIA nao veem NOTAS_SEGREDO
  const idLeg2 = 'en-' + uuid();
  const SES2 = uuid();
  prof('profSalvarSessao', { periodo: { de: '2026-12-01', ate: '2026-12-31' }, dados: { id: SES2, sigla: PAC, data: '2026-12-17', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
  av(`(function () {
    var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a);
    var l = _ageLer_(a).filter(function(x){ return x.id === '${SES2}'; })[0];
    _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada' });
    var e = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    e.appendRow(['${idLeg2}', '${PAC}', '${SES2}', 'txt', 'Transcrição do Meet (17/12/2026).txt', 'text/plain', 500, 'drv-legado-meet', 'texto', '', '2026-12-17 11:00', '', '', '', '', '', '']);
    _ageEsquecer_(e);
  })()`);
  const iaTxt = av(`_iaLerTextoSessao_(ctrl, '${PAC}', '${SES2}')`);
  const rIa = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES2, modelo: 'TCC', blocos: [{ k: 'summary', t: 'Síntese da sessão' }], modo: 'agora', id_envio: uuid() } });
  ok('B4 _iaLerTextoSessao_ e profGerarNotasIA recebem apenas transcricao limpa (zero notas do Meet)',
    iaTxt && iaTxt.texto && iaTxt.texto.indexOf('NOTAS_SEGREDO') === -1 && iaTxt.texto.indexOf('quatro noites.') !== -1 &&
    rIa.ok === true && G.gemPayloads.some(p => p.indexOf('quatro noites.') !== -1 && p.indexOf('NOTAS_SEGREDO') === -1),
    { iaTxt, rIa });
});

console.log('C. Notas da sessao: origem (o) e tags (tg)');
tenta('C', () => {
  const tagLonga = 'tag_' + 'x'.repeat(40);
  const rN1 = prof('profSalvarNotas', {
    siglaPaciente: PAC,
    dados: {
      sessao_id: SES1, base: '', id_envio: uuid(), modelo: 'TCC',
      blocos: [
        { k: 'summary', t: 'Síntese', h: '<p>Texto IA</p>', p: false, o: 'ia', tg: ['Ansiedade', 'ansiedade', '  Sono <ruim>  ', tagLonga, 't5', 't6', 't7', 't8', 't9', 't10'] },
        { k: 'agendaAndHomeworkReview', t: 'Pauta', h: '<p>Editado</p>', p: false, o: 'editado', tg: ['Tarefa'] },
        { k: 'situationsAndThoughts', t: 'Situações', h: '<p>Manual</p>', p: true, o: 'manual' },
        { k: 'interventions', t: 'Vazio o', h: '<p>Com o vazio</p>', p: false, o: '' },
        { k: 'nextSteps', t: 'Invalido o', h: '<p>Com o invalido</p>', p: false, o: 'invalido' }
      ]
    }
  });
  const bl = rN1.ok && rN1.notas && rN1.notas.blocos;
  ok('C1 profSalvarNotas aceita o em {ia,editado,manual}, aceita o="" sem gravar o invalido, e higieniza/limita tg em 8 x 30 chars',
    rN1.ok === true && Array.isArray(bl) && bl.length === 5 &&
    bl[0].o === 'ia' && bl[1].o === 'editado' && bl[2].o === 'manual' &&
    !('o' in bl[3]) && !('o' in bl[4]) &&
    Array.isArray(bl[0].tg) && bl[0].tg.length === 8 && bl[0].tg[0] === 'Ansiedade' &&
    bl[0].tg[1] === 'Sono ruim' && bl[0].tg[2].length === 30,
    bl);
});

console.log('T. Versao e estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE >= 21.5.1 e 146 casos no doPost', /^(21\.5\.[1-9]|21\.([6-9]|\d{2})\b|2[2-9]\.)/.test(S('VERSAO_PACOTE')) && (src.match(/\n      case '/g) || []).length === 153, (src.match(/\n      case '/g) || []).length);
});

console.log('\nTotal: ' + passo + ' passo(s), ' + falhas + ' falha(s)');
if (falhas) process.exit(1);
