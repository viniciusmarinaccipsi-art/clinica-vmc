/* Pacote 21.7.1 — Notas da Sessao com lente clinica por abordagem e guia por chave k (IA_VERSAO_PROMPT = '1c1-v2' + bypass cacheEnvio com forcar),
   Evolucao CFP com Registro formal (2-4 frases) + medidas objetivas Escalas/GAS na janela sem observacao_prof/Privada,
   e higienizacao final do Google Meet 3 guias (cirilico/tailandes inline e isolado, limpeza retroativa em _iaNormalizarDiarizacao_
   e preservacao do Markdown bruto em arquivo_id com retorno imediato em profBuscarMeetSessao).
   Uso: node scripts/testes/backend_21_7_1.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 17, 13, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
console.error = () => {};
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);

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
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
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
    const fid = 'drv2171-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const G = { conferences: {}, chamadas: [], responderNotas: null, responderEvo: null };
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
      const inst = String((corpo.systemInstruction && corpo.systemInstruction.parts && corpo.systemInstruction.parts[0] && corpo.systemInstruction.parts[0].text) || '');
      const usr = JSON.parse(String((corpo.contents && corpo.contents[0] && corpo.contents[0].parts && corpo.contents[0].parts[0] && corpo.contents[0].parts[0].text) || '{}'));
      G.chamadas.push({ inst, usr, bruto: JSON.stringify(corpo) });
      if (Array.isArray(usr.modelBlocks)) {
        const out = G.responderNotas
          ? G.responderNotas(usr, inst)
          : { blocos: usr.modelBlocks.map(b => ({ k: b.k, texto: b.k === 'summary' ? '**Dinâmica familiar e limites:** Discussão clínica aprofundada.' : '- **Tópico clínico real:** Intervenção aplicada.' })) };
        return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] });
      }
      const outEvo = G.responderEvo
        ? G.responderEvo(usr, inst)
        : {
          registro: 'Atendimento do tipo ' + usr.sessionType + ' realizado em ' + usr.sessionDate + ' às ' + usr.sessionTime + ', na modalidade ' + usr.modality + '. A pessoa atendida apresentou discurso organizado e manteve engajamento colaborativo ao longo da sessão.',
          demanda: 'Acompanhamento de limites familiares e metas de rotina.',
          evolucao: 'A pessoa atendida relatou avanços na rotina. O profissional revisou escores objetivos do período.',
          procedimentos: ['Reestruturação cognitiva', 'Revisão de instrumentos padronizados e metas GAS'],
          encaminhamentos: ['Manter automonitoramento semanal']
        };
      return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(outEvo) }] } }] });
    }
    return resp(404, {});
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS, planilhaDe: planilhaDe })');
const S = nome => av(nome);
let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 600)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sig => h.cracha('paciente', sig, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sig), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const pac = (sig, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sig) }, extra || {})); };

h.PROPS.GEMINI_API_KEY = 'chave-gemini-teste-2171';
av(`(function () {
  var vals = abaProfs.getDataRange().getValues(), cab = vals[0], colId = cab.indexOf('profissional_id'), colNome = cab.indexOf('nome_completo');
  if (colId === -1) colId = cab.indexOf('id');
  for (var r = 1; r < vals.length; r++) {
    if (vals[r][colId] === 'PROF_NP') { abaProfs.getRange(r + 1, colNome + 1).setValue('Vinicius Marinacci'); break; }
  }
  PROPS.GCAL_CON_PROF_NP = JSON.stringify({ email: 'vinicius@exemplo.test', rt: 'rt-np-1', at: 'at-np-1', exp: Date.now() + 3600000, meet: true });
})()`);

const PAC = h.novoPaciente('Thiago Alcântara Gabriel', 'thiago.teste@exemplo.test');
h.memo(); h.aceite(PAC, 'PROF_NP'); h.memo();

const PER = { de: '2026-12-01', ate: '2026-12-31' };
const SES_ANT = uuid(), SES_ATUAL = uuid();
prof('profSalvarSessao', { periodo: PER, dados: { id: SES_ANT, sigla: PAC, data: '2026-12-09', hora: '17:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
prof('profSalvarSessao', { periodo: PER, dados: { id: SES_ATUAL, sigla: PAC, data: '2026-12-16', hora: '17:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
av(`(function () {
  var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a);
  _ageLer_(a).forEach(function (l) {
    if (l.id === '${SES_ANT}' || l.id === '${SES_ATUAL}') {
      _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada', meet_space: l.id === '${SES_ATUAL}' ? 'spaces/sp2171' : '' });
    }
  });
})()`);

console.log('A. Baseline e marcadores do Pacote 21.7.1');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('A1 VERSAO_PACOTE >= 21.7.1, IA_VERSAO_PROMPT >= 1c1-v2, 143 ações no doPost e 12 abas em _loteProntuario_',
    /^21\.(7\.[1-9]|[89]|\d{2})/.test(S('VERSAO_PACOTE')) &&
    /^1c1-v([2-9]|\d{2})$/.test(S('IA_VERSAO_PROMPT')) &&
    (src.match(/\n      case '/g) || []).length === 146 &&
    S('_loteProntuario_()').length === 12);
});

console.log('B. Google Meet 3 guias: cirilico/tailandes inline e isolado, notas higienizadas, retroativo e arquivo_id bruto');
let envioMeetId = '';
tenta('B', () => {
  const fnInt = S('_meetLimparInterjeicao_');
  ok('B1 _meetLimparInterjeicao_ limpa cirilico/tailandes inline e isolado e descarta turnos vazios',
    fnInt('Ah. У Всё. А Esperando o paciente. Bora.') === 'Ah. Esperando o paciente. Bora.' &&
    fnInt('M. M. Так. M. Так. Так. Fala Caetano.') === 'Hm. Fala Caetano.' &&
    fnInt('Daí é tenso, o negócio fica Так.') === 'Daí é tenso, o negócio fica.' &&
    fnInt('Да.') === 'Tá.' &&
    fnInt('Угу.') === 'Uhum.' &&
    fnInt('Ка.') === '' &&
    fnInt('Че?') === '' &&
    fnInt('й') === '' &&
    fnInt('อ') === '' &&
    fnInt('Pois é... Так. Vamos seguir.') === 'Pois é... Vamos seguir.');

  const DOC_MEET_REAL_3_GUIAS = [
    '\\*\\*\\*Por favor, [\\*avalie\\* a nova guia "Notas rápidas"](https://google.qualtrics.com/jfe/form/SV_novo)\\*\\*\\*',
    '##',
    'dez. 16, 2026',
    '## **Sessão de Psicoterapia - Thiago Alcântara Gabriel**',
    '* Discussão sobre limites financeiros com a família e adaptação com o recém-nascido.',
    '- [ ] Conversar sobre divisão de despesas na próxima semana.',
    '* Revisou [exercício de limites](https://docs.google.com/document/d/arq123/edit) durante o encontro.',
    'Anexos [Sessão de Psicoterapia - Thiago](https://calendar.google.com/calendar/event?eid=ev999)',
    'Registros da reunião [Transcrição](https://docs.google.com/document/d/tr999)',
    '**Quer ver mais?** [Ver as anotações completas](#h.comp1)',
    '### ****',
    'dez. 16, 2026',
    '## **Sessão de Psicoterapia — Thiago Alcântara Gabriel**',
    '### **Resumo**',
    'Sessão dedicada ao manejo de autocobrança médica e limites com a mãe.',
    '### **Detalhes**',
    '* [x] Mapeamento de crenças sobre responsabilidade familiar ([00:12:10](#00:12:10)).',
    '### **Registros da reunião**',
    '[Transcrição](https://docs.google.com/document/d/tr999)',
    '*Revise as anotações do Gemini para confirmar precisão.*',
    '## **Sessão de Psicoterapia - Thiago Alcântara Gabriel \\- Transcrição**',
    '### **00:00:04** {#00:00:04}',
    '**Vinicius Marinacci:** Ah. У Всё. А Esperando o paciente. Bora.',
    '### **00:01:10** {#00:01:10}',
    '**Vinicius Marinacci:** M. Так. Fala Thiago, como foi essa semana?',
    '### **00:01:25** {#00:01:25}',
    '**Thiago Alcântara Gabriel:** Daí é tenso, o negócio fica Так.',
    '### **00:01:30** {#00:01:30}',
    '**Vinicius Marinacci:** Че?',
    '### **00:01:32** {#00:01:32}',
    '**Thiago Alcântara Gabriel:** й',
    '### **00:01:34** {#00:01:34}',
    '**Vinicius Marinacci:** อ',
    '### **00:01:38** {#00:01:38}',
    '**Vinicius Marinacci:** Да.'
  ].join('\n');

  D.docsMd['gdoc-2171'] = DOC_MEET_REAL_3_GUIAS;
  G.conferences['spaces/sp2171'] = [{
    name: 'conferenceRecords/cr2171',
    startTime: '2026-12-16T20:00:00Z',
    smartNotes: [{ state: 'FILE_GENERATED', docsDestination: { document: 'gdoc-2171' } }]
  }];

  const rImp = prof('profBuscarMeetSessao', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, id_envio: uuid() } });
  const envRow = av(`_ageLer_(_ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function(x){ return x.sessao_id === '${SES_ATUAL}'; })[0]`);
  envioMeetId = envRow && envRow.id;

  ok('B2 profBuscarMeetSessao preserva Markdown bruto em arquivo_id, grava limpo em texto_id/diarizacao_id e ja devolve { envio_id, texto, diarizacao, resumo_meet }',
    rImp.ok === true &&
    rImp.envio_id === envioMeetId &&
    typeof rImp.texto === 'string' &&
    rImp.diarizacao && rImp.diarizacao.turnos.length === 4 &&
    rImp.diarizacao.turnos[0].texto === 'Ah. Esperando o paciente. Bora.' &&
    rImp.diarizacao.turnos[1].texto === 'Hm. Fala Thiago, como foi essa semana?' &&
    rImp.diarizacao.turnos[2].texto === 'Daí é tenso, o negócio fica.' &&
    rImp.diarizacao.turnos[3].texto === 'Tá.' &&
    envRow.arquivo_id !== envRow.texto_id &&
    D.arquivos[envRow.arquivo_id].texto === DOC_MEET_REAL_3_GUIAS &&
    !/[\u0400-\u04FF\u0E00-\u0E7F]/.test(D.arquivos[envRow.texto_id].texto),
    { rImp, envRow });

  const rm = rImp.resumo_meet;
  ok('B3 resumo_meet (Notas rapidas e Notas completas) sai sem ## vazio, sem dez. 16, 2026, sem URLs/Anexos/Registros, sem [ ] e sem avalie a nova guia',
    rm &&
    rm.notas_rapidas.indexOf('limites financeiros') !== -1 &&
    rm.notas_rapidas.indexOf('- Conversar sobre divisão de despesas') !== -1 &&
    rm.notas_rapidas.indexOf('Revisou exercício de limites durante o encontro.') !== -1 &&
    !/avalie a nova guia|dez\.\s*16|Sessão de Psicoterapia|Anexos|Registros da reunião|https?:\/\/|\[\s*[xX]?\s*\]|^#{1,6}\s*$/m.test(rm.notas_rapidas) &&
    rm.notas_completas.indexOf('manejo de autocobrança médica') !== -1 &&
    rm.notas_completas.indexOf('- Mapeamento de crenças sobre responsabilidade familiar (00:12:10).') !== -1 &&
    !/dez\.\s*16|Sessão de Psicoterapia|Registros da reunião|https?:\/\/|\[\s*[xX]?\s*\]|^#{1,6}\s*$/m.test(rm.notas_completas),
    rm);

  // Retroativo: sessao importada no 21.5.2/21.6 com diarizacao_id antigo contendo sujeira nas notas e cirilico inline nos turnos
  const idRetro = 'en-' + uuid();
  D.arquivos['drv-retro-txt'] = { pai: av('pastaPacId'), nome: 'retro_t.txt', texto: 'velho', tipo: 'text/plain' };
  D.arquivos['drv-retro-json'] = {
    pai: av('pastaPacId'), nome: 'retro_d.json', tipo: 'text/plain',
    texto: JSON.stringify({
      origem: 'meet',
      estatisticas: { profissional_pct: 50, paciente_pct: 50, silencio_pct: 0 },
      turnos: [
        { ts: '00:00:10', falante: 'Profissional', texto: 'Ah. У Всё. А Vamos começar.' },
        { ts: '00:00:15', falante: 'Paciente', texto: 'Ка.' },
        { ts: '00:00:20', falante: 'Paciente', texto: 'o negócio fica Так.' }
      ],
      resumo_meet: {
        notas_rapidas: '##\ndez. 16, 2026\n## **Sessão de Psicoterapia - Thiago**\n- [ ] Definir limite com [planilha](https://docs.google.com/spreadsheets/d/1)\nAnexos [Sessão](https://calendar.google.com/event?eid=1)',
        notas_completas: '***avalie a nova guia***\n### **Resumo**\nConteúdo clínico preservado.\nRegistros da reunião [Transcrição](https://docs.google.com/document/d/2)'
      }
    })
  };
  av(`(function () {
    var aba = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, 0, {
      id: '${idRetro}', sigla: '${PAC}', sessao_id: '${SES_ANT}', tipo: 'txt',
      nome: 'Transcrição do Meet (09/12/2026).txt', mime: 'text/plain', tamanho: '400',
      arquivo_id: 'drv-retro-txt', estado: 'texto', enviado_em: '2026-12-09 18:00',
      texto_id: 'drv-retro-txt', diarizacao_id: 'drv-retro-json', transcrito_em: '2026-12-09 18:00'
    });
    _ageEsquecer_(aba);
  })()`);

  const rRetro = prof('profLerEnvio', { siglaPaciente: PAC, id: idRetro, modo: 'texto' });
  ok('B4 limpeza retroativa em _iaNormalizarDiarizacao_ higieniza turnos e resumo_meet de sessoes ja importadas anteriormente',
    rRetro.ok === true &&
    rRetro.diarizacao.turnos.length === 2 &&
    rRetro.diarizacao.turnos[0].texto === 'Ah. Vamos começar.' &&
    rRetro.diarizacao.turnos[1].texto === 'o negócio fica.' &&
    rRetro.resumo_meet.notas_rapidas === '- Definir limite com planilha' &&
    rRetro.resumo_meet.notas_completas === '### **Resumo**\nConteúdo clínico preservado.',
    rRetro);
});

console.log('C. Prompt de Notas da Sessao: lentes por abordagem, guia por chave k, sanitizacao de placeholders e bypass cacheEnvio');
tenta('C', () => {
  G.responderNotas = usr => ({
    blocos: usr.modelBlocks.map(b => {
      if (b.k === 'summary') return { k: 'summary', texto: '**Tema em negrito:** **Autocobrança e família:** Síntese limpa.\n\nTema em negrito: Segundo parágrafo.' };
      if (b.k === 'nextSteps') return { k: 'nextSteps', texto: '- **Relato da pessoa atendida:** **Paciente:** conversar com a mãe.' };
      return { k: b.k, texto: '- **Tópico curto:** **Fusão com dever:** Explorado em sessão.\n- **Intervenções do profissional:** Exercício de desfusão.\n- **Respostas observadas:** Maior abertura.' };
    })
  });

  const cAntes = G.chamadas.length;
  const idMesmo = uuid();
  const rAct = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, envio_id: envioMeetId, modelo: 'ACT', id_envio: idMesmo } });
  const reqAct = G.chamadas[cAntes];

  ok('C1 profGerarNotasIA injeta lente teorica (ACT/hexaflex), guia por chave k em systemInstruction e modelBlocks, e proibe placeholders genericos',
    rAct.ok === true && reqAct &&
    /hexaflex/i.test(reqAct.inst) &&
    /PROIBIDO escrever literalmente os marcadores genéricos "Tema em negrito:"/.test(reqAct.inst) &&
    /nextSessionThemes/.test(reqAct.inst) &&
    Array.isArray(reqAct.usr.modelBlocks) && reqAct.usr.modelBlocks.every(b => typeof b.guia === 'string' && b.guia.length > 20),
    reqAct);

  const htmlTodos = rAct.blocos.map(b => b.h).join('\n');
  ok('C2 _iaNotasFormatar_ sanitiza deterministicamente placeholders residuais ("Tema em negrito:", "Tópico curto:", "Relato da pessoa atendida:", etc.)',
    !/Tema em negrito|Tópico curto|Relato da pessoa atendida|Intervenções do profissional|Respostas observadas/i.test(htmlTodos) &&
    /<b>Autocobrança e família:<\/b>/.test(rAct.blocos[0].h) &&
    /<b>Paciente:<\/b>/.test(htmlTodos),
    rAct.blocos);

  // Verificar todas as lentes e modelo proprio
  const lentes = ['TCC', 'ACT', 'ANALISE_COMPORTAMENTO', 'DBT', 'ESQUEMAS', 'SOAP', 'PADRAO'].map(m => S('_iaGuiaModeloNotas_')(m, m));
  const meuGuia = S('_iaGuiaModeloNotas_')('mm-123', 'Supervisão Clínica');
  ok('C3 _iaGuiaModeloNotas_ possui lente distinta para cada uma das 7 abordagens + modelos proprios (21.2.1)',
    new Set(lentes).size === 7 && /Supervisão Clínica/.test(meuGuia));

  // Bypass de cacheEnvio quando forcar: true (mesmo id_envio!)
  const n1 = G.chamadas.length;
  const rCache = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, envio_id: envioMeetId, modelo: 'ACT', id_envio: idMesmo } });
  const rForcar = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, envio_id: envioMeetId, modelo: 'ACT', id_envio: idMesmo, forcar: true } });
  ok('C4 cacheEnvio reaproveita quando forcar !== true, mas d.forcar === true ignora cacheEnvio e chama o Gemini novamente',
    rCache.reaproveitado === true && !rForcar.reaproveitado && G.chamadas.length === n1 + 1);
  G.responderNotas = null;
});

console.log('D. Evolucao Profissional CFP: Registro formal (2-4 frases), objectiveMeasures (Escalas + GAS sem observacao_prof) e bypass cacheEnvio');
tenta('D', () => {
  // Registrar 1 escala PHQ-9 na janela (2026-12-14, entre SES_ANT 09/12 e SES_ATUAL 16/12) + 1 fora da janela (2026-12-05)
  pac(PAC, 'salvarEscala', { dados: { id_envio: uuid(), data_aplicacao: '2026-12-05', instrumento: 'PHQ-9', item_01: 1, item_02: 1, item_03: 1, item_04: 1, item_05: 0, item_06: 0, item_07: 0, item_08: 0, item_09: 0, observacoes: 'OBS_ESCALA_FORA' } });
  pac(PAC, 'salvarEscala', { dados: { id_envio: uuid(), data_aplicacao: '2026-12-14', instrumento: 'GAD-7', item_01: 2, item_02: 2, item_03: 1, item_04: 1, item_05: 1, item_06: 1, item_07: 0, observacoes: 'OBS_PRIV_ESCALA_NAO_VAZAR' } });

  // Criar plano GAS e registrar avaliacao na janela com observacao_prof privada
  const planoId = 'gas-plano-' + uuid().slice(0, 12);
  const rPlano = prof('profSalvarPlanoGas', {
    siglaPaciente: PAC,
    dados: {
      id: planoId, titulo: 'Limites e Autocuidado', data_inicio: '2026-12-01', data_alvo: '2027-02-01',
      objetivos: 'Estabelecer limites saudáveis', problemas: 'PROBLEMA_INTERNO_NAO_ENVIAR',
      metas: [
        { id: 'm1', ordem: 1, titulo: 'Conversas de limite com a família', nivel_inicial: -1, n_m2: '0x por semana', n_m1: '1x por semana', n_0: '2x por semana', n_p1: '3x por semana', n_p2: '4x por semana' },
        { id: 'm2', ordem: 2, titulo: 'Descanso semanal protegido', nivel_inicial: -2, n_m2: '0 dias', n_m1: '1 dia', n_0: '2 dias', n_p1: '3 dias', n_p2: '4 dias' }
      ]
    }
  });
  AGORA = new Real(2026, 11, 15, 16, 0, 0).getTime();
  prof('profRegistrarRespostaGas', {
    siglaPaciente: PAC,
    dados: {
      id: 'env-gas-' + uuid().slice(0, 10), plano_id: planoId, data: '2026-12-15', sessao_id: SES_ATUAL,
      observacao_prof: 'SEGREDO_OBS_PROF_GAS_999',
      respostas: [{ meta_id: 'm1', nota: 0 }, { meta_id: 'm2', nota: -1 }]
    }
  });
  AGORA = new Real(2026, 11, 17, 13, 0, 0).getTime();

  // Salvar nota privada na sessao para provar dupla blindagem
  prof('profSalvarNotas', {
    siglaPaciente: PAC,
    dados: {
      sessao_id: SES_ATUAL, base: '', id_envio: uuid(), modelo: 'ACT',
      blocos: [
        { k: 'summary', t: 'Síntese da sessão', h: '<p><b>Limites:</b> Discussão pública.</p>', p: false, o: 'manual' },
        { k: 'valuesAndObstacles', t: 'Privado', h: '<p>SEGREDO_NOTA_PRIVADA_777</p>', p: true, o: 'manual' }
      ]
    }
  });

  const cAntes = G.chamadas.length;
  const idEvoDup = uuid();
  const rEvo = prof('profGerarEvolucaoIA', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, envio_id: envioMeetId, tipo: 'Acompanhamento', id_envio: idEvoDup } });
  const reqEvo = G.chamadas[cAntes];

  ok('D1 profGerarEvolucaoIA exige registro formal de 1 paragrafo (2 a 3/4 frases) com apresentacao e engajamento',
    rEvo.ok === true && reqEvo &&
    /2 a [34] frases em 3ª pessoa/.test(reqEvo.inst) &&
    /apresentação.*engajamento/.test(reqEvo.inst) &&
    rEvo.campos.registro.indexOf('16/12/2026') !== -1,
    reqEvo && reqEvo.inst);

  const om = reqEvo && reqEvo.usr && reqEvo.usr.objectiveMeasures;
  ok('D2 payloadEvo.objectiveMeasures inclui apenas escalas e avaliacoes GAS da janela da sessao, sem observacao_prof nem nota Privada',
    om &&
    Array.isArray(om.escalas) && om.escalas.length === 1 && om.escalas[0].instrumento === 'GAD-7' && om.escalas[0].escore_total === '8' &&
    Array.isArray(om.metas_gas) && om.metas_gas.length === 1 && om.metas_gas[0].plano_titulo === 'Limites e Autocuidado' &&
    typeof om.metas_gas[0].t_na_janela === 'number' &&
    reqEvo.bruto.indexOf('SEGREDO_OBS_PROF_GAS_999') === -1 &&
    reqEvo.bruto.indexOf('PROBLEMA_INTERNO_NAO_ENVIAR') === -1 &&
    reqEvo.bruto.indexOf('OBS_PRIV_ESCALA_NAO_VAZAR') === -1 &&
    reqEvo.bruto.indexOf('SEGREDO_NOTA_PRIVADA_777') === -1,
    om);

  // Fallback de _iaEvoFormatar_ quando registro vier vazio + bypass de cacheEnvio com forcar: true
  const fb = S('_iaEvoFormatar_')('Acompanhamento', '16/12/2026', '17:00', 'on-line', { registro: '', demanda: '', evolucao: 'Texto.', procedimentos: [], encaminhamentos: [] });
  const nAntesForcar = G.chamadas.length;
  const rEvoCache = prof('profGerarEvolucaoIA', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, envio_id: envioMeetId, tipo: 'Acompanhamento', id_envio: idEvoDup } });
  const rEvoForcar = prof('profGerarEvolucaoIA', { siglaPaciente: PAC, dados: { sessao_id: SES_ATUAL, envio_id: envioMeetId, tipo: 'Acompanhamento', id_envio: idEvoDup, forcar: true } });

  ok('D3 fallback de _iaEvoFormatar_ tem 2 frases formais CFP e d.forcar === true ignora cacheEnvio em profGerarEvolucaoIA',
    /Resolução CFP 001\/2009/.test(fb.registro) &&
    rEvoCache.reaproveitado === true &&
    !rEvoForcar.reaproveitado &&
    G.chamadas.length === nAntesForcar + 1);
});

console.log('\nTotal: ' + passo + ' passo(s), ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
