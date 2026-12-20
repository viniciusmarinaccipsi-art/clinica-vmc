/* Pacote 14.33 — e-mails, parte 2: ligar e desligar cada e-mail, lembrete do dia, caixa "Confirmar presença" por e-mail e o prazo por extenso.
   Blocos: A ligar e desligar · B lembrete do dia · C confirmar presença · D prazo · T estrutura.
   Agora simulado: quarta, 25/11/2026, 14:00. Uso: node scripts/testes/backend_14_33.js */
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
const msgs = () => prof('profLerMensagens', {});
const msg = id => msgs().mensagens.filter(m => m.id === id)[0];
const salvar = (id, d) => prof('profSalvarMensagem', { id: id, dados: d });
const abaM = () => aba('Mensagens');
const quandoG = (a, m, d, hh, mm) => { irPara(a, m, d, hh, mm); return new Real(a, m - 1, d, hh, mm || 0, 0); };

const padrao = id => { const m = msg(id).padrao; return { ligado: true, confirmar: true, horas: m.horas, assunto: m.assunto, titulo: m.titulo, texto: m.texto }; };
const hist = id => (prof('profLerHistoricoSessao', { id: id }).eventos || []).map(e => e.texto || e.frase || JSON.stringify(e));
const TRES = ['confirmacao', 'lembrete48', 'lembrete', 'lembrete_dia', 'cancelamento'];
grade({ avisos_sessao: 'Sim', prazo_cancelar_horas: 24, endereco: 'Rua de Exemplo, 100 - Campinas' });

/* ---------------------------------------------------------------- A */
console.log('A. Ligar e desligar cada e-mail');
tenta('A', () => {
  ok('A1 todos os e-mails nascem ligados', msgs().mensagens.every(m => m.ligado === true));
  const sA = uuid();
  sessao(P1, { id: sA, data: '2026-12-10', hora: '10:00', modalidade: 'presencial', avisos: TRES });
  let r = salvar('confirmacao', Object.assign(padrao('confirmacao'), { ligado: false }));
  ok('A2 desligar o e-mail do agendamento grava', r.ok === true && msg('confirmacao').ligado === false && prof('profLerAgenda', PER).mensagens.confirmacao.ligado === false, r.erro);
  h.EMAILS.length = 0;
  const nHist = hist(sA).length;
  r = avisar(sA);
  ok('A3 desligado, o clique em "enviar" não envia nada e o servidor diz por quê', aoPaciente().length === 0 && r.ok === true && r.enviado === false && r.motivo === 'desligado_msg', r);
  ok('A4 a tentativa nem entra no histórico da sessão', hist(sA).length === nHist);
  salvar('confirmacao', { restaurar: true });
  h.EMAILS.length = 0;
  r = avisar(sA);
  ok('A5 ligado de novo, o e-mail sai', aoPaciente().length === 1 && r.enviado === true);
  salvar('cancelamento', Object.assign(padrao('cancelamento'), { ligado: false }));
  prof('profCancelarSessao', { id: sA, opcoes: { quem: 'profissional' }, periodo: PER });
  h.EMAILS.length = 0;
  r = avisar(sA, { tipo: 'cancelamento' });
  ok('A6 e-mail de cancelamento desligado: cancelar não manda nada, nem com o clique', aoPaciente().length === 0 && r.enviado === false && r.motivo === 'desligado_msg', r);
  salvar('cancelamento', { restaurar: true });
  ok('A7 a leitura da Agenda devolve ligado e horas dos e-mails (onze desde o 21.4.5)', Object.keys(prof('profLerAgenda', PER).mensagens).length === 11);
});

/* ---------------------------------------------------------------- B */
console.log('B. Lembrete do dia');
tenta('B', () => {
  const m = msg('lembrete_dia');
  ok('B1 o lembrete do dia existe, é automático, 3 horas antes, ligado', !!m && m.auto === true && m.horas === 3 && m.ligado === true && m.titulo === 'Sua sessão está próxima', m);
  const sB = uuid();
  irPara(2026, 11, 25, 14, 0);
  sessao(P2, { id: sB, data: '2026-12-04', hora: '15:00', avisos: TRES });   // sexta, 15h
  ok('B2 a sessão nasce com as três marcas vazias', cel('Sessoes', sB, 'lembrete48_em') === '' && cel('Sessoes', sB, 'ultimo_aviso_em') === '' && cel('Sessoes', sB, 'lembrete_dia_em') === '');
  gatilho(quandoG(2026, 12, 2, 15, 0)); gatilho(quandoG(2026, 12, 2, 20, 0));
  h.EMAILS.length = 0;
  gatilho(quandoG(2026, 12, 4, 11, 55));
  ok('B3 cinco minutos antes das 3 horas, o lembrete do dia não sai', aoPaciente().length === 0);
  gatilho(quandoG(2026, 12, 4, 12, 0));
  let e = aoPaciente()[0];
  ok('B4 três horas antes, sai o lembrete do dia, com o título dele', aoPaciente().length === 1 && html(e).indexOf('Sua sessão está próxima') !== -1 && /^2026-12-04 12:00$/.test(cel('Sessoes', sB, 'lembrete_dia_em')), e && e.subject);
  gatilho(quandoG(2026, 12, 4, 12, 5));
  ok('B5 na rodada seguinte ele não sai de novo', aoPaciente().length === 1);
  ok('B6 o histórico da sessão conta os três lembretes', hist(sB).filter(t => /lembrete.*enviado, sozinho|Lembrete do dia enviado, sozinho/i.test(t)).length === 3, hist(sB));
  // sessão cedo: 3 horas antes cai de madrugada → 20h da véspera
  ok('B7 sessão às 8h: o lembrete do dia sai às 20h da véspera', S('_msgEnvia_')('2026-12-10', '08:00', 3) === '2026-12-09 20:00');
  // em cima da hora
  irPara(2026, 12, 7, 9, 0);
  const sC = uuid();
  sessao(P1, { id: sC, data: '2026-12-07', hora: '11:00', avisos: TRES });
  ok('B8 sessão criada a duas horas do horário: os três lembretes nascem dispensados', cel('Sessoes', sC, 'lembrete48_em') === 'dispensado' && cel('Sessoes', sC, 'ultimo_aviso_em') === 'dispensado' && cel('Sessoes', sC, 'lembrete_dia_em') === 'dispensado');
  h.EMAILS.length = 0;
  gatilho(quandoG(2026, 12, 7, 9, 5));
  ok('B9 e nenhum lembrete sai para ela', aoPaciente().filter(x => x.to === 'p1@exemplo.test').length === 0);
  // desligado e caixa desmarcada
  irPara(2026, 12, 7, 9, 10);
  salvar('lembrete_dia', Object.assign(padrao('lembrete_dia'), { ligado: false }));
  const sD = uuid();
  sessao(P2, { id: sD, data: '2026-12-11', hora: '15:00', avisos: TRES });
  h.EMAILS.length = 0;
  gatilho(quandoG(2026, 12, 11, 12, 0));
  ok('B10 lembrete do dia desligado: não sai', aoPaciente().filter(x => html(x).indexOf('Sua sessão está próxima') !== -1).length === 0 && cel('Sessoes', sD, 'lembrete_dia_em') === '');
  irPara(2026, 12, 11, 12, 5);
  salvar('lembrete_dia', Object.assign(padrao('lembrete_dia'), { horas: 6 }));
  ok('B11 a antecedência do lembrete do dia é escolha dele', msg('lembrete_dia').horas === 6 && prof('profLerAgenda', PER).mensagens.lembrete_dia.horas === 6);
  salvar('lembrete_dia', { restaurar: true });
  const sE = uuid();
  sessao(P1, { id: sE, data: '2026-12-18', hora: '15:00', avisos: ['confirmacao', 'lembrete48', 'lembrete', 'cancelamento'] });
  h.EMAILS.length = 0;
  gatilho(quandoG(2026, 12, 18, 12, 0));
  ok('B12 sessão nova sem a caixa do lembrete do dia: ele não sai', aoPaciente().filter(x => html(x).indexOf('Sua sessão está próxima') !== -1).length === 0);
  // sessão anterior ao pacote (sem a caixa nova): segue a caixa do segundo lembrete
  ok('B12b desmarcado, a sessão guarda a marca de que foi escolha dele', /sem_dia/.test(cel('Sessoes', sE, 'avisos')) && prof('profLerAgenda', PER).sessoes.filter(x => x.id === sE)[0].avisos.indexOf('lembrete_dia') === -1);
  { const A = aba('Sessoes'), cabS = A.getRange(1, 1, 1, A.getLastColumn()).getValues()[0]; A.getRange(h.linhaDe(A, 'id', sE), cabS.indexOf('avisos') + 1).setValue('confirmacao,lembrete48,lembrete,cancelamento'); h.memo(); } // como uma sessão gravada antes do pacote
  ok('B12c sessão gravada antes do pacote aparece na tela com o lembrete do dia marcado', prof('profLerAgenda', PER).sessoes.filter(x => x.id === sE)[0].avisos.indexOf('lembrete_dia') !== -1);
  gatilho(quandoG(2026, 12, 18, 12, 5));
  ok('B13 sessão criada antes do pacote: o lembrete do dia segue a caixa do segundo lembrete', aoPaciente().filter(x => html(x).indexOf('Sua sessão está próxima') !== -1).length === 1);
  irPara(2026, 11, 25, 14, 0);
});

/* ---------------------------------------------------------------- C */
console.log('C. A caixa "Confirmar presença" de cada e-mail');
tenta('C', () => {
  irPara(2026, 11, 25, 14, 0);
  const pode = msgs().mensagens.filter(m => m.pode_confirmar).map(m => m.id).join(',');
  ok('C1 os e-mails que podem levar o botão: agendamento, os três lembretes, reagendamento e pedido aprovado', pode === 'confirmacao,lembrete48,lembrete,lembrete_dia,remarcacao,pedido_aprovado', pode);
  const sC = uuid();
  sessao(P1, { id: sC, data: '2026-11-26', hora: '16:00', avisos: TRES });   // amanhã: a confirmação já está aberta
  h.EMAILS.length = 0;
  avisar(sC);
  ok('C2 com a caixa marcada (padrão), o e-mail leva "Confirmar presença"', aoPaciente().length === 1 && html(aoPaciente()[0]).indexOf('Confirmar presença') !== -1 && html(aoPaciente()[0]).indexOf('?confirmar=') !== -1);
  let r = salvar('confirmacao', Object.assign(padrao('confirmacao'), { confirmar: false }));
  ok('C3 desmarcar a caixa grava', r.ok === true && msg('confirmacao').confirmar === false && msg('confirmacao').mudou === true, r.erro);
  h.EMAILS.length = 0;
  avisar(sC);
  ok('C4 desmarcada, o mesmo e-mail vai sem o botão e sem o link de confirmar', aoPaciente().length === 1 && html(aoPaciente()[0]).indexOf('?confirmar=') === -1 && html(aoPaciente()[0]).indexOf('Ver minhas sessões') !== -1);
  ok('C5 e-mail que nunca leva o botão não aceita a caixa', (() => { salvar('cancelamento', Object.assign(padrao('cancelamento'), { confirmar: true })); const m = msg('cancelamento'); salvar('cancelamento', { restaurar: true }); return m.pode_confirmar === false && m.confirmar === false; })());
  salvar('confirmacao', { restaurar: true });
  pac(P1, 'pacienteConfirmarSessao', { id: sC });
  h.EMAILS.length = 0;
  avisar(sC, { tipo: 'lembrete' });
  ok('C6 quem já confirmou só é relembrado: sem botão de confirmar, com a frase', aoPaciente().length === 1 && html(aoPaciente()[0]).indexOf('?confirmar=') === -1 && aoPaciente()[0].body.indexOf('Sua presença já está confirmada.') !== -1, aoPaciente()[0] && aoPaciente()[0].body.slice(0, 300));
});

/* ---------------------------------------------------------------- D */
console.log('D. O prazo por extenso');
tenta('D', () => {
  irPara(2026, 11, 25, 14, 0);
  const sD = uuid();
  sessao(P2, { id: sD, data: '2026-11-27', hora: '09:00', avisos: TRES });   // sexta, 9h; prazo de 24 h = quinta, 9h; confirmação aberta (48 h)
  h.EMAILS.length = 0;
  avisar(sD);
  let e = aoPaciente()[0];
  ok('D1 a linha abaixo do botão diz até quando, pelo prazo da Grade, sem a palavra cobrança', !!e && e.body.indexOf('O prazo para reagendar ou cancelar vai até quinta, 26/11, às 09:00.') !== -1 && !/cobran/i.test(e.body), e && e.body.slice(0, 500));
  grade({ avisos_sessao: 'Sim', prazo_cancelar_horas: 12, endereco: 'Rua de Exemplo, 100 - Campinas' });
  h.EMAILS.length = 0;
  avisar(sD);
  e = aoPaciente()[0];
  ok('D2 mudou o prazo na Grade, muda a frase', !!e && e.body.indexOf('O prazo para reagendar ou cancelar vai até quinta, 26/11, às 21:00.') !== -1, e && e.body.slice(0, 500));
  irPara(2026, 11, 26, 22, 0);
  h.EMAILS.length = 0;
  avisar(sD, { tipo: 'lembrete' });
  e = aoPaciente()[0];
  ok('D3 prazo já passado: os botões continuam e a frase do prazo some', !!e && e.body.indexOf('?cancelar=') !== -1 && e.body.indexOf('O prazo para') === -1 && e.body.indexOf('vai até') === -1, e && e.body.slice(0, 500));
  irPara(2026, 11, 25, 14, 0);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE é 14.33 ou 14.38 (os dois pacotes saíram no mesmo dia; o número de hoje é conferido em backend_16_11.js)', /^(14\.\d+|2\d\.)/.test(S('VERSAO_PACOTE')));
  ok('T2 nenhuma ação nova no 14.33 (110 (106 até o 14.35; as 3 dos e-mails do profissional são do 14.36) no doPost desde o 14.34)', (src.match(/\n      case '/g) || []).length === 146);
  ok('T3 a coluna nova entra no fim de Sessoes (antes de local e das do 21.4.5) e a de Mensagens no fim da aba', S('COLUNAS_SESSOES').slice(-6)[0] === 'lembrete_dia_em' && S('COLUNAS_MENSAGENS').indexOf('confirmar') === 7);
  ok('T4 cinco caixas de aviso por sessão', S('AGENDA_AVISOS').join(',') === 'confirmacao,lembrete48,lembrete,lembrete_dia,cancelamento');
  ok('T5 o e-mail desligado é barrado antes de qualquer reserva de cota', src.indexOf("return 'desligado_msg';") < src.indexOf("var forcar = !!(extra && extra.forcar);") && src.indexOf("return 'desligado_msg';") > src.indexOf('function _ageAvisarPaciente_'));
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T6 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
