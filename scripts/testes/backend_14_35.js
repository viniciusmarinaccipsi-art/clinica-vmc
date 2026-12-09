/* Pacote 14.35 — convite de agenda: o e-mail de sessão que sai pela conta conectada vai no formato de convite
   (iCalendar REQUEST / CANCEL), todo e-mail de uma sessão leva o convite daquela sessão, e quem não manda convite
   continua com o arquivo em anexo. Blocos: A sem convite · B convite · C a mesma sessão ao longo do tempo · D recorrentes ·
   E dono do script · M a mensagem · T estrutura. Google de mentira (permissão, token, Calendar e Gmail).
   Uso: node scripts/testes/backend_14_35.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { decodificar, fetchComGmail } = require('./_gmail_de_mentira.js');
const GMAIL = [];

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 10, 25, 14, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}
const irPara = (ano, mes, dia, hh, mm) => { AGORA = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('RESULTADO: FALHA — não achei o fim do arnês'); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
av("AGENDAR_ULTIMO_PADRAO = '24s'"); // 14.20: esta suíte pede horários a semanas de distância; o padrão de quem nunca escolheu é uma semana
const logServidor = [];
console.error = (...a) => { logServidor.push(a.map(String).join(' ')); };
const CACHE = new Map();
const cacheObj = { get: k => (CACHE.has(k) ? CACHE.get(k) : null), getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); }, putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); }, remove: k => { CACHE.delete(k); }, removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); } };
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.HtmlService = { createHtmlOutput: html => ({ html: html, titulo: '', setTitle(t) { this.titulo = t; return this; } }) };

// ---------- Google de mentira: permissão (OAuth), token e Calendar, uma "conta" por token ----------
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const G = { chamadas: [], contas: {}, seq: 0, revogados: [], caidos: [], scriptToken: 0, gmailFora: false, calAntes: 0 };
const conta = nome => (G.contas[nome] = G.contas[nome] || { agendas: [], eventos: {}, ocupado: [] });
let DONO = 'dono@exemplo.test';
global.Session = { getEffectiveUser: () => ({ getEmail: () => DONO }) };
global.ScriptApp.getOAuthToken = () => { G.scriptToken++; return 'tok'; };
const resp = (codigo, dados) => ({ getResponseCode: () => codigo, getContentText: () => JSON.stringify(dados === undefined ? {} : dados) });
const fetchCalendar = (url, o) => {
  const u0 = String(url), metodo = String((o && o.method) || 'get').toLowerCase();
  if (u0 === 'https://oauth2.googleapis.com/token') {
    const p = o.payload || {};
    G.chamadas.push({ metodo, u: '/token', tipo: p.grant_type, segredo: p.client_secret, cliente: p.client_id, redirect: p.redirect_uri });
    if (p.grant_type === 'authorization_code') {
      const m = /^cod:([^:]+):([aeo]*)$/.exec(String(p.code));
      if (!m) return resp(400, { error: 'invalid_grant' });
      return resp(200, { access_token: 'at-' + m[1] + '-' + (++G.seq), refresh_token: 'rt-' + m[1] + '-' + G.seq, expires_in: 3600,
        scope: 'openid https://www.googleapis.com/auth/userinfo.email' + (m[2].indexOf('a') !== -1 ? ' https://www.googleapis.com/auth/calendar.app.created' : '') + (m[2].indexOf('e') !== -1 ? ' https://www.googleapis.com/auth/gmail.send' : '') + (m[2].indexOf('o') !== -1 ? ' https://www.googleapis.com/auth/calendar.freebusy' : ''),
        id_token: 'cab.' + b64u({ email: m[1], sub: '1' }) + '.assin' });
    }
    if (p.grant_type === 'refresh_token') {
      if (G.revogados.indexOf(p.refresh_token) !== -1 || G.caidos.indexOf(p.refresh_token) !== -1) return resp(400, { error: 'invalid_grant' });
      const m2 = /^rt-(.+)-\d+$/.exec(String(p.refresh_token));
      return m2 ? resp(200, { access_token: 'at-' + m2[1] + '-' + (++G.seq), expires_in: 3600 }) : resp(400, { error: 'invalid_grant' });
    }
    return resp(400, { error: 'unsupported_grant_type' });
  }
  if (u0 === 'https://oauth2.googleapis.com/revoke') { G.chamadas.push({ metodo, u: '/revoke' }); G.revogados.push(o.payload.token); return resp(200, {}); }
  const u = u0.replace('https://www.googleapis.com/calendar/v3', '');
  const bearer = String((o && o.headers && o.headers.Authorization) || '').replace(/^Bearer /, '');
  const mt = /^at-(.+)-\d+$/.exec(bearer);
  const quem = bearer === 'tok' ? 'SCRIPT' : (mt ? mt[1] : '');
  const corpo = o && o.payload ? JSON.parse(o.payload) : null;
  G.chamadas.push({ metodo, u, corpo, quem });
  if (!quem) return resp(401, { error: { status: 'UNAUTHENTICATED' } });
  const c = conta(quem);
  if (metodo === 'get' && u.indexOf('/users/me/calendarList') === 0) return quem === 'SCRIPT' ? resp(200, { items: c.agendas }) : resp(403, { error: { status: 'PERMISSION_DENIED' } });
  if (metodo === 'post' && u === '/calendars') { const a = { id: 'cal' + (++G.seq), summary: corpo.summary }; c.agendas.push(a); c.eventos[a.id] = {}; return resp(200, a); }
  if (metodo === 'post' && u === '/freeBusy') return resp(200, { calendars: { primary: { busy: c.ocupado } } });
  const m = u.match(/^\/calendars\/([^/]+)\/events(?:\/([^?]+))?/);
  if (m) {
    const evs = c.eventos[decodeURIComponent(m[1])];
    if (!evs) return resp(404, {});
    if (metodo === 'post') { const id = 'ev' + (++G.seq); const ev = Object.assign({}, corpo, { id }); if (corpo.conferenceData && corpo.conferenceData.createRequest) ev.hangoutLink = 'https://meet.google.com/sala-' + G.seq; evs[id] = ev; return resp(200, ev); }
    if (metodo === 'get' && !m[2]) return resp(200, { items: Object.keys(evs).map(k => ({ id: k, status: evs[k].status })) }); // 14.11: a lista dos eventos (evento apagado volta)
    const id = decodeURIComponent(m[2] || '');
    if (!evs[id]) return resp(404, {});
    if (metodo === 'delete') { delete evs[id]; return resp(204, null); }
    if (metodo === 'patch') { Object.assign(evs[id], corpo); return resp(200, evs[id]); }
  }
  return resp(400, {});
};
global.UrlFetchApp = { fetch: fetchComGmail(GMAIL, fetchCalendar, { recusar: () => G.gmailFora }) };
const eventosDe = nome => [].concat.apply([], Object.keys(conta(nome).eventos).map(k => Object.values(conta(nome).eventos[k])));
const doCalendar = () => G.chamadas.filter(c => c.u !== '/token' && c.u !== '/revoke');

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, ctrl: ctrl, EMAILS: EMAILS, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS })');
const S = nome => av(nome);
av('CONFIRMAR_ABRE_PADRAO = 100000'); // 14.26.1: esta suíte confirma a presença com muita antecedência (regra de antes); a janela de 48 horas é provada em backend_14_26_1.js
av('MSG_PADRAO.lembrete.horas = 24'); // 14.30: esta suíte foi escrita com o segundo lembrete 24 horas antes; o padrão passou a 36 (provado em backend_14_30.js)
av('AGE_EMAIL_AUTOMATICO = true'); // 14.13: esta suíte confere o conteúdo dos e-mails pelo caminho de antes (envio na própria gravação); em produção a chave é false
let falhas = 0, passo = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 700) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sigla => h.cracha('paciente', sigla, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sigla), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const pac = (sigla, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sigla) }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const aba = nome => h.ctrl.getSheetByName(nome);
const cel = (nomeAba, id, col) => h.celula(aba(nomeAba), h.linhaDe(aba(nomeAba), 'id', id), col);
const PER = { de: '2026-11-20', ate: '2026-12-31' };
const sessao = (sigla, d) => prof('profSalvarSessao', { periodo: PER, dados: Object.assign({ id: uuid(), sigla: sigla, data: '2026-12-02', hora: '10:00', duracao_min: 60, modalidade: 'presencial', valor: '', notas: '', avisos: [] }, d || {}) });
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));
const grade = cfg => prof('profSalvarGrade', { config: Object.assign({ duracao_slot_min: 60, antecedencia_min_horas: 24 }, cfg || {}), grade: GRADE });
const cfg = () => prof('profLerGrade').config;
const externa = () => prof('profLerAgenda', PER).agenda_externa;
const gatilho = () => { h.memo(); return S('enviarLembretes_')(); };
const VOLTA = 'https://viniciusmarinaccipsi-art.github.io/clinica-vmc/conectar.html'; // 14.8.1: a página do site, não mais o /exec
const volta = par => { h.memo(); return h.post(Object.assign({ acao: 'concluirConexaoAgenda' }, par)); }; // sem crachá: quem protege é o state
const estadoDa = url => decodeURIComponent((/[?&]state=([^&]+)/.exec(url) || [])[1] || '');
const par = url => { const o = {}; String(url).split('?')[1].split('&').forEach(kv => { const i = kv.indexOf('='); o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); }); return o; };
const livres = (sigla, de) => pac(sigla, 'lerHorariosLivres', { de: de }).livres.map(x => x.data + ' ' + x.hora);

const P1 = novo('Paula Primeira', 'p1@exemplo.test');
const P2 = novo('Pedro Segundo', 'p2@exemplo.test');
grade({ avisos_sessao: 'Sim' });
h.PROPS.GOOGLE_OAUTH_CLIENT_ID = 'cliente-1.apps.exemplo';
h.PROPS.GOOGLE_OAUTH_CLIENT_SECRET = 'SEGREDO-DE-TESTE';
const FRASE = 'Para enviar e-mails aos seus pacientes, conecte a sua conta do Google na Agenda.';
const CONTA = 'paula.consultorio@gmail.test';
const zera = () => { h.EMAILS.length = 0; GMAIL.length = 0; };
const lista = () => prof('profListarPacientes');
const aSessao = (sigla, d) => sessao(sigla, Object.assign({ avisos: ['confirmacao', 'lembrete', 'cancelamento'] }, d || {}));
const conectar = como => { const r = prof('profAgendaConectar', { periodo: PER }); return volta({ state: par(r.url).state, code: 'cod:' + CONTA + ':' + como }); };
const linksDe = sigla => S('_abaTokens_')().getDataRange().getValues().filter(l => l.indexOf(sigla) !== -1).length;

av('AGE_EMAIL_AUTOMATICO = false'); // como em produção: o e-mail de criar, mudar e cancelar só sai com o clique
av('MSG_PADRAO.lembrete.horas = 36');
av('CONFIRMAR_ABRE_PADRAO = 48');
const html = e => String(e.htmlBody || '');
const blobAntigo = global.Utilities.newBlob;
global.Utilities.newBlob = (dados, tipo, nome) => (typeof dados === 'string' ? { texto: dados, tipo: tipo, nome: nome } : blobAntigo(dados, tipo, nome)); // o anexo do MailApp, legível pela prova
const avisar = (id, dados) => prof('profAvisarSessao', { id: id, dados: dados || {} });
const convite = m => (m.anexos || []).filter(a => a.tipo === 'text/calendar' && a.nome === '')[0] || null;      // a parte que faz o e-mail ser um convite
const arquivo = m => (m.anexos || []).filter(a => a.nome === 'invite.ics')[0] || null;
const campo = (ics, nome) => { const m = new RegExp('^' + nome + '[;:]([^\\r\\n]*(?:\\r\\n [^\\r\\n]*)*)', 'm').exec(String(ics).replace(/\r?\n/g, '\r\n')); return m ? m[1].replace(/\r\n /g, '') : ''; };
const nEventos = ics => (String(ics).match(/BEGIN:VEVENT/g) || []).length;
const TRES = ['confirmacao', 'lembrete48', 'lembrete', 'lembrete_dia', 'cancelamento'];
const FRASE1 = "Na primeira vez, toque em 'Adicionar à agenda' para a sessão entrar no seu calendário. As próximas sessões entrarão de forma automática.";
const gat = (a, m, d, hh, mm) => { irPara(a, m, d, hh, mm); h.memo(); return S('enviarLembretes_')(new Real(a, m - 1, d, hh, mm || 0, 0)); };
grade({ avisos_sessao: 'Sim', prazo_cancelar_horas: 24, endereco: 'Rua de Exemplo, 100 - Campinas' });

/* ---------------------------------------------------------------- A */
console.log('A. Quem não manda convite continua como antes');
tenta('A', () => {
  DONO = 'np@exemplo.test'; h.memo();                       // a profissional é a dona do script e não conectou conta nenhuma
  zera();
  const sA = uuid();
  sessao(P1, { id: sA, data: '2026-12-09', hora: '16:00', avisos: TRES });
  let r = avisar(sA);
  const e = h.EMAILS[0];
  ok('A1 dono sem conta conectada: o e-mail sai pelo script, com o arquivo sessao.ics em anexo, como sempre', r.enviado === true && h.EMAILS.length === 1 && GMAIL.length === 0 && (e.attachments || []).length === 1, [r, h.EMAILS.length, GMAIL.length]);
  ok('A2 e sem a frase da primeira vez (não há convite)', html(e).indexOf('Adicionar à agenda') === -1 && String(e.body).indexOf('Adicionar à agenda') === -1);
  ok('A3 o arquivo continua no formato de antes (PUBLISH, sem organizador)', (() => { const t = String(e.attachments[0].texto || ''); return t.indexOf('METHOD:PUBLISH') !== -1 && t.indexOf('ORGANIZER') === -1 && t.indexOf('ATTENDEE') === -1; })(), e.attachments && Object.keys(e.attachments[0]));
  DONO = 'dono@exemplo.test'; h.memo();
});

/* ---------------------------------------------------------------- B */
console.log('B. Conta conectada com a permissão de enviar: o e-mail vai como convite');
let sB = uuid(), icsB = '';
tenta('B', () => {
  const c = conectar('ae');
  ok('B0 a conta foi conectada com agenda e e-mails', c.ok === true && externa().email === true, c);
  zera();
  irPara(2026, 11, 25, 14, 0);
  sessao(P1, { id: sB, data: '2026-12-10', hora: '10:00', modalidade: 'presencial', avisos: TRES });
  const r = avisar(sB);
  const m = GMAIL[0];
  ok('B1 o e-mail do agendamento sai pela conta conectada', r.enviado === true && GMAIL.length === 1 && h.EMAILS.length === 0 && m.to === 'p1@exemplo.test' && m.de === CONTA, [r, GMAIL.length]);
  const cv = m && convite(m), aq = m && arquivo(m);
  icsB = cv ? cv.texto : '';
  ok('B2 leva a parte de convite (text/calendar com method=REQUEST) e o arquivo invite.ics, com o mesmo conteúdo', !!cv && !!aq && cv.texto === aq.texto && m.mime.indexOf('Content-Type: text/calendar; charset=UTF-8; method=REQUEST') !== -1 && aq.tipo === 'application/ics', m && m.anexos.map(a => a.tipo + '|' + a.nome));
  ok('B3 o convite: REQUEST, um evento, a identificação da sessão, dia e hora em UTC', icsB.indexOf('METHOD:REQUEST') !== -1 && nEventos(icsB) === 1 && campo(icsB, 'UID') === sB + '@cogniativo' &&
    campo(icsB, 'DTSTART') === '20261210T130000Z' && campo(icsB, 'DTEND') === '20261210T140000Z' && campo(icsB, 'STATUS') === 'CONFIRMED', [campo(icsB, 'UID'), campo(icsB, 'DTSTART')]);
  ok('B4 quem organiza é a conta que envia; o único convidado é o paciente, sem pedir resposta', /^CN=Dra\. Nova de Prova:mailto:paula\.consultorio@gmail\.test$/.test(campo(icsB, 'ORGANIZER')) &&
    /RSVP=FALSE:mailto:p1@exemplo\.test$/.test(campo(icsB, 'ATTENDEE')) && (icsB.match(/ATTENDEE/g) || []).length === 1, [campo(icsB, 'ORGANIZER'), campo(icsB, 'ATTENDEE')]);
  ok('B5 o evento é o de sempre: título neutro, local e descrição; nenhum nome de paciente', campo(icsB, 'SUMMARY') === 'Sessão com Dra. Nova de Prova' && /Rua de Exemplo/.test(campo(icsB, 'LOCATION')) &&
    campo(icsB, 'DESCRIPTION') === 'Sessão presencial.' && !/Paula|Primeira/.test(icsB), [campo(icsB, 'SUMMARY'), campo(icsB, 'DESCRIPTION')]);
  ok('B6 o corpo do e-mail continua inteiro: texto, HTML, logo embutido e os botões do 14.34', m.body.indexOf('quinta, 10/12/2026, às 10:00 (Presencial)') !== -1 && m.htmlBody.indexOf('cid:logo') !== -1 && m.logo === true &&
    m.htmlBody.indexOf('?reagendar=') !== -1 && m.htmlBody.indexOf('?cancelar=') !== -1, [m.logo, m.htmlBody.length]);
  ok('B7 o e-mail do agendamento leva a frase da primeira vez, no texto e no HTML', m.body.indexOf(FRASE1) !== -1 && m.htmlBody.indexOf('Na primeira vez, toque em') !== -1);
  ok('B8 linhas do convite com 75 caracteres ou menos e terminadas em CRLF', icsB.split('\r\n').every(l => l.length <= 75) && /\r\n$/.test(icsB) && icsB.replace(/\r\n/g, '').indexOf('\n') === -1);
  ok('B9 cabeçalho só com From, To, Subject, MIME-Version e Content-Type; nenhuma linha longa', JSON.stringify(m.cabecalhos) === JSON.stringify(['From', 'To', 'Subject', 'MIME-Version', 'Content-Type']) && !m.linhaLonga, m.cabecalhos);
});

/* ---------------------------------------------------------------- C */
console.log('C. A mesma sessão ao longo do tempo: lembretes, reagendamento e cancelamento');
tenta('C', () => {
  const seqB = Number(campo(icsB, 'SEQUENCE'));
  zera();
  gat(2026, 12, 8, 10, 0);                                   // 48 horas antes
  let m = GMAIL.filter(x => x.to === 'p1@exemplo.test' && convite(x) && campo(convite(x).texto, 'UID') === sB + '@cogniativo')[0], cv = m && convite(m);
  ok('C1 o lembrete de 48 horas, sozinho, também leva o convite da sessão, com a mesma identificação', !!cv && campo(cv.texto, 'UID') === sB + '@cogniativo' && cv.texto.indexOf('METHOD:REQUEST') !== -1 && nEventos(cv.texto) === 1, m && m.subject);
  ok('C2 a versão do convite só cresce (a agenda do paciente fica com a mais nova)', !!cv && Number(campo(cv.texto, 'SEQUENCE')) > seqB, [seqB, cv && campo(cv.texto, 'SEQUENCE')]);
  ok('C3 o lembrete não repete a frase da primeira vez', !!m && m.body.indexOf('Adicionar à agenda') === -1);
  // reagendar: muda a hora e avisa
  irPara(2026, 12, 8, 10, 30);
  let r = sessao(P1, { id: sB, data: '2026-12-11', hora: '15:00', modalidade: 'presencial', avisos: TRES });
  zera();
  r = avisar(sB, { tipo: 'remarcacao', anterior: { data: '2026-12-10', hora: '10:00' } });
  m = GMAIL[0]; cv = m && convite(m);
  ok('C4 o aviso de reagendamento leva o convite com o horário novo, na mesma identificação', r.enviado === true && r.tipo === 'remarcacao' && !!cv && campo(cv.texto, 'UID') === sB + '@cogniativo' && campo(cv.texto, 'DTSTART') === '20261211T180000Z' && cv.texto.indexOf('METHOD:REQUEST') !== -1, [r, cv && campo(cv.texto, 'DTSTART')]);
  const seqR = cv ? Number(campo(cv.texto, 'SEQUENCE')) : 0;
  // cancelar e avisar
  irPara(2026, 12, 8, 11, 0);
  prof('profCancelarSessao', { id: sB, opcoes: { quem: 'profissional' }, periodo: PER });
  zera();
  r = avisar(sB, { tipo: 'cancelamento' });
  m = GMAIL[0]; cv = m && convite(m);
  ok('C5 o aviso de cancelamento leva o convite de retirada: CANCEL, evento cancelado, mesma identificação, versão maior', r.enviado === true && !!cv && cv.texto.indexOf('METHOD:CANCEL') !== -1 && campo(cv.texto, 'STATUS') === 'CANCELLED' &&
    campo(cv.texto, 'UID') === sB + '@cogniativo' && Number(campo(cv.texto, 'SEQUENCE')) > seqR && m.mime.indexOf('method=CANCEL') !== -1, [r, cv && campo(cv.texto, 'SEQUENCE'), seqR]);
  ok('C6 o cancelamento não leva botão de reagendar nem a frase da primeira vez', !!m && m.htmlBody.indexOf('?reagendar=') === -1 && m.body.indexOf('Adicionar à agenda') === -1);
  // e-mail desligado: nem e-mail, nem convite
  const sX = uuid();
  irPara(2026, 12, 8, 11, 30);
  sessao(P2, { id: sX, data: '2026-12-17', hora: '09:00', avisos: TRES });
  const p = prof('profLerMensagens', {}).mensagens.filter(x => x.id === 'confirmacao')[0];
  prof('profSalvarMensagem', { id: 'confirmacao', dados: { ligado: false, confirmar: true, reagendar: true, cancelar: true, horas: 0, assunto: p.assunto, titulo: p.titulo, texto: p.texto } });
  zera();
  r = avisar(sX);
  ok('C7 e-mail desligado continua sem sair: nenhum e-mail, nenhum convite', r.enviado === false && r.motivo === 'desligado_msg' && GMAIL.length === 0 && h.EMAILS.length === 0, r);
  prof('profSalvarMensagem', { id: 'confirmacao', dados: { restaurar: true } });
  // on-line: o local do convite é a sala
  const sO = uuid();
  sessao(P2, { id: sO, data: '2026-12-18', hora: '09:00', modalidade: 'online', avisos: TRES });
  zera();
  r = avisar(sO);
  m = GMAIL[0]; cv = m && convite(m);
  ok('C8 sessão on-line: o convite diz "Sessão on-line." e não leva endereço', r.enviado === true && !!cv && /^Sessão on-line\./.test(campo(cv.texto, 'DESCRIPTION')) && !/Rua de Exemplo/.test(cv.texto), cv && campo(cv.texto, 'DESCRIPTION'));
  // o Gmail recusa: quem não é o dono não manda nada pelo script
  G.gmailFora = true; zera();
  r = avisar(sO);
  ok('C9 se o Gmail recusar, nada sai pela conta do sistema (regra do 14.10)', r.enviado === false && h.EMAILS.length === 0, r);
  G.gmailFora = false;
});

/* ---------------------------------------------------------------- D */
console.log('D. Sessões recorrentes');
tenta('D', () => {
  irPara(2026, 12, 8, 12, 0);
  const idS = uuid();
  let r = sessao(P2, { id: idS, data: '2026-12-21', hora: '10:00', avisos: TRES, repeticao: { cada: 1, unidade: 'semana', dias_semana: [1], fim_tipo: 'n', fim_n: 3 } });
  const daSerie = prof('profLerAgenda', { de: '2026-12-01', ate: '2027-01-31' }).sessoes.filter(x => x.serie_id && x.sigla === P2 && x.hora === '10:00' && x.data >= '2026-12-21');
  ok('D0 a série tem três sessões', r.ok === true && daSerie.length === 3, [r.erro, daSerie.length]);
  zera();
  r = avisar(daSerie[0].id, { tipo: 'serie' });
  let m = GMAIL[0], cv = m && convite(m);
  ok('D1 o e-mail das recorrentes vai uma vez, com a contagem das datas', r.enviado === true && r.tipo === 'serie' && GMAIL.length === 1 && /Foram marcadas 3 sessões/.test(m.body), [r, m && m.body.slice(0, 200)]);
  ok('D2 o convite desse e-mail traz um evento só: a primeira data', !!cv && nEventos(cv.texto) === 1 && campo(cv.texto, 'UID') === daSerie[0].id + '@cogniativo' && campo(cv.texto, 'DTSTART') === '20261221T130000Z', cv && [nEventos(cv.texto), campo(cv.texto, 'DTSTART')]);
  ok('D3 e leva a frase da primeira vez', m.body.indexOf(FRASE1) !== -1);
  zera();
  gat(2026, 12, 26, 10, 0);                                  // 48 horas antes da segunda data (28/12)
  m = GMAIL.filter(x => x.to === 'p2@exemplo.test')[0]; cv = m && convite(m);
  ok('D4 a segunda data entra na agenda do paciente com o lembrete dela', !!cv && campo(cv.texto, 'UID') === daSerie[1].id + '@cogniativo' && campo(cv.texto, 'DTSTART') === '20261228T130000Z', m && m.subject);
});

/* ---------------------------------------------------------------- E */
console.log('E. O dono do script');
tenta('E', () => {
  irPara(2026, 12, 8, 13, 0);
  DONO = 'np@exemplo.test'; h.memo();                       // a dona do script, agora COM a conta conectada com a permissão de enviar
  const sE = uuid();
  sessao(P1, { id: sE, data: '2026-12-22', hora: '14:00', avisos: TRES });
  zera();
  let r = avisar(sE);
  let m = GMAIL[0], cv = m && convite(m);
  ok('E1 dono com a conta conectada: o e-mail de sessão sai como convite, pela conta conectada', r.enviado === true && GMAIL.length === 1 && h.EMAILS.length === 0 && !!cv && m.de === CONTA && /mailto:paula\.consultorio@gmail\.test$/.test(campo(cv.texto, 'ORGANIZER')), [r, GMAIL.length, h.EMAILS.length]);
  G.gmailFora = true; zera();
  r = avisar(sE);
  const e = h.EMAILS[0];
  ok('E2 se o Gmail recusar, o dono não fica sem avisar: o e-mail sai pelo script, com o arquivo em anexo', r.enviado === true && h.EMAILS.length === 1 && (e.attachments || []).length === 1, [r, h.EMAILS.length]);
  G.gmailFora = false;
  zera(); CACHE.clear();
  h.post({ acao: 'pedirRedefinicao', tipo: 'profissional', email: 'np@exemplo.test' });
  ok('E3 e-mail do sistema (senha) continua pelo script, sem convite', h.EMAILS.length === 1 && GMAIL.length === 0 && !(h.EMAILS[0].attachments || []).length);
  DONO = 'dono@exemplo.test'; h.memo();
});

/* ---------------------------------------------------------------- R */
console.log('R. Reagendamento: o evento muda de lugar na agenda do paciente');
tenta('R', () => {
  irPara(2026, 12, 8, 13, 30);
  const sO = uuid();
  sessao(P2, { id: sO, data: '2026-12-29', hora: '15:00', avisos: TRES });
  zera();
  avisar(sO);
  const uidO = campo(convite(GMAIL[0]).texto, 'UID');
  // o profissional reagenda pelo campo "Status da sessão": nasce uma sessão nova (rg-...)
  let r = prof('profCancelarSessao', { id: sO, opcoes: { quem: 'profissional', reagendar: { data: '2026-12-30', hora: '16:00' } }, periodo: PER });
  const nova = prof('profLerAgenda', PER).sessoes.filter(x => x.id === 'rg-' + sO)[0];
  ok('R0 reagendar pelo status cria a sessão nova', r.ok === true && !!nova && nova.data === '2026-12-30', [r.erro, !!nova]);
  zera();
  r = avisar(nova.id, { tipo: 'remarcacao', anterior: { data: '2026-12-29', hora: '15:00' } });
  let cv = GMAIL[0] && convite(GMAIL[0]);
  ok('R1 o convite da sessão nova usa a identificação da original: o evento muda de dia, não nasce outro', r.enviado === true && !!cv && campo(cv.texto, 'UID') === uidO && uidO === sO + '@cogniativo' && campo(cv.texto, 'DTSTART') === '20261230T190000Z' && cv.texto.indexOf('METHOD:REQUEST') !== -1, cv && [campo(cv.texto, 'UID'), campo(cv.texto, 'DTSTART')]);
  // cancelar a nova retira o mesmo evento
  prof('profCancelarSessao', { id: nova.id, opcoes: { quem: 'profissional' }, periodo: PER });
  zera();
  r = avisar(nova.id, { tipo: 'cancelamento' });
  cv = GMAIL[0] && convite(GMAIL[0]);
  ok('R2 cancelar a sessão reagendada retira o mesmo evento', r.enviado === true && !!cv && cv.texto.indexOf('METHOD:CANCEL') !== -1 && campo(cv.texto, 'UID') === uidO, cv && campo(cv.texto, 'UID'));
  // pedido de reagendar do paciente, recusado: o e-mail retira o evento da sessão que o pedido cancelou
  const sP = uuid();
  sessao(P2, { id: sP, data: '2026-12-31', hora: '09:00', avisos: TRES });
  const idPed = uuid();
  const pp = pac(P2, 'pacientePedirAgenda', { dados: { id: idPed, tipo: 'remarcar', sessao_id: sP, data: '2027-01-04', hora: '09:00', preferido: true } });
  prof('profDecidirPedido', { id: idPed, aprovar: false, periodo: PER });
  zera();
  r = avisar('', { pedido: idPed });
  cv = GMAIL[0] && convite(GMAIL[0]);
  ok('R3 pedido de reagendar recusado: o e-mail leva a retirada do evento da sessão cancelada', pp.ok === true && r.enviado === true && r.tipo === 'pedido_recusado' && !!cv && cv.texto.indexOf('METHOD:CANCEL') !== -1 && campo(cv.texto, 'UID') === sP + '@cogniativo', [pp.erro, r, cv && campo(cv.texto, 'UID')]);
  // o Gmail recusa só o formato de convite: o e-mail vai de novo com o arquivo
  let n = 0; const fetchAntes = global.UrlFetchApp.fetch;
  global.UrlFetchApp.fetch = (url, op) => { if (/gmail\.googleapis/.test(String(url)) && n++ === 0) return { getResponseCode: () => 400, getContentText: () => '{}' }; return fetchAntes(url, op); };
  const sQ = uuid();
  sessao(P1, { id: sQ, data: '2027-01-05', hora: '10:00', avisos: TRES });
  zera();
  r = avisar(sQ);
  global.UrlFetchApp.fetch = fetchAntes;
  ok('R4 se o Gmail recusar o formato de convite, o mesmo e-mail sai pela mesma conta com o arquivo em anexo', r.enviado === true && GMAIL.length === 1 && !convite(GMAIL[0]) && GMAIL[0].anexos.some(a => a.nome === 'sessao.ics') && h.EMAILS.length === 0, [r, GMAIL.length]);
});

/* ---------------------------------------------------------------- F */
console.log('F. O dono do script dá só a permissão de envio (o espelho da agenda dele não muda)');
tenta('F', () => {
  irPara(2026, 12, 8, 14, 0);
  prof('profAgendaDesconectar', { periodo: PER });            // some a conexão da profissional (ainda não é a dona)
  r0: {
    const rN = prof('profAgendaConectar', { dados: { envio: true }, periodo: PER });
    ok('F1 quem não é o dono do script não tem esse caminho', rN.ok === false && !rN.url, rN);
  }
  DONO = 'np@exemplo.test'; h.memo(); CACHE.clear();
  prof('profAgendaConectar', { dados: {}, periodo: PER });    // o dono liga o espelho direto, como hoje
  const cfgAntes = JSON.stringify(['google_calendar', 'agenda_conta', 'gcal_id', 'agenda_ocupado'].map(k => S('_ageConfig_')(h.ctrl)[k]));
  let e = externa();
  ok('F2 antes: e-mails pelo script, sem convite; a tela sabe que o dono pode pedir', e.conectada === true && e.convite === false && e.convite_pedir === true && e.convite_retirar === false && h.PROPS['envio:PROF_NP'] === undefined, e);
  const r = prof('profAgendaConectar', { dados: { envio: true }, periodo: PER });
  const q = r.url ? par(r.url) : {};
  ok('F3 o pedido leva à tela do Google pedindo só a identificação e o envio de e-mails — nenhuma permissão de agenda', r.ok === true && /gmail\.send/.test(q.scope || '') && !/calendar/.test(q.scope || '') && q.redirect_uri === VOLTA, q.scope);
  let v = volta({ state: q.state, code: 'cod:' + CONTA + ':a' });
  ok('F4 se ele não marcar o envio na tela do Google: "negada", nada é guardado', v.ok === false && v.resultado === 'negada' && h.PROPS['envio:PROF_NP'] === undefined, v);
  const r2 = prof('profAgendaConectar', { dados: { envio: true }, periodo: PER });
  v = volta({ state: par(r2.url).state, code: 'cod:' + CONTA + ':e' });
  h.memo();
  ok('F5 permitido: a permissão de envio fica guardada à parte', v.ok === true && v.resultado === 'envio' && !!h.PROPS['envio:PROF_NP'] && JSON.parse(h.PROPS['envio:PROF_NP']).conta === CONTA && h.PROPS['gcal:PROF_NP'] === undefined, [v, Object.keys(h.PROPS).filter(k => /^(envio|gcal):/.test(k))]);
  ok('F6 nada do espelho da agenda mudou (mesma configuração de antes)', JSON.stringify(['google_calendar', 'agenda_conta', 'gcal_id', 'agenda_ocupado'].map(k => S('_ageConfig_')(h.ctrl)[k])) === cfgAntes, cfgAntes);
  e = externa();
  ok('F7 a tela passa a mostrar: convite ligado, pela conta que deu a permissão', e.convite === true && e.convite_conta === CONTA && e.convite_pedir === false && e.convite_retirar === true && e.conectada === true, e);
  const sF = uuid();
  sessao(P1, { id: sF, data: '2026-12-23', hora: '11:00', avisos: TRES });
  zera();
  const calAntes = doCalendar().length;
  let a = avisar(sF);
  let m = GMAIL[0], cv = m && convite(m);
  ok('F8 o e-mail de sessão do dono sai como convite, pelo Gmail da conta que deu a permissão', a.enviado === true && GMAIL.length === 1 && h.EMAILS.length === 0 && !!cv && m.de === CONTA && /mailto:paula\.consultorio@gmail\.test$/.test(campo(cv.texto, 'ORGANIZER')), [a, GMAIL.length, h.EMAILS.length]);
  ok('F9 a agenda do dono continua indo direto pelo script (nenhuma chamada do Calendar com a conta do envio)', doCalendar().slice(calAntes).every(c => c.quem === 'SCRIPT'), doCalendar().slice(calAntes).map(c => c.quem));
  zera(); CACHE.clear();
  h.post({ acao: 'pedirRedefinicao', tipo: 'profissional', email: 'np@exemplo.test' });
  ok('F10 e-mail do sistema continua pelo script', h.EMAILS.length === 1 && GMAIL.length === 0);
  // a permissão caiu no Google: o dono não fica sem avisar
  G.caidos.push(JSON.parse(h.PROPS['envio:PROF_NP']).rt); CACHE.clear(); h.memo(); zera();
  a = avisar(sF);
  ok('F11 se a permissão cair no Google, o e-mail sai pelo script, com o arquivo em anexo, e a permissão é esquecida', a.enviado === true && h.EMAILS.length === 1 && (h.EMAILS[0].attachments || []).length === 1 && GMAIL.length === 0 && h.PROPS['envio:PROF_NP'] === undefined, [a, h.EMAILS.length, GMAIL.length]);
  // dá de novo e retira pela tela
  const r3 = prof('profAgendaConectar', { dados: { envio: true }, periodo: PER });
  volta({ state: par(r3.url).state, code: 'cod:' + CONTA + ':e' }); h.memo();
  const revAntes = G.revogados.length;
  const t = prof('profAgendaConectar', { dados: { envio: false }, periodo: PER });
  ok('F12 "retirar": a permissão é devolvida ao Google e esquecida; a agenda continua conectada', t.ok === true && h.PROPS['envio:PROF_NP'] === undefined && G.revogados.length === revAntes + 1 && externa().convite === false && externa().conectada === true, t.erro);
  const logE = logServidor.join(' ');
  // desativar o profissional retira também a permissão de envio
  const r4 = prof('profAgendaConectar', { dados: { envio: true }, periodo: PER });
  volta({ state: par(r4.url).state, code: 'cod:' + CONTA + ':e' }); h.memo();
  S('_envioDesligar_')('PROF_NP'); h.memo();
  ok('F12b a retirada (a mesma que a desativação do profissional chama) esquece a permissão', h.PROPS['envio:PROF_NP'] === undefined && /_gcalDesligar_\(profissionalId\); _envioDesligar_\(profissionalId\);/.test(fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8')));
  ok('F13 a permissão nunca aparece em resposta nem em registro', !/rt-/.test(JSON.stringify(t)) && !/rt-/.test(JSON.stringify(externa())) && !/rt-/.test(logE));
  DONO = 'dono@exemplo.test'; h.memo();
});

/* ---------------------------------------------------------------- M */
console.log('M. A mensagem');
tenta('M', () => {
  const de = { modo: 'gmail', nome: 'Ana "A" Ação\r\nBcc: x@y.test', conta: CONTA };
  const ics = S('_ageIcs_')([{ id: 'abc', data: '2026-12-10', hora_inicio: '10:00', modalidade: 'presencial' }], 'Dra. "Aspas"; Dois: Pontos, Vírgula\r\nATTENDEE:mailto:fora@x.test',
    S('_ageConfig_')(h.ctrl), 'REQUEST', S('_ageAgoraUtc_')(), { de: CONTA + '\r\nATTENDEE:mailto:fora@x.test', para: 'p1@exemplo.test>,<fora@x.test' });
  ok('M1 nome e endereços não conseguem criar outra linha nem outro convidado no convite', (ics.match(/^ATTENDEE/gm) || []).length === 1 && (ics.match(/^ORGANIZER/gm) || []).length === 1 && !/^ATTENDEE:mailto:fora/m.test(ics), ics.split('\r\n').filter(l => /ATTENDEE|ORGANIZER/.test(l)));
  const cru = S('_mimeMontar_')(de, 'p1@exemplo.test', { assunto: 'Sessão — ação', texto: 'Olá.', html: '<p>Olá.</p>', convite: { metodo: 'REQUEST', texto: ics } });
  const lido = decodificar(Buffer.from(cru, 'utf8').toString('base64'));
  ok('M2 a mensagem de convite: texto, HTML, logo, calendário e arquivo, sem cabeçalho indevido', lido.body === 'Olá.' && lido.htmlBody === '<p>Olá.</p>' && !!convite(lido) && !!arquivo(lido) && lido.cabecalhos.indexOf('Bcc') === -1 && /^[\x00-\x7F]*$/.test(cru.split('\r\n\r\n')[0]), lido.cabecalhos);
  const ordem = ['text/plain', 'text/html', 'text/calendar', 'application/ics'].map(t => cru.indexOf('Content-Type: ' + t));
  ok('M3 a ordem das partes é a que os programas de e-mail leem como convite', ordem.every(i => i !== -1) && ordem[0] < ordem[1] && ordem[1] < ordem[2] && ordem[2] < ordem[3] && cru.indexOf('multipart/alternative') < cru.indexOf('multipart/related'), ordem);
  const sem = S('_mimeMontar_')(de, 'p1@exemplo.test', { assunto: 'a', texto: 'b', html: 'c', anexo: { nome: 'sessao.ics', texto: ics } });
  ok('M4 sem convite, a mensagem é a de antes (anexo sessao.ics, sem method)', sem.indexOf('method=') === -1 && sem.indexOf('filename="sessao.ics"') !== -1 && sem.indexOf('invite.ics') === -1);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE do 14.35 ou de um pacote publicado depois (o número de hoje é conferido em backend_16_11.js)', /^(14\.\d+|2\d\.)/.test(S('VERSAO_PACOTE')));
  ok('T2 nenhuma ação nova: 110 (106 até o 14.35; as 3 dos e-mails do profissional são do 14.36) no doPost', (src.match(/\n      case '/g) || []).length === 118, (src.match(/\n      case '/g) || []).length);
  ok('T3 a frase da primeira vez é a que o usuário escreveu', S('MSG_CONVITE_PRIMEIRA_VEZ') === FRASE1);
  ok('T4 nada é lido de volta do convite: nenhuma ação nova e nenhuma leitura do Gmail no código', !/gmail\/v1\/users\/me\/messages(?!\/send)/.test(src) && S('GCAL_ESCOPO_EMAIL') === 'https://www.googleapis.com/auth/gmail.send');
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l) && !/e-mail pela conta conectada: o Google respondeu 40[03]/.test(l));
  ok('T5 o servidor não registrou nenhum erro fora das recusas provocadas', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
