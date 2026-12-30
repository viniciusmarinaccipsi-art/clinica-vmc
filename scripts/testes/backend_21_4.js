/* Pacote 21.4 — Envio da sessão e consentimento de gravação.
   Consentimento por paciente (aba `Consentimento_Gravacao`): uma linha por resposta, a atual é a última; Sim → Não é a retirada.
   Envio (aba `Envios_Sessao` + Drive do profissional): o arquivo vai em partes de até 8 MiB pelo envio retomável do Drive; a parte
   que o Drive já recebeu não é reenviada; áudio só com consentimento "Sim"; áudio até 120 MB, texto até 10 MB; remover só marca.
   Blocos: A consentimento · B envio de texto · C envio de áudio · D recusas · E remover · F sigilo e exclusão · T estrutura.
   Uso: node scripts/testes/backend_21_4.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let agoraMs = new Real(2026, 10, 25, 14, 0, 0).getTime(); // quarta-feira, 25/11/2026, 14:00 (hora local)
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

// ---------- Drive de mentira: envio retomável (POST abre, PUT manda as partes) e os arquivos montados ----------
const D = { sessoes: {}, arquivos: {}, seq: 0, puts: 0, falharProximoPut: false };
global.UrlFetchApp = { fetch: (url, o) => {
  const metodo = String((o && o.method) || 'get').toLowerCase(), cab = (o && o.headers) || {};
  const resp = (codigo, dados, headers) => ({ getResponseCode: () => codigo, getContentText: () => JSON.stringify(dados || {}), getHeaders: () => headers || {} });
  if (metodo === 'post' && /uploadType=resumable/.test(url)) {
    const meta = JSON.parse(o.payload), u = 'https://upload.local/s' + (++D.seq);
    D.sessoes[u] = { total: parseInt(cab['X-Upload-Content-Length'], 10), bytes: [], meta: meta, auth: cab.Authorization };
    return resp(200, {}, { Location: u });
  }
  if (metodo === 'put' && D.sessoes[url]) {
    D.puts++;
    if (D.falharProximoPut) { D.falharProximoPut = false; throw new Error('Address unavailable: ' + url); } // como o Apps Script: a mensagem leva o endereço
    const s = D.sessoes[url], m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cab['Content-Range'] || '');
    if (!m || +m[1] !== s.bytes.length || +m[3] !== s.total) return resp(400, {});
    s.bytes = s.bytes.concat(o.payload);
    if (s.bytes.length < s.total) return resp(308, {}, { Range: 'bytes=0-' + (s.bytes.length - 1) });
    const id = 'arq' + (++D.seq);
    D.arquivos[id] = { bytes: s.bytes.slice(), nome: s.meta.name, pai: s.meta.parents[0] };
    return resp(200, { id: id });
  }
  return resp(404, {});
} };
const getFileAntigo = global.DriveApp.getFileById;
global.DriveApp.getFileById = id => {
  if (!D.arquivos[id]) return getFileAntigo(id);
  const buf = Buffer.from(D.arquivos[id].bytes.map(x => (x < 0 ? x + 256 : x)));
  return { getBlob: () => ({ getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)), getDataAsString: () => buf.toString('utf8') }) };
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, EMAILS: EMAILS, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf })');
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
const linhas = nome => { const a = aba(nome); return a ? Math.max(a.getLastRow() - 1, 0) : -1; };
const PER = { de: '2026-11-01', ate: '2027-02-08' };
const sessao = (sigla, d) => prof('profSalvarSessao', { periodo: PER, dados: Object.assign({ id: uuid(), sigla: sigla, data: '2026-12-02', hora: '10:00', duracao_min: 60, modalidade: 'presencial', valor: '300', notas: '', avisos: [] }, d || {}) });
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));
const irPara = (ano, mes, dia, hh, mm) => { agoraMs = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
const consentir = (sig, resposta, data, base, idEnvio) => prof('profSalvarConsentimento', { siglaPaciente: sig, dados: { resposta: resposta, data: data, base: base || '', id_envio: idEnvio || uuid() } });
const PARTE = 8 * 1024 * 1024;
/* Manda um arquivo inteiro como a tela manda: inicia, e parte a parte a partir de `recebido` */
const enviar = (sig, sessaoId, nome, buf, opcoes) => {
  const o = opcoes || {}, idEnvio = o.id || uuid();
  let r = prof('profEnvioIniciar', { siglaPaciente: sig, dados: { sessao_id: sessaoId, nome: nome, tamanho: buf.length, id_envio: idEnvio } });
  if (!r.ok || r.duplicado) return { r: r, id: idEnvio, pedidos: 0 };
  let rec = r.recebido, pedidos = 0;
  for (let voltas = 0; voltas < 60; voltas++) {
    const pedaco = buf.subarray(rec, Math.min(rec + PARTE, buf.length));
    r = prof('profEnvioParte', { siglaPaciente: sig, dados: { envio: idEnvio, inicio: rec, dados: pedaco.toString('base64') } });
    pedidos++;
    if (!r.ok || r.concluido) break;
    rec = r.recebido;
  }
  return { r: r, id: idEnvio, pedidos: pedidos };
};
const md5 = b => crypto.createHash('md5').update(Buffer.from(b.map ? b.map(x => (x < 0 ? x + 256 : x)) : b)).digest('hex');
const bytesFalsos = n => { const b = Buffer.alloc(n); let x = 7; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; } return b; };

const P1 = novo('Paula Primeira', 'p1@exemplo.test');
const P2 = novo('Pedro Segundo', 'p2@exemplo.test');
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24 }, grade: GRADE });
irPara(2026, 11, 10, 9, 0);
const sR = uuid(), sR2 = uuid(), sFut = uuid(), sFalta = uuid(), sQ = uuid();
sessao(P1, { id: sR, data: '2026-11-18', hora: '10:00' });
sessao(P1, { id: sR2, data: '2026-11-19', hora: '10:00' });
sessao(P1, { id: sFalta, data: '2026-11-20', hora: '10:00' });
sessao(P1, { id: sFut, data: '2026-12-09', hora: '10:00' });
sessao(P2, { id: sQ, data: '2026-11-18', hora: '11:00' });
irPara(2026, 11, 25, 14, 0);
[sR, sR2, sQ].forEach(id => prof('profMarcarSituacao', { id: id, situacao: 'realizada', periodo: PER }));
prof('profMarcarSituacao', { id: sFalta, situacao: 'falta', periodo: PER });

console.log('A. Consentimento de gravação');
let C1 = '';
tenta('A', () => {
  let r = hist(P1);
  ok('A1 sem resposta: a aba não existe e a leitura traz consentimento sem atual e sem histórico', linhas('Consentimento_Gravacao') === -1 && r.consentimento && r.consentimento.atual === null && r.consentimento.historico.length === 0, r.consentimento);
  r = consentir(P1, 'sim', '2026-11-20');
  ok('A2 Sim em 20/11: a aba nasce com uma linha e a resposta traz a atual', r.ok === true && linhas('Consentimento_Gravacao') === 1 && r.consentimento.atual.resposta === 'sim' && r.consentimento.atual.data === '2026-11-20', r);
  C1 = r.consentimento.atual.id;
  r = consentir(P1, 'sim', '2026-11-20', C1);
  ok('A3 salvar a mesma resposta com a mesma data não grava linha nova', r.ok === true && r.sem_mudanca === true && linhas('Consentimento_Gravacao') === 1);
  const id = uuid(), a = consentir(P1, 'sim', '2026-11-21', C1, id), b = consentir(P1, 'sim', '2026-11-21', C1, id);
  ok('A4 corrigir a data é uma linha nova; o mesmo envio repetido não grava de novo', a.ok === true && b.duplicado === true && linhas('Consentimento_Gravacao') === 2 && a.consentimento.atual.data === '2026-11-21');
  C1 = a.consentimento.atual.id;
  r = consentir(P1, 'nao', '2026-11-22', 'velho');
  ok('A5 base velha: conflito, nada gravado, com o consentimento atual', r.ok === false && r.codigo === 'conflito' && r.consentimento.atual.id === C1 && linhas('Consentimento_Gravacao') === 2, r);
  ok('A6 data no futuro, data que não existe e resposta fora de Sim/Não são recusadas', consentir(P1, 'sim', '2026-11-26', C1).ok === false && consentir(P1, 'sim', '2026-02-30', C1).ok === false && consentir(P1, 'talvez', '2026-11-20', C1).ok === false && linhas('Consentimento_Gravacao') === 2);
  ok('A7 crachá de paciente e paciente de outro profissional são recusados', pac(P1, 'profSalvarConsentimento', { siglaPaciente: P1, dados: { resposta: 'sim', data: '2026-11-20', base: C1, id_envio: uuid() } }).ok === false && consentir('ZZZ999', 'sim', '2026-11-20').ok === false);
  ok('A8 o consentimento é por paciente: o do P2 continua sem resposta', hist(P2).consentimento.atual === null);
});

console.log('B. Envio de texto (txt) sem consentimento');
tenta('B', () => {
  const texto = Buffer.from('Transcrição da sessão: ação, emoção — "aspas" & <sinais>.', 'utf8');
  const e = enviar(P2, sQ, 'sessao.txt', texto);
  ok('B1 txt sem consentimento entra: um pedido, a aba nasce com uma linha', e.r.ok === true && e.r.concluido === true && e.pedidos === 1 && linhas('Envios_Sessao') === 1, e.r);
  const l = e.r.envios[0];
  ok('B2 a linha: tipo txt, estado "texto", tamanho em bytes, sem data de consentimento', l.tipo === 'txt' && l.estado === 'texto' && l.tamanho === texto.length && l.consentimento_de === '', l);
  const lido = prof('profLerEnvio', { siglaPaciente: P2, id: l.id });
  ok('B3 o texto volta inteiro, com acentos e sinais', lido.ok === true && lido.texto === texto.toString('utf8'), lido);
  const arq = Object.values(D.arquivos)[0];
  ok('B4 no Drive: o nome leva a sigla e a data da sessão; na tela (linha da aba), só o nome original, sem a sigla', /^[A-Z0-9]+_2026-11-18_sessao\.txt$/.test(arq.nome) && l.nome === 'sessao.txt', [arq.nome, l.nome]);
  ok('B5 a leitura do Prontuário traz os envios da sessão', (hist(P2).envios[sQ] || []).length === 1);
});

console.log('C. Envio de áudio');
let audioId = '';
tenta('C', () => {
  const buf = bytesFalsos(2 * PARTE + 12345);
  const putsAntes = D.puts;
  const e = enviar(P1, sR, 'Gravacao 18-11.m4a', buf);
  ok('C1 áudio com consentimento Sim: três partes, três pedidos de parte e três envios ao Drive', e.r.ok === true && e.r.concluido === true && e.pedidos === 3 && D.puts - putsAntes === 3, e.r);
  const l = e.r.envios.filter(x => x.tipo === 'audio')[0];
  audioId = l.id;
  ok('C2 estado "aguardando_transcricao" e a data do consentimento que valia', l.estado === 'aguardando_transcricao' && l.consentimento_de === '2026-11-21', l);
  const arq = Object.values(D.arquivos).filter(a => /m4a$/.test(a.nome))[0];
  ok('C3 o arquivo montado no Drive é idêntico ao original (tamanho e md5)', arq.bytes.length === buf.length && md5(arq.bytes) === md5(buf));
  const s = Object.values(D.sessoes).filter(x => x.total === buf.length)[0];
  ok('C4 o Drive recebeu o tipo pelo final do nome (audio/mp4) e o crachá do script, não o do navegador', s.meta.mimeType === 'audio/mp4' && s.auth === 'Bearer tok');
  // parte repetida e parte fora de ordem
  const id2 = uuid(), b2 = bytesFalsos(PARTE + 10);
  prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sR2, nome: 'b.mp3', tamanho: b2.length, id_envio: id2 } });
  const p1 = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: id2, inicio: 0, dados: b2.subarray(0, PARTE).toString('base64') } });
  const puts = D.puts, rep = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: id2, inicio: 0, dados: b2.subarray(0, PARTE).toString('base64') } });
  ok('C5 a mesma parte mandada de novo não vai ao Drive; a resposta diz de onde continuar', p1.recebido === PARTE && rep.ok === true && rep.recebido === PARTE && D.puts === puts, rep);
  D.falharProximoPut = true;
  const falha = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: id2, inicio: PARTE, dados: b2.subarray(PARTE).toString('base64') } });
  ok('C6 a conexão com o Drive cai: erro com o ponto de onde continuar, nada gravado', falha.ok === false && falha.codigo === 'falhou' && falha.recebido === PARTE && (hist(P1).envios[sR2] || []).length === 0, falha);
  const fim2 = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: id2, inicio: PARTE, dados: b2.subarray(PARTE).toString('base64') } });
  ok('C7 continuar o envio termina e grava uma linha só', fim2.ok === true && fim2.concluido === true && fim2.envios.length === 1);
  const de = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: id2, inicio: PARTE, dados: b2.subarray(PARTE).toString('base64') } });
  ok('C8 a última parte repetida depois de concluído responde concluído, sem linha nova', de.ok === true && de.concluido === true && de.envios.length === 1);
  const ini = prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sR2, nome: 'b.mp3', tamanho: b2.length, id_envio: id2 } });
  ok('C9 iniciar de novo o mesmo envio já concluído responde duplicado', ini.ok === true && ini.duplicado === true);
});

console.log('D. Recusas');
tenta('D', () => {
  const antes = linhas('Envios_Sessao'), sessoesDrive = Object.keys(D.sessoes).length;
  const ini = (sig, sid, nome, tam) => prof('profEnvioIniciar', { siglaPaciente: sig, dados: { sessao_id: sid, nome: nome, tamanho: tam, id_envio: uuid() } });
  ok('D1 formato fora da lista (exe, zip, sem final)', ini(P1, sR, 'a.exe', 10).ok === false && ini(P1, sR, 'a.zip', 10).ok === false && ini(P1, sR, 'audio', 10).ok === false);
  ok('D2 áudio acima de 120 MB e texto acima de 10 MB; 120 MB exatos passam', ini(P1, sR, 'a.mp3', 120 * 1024 * 1024 + 1).ok === false && ini(P1, sR, 'a.pdf', 10 * 1024 * 1024 + 1).ok === false && ini(P1, sR, 'a.mp3', 120 * 1024 * 1024).ok === true);
  ok('D3 arquivo vazio', ini(P1, sR, 'a.txt', 0).ok === false);
  ok('D4 sessão com falta (21.15.0: agendada é aceita) e sessão de outro paciente', ini(P1, sFalta, 'a.txt', 10).ok === false && ini(P1, sQ, 'a.txt', 10).ok === false);
  ok('D5 crachá de paciente', pac(P1, 'profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sR, nome: 'a.txt', tamanho: 10, id_envio: uuid() } }).ok === false);
  const semCons = ini(P2, sQ, 'a.wav', 10);
  ok('D6 áudio sem consentimento: recusa com o código sem_consentimento', semCons.ok === false && semCons.codigo === 'sem_consentimento', semCons);
  const idM = uuid(), big = bytesFalsos(PARTE + 5);
  prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sR, nome: 'c.ogg', tamanho: big.length, id_envio: idM } });
  const torta = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: idM, inicio: 0, dados: big.subarray(0, 1000).toString('base64') } });
  ok('D7 parte do meio fora do tamanho do Drive (múltiplo de 256 KiB) é recusada', torta.ok === false);
  const outro = prof('profEnvioParte', { siglaPaciente: P2, dados: { envio: idM, inicio: 0, dados: big.subarray(0, PARTE).toString('base64') } });
  ok('D8 o envio de um paciente não aceita parte em nome de outro', outro.ok === false && outro.codigo === 'expirou');
  CACHE.forEach((v, k) => { if (k.indexOf('env:') === 0 && k.indexOf(idM) > 0) CACHE.delete(k); });
  const exp = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: idM, inicio: 0, dados: big.subarray(0, PARTE).toString('base64') } });
  ok('D9 envio esquecido pelo servidor (mais de 6 h): "expirou", escolher o arquivo de novo', exp.ok === false && exp.codigo === 'expirou');
  ok('D10 nenhuma recusa gravou linha; só os envios aceitos abriram sessão no Drive', linhas('Envios_Sessao') === antes && Object.keys(D.sessoes).length === sessoesDrive + 2);
  const retirada = consentir(P1, 'nao', '2026-11-24', hist(P1).consentimento.atual.id);
  ok('D11 Sim → Não é a retirada: o histórico marca, e áudio novo fica recusado', retirada.ok === true && retirada.consentimento.historico[0].retirada === true && ini(P1, sR, 'd.mp3', 10).codigo === 'sem_consentimento', retirada.consentimento);
  ok('D12 depois da retirada, os áudios já guardados continuam, com a data do consentimento', (hist(P1).envios[sR] || []).filter(x => x.tipo === 'audio' && x.consentimento_de === '2026-11-21').length === 1);
  ok('D13 depois da retirada, texto continua liberado', ini(P1, sR, 'd.pdf', 10).ok === true);
});

console.log('E. Remover');
tenta('E', () => {
  const antes = linhas('Envios_Sessao'), arquivos = Object.keys(D.arquivos).length;
  const r = prof('profRemoverEnvio', { siglaPaciente: P1, id: audioId });
  ok('E1 remover tira da sessão sem apagar a linha nem o arquivo no Drive', r.ok === true && r.envios.every(x => x.id !== audioId) && linhas('Envios_Sessao') === antes && Object.keys(D.arquivos).length === arquivos);
  ok('E2 o removido não volta na leitura e não abre mais', (hist(P1).envios[sR] || []).every(x => x.id !== audioId) && prof('profLerEnvio', { siglaPaciente: P1, id: audioId }).ok === false);
  ok('E3 ler um áudio pela tela é recusado (o áudio fica no Drive)', (() => { const a = (hist(P1).envios[sR2] || [])[0]; return a && prof('profLerEnvio', { siglaPaciente: P1, id: a.id }).ok === false; })());
  ok('E4 remover pelo paciente ou pelo outro paciente é recusado', pac(P1, 'profRemoverEnvio', { siglaPaciente: P1, id: audioId }).ok === false && prof('profRemoverEnvio', { siglaPaciente: P2, id: (hist(P1).envios[sR2] || [])[0].id }).ok === false);
});

console.log('F. Sigilo e exclusão');
tenta('F', () => {
  const tudo = JSON.stringify([pac(P1, 'lerMinhasSessoes', {}), pac(P1, 'lerHistorico', {}), pac(P1, 'lerEscalas', {}), pac(P2, 'lerMinhasSessoes', {})]);
  ok('F1 nada dos envios nem do consentimento chega ao paciente', tudo.indexOf('envios') === -1 && tudo.indexOf('consentimento') === -1 && tudo.indexOf('Transcrição da sessão') === -1);
  ok('F2 a Agenda do período não leva envios nem consentimento', JSON.stringify(prof('profLerAgenda', PER)).indexOf('consentimento') === -1);
  const cache = []; CACHE.forEach((v, k) => { if (k.indexOf('env:') === 0) cache.push(v); });
  ok('F3 o endereço do envio no Drive fica só no servidor: nenhuma resposta o leva', JSON.stringify(hist(P1)).indexOf('upload.local') === -1 && cache.length > 0);
  ok('F3b a queda de rede foi para o log sem o endereço do envio (vale como credencial de upload)', logServidor.some(l => /^profEnvioParte: Address unavailable: \[endereco\]/.test(l)) && logServidor.join(' ').indexOf('upload.local') === -1, logServidor.filter(l => /profEnvio/.test(l)));
  const sim = prof('profExcluirPaciente', { siglaPaciente: P1, simular: true });
  ok('F4 a simulação da exclusão diz que os envios (2 sessões) e o consentimento ficam, e que algo fica', sim.ok === true && sim.simulacao.ficam.envios === 2 && sim.simulacao.ficam.consentimento === 1 && sim.simulacao.fica_algo === true, sim.simulacao && sim.simulacao.ficam);
  const antesE = linhas('Envios_Sessao'), antesC = linhas('Consentimento_Gravacao');
  av("(function (sig) { _agendaApagarDoPaciente_(ctrl, sig, {}); _memoZerar_(); })")(P1);
  ok('F5 depois de apagar a agenda do paciente, envios e consentimento continuam na planilha', linhas('Envios_Sessao') === antesE && linhas('Consentimento_Gravacao') === antesC);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE = 21.4 ou posterior', /^21\.([4-9]|\d{2})/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  const novas = ['profSalvarConsentimento', 'profEnvioIniciar', 'profEnvioParte', 'profLerEnvio', 'profRemoverEnvio'];
  ok('T2 cinco ações novas, todas com crachá; 123 no doPost (117 até o 21.4; 21.4.1 trouxe profExtrairEnvio; 21.4.3 +2; 21.4.5 +3)', novas.every(a => S('ACOES_PUBLICAS').indexOf(a) === -1 && src.indexOf("case '" + a + "'") !== -1) && (src.match(/\n      case '/g) || []).length === 151);
  ok('T3 na trava: remover entra na lista; consentimento (21.4.5) e partes entram na trava so para gravar na planilha (Meet e arquivos fora da trava)', S('ACOES_COM_TRAVA').indexOf('profSalvarConsentimento') === -1 && S('ACOES_COM_TRAVA').indexOf('profRemoverEnvio') !== -1 && S('ACOES_COM_TRAVA').indexOf('profEnvioParte') === -1 && S('ACOES_COM_TRAVA').indexOf('profEnvioIniciar') === -1);
  ok('T4 colunas das abas novas e os limites', S('COLUNAS_CONSENTIMENTO').join() === 'id,sigla,resposta,data,salvo_em,salvo_por' && S('COLUNAS_ENVIOS_SESSAO').slice(0, 14).join() === 'id,sigla,sessao_id,tipo,nome,mime,tamanho,arquivo_id,estado,consentimento_de,enviado_em,removido_em,texto_id,texto_paginas' && // 21.4.1+21.4.7: colunas estendidas no fim

    S('ENVIO_AUDIO_MAX') === 125829120 && S('ENVIO_TEXTO_MAX') === 10485760 && S('ENVIO_PARTE') === 8388608);
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l) && !/^profEnvioParte: Address unavailable: \[endereco\]/.test(l));
  ok('T5 o servidor não registrou nenhum erro além da queda de rede provocada', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
