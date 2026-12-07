/* Pacote 14.45 — leitura em lote (Sheets API, batchGet): as abas de uma leitura vêm num pedido só.
   A Sheets API é de mentira: lê as mesmas planilhas simuladas e, como a de verdade, corta as células vazias do fim de cada linha.
   Blocos: A o lote é usado · B com lote = sem lote · C depois de gravar · D falhas · E regras de segurança · T estrutura.
   Uso: node scripts/testes/backend_14_45.js */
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
const quando = (ano, mes, dia, h, m) => new DataFixa(ano, mes - 1, dia, h || 0, m || 0, 0);

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
av("AGENDAR_ULTIMO_PADRAO = '24s'"); // 14.20: esta suíte pede horários a semanas de distância; o padrão de quem nunca escolheu é uma semana
const logServidor = [];
console.error = (...a) => { logServidor.push(a.map(String).join(' ')); };
const CACHE = new Map();
const cacheObj = { get: k => (CACHE.has(k) ? CACHE.get(k) : null), getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); }, putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); }, remove: k => { CACHE.delete(k); }, removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); } };
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
const blobAntigo = global.Utilities.newBlob;
global.Utilities.newBlob = (dados, tipo, nome) => (typeof dados === 'string' ? { texto: dados, tipo: tipo, nome: nome } : blobAntigo(dados, tipo, nome));

// ---------- Google Calendar de mentira, com lixeira ----------
// `revive`: o patch com status 'confirmed' traz o evento apagado de volta (true) ou o deixa apagado (false).
const G = { chamadas: [], agendas: [{ id: 'primary', summary: 'pessoal' }], eventos: {}, seq: 0, revive: true, listaFalha: false, paginar: false };
const DONO = 'np@exemplo.test'; // a profissional das provas é a dona do script
global.Session = { getEffectiveUser: () => ({ getEmail: () => DONO }) };
global.ScriptApp.getOAuthToken = () => 'tok';
global.UrlFetchApp = { fetch: (url, o) => {
  const u = String(url).replace('https://www.googleapis.com/calendar/v3', ''), metodo = String((o && o.method) || 'get').toLowerCase();
  const corpo = o && o.payload ? JSON.parse(o.payload) : null;
  G.chamadas.push({ metodo, u, corpo });
  const resp = (codigo, dados) => ({ getResponseCode: () => codigo, getContentText: () => JSON.stringify(dados || {}) });
  if (metodo === 'get' && u.indexOf('/users/me/calendarList') === 0) return resp(200, { items: G.agendas });
  if (metodo === 'post' && u === '/calendars') { const c = { id: 'cal' + (++G.seq), summary: corpo.summary }; G.agendas.push(c); G.eventos[c.id] = {}; return resp(200, c); }
  const m = u.match(/^\/calendars\/([^/]+)\/events(?:\/([^?]+))?(?:\?(.*))?$/);
  if (m) {
    const cal = decodeURIComponent(m[1]), evs = G.eventos[cal];
    if (!evs) return resp(404, {});
    if (metodo === 'get' && !m[2]) {
      if (G.listaFalha) return resp(500, { error: { status: 'INTERNAL' } });
      const vivos = Object.keys(evs).filter(k => evs[k].status !== 'cancelled').map(k => ({ id: k, status: evs[k].status }));
      if (!G.paginar) return resp(200, { items: vivos });
      const pg = /pageToken=p2/.test(m[3] || ''), meio = Math.ceil(vivos.length / 2); // duas páginas
      return resp(200, pg ? { items: vivos.slice(meio) } : { items: vivos.slice(0, meio), nextPageToken: 'p2' });
    }
    if (metodo === 'post') { const id = 'ev' + (++G.seq); const ev = Object.assign({}, corpo, { id }); if (corpo.conferenceData && corpo.conferenceData.createRequest) ev.hangoutLink = 'https://meet.google.com/sala-' + G.seq; evs[id] = ev; return resp(200, ev); }
    const id = decodeURIComponent(m[2] || '');
    if (!evs[id]) return resp(404, {});
    if (metodo === 'delete') { delete evs[id]; return resp(204, null); }
    if (metodo === 'patch') {
      if (evs[id].status === 'cancelled' && !G.revive) return resp(200, evs[id]); // continua na lixeira
      Object.assign(evs[id], corpo);
      return resp(200, evs[id]);
    }
  }
  return resp(400, {});
} };
const NOME_CAL = 'Cogniativo: Agenda Consultório';
const calId = () => G.agendas.filter(a => a.summary === NOME_CAL).slice(-1)[0].id;
const evento = id => G.eventos[calId()][id];
const vivosNoGoogle = () => Object.values(G.eventos[calId()]).filter(e => e.status !== 'cancelled');
const apagarNoGoogle = id => { evento(id).status = 'cancelled'; };          // foi para a lixeira do Google
const sumirDoGoogle = id => { delete G.eventos[calId()][id]; };              // saiu até da lixeira
const escritas = () => G.chamadas.filter(c => c.metodo !== 'get');

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, ctrl: ctrl, EMAILS: EMAILS, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf })');
const S = nome => av(nome);

let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sigla => h.cracha('paciente', sigla, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sigla), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const pac = (sigla, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sigla) }, extra || {})); };
const pub = extra => { h.memo(); return h.post(Object.assign({ acao: 'confirmarSessaoPorLink' }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const aba = nome => h.ctrl.getSheetByName(nome);
const cel = (nomeAba, id, col) => h.celula(aba(nomeAba), h.linhaDe(aba(nomeAba), 'id', id), col);
const PER = { de: '2026-11-01', ate: '2027-02-08' };
const TODAS = ['confirmacao', 'lembrete48', 'lembrete', 'cancelamento'];
const sessao = (sigla, d) => prof('profSalvarSessao', { periodo: PER, dados: Object.assign({ id: uuid(), sigla: sigla, data: '2026-12-02', hora: '10:00', duracao_min: 60, modalidade: 'presencial', valor: '300', notas: '', avisos: TODAS }, d || {}) });
const gatilho = d => { h.memo(); return S('enviarLembretes_')(d).sessoes; };
const tokenDe = id => String(lida(id).link_confirmar).split('?confirmar=')[1];
const lida = id => prof('profLerAgenda', PER).sessoes.filter(x => x.id === id)[0];
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));
const FRASE = 'Criado pelo COGNIATIVO. Presença confirmada pelo paciente.';
const estadoDe = id => ({ estado: cel('Sessoes', id, 'estado'), cancelada_em: cel('Sessoes', id, 'cancelada_em'), cobrada: cel('Sessoes', id, 'cobrada'), confirmada_em: cel('Sessoes', id, 'confirmada_em') });

const P1 = novo('Paula Primeira', 'p1@exemplo.test');
const P2 = novo('Pedro Segundo', 'p2@exemplo.test');
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, avisos_sessao: 'Sim' }, grade: GRADE });
const html = e => String(e.htmlBody || '');
const avisar = (id, dados) => prof('profAvisarSessao', { id: id, dados: dados || {} });

const simular = (id, opcoes) => prof('profCancelarSessao', { id: id, opcoes: Object.assign({ simular: true }, opcoes) });
const grade = config => prof('profSalvarGrade', { config: Object.assign({ duracao_slot_min: 60, antecedencia_min_horas: 24 }, config), grade: GRADE });
const naAgenda = id => (prof('profLerAgenda', PER).sessoes || []).filter(x => x.id === id)[0];
const minha = (sig, id) => (pac(sig, 'lerMinhasSessoes', {}).sessoes || []).filter(x => x.id === id)[0];
const pedir = (sig, sessaoId, d) => { const id = uuid(); const r = pac(sig, 'pacientePedirAgenda', { dados: Object.assign({ id: id, tipo: 'remarcar', sessao_id: sessaoId }, d) }); return { id: id, r: r }; };
const irPara = (ano, mes, dia, hh, mm) => { agoraMs = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
grade({});

const aoPaciente = () => h.EMAILS.filter(x => /p[12]@exemplo\.test/.test(String(x.to)));


/* ---------- Sheets API de mentira ---------- */
const API = { chamadas: [], falhar: false, faltar: false, descargas: 0, ordem: [] };
const cortar = linhas => { const r = linhas.map(l => { const c = l.slice(); while (c.length && String(c[c.length - 1]) === '') c.pop(); return c; }); while (r.length && r[r.length - 1].length === 0) r.pop(); return r; };
global.Sheets = { Spreadsheets: { Values: { batchGet: (id, o) => {
  API.chamadas.push({ id: id, faixas: o.ranges.slice(), opcao: o.valueRenderOption }); API.ordem.push('lote');
  if (API.falhar) throw new Error('API fora do ar');
  const vr = o.ranges.map(f => { const nome = String(f).replace(/^'|'$/g, '').replace(/''/g, "'"), a = h.ctrl.getSheetByName(nome); if (!a) throw new Error('Unable to parse range: ' + f);
    const v = cortar(a.getDataRange().getDisplayValues()); return v.length ? { range: f, values: v } : { range: f }; });
  return { valueRanges: API.faltar ? vr.slice(1) : vr };
} } } };
const flushAntigo = global.SpreadsheetApp.flush;
global.SpreadsheetApp.flush = function () { API.descargas++; API.ordem.push('descarga'); return flushAntigo ? flushAntigo.apply(this, arguments) : undefined; };
const lote = ligado => av('LOTE_LIGADO = ' + (ligado ? 'true' : 'false'));
const limpo = r => JSON.stringify(r);
const finIni = () => prof('profLerFinanceiro', { p: { so: 'inicio', por_paciente: true } });
const finMes = () => prof('profLerFinanceiro', { p: {} });

/* ---------- um mundo com um pouco de tudo ---------- */
grade({ avisos_sessao: 'Sim', endereco: 'Rua de Exemplo, 100, sala 2' });
irPara(2026, 11, 25, 14, 5);
const sA = uuid(), sB = uuid(), sC = uuid(), sOnt = uuid();
tenta('mundo', () => {
  lote(false);
  sessao(P1, { id: sA, data: '2026-12-02', hora: '10:00', modalidade: 'online' });
  sessao(P2, { id: sB, data: '2026-12-03', hora: '11:00' });
  sessao(P1, { id: sC, data: '2026-12-04', hora: '09:00' });
  sessao(P2, { id: sOnt, data: '2026-11-24', hora: '10:00' });
  prof('profCancelarSessao', { id: sC, opcoes: { por: 'paciente' }, periodo: PER });
  prof('profSalvarBloqueio', { periodo: PER, dados: { id: uuid(), data_inicio: '2026-12-10', data_fim: '2026-12-10', dia_todo: true, nome: 'Congresso' } });
  prof('profSalvarLembreteAgenda', { periodo: PER, dados: { id: uuid(), nome: 'Ligar para o contador', data: '2026-12-02', hora: '15:00' } });
  prof('profSalvarLocal', { periodo: PER, dados: { id: uuid(), nome: 'Sala B', tipo: 'presencial', endereco: 'Avenida de Prova, 2000', cor: 'rosa' } });
  pedir(P1, sA, { data: '2026-12-09', hora: '10:00' });
});

/* ---------------------------------------------------------------- A */
console.log('A. O lote é usado');
tenta('A', () => {
  lote(true);
  let n = API.chamadas.length;
  const r = prof('profLerAgenda', PER);
  const feitas = API.chamadas.slice(n);
  ok('A1 a leitura da Agenda faz um pedido em lote, com as abas da Agenda', r.ok === true && feitas.length >= 1 && ['Config_Agenda', 'Sessoes', 'Series', 'Bloqueios', 'Pedidos_Agenda'].every(a => feitas[0].faixas.indexOf("'" + a + "'") !== -1) && feitas[0].opcao === 'FORMATTED_VALUE' && feitas[0].id === h.ctrl.getId(), feitas);
  ok('A2 no máximo dois pedidos por leitura da Agenda', feitas.length <= 2, feitas.length);
  ok('A3 aba que não existe não entra no pedido', feitas.every(c => c.faixas.every(f => !!h.ctrl.getSheetByName(f.replace(/^'|'$/g, '')))), feitas.map(c => c.faixas));
  const i = API.ordem.lastIndexOf('lote');
  ok('A4 antes de cada pedido, o que está por gravar é descarregado', i > 0 && API.ordem[i - 1] === 'descarga', API.ordem.slice(-4));
  n = API.chamadas.length;
  const f = finIni();
  ok('A5 o Início faz um pedido em lote', f.ok === true && API.chamadas.length - n >= 1 && API.chamadas.length - n <= 2, API.chamadas.slice(n).map(c => c.faixas.length));
  n = API.chamadas.length;
  h.memo(); S('_ageCtx_')(h.ctrl, false);
  ok('A6 função chamada à mão (sem a memória da chamada) não usa o lote', API.chamadas.length === n, API.chamadas.length - n);
  av('_memoZerar_(true); _MEMO_.age.semLote = true;'); S('_ageCtx_')(h.ctrl, false); S('_finCtx_')(h.ctrl);
  ok('A7 com a marca do gatilho (memória ligada, sem lote) não há pedido em lote', API.chamadas.length === n, API.chamadas.length - n);
  gatilho(quando(2026, 11, 25, 14, 5));
  ok('A8 o gatilho de verdade roda inteiro sem nenhum pedido em lote', API.chamadas.length === n && /_memoZerar_\(true\); _MEMO_\.age\.semLote = true;/.test(fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8')), API.chamadas.length - n);
});

/* ---------------------------------------------------------------- B */
console.log('B. Com lote = sem lote');
const par = (nome, f) => { lote(false); const sem = limpo(f()); lote(true); const com = limpo(f()); ok(nome, sem === com && sem.length > 20, { sem: sem.slice(0, 200), com: com.slice(0, 200) }); };
tenta('B', () => {
  par('B1 leitura da Agenda (profissional)', () => prof('profLerAgenda', PER));
  par('B2 Início (financeiro, status pendente, sessões de hoje, por paciente)', finIni);
  par('B3 financeiro do mês', finMes);
  par('B4 sessões do paciente', () => pac(P1, 'lerMinhasSessoes', {}));
  par('B5 horários livres para o paciente', () => pac(P1, 'lerHorariosLivres', { de: '2026-12-01', ate: '2026-12-20' }));
  par('B6 grade e locais', () => prof('profLerGrade', {}));
  par('B7 histórico de sessões de um paciente', () => prof('profLerAgenda', { de: PER.de, ate: PER.ate, siglaPaciente: P1 }));
  par('B8 link sem senha', () => pub({ t: tokenDe(sB) }));
  ok('B9 a agenda lida tem o que o mundo criou', (a => a.sessoes.length >= 4 && a.bloqueios.length === 1 && a.lembretes.length === 1 && a.config.locais.length >= 3)(prof('profLerAgenda', PER)));
});

/* ---------------------------------------------------------------- C */
console.log('C. Depois de gravar, a resposta é a planilha');
tenta('C', () => {
  lote(true);
  const semOk = a => { const c = Object.assign({}, a); delete c.ok; return limpo(c); };
  const fresco = () => { lote(false); const a = semOk(prof('profLerAgenda', PER)); lote(true); return a; };
  const igual = (nome, r) => { const f = fresco(); ok(nome, r.ok === true && !!r.agenda && semOk(r.agenda) === f, { erro: r.erro, resp: r.agenda && semOk(r.agenda).slice(0, 150), planilha: f.slice(0, 150) }); };
  const sN = uuid();
  igual('C1 sessão nova: a agenda da resposta = a planilha lida de novo', sessao(P2, { id: sN, data: '2026-12-07', hora: '14:00' }));
  igual('C2 sessão mudada de horário', sessao(P2, { id: sN, data: '2026-12-08', hora: '15:00' }));
  igual('C3 status informado', prof('profMarcarSituacao', { id: sOnt, situacao: 'realizada', periodo: PER }));
  igual('C4 sessão cancelada', prof('profCancelarSessao', { id: sN, opcoes: { por: 'profissional' }, periodo: PER }));
  igual('C5 local salvo (a configuração é lida de novo)', prof('profSalvarLocal', { periodo: PER, dados: { id: uuid(), nome: 'Sala C', tipo: 'presencial', endereco: 'Rua Nova, 5', cor: 'lilas' } }));
  igual('C6 lembrete do profissional', prof('profSalvarLembreteAgenda', { periodo: PER, dados: { id: uuid(), nome: 'Renovar o seguro', data: '2026-12-05', hora: '08:00' } }));
  igual('C7 bloqueio', prof('profSalvarBloqueio', { periodo: PER, dados: { id: uuid(), data_inicio: '2026-12-15', data_fim: '2026-12-16', dia_todo: true, nome: 'Curso' } }));
  const g = grade({ avisos_sessao: 'Nao', endereco: 'Rua Mudada, 9' });
  ok('C8 Grade salva: a leitura seguinte traz a configuração nova', g.ok === true && prof('profLerAgenda', PER).config.avisos_sessao === 'Nao' && semOk(prof('profLerAgenda', PER)) === fresco());
});

/* ---------------------------------------------------------------- D */
console.log('D. Falhas da Sheets API');
tenta('D', () => {
  lote(false); const certo = limpo(prof('profLerAgenda', PER)), certoIni = limpo(finIni()); lote(true);
  const erros = logServidor.length;
  API.falhar = true;
  ok('D1 API fora do ar: a leitura é a de sempre, com a mesma resposta', limpo(prof('profLerAgenda', PER)) === certo && limpo(finIni()) === certoIni);
  API.falhar = false; API.faltar = true;
  ok('D2 resposta com faixa a menos: nada do lote é usado', limpo(prof('profLerAgenda', PER)) === certo);
  API.faltar = false;
  const guardada = global.Sheets; delete global.Sheets;
  ok('D3 sem o serviço ligado: a leitura é a de sempre', limpo(prof('profLerAgenda', PER)) === certo);
  global.Sheets = guardada;
  ok('D4 nenhuma dessas falhas vira erro para o profissional nem linha de erro no servidor', logServidor.length === erros, logServidor.slice(erros));
  ok('D5 de volta ao normal, o lote volta a ser usado', (n => { prof('profLerAgenda', PER); return API.chamadas.length > n; })(API.chamadas.length));
});

/* ---------------------------------------------------------------- E */
console.log('E. Regras de segurança do lote');
tenta('E', () => {
  lote(true);
  const r = av(`(function () {
    _memoZerar_(true);
    var saida = {}, c = ctrl;
    saida.antes = _lembretesLer_(_ageAba_(c, ABA_SESSOES, COLUNAS_SESSOES, false)).length;
    _memoZerar_(true);
    saida.dentro = _loteCom_(c, [ABA_SESSOES, ABA_SERIES, ABA_BLOQUEIOS], function () {
      var a = _ageAba_(c, ABA_SESSOES, COLUNAS_SESSOES, false);
      saida.pedida = _MEMO_.age.lote.has(a);
      _ageGravar_(a, COLUNAS_SESSOES, 0, { id: 'lote-prova-1', sigla: 'XX', data: '2027-01-05', hora_inicio: '10:00', estado: 'agendada' });
      saida.depoisDeGravar = _MEMO_.age.lote.size;
      return _lembretesLer_(a).length;
    });
    saida.sobra = _MEMO_.age.lote.size;
    _memoZerar_(true);
    saida.aninhado = _loteCom_(c, [ABA_SESSOES, ABA_SERIES], function () {
      var dentro = _loteCom_(c, [ABA_SESSOES, ABA_BLOQUEIOS, ABA_PEDIDOS_AGENDA], function () { return _MEMO_.age.lote.size; });
      return [dentro, _MEMO_.age.lote.size];
    });
    saida.sobra2 = _MEMO_.age.lote.size;
    _memoZerar_(true);
    _loteCom_(c, [ABA_SESSOES, ABA_SERIES], function () { var a = _ageAba_(c, ABA_SESSOES, COLUNAS_SESSOES, false); _ageLer_(a); saida.tomada = !_MEMO_.age.lote.has(a); _ageEsquecer_(a); saida.depoisDeEsquecer = _MEMO_.age.lote.size; });
    _memoZerar_(true);
    saida.colunaNova = _loteCom_(c, [ABA_SESSOES, ABA_SERIES], function () {
      var a = _ageAba_(c, ABA_SERIES, COLUNAS_SERIES, false);
      _garantirColunas_(a, COLUNAS_SERIES.concat(['coluna_de_prova_1445']));
      return _MEMO_.age.lote.size;
    });
    _memoZerar_(true);
    try { _loteCom_(c, [ABA_SESSOES, ABA_SERIES], function () { throw new Error('quebrou'); }); } catch (e) { saida.erro = String(e.message); }
    saida.sobra3 = _MEMO_.age.lote.size; saida.nivel = _MEMO_.age.loteNivel;
    var abaS = c.getSheetByName(ABA_SESSOES), ln = _lembretesLer_(abaS).filter(function (x) { return x.id === 'lote-prova-1'; })[0];
    if (ln) abaS.deleteRow(ln.__linha);
    _memoZerar_();
    return saida;
  })()`);
  ok('E1 gravar joga o lote fora: a leitura seguinte vê a linha nova', r.pedida === true && r.depoisDeGravar === 0 && r.dentro === r.antes + 1, r);
  ok('E2 o que sobra do lote é jogado fora na saída', r.sobra === 0 && r.sobra2 === 0, r);
  ok('E3 pedido dentro de pedido: o de dentro só pede o que falta e só o de fora limpa', r.aninhado[0] === 4 && r.aninhado[1] === 4, r.aninhado);
  ok('E4 cada aba do lote é entregue uma vez; _ageEsquecer_ também joga o lote fora', r.tomada === true && r.depoisDeEsquecer === 0, r);
  ok('E6 coluna criada no meio da leitura joga o lote fora', r.colunaNova === 0, r.colunaNova);
  ok('E5 erro dentro da leitura: o erro sobe e o lote não fica para trás', r.erro === 'quebrou' && r.sobra3 === 0 && r.nivel === 0, r);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  ok('T1 VERSAO_PACOTE = 14.45 ou posterior (21.1)', /^(14\.45|2\d\.)/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 o lote nasce ligado e nenhuma ação nova entrou (110)', (() => { const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8'); return /\nvar LOTE_LIGADO = true;/.test(src) && (src.match(/\n      case '/g) || []).length === 111; })());
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T3 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
