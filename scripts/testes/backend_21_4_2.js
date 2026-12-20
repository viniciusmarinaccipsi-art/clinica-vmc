/* Pacote 21.4.2 (débito 8.106) — abrir o Prontuário lê as seis abas dele num pedido só (o lote do 14.45, _loteCom_).
   A resposta não muda; LOTE_LIGADO desligado volta à leitura aba por aba; falha da Sheets API cai na leitura de sempre.
   Blocos: L leitura em lote · T estrutura. Uso: node scripts/testes/backend_21_4_2.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let agoraMs = new Real(2026, 10, 25, 14, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(agoraMs); else super(...a); }
  static now() { return agoraMs; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
av("AGENDAR_ULTIMO_PADRAO = '24s'");
const logServidor = [];
console.error = (...a) => { logServidor.push(a.map(String).join(' ')); };
const CACHE = new Map();
const cacheObj = { get: k => (CACHE.has(k) ? CACHE.get(k) : null), getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); }, putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); }, remove: k => { CACHE.delete(k); }, removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); } };
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.base64Encode = b => Buffer.from((b || []).map(x => (x < 0 ? x + 256 : x))).toString('base64');
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok';
global.MimeType = { PLAIN_TEXT: 'text/plain' };

// ---------- Drive de mentira: envio retomável, conversão (copy → export → delete) e os arquivos ----------
// A "conversão" devolve o texto UTF-8 dos bytes do original (os testes mandam texto como se fosse Word ou PDF).
const D = { sessoes: {}, arquivos: {}, docs: {}, nomesTemp: [], seq: 0, copias: 0, apagados: 0, lixeira: [], falhar: {}, exportarVazio: false, antesDeLigar: null };
const resp = (codigo, dados, headers, texto) => ({ getResponseCode: () => codigo, getContentText: () => (texto !== undefined ? texto : JSON.stringify(dados || {})), getHeaders: () => headers || {} });
global.UrlFetchApp = { fetch: (url, o) => {
  const metodo = String((o && o.method) || 'get').toLowerCase(), cab = (o && o.headers) || {};
  if (metodo === 'post' && /uploadType=resumable/.test(url)) {
    const meta = JSON.parse(o.payload), u = 'https://upload.local/s' + (++D.seq);
    D.sessoes[u] = { total: parseInt(cab['X-Upload-Content-Length'], 10), bytes: [], meta: meta };
    return resp(200, {}, { Location: u });
  }
  if (metodo === 'put' && D.sessoes[url]) {
    const s = D.sessoes[url], m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cab['Content-Range'] || '');
    if (!m || +m[1] !== s.bytes.length) return resp(400, {});
    s.bytes = s.bytes.concat(o.payload);
    if (s.bytes.length < s.total) return resp(308, {}, { Range: 'bytes=0-' + (s.bytes.length - 1) });
    const id = 'arq' + (++D.seq);
    D.arquivos[id] = { bytes: s.bytes.slice(), nome: s.meta.name, pai: s.meta.parents[0] };
    return resp(200, { id: id });
  }
  let m = /\/drive\/v3\/files\/([^/?]+)\/copy\?/.exec(url);
  if (metodo === 'post' && m) {
    D.copias++;
    if (D.falhar.copia) return resp(500, { error: 'x' });
    const corpo = JSON.parse(o.payload), orig = D.arquivos[decodeURIComponent(m[1])];
    if (!orig || cab.Authorization !== 'Bearer tok') return resp(404, {});
    const id = 'doc' + (++D.seq);
    D.nomesTemp.push(corpo.name);
    D.docs[id] = { origem: decodeURIComponent(m[1]), pai: corpo.parents[0], tipo: corpo.mimeType, nome: corpo.name, url: url };
    return resp(200, { id: id });
  }
  m = /\/drive\/v3\/files\/([^/?]+)\/export\?mimeType=text%2Fplain$/.exec(url);
  if (metodo === 'get' && m) {
    const d = D.docs[decodeURIComponent(m[1])];
    if (!d) return resp(404, {});
    if (D.falhar.exportar) return resp(500, {});
    const texto = D.exportarVazio ? '\r\n  \r\n' : '\uFEFF' + Buffer.from(D.arquivos[d.origem].bytes.map(x => (x < 0 ? x + 256 : x))).toString('utf8');
    return resp(200, null, {}, texto);
  }
  m = /\/drive\/v3\/files\/([^/?]+)\?supportsAllDrives=true$/.exec(url);
  if (metodo === 'delete' && m) {
    if (D.falhar.apagar) return resp(500, {});
    if (!D.docs[decodeURIComponent(m[1])]) return resp(404, {});
    delete D.docs[decodeURIComponent(m[1])]; D.apagados++;
    return resp(204, {});
  }
  return resp(404, {});
} };
const pastaDe = id => ({ getId: () => id,
  getFilesByName: n => { const a = Object.keys(D.docs).filter(k => D.docs[k].pai === id && D.docs[k].nome === n); let i = 0;
    return { hasNext: () => i < a.length, next: () => { const k = a[i++]; return { getId: () => k, getDateCreated: () => new Real(D.docs[k].criado || agoraMs), setTrashed: () => { delete D.docs[k]; D.lixeira.push(k); } }; } }; },
  createFile: (nome, texto, tipo) => {
  if (D.falhar.criarTxt) throw new Error('Drive indisponível');
  if (D.antesDeLigar) { const f = D.antesDeLigar; D.antesDeLigar = null; f(); }
  const nid = 'txt' + (++D.seq);
  D.arquivos[nid] = { bytes: Array.from(Buffer.from(String(texto), 'utf8')).map(x => (x > 127 ? x - 256 : x)), nome: nome, pai: id, tipo: tipo };
  return arquivoDe(nid);
} });
const arquivoDe = id => {
  const a = D.arquivos[id];
  const buf = () => Buffer.from(a.bytes.map(x => (x < 0 ? x + 256 : x)));
  return { getId: () => id, getName: () => a.nome, setTrashed: v => { if (v) { a.lixeira = true; D.lixeira.push(id); } },
    getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaDe(a.pai); } }; },
    getBlob: () => ({ getBytes: () => Array.from(buf()).map(x => (x > 127 ? x - 256 : x)), getDataAsString: cs => buf().toString(/8859/.test(String(cs)) ? 'latin1' : 'utf8') }) };
};
const getFileAntigo = global.DriveApp.getFileById;
global.DriveApp.getFileById = id => {
  if (D.arquivos[id]) return arquivoDe(id);
  if (D.docs[id]) return { setTrashed: v => { if (v) { D.lixeira.push(id); delete D.docs[id]; } } };
  return getFileAntigo(id);
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf })');
const S = nome => av(nome);

let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sigla => h.cracha('paciente', sigla, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sigla), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const pac = (sigla, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sigla) }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const aba = nome => h.ctrl.getSheetByName(nome);
const cabecalho = nome => { const a = aba(nome); return a.getRange(1, 1, 1, a.getLastColumn()).getValues()[0].map(String); };
const PER = { de: '2026-11-01', ate: '2027-02-08' };
const sessao = (sigla, d) => prof('profSalvarSessao', { periodo: PER, dados: Object.assign({ id: uuid(), sigla: sigla, data: '2026-12-02', hora: '10:00', duracao_min: 60, modalidade: 'presencial', valor: '300', notas: '', avisos: [] }, d || {}) });
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));
const irPara = (ano, mes, dia, hh, mm) => { agoraMs = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
/* Manda um arquivo pequeno (uma parte) como a tela manda e devolve a linha do envio */
const enviar = (sig, sessaoId, nome, buf) => {
  const idEnvio = uuid();
  const r0 = prof('profEnvioIniciar', { siglaPaciente: sig, dados: { sessao_id: sessaoId, nome: nome, tamanho: buf.length, id_envio: idEnvio } });
  if (!r0.ok) return { r: r0 };
  const r = prof('profEnvioParte', { siglaPaciente: sig, dados: { envio: idEnvio, inicio: 0, dados: buf.toString('base64') } });
  return { r: r, linha: (r.envios || []).filter(x => x.id === 'en-' + idEnvio)[0] };
};
const extrair = (sig, id) => prof('profExtrairEnvio', { siglaPaciente: sig, id: id });
const ler = (sig, id, modo) => prof('profLerEnvio', Object.assign({ siglaPaciente: sig, id: id }, modo ? { modo: modo } : {}));
const linhaDe = (sig, sid, id) => (hist(sig).envios[sid] || []).filter(x => x.id === id)[0];
const pdfFalso = (paginas, corpo) => Buffer.from('%PDF-1.7\n1 0 obj <</Type /Pages /Count ' + paginas + '>> endobj\n' +
  Array.from({ length: paginas }, (_, i) => (i + 2) + ' 0 obj <</Type/Page /Parent 1 0 R>> endobj\n').join('') + (corpo || ''), 'latin1');
const TEXTO_WORD = 'Sessão de 18/11: ação, coração, avó — "aspas" & <sinais>.\nSegunda linha.';

/* ---------- Sheets API de mentira (molde do backend_14_45.js) e contagem das leituras aba por aba ---------- */
const API = { chamadas: [], falhar: false };
const API_DESCARGAS = { n: 0 };
const flushAntigo = global.SpreadsheetApp.flush;
global.SpreadsheetApp.flush = function () { API_DESCARGAS.n++; return flushAntigo ? flushAntigo.apply(this, arguments) : undefined; }; // o arnês base não tem flush (o lote o chama antes do pedido)
const cortar = linhas => { const r = linhas.map(l => { const c = l.slice(); while (c.length && String(c[c.length - 1]) === '') c.pop(); return c; }); while (r.length && r[r.length - 1].length === 0) r.pop(); return r; };
global.Sheets = { Spreadsheets: { Values: { batchGet: (id, o) => {
  API.chamadas.push({ id: id, faixas: o.ranges.slice(), opcao: o.valueRenderOption });
  if (API.falhar) throw new Error('API fora do ar');
  return { valueRanges: o.ranges.map(f => { const a = h.ctrl.getSheetByName(String(f).replace(/^'|'$/g, '').replace(/''/g, "'")); const v = cortar(a.getDataRange().__semConta()); return v.length ? { range: f, values: v } : { range: f }; }) };
} } } };
const PRONT = ['Sessoes', 'Evolucoes', 'Notas_Sessao', 'Modelos_Notas', 'Consentimento_Gravacao', 'Envios_Sessao'];
const LIDAS = {};
const contar = () => PRONT.forEach(n => { const a = h.ctrl.getSheetByName(n); if (!a || a.__contada) return; a.__contada = true; const orig = a.getDataRange.bind(a);
  a.getDataRange = () => { const r = orig(); const gv = r.getDisplayValues.bind(r); r.__semConta = gv; r.getDisplayValues = () => { LIDAS[n] = (LIDAS[n] || 0) + 1; return gv(); }; return r; }; });
const zerarLidas = () => Object.keys(LIDAS).forEach(k => { delete LIDAS[k]; });
const lote = ligado => av('LOTE_LIGADO = ' + (ligado ? 'true' : 'false'));
const sem = r => { const c = JSON.parse(JSON.stringify(r)); delete c.hora; return JSON.stringify(c); };

const P1 = novo('Paula Primeira', 'p1@exemplo.test');
const P2 = novo('Pedro Segundo', 'p2@exemplo.test');
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24 }, grade: GRADE });
irPara(2026, 11, 10, 9, 0);
const ids = [uuid(), uuid(), uuid()];
ids.forEach((id, i) => sessao(P1, { id: id, data: '2026-11-1' + (2 + i), hora: '10:00' }));
sessao(P2, { id: uuid(), data: '2026-11-18', hora: '11:00' });
irPara(2026, 11, 25, 14, 0);
ids.forEach(id => prof('profMarcarSituacao', { id: id, situacao: 'realizada', periodo: PER }));

console.log('L. Leitura do Prontuário em lote');
tenta('L', () => {
  lote(true);
  let n = API.chamadas.length;
  const so = hist(P1);
  ok('L1 com só a aba de sessões existindo, não há pedido em lote (menos de duas abas)', so.ok === true && API.chamadas.length === n, API.chamadas.slice(n));
  // o resto do Prontuário: evolução, notas, modelo, consentimento e um envio de texto
  prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: ids[0], base: '', id_envio: uuid(), campos: { tipo: 'individual', registro: 'r', demanda: 'd', evolucao: 'e', procedimentos: 'p', encaminhamentos: 'x' } } });
  prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: ids[1], base: '', id_envio: uuid(), modelo: 'TCC', blocos: [{ k: 'summary', t: 'Síntese', h: 'Texto.', p: false }] } });
  prof('profSalvarModeloNotas', { dados: { id: '', id_envio: uuid(), nome: 'Meu', blocos: [{ k: 'meu-1', t: 'Um' }] } });
  prof('profSalvarConsentimento', { siglaPaciente: P1, dados: { resposta: 'sim', data: '2026-11-20', base: '', id_envio: uuid() } });
  enviar(P1, ids[2], 'nota.txt', Buffer.from('texto', 'utf8'));
  ok('L2 as seis abas do Prontuário existem na Controle', PRONT.every(x => !!h.ctrl.getSheetByName(x)), PRONT.filter(x => !h.ctrl.getSheetByName(x)));
  contar();
  n = API.chamadas.length; zerarLidas();
  const comLote = hist(P1);
  const feitas = API.chamadas.slice(n);
  ok('L3 abrir o Prontuário faz um pedido só, com as seis abas, valores formatados e a Controle do profissional', comLote.ok === true && feitas.length === 1 && PRONT.every(x => feitas[0].faixas.indexOf("'" + x + "'") !== -1) && feitas[0].faixas.length === 6 && feitas[0].opcao === 'FORMATTED_VALUE' && feitas[0].id === h.ctrl.getId(), feitas);
  ok('L4 a aba Pacientes fica fora do pedido (lerAbaComoObjetos, com datas)', feitas.length === 1 && feitas[0].faixas.indexOf("'Pacientes'") === -1);
  ok('L5 nenhuma das seis abas é lida de novo aba por aba', PRONT.every(x => !LIDAS[x]), LIDAS);
  lote(false); n = API.chamadas.length; zerarLidas();
  const semLote = hist(P1);
  ok('L6 com LOTE_LIGADO desligado: nenhum pedido em lote, as seis abas lidas uma a uma, como antes', API.chamadas.length === n && PRONT.every(x => LIDAS[x] === 1), LIDAS);
  ok('L7 a resposta é idêntica com e sem o lote (fora a hora do servidor)', sem(comLote) === sem(semLote) && comLote.historico.length === 3 && Object.keys(comLote.evolucoes).length === 1 && Object.keys(comLote.notas).length === 1 && comLote.envios[ids[2]].length === 1 && comLote.consentimento.atual.resposta === 'sim', [sem(comLote).length, sem(semLote).length]);
  lote(true); API.falhar = true; zerarLidas();
  const falha = hist(P1); API.falhar = false;
  ok('L8 a Sheets API fora do ar: a leitura de sempre, aba por aba, com a mesma resposta e sem erro no log', sem(falha) === sem(semLote) && PRONT.every(x => LIDAS[x] === 1));
  const b = hist(P2);
  ok('L9 outro paciente: só as sessões dele, nada do P1 (o lote é da Controle, o filtro continua por paciente)', b.ok === true && b.historico.length === 1 && Object.keys(b.evolucoes).length === 0 && Object.keys(b.envios).length === 0 && b.consentimento.atual === null);
  ok('L10 o lote não sobra depois da chamada', av('(_MEMO_.age && _MEMO_.age.lote) ? _MEMO_.age.lote.size : 0') === 0);
  n = API.chamadas.length;
  const ag = prof('profLerAgenda', PER);
  ok('L11 a leitura da Agenda (sem paciente) continua com o lote dela (14.45), sem as abas do Prontuário', ag.ok === true && API.chamadas.length - n >= 1 && API.chamadas.slice(n).every(c => c.faixas.indexOf("'Evolucoes'") === -1));
  n = API.chamadas.length;
  ok('L12 o paciente não abre o Prontuário de ninguém (crachá de paciente recusado), e nenhum lote é pedido', pac(P1, 'profLerAgenda', { siglaPaciente: P1 }).ok === false && API.chamadas.length === n);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE = 21.4.2 ou posterior', /^21\.(4\.([2-9])|([5-9]|\d{2}))/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 nenhuma ação nova e o lote nasce ligado', (src.match(/\n      case '/g) || []).length === 146 && /\nvar LOTE_LIGADO = true;/.test(src));
  ok('T3 a lista do Prontuário: as doze abas (com Anotacoes_Comp/Arquivos_Comp no 21.5, Planos_GAS/Respostas_GAS no 21.6 e Quadros_Clinicos no 21.7), sem Pacientes e sem Excluidos', S('_loteProntuario_')().join() === 'Sessoes,Evolucoes,Notas_Sessao,Modelos_Notas,Consentimento_Gravacao,Envios_Sessao,Fila_IA,Anotacoes_Comp,Arquivos_Comp,Planos_GAS,Respostas_GAS,Quadros_Clinicos');
  ok('T4 nenhum motor novo: profLerAgenda usa o _loteCom_ de sempre', /if \(siglaPaciente\) return _loteCom_\(alvo\.controle, _loteProntuario_\(\)/.test(src));
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T5 o servidor não registrou erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
