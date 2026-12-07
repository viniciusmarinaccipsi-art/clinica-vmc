/* Pacote 14.34 — reagendar e cancelar pelo e-mail: botões e caixas por e-mail, link de cancelar em dois toques, link de reagendar
   (vira pedido), o que o link devolve e o limite de tentativas.
   Blocos: A e-mail e caixas · B cancelar · C reagendar · D segurança e limite · T estrutura.
   Agora simulado: quarta, 25/11/2026, 14:00. Uso: node scripts/testes/backend_14_34.js */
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

const link = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao }, extra || {})); };
const tok = (e, nome) => { const m = new RegExp('\\?' + nome + '=([A-Za-z0-9_.\\-]+)').exec(html(e)); return m ? m[1] : ''; };
const emailDe = (id, dados) => { h.EMAILS.length = 0; avisar(id, dados); return aoPaciente()[0]; };
const semDado = r => { const j = JSON.stringify(r); return !/Paula|Pedro|Primeira|Segundo|exemplo\.test|"sigla"|"nome"|telefone/i.test(j); };

/* ---------------------------------------------------------------- A */
console.log('A. Os botões no e-mail e as caixas de cada e-mail');
let sA = uuid(), eA = null;
tenta('A', () => {
  irPara(2026, 11, 25, 14, 0);
  sessao(P1, { id: sA, data: '2026-12-10', hora: '10:00', modalidade: 'presencial', avisos: TRES });
  eA = emailDe(sA);
  ok('A1 o e-mail do agendamento leva os botões "Reagendar" e "Cancelar"', !!eA && />Reagendar<\/a>/.test(html(eA)) && />Cancelar<\/a>/.test(html(eA)) && !!tok(eA, 'reagendar') && !!tok(eA, 'cancelar'));
  ok('A2 a linha do prazo vem por extenso, sem mandar entrar no sistema e sem a palavra cobrança',
    html(eA).indexOf('O prazo para reagendar ou cancelar vai até quarta, 09/12, às 10:00.') !== -1 && html(eA).indexOf('Para reagendar ou cancelar, entre no COGNIATIVO') === -1 && !/cobran/i.test(html(eA)), html(eA).match(/O prazo[^<]*/));
  ok('A3 a versão em texto do e-mail leva os dois endereços', /Reagendar: https?:\/\/\S+\?reagendar=/.test(eA.body || '') && /Cancelar: https?:\/\/\S+\?cancelar=/.test(eA.body || ''), String(eA.body).slice(0, 400));
  ok('A4 os três links são diferentes entre si', tok(eA, 'reagendar') !== tok(eA, 'cancelar') && tok(eA, 'cancelar') !== tokenDe(sA) && tok(eA, 'reagendar') !== tokenDe(sA));
  const m = id => msg(id);
  ok('A5 padrão das caixas: agendamento, dois lembretes, reagendamento e pedido aprovado com as duas; lembrete do dia sem',
    ['confirmacao', 'lembrete48', 'lembrete', 'remarcacao', 'pedido_aprovado'].every(id => m(id).pode_acoes && m(id).reagendar && m(id).cancelar) &&
    m('lembrete_dia').pode_acoes && !m('lembrete_dia').reagendar && !m('lembrete_dia').cancelar);
  ok('A6 e-mails de cancelamento, pedido recusado e sessões recorrentes não têm as caixas', ['cancelamento', 'pedido_recusado', 'serie'].every(id => m(id).pode_acoes === false && !m(id).reagendar && !m(id).cancelar));
  let r = salvar('confirmacao', Object.assign(padrao('confirmacao'), { reagendar: true, cancelar: false }));
  ok('A7 desmarcar "Cancelar" grava', r.ok === true && m('confirmacao').cancelar === false && m('confirmacao').reagendar === true && cel('Mensagens', 'confirmacao', 'cancelar') === 'Nao', r.erro);
  let e = emailDe(sA);
  ok('A8 o e-mail sai só com "Reagendar", e a frase do prazo acompanha', />Reagendar<\/a>/.test(html(e)) && !/>Cancelar<\/a>/.test(html(e)) && !tok(e, 'cancelar') && html(e).indexOf('O prazo para reagendar vai até') !== -1);
  salvar('confirmacao', Object.assign(padrao('confirmacao'), { reagendar: false, cancelar: false }));
  e = emailDe(sA);
  ok('A9 sem as duas caixas, o e-mail volta a ser o de antes', !tok(e, 'reagendar') && !tok(e, 'cancelar') && !/>Reagendar<\/a>/.test(html(e)) && html(e).indexOf('O prazo para') === -1);
  salvar('confirmacao', padrao('confirmacao')); // tela antiga: não manda as caixas
  ok('A10 quem salva sem mandar as caixas fica com o padrão do e-mail', m('confirmacao').reagendar === true && m('confirmacao').cancelar === true && cel('Mensagens', 'confirmacao', 'reagendar') === '');
  salvar('confirmacao', { restaurar: true });
  salvar('lembrete_dia', Object.assign(padrao('lembrete_dia'), { reagendar: true, cancelar: true }));
  ok('A11 o lembrete do dia aceita as caixas quando ele marca', m('lembrete_dia').reagendar === true && m('lembrete_dia').cancelar === true);
  salvar('lembrete_dia', { restaurar: true });
  // lembrete automático leva os botões
  const sL = uuid();
  sessao(P2, { id: sL, data: '2026-12-04', hora: '15:00', avisos: TRES });
  h.EMAILS.length = 0;
  gatilho(quandoG(2026, 12, 2, 15, 0));
  e = aoPaciente()[0];
  ok('A12 o lembrete de 48 horas, sozinho, leva "Confirmar presença", "Reagendar" e "Cancelar"', !!e && /Confirmar presença/.test(html(e)) && !!tok(e, 'confirmar') && !!tok(e, 'reagendar') && !!tok(e, 'cancelar'));
  gatilho(quandoG(2026, 12, 2, 20, 0));
  h.EMAILS.length = 0;
  gatilho(quandoG(2026, 12, 4, 12, 0));
  e = aoPaciente()[0];
  ok('A13 o lembrete do dia, por padrão, vai sem "Reagendar" e sem "Cancelar"', !!e && html(e).indexOf('Sua sessão está próxima') !== -1 && !tok(e, 'reagendar') && !tok(e, 'cancelar'));
  irPara(2026, 11, 25, 14, 0);
  prof('profCancelarSessao', { id: sL, opcoes: { quem: 'profissional' }, periodo: PER });
  e = emailDe(sL, { tipo: 'cancelamento' });
  ok('A14 o e-mail de cancelamento não leva botão de reagendar nem de cancelar', !!e && !tok(e, 'reagendar') && !tok(e, 'cancelar'));
});

/* ---------------------------------------------------------------- B */
console.log('B. Cancelar pelo link, em dois toques');
tenta('B', () => {
  irPara(2026, 11, 25, 14, 0);
  const t = tok(eA, 'cancelar');
  let r = link('cancelarSessaoPorLink', { t: t });
  ok('B1 o primeiro toque só mostra: dia, hora, modalidade e o prazo — nem o endereço vai', r.ok === true && r.passo === 'ver' && r.sessao.data === '2026-12-10' && r.sessao.hora === '10:00' && r.sessao.modalidade === 'presencial' &&
    r.sessao.no_prazo === true && r.sessao.cobra_fora === false && r.antecedencia_horas === 24 && Object.keys(r.sessao).sort().join(',') === 'cobra_fora,data,hora,id,modalidade,no_prazo' && !/Rua de Exemplo/.test(JSON.stringify(r)), r);
  ok('B2 nada foi gravado no primeiro toque', estadoDe(sA).estado === 'agendada' && estadoDe(sA).cancelada_em === '');
  ok('B3 a resposta não traz nome, e-mail nem sigla', semDado(r), r);
  h.EMAILS.length = 0;
  r = link('cancelarSessaoPorLink', { t: t, confirmar: true });
  ok('B4 o segundo toque cancela', r.ok === true && r.cancelada === true && r.data === '2026-12-10' && r.hora === '10:00' && r.no_prazo === true && r.cobrada === false && semDado(r), r);
  ok('B5 na planilha: cancelada pelo paciente, dentro do prazo, sem cobrança, com a hora', estadoDe(sA).estado === 'cancelada' && cel('Sessoes', sA, 'cancelada_por') === 'paciente' && cel('Sessoes', sA, 'cancel_no_prazo') === 'Sim' &&
    estadoDe(sA).cobrada !== 'Sim' && /^2026-11-25 14:00/.test(estadoDe(sA).cancelada_em), estadoDe(sA));
  ok('B6 o profissional é avisado do cancelamento', h.EMAILS.filter(x => x.to === DONO && /cancelou a sessão de 10\/12 às 10:00/.test(String(x.htmlBody))).length === 1, h.EMAILS.map(x => x.to));
  ok('B7 o histórico da sessão registra que foi o paciente', hist(sA).some(t2 => /paciente/i.test(t2) && /cancel/i.test(t2)), hist(sA));
  r = link('cancelarSessaoPorLink', { t: t, confirmar: true });
  ok('B8 tocar de novo não cancela duas vezes: a página diz que já está cancelada', r.ok === true && r.ja_cancelada === true);
  // fora do prazo
  irPara(2026, 12, 14, 10, 0);
  const sF = uuid();
  sessao(P1, { id: sF, data: '2026-12-15', hora: '09:00', avisos: TRES }); // 23 horas antes
  const eF = emailDe(sF);
  ok('B9 fora do prazo, o e-mail leva os botões e não leva a frase do prazo', !!tok(eF, 'cancelar') && html(eF).indexOf('O prazo para') === -1, html(eF).match(/O prazo[^<]*/));
  r = link('cancelarSessaoPorLink', { t: tok(eF, 'cancelar') });
  ok('B10 fora do prazo, o primeiro toque avisa que a sessão continua cobrada', r.ok === true && r.sessao.no_prazo === false && r.sessao.cobra_fora === true, r.sessao);
  r = link('cancelarSessaoPorLink', { t: tok(eF, 'cancelar'), confirmar: true });
  ok('B11 e o cancelamento segue a política: cobrada', r.ok === true && r.cancelada === true && r.cobrada === true && estadoDe(sF).cobrada === 'Sim' && cel('Sessoes', sF, 'cancel_no_prazo') === 'Nao', estadoDe(sF));
  // sessão que já começou
  const sG = uuid();
  sessao(P2, { id: sG, data: '2026-12-16', hora: '09:00', avisos: TRES });
  const eG = emailDe(sG);
  irPara(2026, 12, 16, 9, 5);
  r = link('cancelarSessaoPorLink', { t: tok(eG, 'cancelar') });
  ok('B12 depois que a sessão começa, o link não vale mais', r.ok === false && r.codigo === 'vencido' && estadoDe(sG).estado === 'agendada', r);
  r = link('reagendarSessaoPorLink', { t: tok(eG, 'reagendar') });
  ok('B13 e o de reagendar também não', r.ok === false && r.codigo === 'vencido', r);
});

/* ---------------------------------------------------------------- C */
console.log('C. Reagendar pelo link');
tenta('C', () => {
  irPara(2026, 11, 26, 9, 0);
  const sR = uuid();
  sessao(P2, { id: sR, data: '2026-12-17', hora: '10:00', modalidade: 'online', avisos: TRES }); // quinta
  const eR = emailDe(sR), t = tok(eR, 'reagendar');
  let r = link('reagendarSessaoPorLink', { t: t, de: '2026-12-14' });
  ok('C1 a página recebe a sessão e os horários livres da semana pedida', r.ok === true && r.passo === 'ver' && r.sessao.data === '2026-12-17' && r.sessao.hora === '10:00' && Array.isArray(r.livres) && r.livres.length > 0 &&
    r.de === '2026-12-14' && r.livres.every(x => x.data >= '2026-12-14' && x.data <= '2026-12-20'), { de: r.de, n: (r.livres || []).length, erro: r.erro });
  ok('C2 o horário da própria sessão não aparece como livre', !r.livres.some(x => x.data === '2026-12-17' && x.hora === '10:00'));
  ok('C3 a resposta não traz nome, e-mail, sigla nem nada sobre cobrança', semDado(r) && r.sessao.cobra_fora === false && !/cobran/i.test(JSON.stringify(r)), Object.keys(r));
  ok('C4 nada foi gravado ao abrir', estadoDe(sR).estado === 'agendada' && aba('Pedidos_Agenda').getLastRow() >= 1);
  const antes = aba('Pedidos_Agenda').getLastRow();
  const idP = uuid();
  h.EMAILS.length = 0;
  r = link('reagendarSessaoPorLink', { t: t, dados: { id: idP, data: '2026-12-18', hora: '11:00' } });
  ok('C5 escolher um horário livre vira pedido', r.ok === true && r.pedido === true && semDado(r), r);
  ok('C6 na planilha: pedido pendente de reagendar, para o horário escolhido, e a sessão cancelada na hora', aba('Pedidos_Agenda').getLastRow() === antes + 1 && cel('Pedidos_Agenda', idP, 'tipo') === 'remarcar' &&
    cel('Pedidos_Agenda', idP, 'estado') === 'pendente' && cel('Pedidos_Agenda', idP, 'data') === '2026-12-18' && cel('Pedidos_Agenda', idP, 'hora') === '11:00' && cel('Pedidos_Agenda', idP, 'sessao_id') === sR &&
    estadoDe(sR).estado === 'cancelada' && cel('Sessoes', sR, 'cancelada_por') === 'paciente');
  ok('C7 o profissional é avisado do pedido', h.EMAILS.filter(x => x.to === DONO && /pediu reagendamento de 17\/12 às 10:00 para 18\/12 às 11:00/.test(String(x.htmlBody))).length === 1, h.EMAILS.map(x => String(x.htmlBody).match(/pediu[^<]*/)));
  r = link('reagendarSessaoPorLink', { t: t, dados: { id: idP, data: '2026-12-18', hora: '11:00' } });
  ok('C8 o mesmo envio de novo não cria outro pedido', r.ok === true && r.pedido === true && r.duplicado === true && aba('Pedidos_Agenda').getLastRow() === antes + 1, r);
  r = link('reagendarSessaoPorLink', { t: t });
  ok('C9 abrir o link de novo diz que o pedido já foi feito', r.ok === true && r.ja_pedido === true && !r.livres, r);
  r = link('cancelarSessaoPorLink', { t: tok(eR, 'cancelar') });
  ok('C10 o link de cancelar da mesma sessão mostra que ela já está cancelada', r.ok === true && r.ja_cancelada === true, r);
  // o profissional aprova: a sessão nova nasce pelo caminho de sempre
  const dec = prof('profDecidirPedido', { id: idP, aprovar: true, periodo: PER });
  ok('C11 o pedido feito pelo link é aprovado como qualquer outro', dec.ok === true && cel('Pedidos_Agenda', idP, 'estado') === 'aprovado', dec.erro);
  // horário que deixou de estar livre
  const sO = uuid();
  sessao(P1, { id: sO, data: '2026-12-21', hora: '10:00', avisos: TRES });
  const eO = emailDe(sO);
  r = link('reagendarSessaoPorLink', { t: tok(eO, 'reagendar'), dados: { id: uuid(), data: '2026-12-18', hora: '11:00' } });
  ok('C12 horário que acabou de ser ocupado: a página avisa e nada muda', r.ok === false && r.codigo === 'ocupado' && estadoDe(sO).estado === 'agendada', r);
  // dia e hora preferidos
  const idQ = uuid();
  r = link('reagendarSessaoPorLink', { t: tok(eO, 'reagendar'), dados: { id: idQ, data: '2026-12-26', hora: '07:00', preferido: true, sugestao: 'De manhã cedo' } });
  ok('C13 "nenhum horário serve": o dia e a hora preferidos viram pedido', r.ok === true && r.pedido === true && cel('Pedidos_Agenda', idQ, 'data') === '2026-12-26' && cel('Pedidos_Agenda', idQ, 'sugestao') === 'De manhã cedo' && estadoDe(sO).estado === 'cancelada', r);
  // sugestões do 14.29
  const sS = uuid();
  sessao(P1, { id: sS, data: '2026-12-22', hora: '10:00', avisos: TRES });
  const eS = emailDe(sS);
  h.memo(); h.post({ acao: 'profEditarPaciente', token: tokProf(), sigla: P1, dados: { frequencia: 'semanal' } });
  r = link('reagendarSessaoPorLink', { t: tok(eS, 'reagendar') });
  ok('C14 a página recebe as sugestões da janela do paciente', r.ok === true && Array.isArray(r.sugeridos), { sug: (r.sugeridos || []).length, janela: r.janela_dias });
});

/* ---------------------------------------------------------------- D */
console.log('D. O que cada link pode fazer e o limite de tentativas');
tenta('D', () => {
  irPara(2026, 11, 27, 9, 0);
  CACHE.clear();
  const sD = uuid();
  sessao(P2, { id: sD, data: '2026-12-23', hora: '14:00', avisos: TRES });
  const e = emailDe(sD), tc = tok(e, 'cancelar'), tr = tok(e, 'reagendar'), tf = tokenDe(sD);
  let r = link('cancelarSessaoPorLink', { t: tf, confirmar: true });
  ok('D1 o link de confirmar não cancela', r.ok === false && r.codigo === 'vencido' && estadoDe(sD).estado === 'agendada', r);
  r = link('cancelarSessaoPorLink', { t: tr, confirmar: true });
  ok('D2 o link de reagendar não cancela', r.ok === false && r.codigo === 'vencido' && estadoDe(sD).estado === 'agendada');
  r = link('reagendarSessaoPorLink', { t: tc, dados: { id: uuid(), data: '2026-12-24', hora: '09:00' } });
  ok('D3 o link de cancelar não reagenda', r.ok === false && r.codigo === 'vencido' && estadoDe(sD).estado === 'agendada');
  r = pub({ t: tc });
  ok('D4 o link de cancelar não confirma', r.ok === false && estadoDe(sD).confirmada_em === '');
  const errado = tc.slice(0, -4) + (tc.slice(-4) === 'aaaa' ? 'bbbb' : 'aaaa');
  r = link('cancelarSessaoPorLink', { t: errado, confirmar: true });
  ok('D5 link com a assinatura mexida não vale', r.ok === false && r.codigo === 'vencido' && estadoDe(sD).estado === 'agendada');
  r = link('cancelarSessaoPorLink', {});
  ok('D6 sem link, não vale', r.ok === false);
  // outro paciente: o link só alcança a própria sessão
  const sX = uuid();
  sessao(P1, { id: sX, data: '2026-12-23', hora: '16:00', avisos: TRES });
  r = link('reagendarSessaoPorLink', { t: tr, dados: { id: uuid(), data: '2026-12-23', hora: '16:00' } });
  ok('D7 o link de um paciente não mexe na sessão de outro (o horário ocupado só é recusado)', r.ok === false && estadoDe(sX).estado === 'agendada' && estadoDe(sD).estado === 'agendada', r);
  // limite de tokens errados
  CACHE.clear();
  let ultimo = null;
  for (let i = 0; i < 20; i++) ultimo = link('cancelarSessaoPorLink', { t: errado });
  ok('D8 até vinte links errados em dez minutos: a resposta é a de link que não vale', ultimo.codigo === 'vencido', ultimo);
  ultimo = link('cancelarSessaoPorLink', { t: errado });
  ok('D9 no seguinte, a resposta é "muitas tentativas"', ultimo.ok === false && ultimo.codigo === 'muitas', ultimo);
  r = link('cancelarSessaoPorLink', { t: tc });
  ok('D10 quem tem o link certo continua entrando', r.ok === true && r.passo === 'ver', r);
  // limite de usos de um link certo
  CACHE.clear();
  for (let i = 0; i < 40; i++) ultimo = link('reagendarSessaoPorLink', { t: tr });
  ok('D11 um link certo abre quarenta vezes em dez minutos', ultimo.ok === true && ultimo.passo === 'ver', ultimo && ultimo.codigo);
  ultimo = link('reagendarSessaoPorLink', { t: tr });
  ok('D12 na seguinte, "muitas tentativas" — e nada é gravado', ultimo.ok === false && ultimo.codigo === 'muitas' && estadoDe(sD).estado === 'agendada', ultimo);
  CACHE.clear();
  // paciente desativado: o link deixa de valer, para ver e para gravar
  const linP2 = h.linhaDe(h.abaPac, 'sigla', P2), colAtivo = h.cab(h.abaPac).indexOf('ativo') + 1, eraAtivo = h.celula(h.abaPac, linP2, 'ativo');
  h.abaPac.getRange(linP2, colAtivo).setValue('Nao'); h.memo(); CACHE.clear();
  r = link('cancelarSessaoPorLink', { t: tc, confirmar: true });
  const r2 = link('reagendarSessaoPorLink', { t: tr });
  ok('D14 paciente desativado: os links de cancelar e de reagendar não valem mais', r.ok === false && r.codigo === 'vencido' && r2.ok === false && r2.codigo === 'vencido' && estadoDe(sD).estado === 'agendada', [r, r2]);
  h.abaPac.getRange(linP2, colAtivo).setValue(eraAtivo); h.memo(); CACHE.clear();
  r = link('cancelarSessaoPorLink', { t: tc });
  ok('D15 reativado, o link volta a valer', r.ok === true && r.passo === 'ver', r);
  // texto qualquer
  r = link('cancelarSessaoPorLink', { t: 'x.y' });
  ok('D13 texto qualquer no lugar do link não derruba o servidor', r.ok === false);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE do 14.34 ou de um pacote publicado depois (o número de hoje é conferido em backend_16_11.js)', /^(14\.\d+|2\d\.)/.test(S('VERSAO_PACOTE')));
  ok('T2 duas ações novas: 110 (106 até o 14.35; as 3 dos e-mails do profissional são do 14.36) no doPost', (src.match(/\n      case '/g) || []).length === 110, (src.match(/\n      case '/g) || []).length);
  ok('T3 as duas são públicas e rodam dentro da trava', ['cancelarSessaoPorLink', 'reagendarSessaoPorLink'].every(a => S('ACOES_PUBLICAS').indexOf(a) !== -1 && S('ACOES_COM_TRAVA').indexOf(a) !== -1));
  ok('T4 as colunas novas entram no fim de Mensagens', S('COLUNAS_MENSAGENS').slice(8, 10).join(',') === 'reagendar,cancelar'); // 14.36.1: depois delas veio `avisar_dias`
  ok('T5 a ação vai assinada no token: os três começam diferente', S('_ageTokenLink_')('conf', 'A', 'B') !== S('_ageTokenLink_')('canc', 'A', 'B') && S('_ageTokenLink_')('canc', 'A', 'B') !== S('_ageTokenLink_')('reag', 'A', 'B') &&
    S('_ageTokenConfirmar_')('A', 'B') === S('_ageTokenLink_')('conf', 'A', 'B'));
  ok('T6 as duas ações novas reaproveitam o caminho do paciente (nenhuma regra de cancelar ou pedir copiada)', /function cancelarSessaoPorLink[\s\S]{0,1400}pacienteCancelarSessao\(/.test(src) && /function reagendarSessaoPorLink[\s\S]{0,2200}pacientePedirAgenda\(/.test(src));
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T7 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
