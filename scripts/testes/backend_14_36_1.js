/* Pacote 14.36.1 — mensagem por WhatsApp registrada e o aviso "ainda não agendou" no sino.
   Blocos: G prazo do aviso · H registro do lembrete e do WhatsApp · I o aviso no sino · J agendou depois, pedido vencido, reenvio, limpeza · T estrutura.
   Uso: node scripts/testes/backend_14_36_1.js */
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

/* ================= 14.36.1 ================= */
const meus = () => prof('profLerMensagens', {}).meus;
const enviar = d => prof('profEnviarEmailProprio', { dados: d });
const zera = () => { h.EMAILS.length = 0; };
const envioDe = assunto => meus().envios.filter(e => e.assunto === assunto)[0];
const porPac = (sigla, col, v) => { h.abaPac.getRange(h.linhaDe(h.abaPac, 'sigla', sigla), h.cab(h.abaPac).indexOf(col) + 1).setValue(v); h.memo(); };
const sino = () => prof('profLerAgenda', PER).eventos.filter(e => e.tipo === 'nao_agendou');
const ASSUNTO_AG = 'Vamos agendar a sua próxima sessão? — COGNIATIVO';
porPac(P1, 'telefone', "'19999990001");
const P3 = novo('Tania Terceira', 'p3@exemplo.test');
porPac(P3, 'telefone', "'19999990003");

/* ---------------------------------------------------------------- G */
console.log('G. O prazo do aviso, na tela dos e-mails');
tenta('G', () => {
  ok('G1 só "Lembrar de agendar" tem o prazo do aviso; o padrão é 7 dias', msg('agendar').pode_avisar === true && msg('agendar').avisar_dias === 7 && msg('agendar').padrao.avisar_dias === 7 && msgs().mensagens.filter(m => m.pode_avisar).length === 1, msg('agendar'));
  const base = { ligado: true, assunto: msg('agendar').assunto, titulo: msg('agendar').titulo, texto: msg('agendar').texto };
  ok('G2 salva 3 e 14 dias', salvar('agendar', Object.assign({ avisar_dias: 3 }, base)).ok && msg('agendar').avisar_dias === 3 && salvar('agendar', Object.assign({ avisar_dias: 14 }, base)).ok && msg('agendar').avisar_dias === 14);
  ok('G3 "não avisar" grava zero', salvar('agendar', Object.assign({ avisar_dias: 0 }, base)).ok && msg('agendar').avisar_dias === 0 && cel('Mensagens', 'agendar', 'avisar_dias') === '0', cel('Mensagens', 'agendar', 'avisar_dias'));
  ok('G4 número fora da lista, ou tela antiga que não manda o campo, fica no padrão', salvar('agendar', Object.assign({ avisar_dias: 5 }, base)).ok && msg('agendar').avisar_dias === 7 && salvar('agendar', base).ok && msg('agendar').avisar_dias === 7);
  ok('G5 os outros e-mails não ganham o prazo', (() => { const m = msg('confirmacao'); salvar('confirmacao', { ligado: true, confirmar: true, reagendar: true, cancelar: true, horas: 0, assunto: m.assunto, titulo: m.titulo, texto: m.texto + ' ', avisar_dias: 3 }); const r = cel('Mensagens', 'confirmacao', 'avisar_dias') === ''; salvar('confirmacao', { restaurar: true }); return r; })());
  salvar('agendar', { restaurar: true });
});

/* ---------------------------------------------------------------- H */
console.log('H. O lembrete de agendar fica registrado; WhatsApp só registra');
tenta('H', () => {
  zera();
  irPara(2026, 12, 3, 10, 0);
  let r = enviar({ pronto: 'agendar', sigla: P1, id_envio: 'ag-email-1' });
  let e = envioDe(ASSUNTO_AG);
  ok('H1 o lembrete por e-mail sai e entra na lista dos envios, com o nome de quem recebeu', r.ok && r.enviado === true && h.EMAILS.length === 1 && e && e.estado === 'enviado' && e.para === 'Paula Primeira' && e.canal === '' && e.enviado_em === '2026-12-03 10:00', [r.enviado, e]);
  ok('H2 gravado como lembrete de agendar daquele paciente', cel('Envios_Email', 'ag-email-1', 'modo') === 'agendar' && cel('Envios_Email', 'ag-email-1', 'siglas') === String(P1).toUpperCase() && cel('Envios_Email', 'ag-email-1', 'canal') === '');
  const n1 = meus().envios.length;
  zera();
  r = enviar({ pronto: 'agendar', sigla: P3, canal: 'whatsapp', id_envio: 'ag-whats-1' });
  ok('H3 pelo WhatsApp: nenhum e-mail sai; fica o registro com o canal', r.ok && r.registrado === true && h.EMAILS.length === 0 && meus().envios.length === n1 + 1 && cel('Envios_Email', 'ag-whats-1', 'canal') === 'whatsapp' && cel('Envios_Email', 'ag-whats-1', 'modo') === 'agendar' && meus().envios.filter(x => x.id === 'ag-whats-1')[0].canal === 'whatsapp');
  ok('H4 o mesmo toque repetido não grava outra linha', enviar({ pronto: 'agendar', sigla: P3, canal: 'whatsapp', id_envio: 'ag-whats-1' }).ok && meus().envios.length === n1 + 1);
  ok('H5 paciente sem telefone: o WhatsApp é recusado com a frase própria e nada é gravado', (() => { const a = enviar({ pronto: 'agendar', sigla: P2, canal: 'whatsapp' }); return a.ok === false && a.erro === S('MSG_MEU_SEM_TELEFONE') && meus().envios.length === n1 + 1; })());
  r = enviar({ canal: 'whatsapp', id_envio: 'msg-whats-1', assunto: '', titulo: '', texto: 'Mudamos de sala.\nAté quinta.', para: { tipo: 'um', siglas: [P1] } });
  ok('H6 "Escrever mensagem" aberta no WhatsApp: registra sem assunto e sem e-mail', r.ok && r.registrado === true && h.EMAILS.length === 0 && cel('Envios_Email', 'msg-whats-1', 'canal') === 'whatsapp' && cel('Envios_Email', 'msg-whats-1', 'modo') === 'agora' && cel('Envios_Email', 'msg-whats-1', 'assunto') === 'Mudamos de sala.' && cel('Envios_Email', 'msg-whats-1', 'estado') === 'enviado', r);
  ok('H7 sem texto, ou para quem não tem telefone, o WhatsApp é recusado', enviar({ canal: 'whatsapp', texto: ' ', para: { tipo: 'um', siglas: [P1] } }).erro === S('MSG_MEU_SEM_TEXTO_WHATS') && enviar({ canal: 'whatsapp', texto: 'oi', para: { tipo: 'um', siglas: [P2] } }).erro === S('MSG_MEU_SEM_TELEFONE') && enviar({ canal: 'whatsapp', texto: 'oi', para: { tipo: 'um', siglas: ['ZZZ'] } }).ok === false);
  const dono = global.Session.getEffectiveUser;
  global.Session.getEffectiveUser = () => ({ getEmail: () => 'outra@exemplo.test' });
  ok('H8 o WhatsApp não depende da conta de e-mail', enviar({ canal: 'whatsapp', id_envio: 'msg-whats-2', texto: 'sem conta', para: { tipo: 'um', siglas: [P1] } }).ok === true && enviar({ pronto: 'agendar', sigla: P3, canal: 'whatsapp', id_envio: 'ag-whats-2' }).ok === true);
  global.Session.getEffectiveUser = dono;
  ok('H9 nenhuma resposta leva telefone ou e-mail de paciente', !/1999999000|exemplo\.test/.test(JSON.stringify([r, meus()]).replace(/np@exemplo\.test/g, '')));
});

/* ---------------------------------------------------------------- I */
console.log('I. O aviso "ainda não agendou" no sino');
tenta('I', () => {
  // P1: lembrete por e-mail em 03/12 10:00. P3: por WhatsApp em 03/12 10:00 (o segundo toque, H8, é do mesmo minuto).
  irPara(2026, 12, 10, 9, 59);
  ok('I1 antes de completar 7 dias não há aviso', sino().length === 0, sino());
  irPara(2026, 12, 10, 10, 0);
  let s = sino();
  ok('I2 aos 7 dias aparece um aviso por paciente, e-mail ou WhatsApp', s.length === 2 && s.every(e => e.em === '2026-12-10 10:00' && e.lembrado === '2026-12-03' && e.data === '2026-12-10' && e.sessao === ''), s);
  ok('I3 o aviso leva só o que a tela usa (nome, sigla, datas)', s.every(e => Object.keys(e).sort().join(',') === 'data,em,hora,lembrado,nome,sessao,sigla,tipo') && s.some(e => e.nome === 'Paula Primeira'));
  const sA = uuid();
  sessao(P1, { id: sA, data: '2026-12-15', hora: '10:00' });
  ok('I5 com uma sessão futura marcada, o aviso some', sino().filter(e => e.sigla === String(P1).toUpperCase()).length === 0 && sino().length === 1, sino());
  ok('I4 o aviso também vai para o bloco do Início (quem ainda não agendou continua lá)', (() => { h.memo(); const ini = S('_ageInicio_')(h.ctrl); return (ini.eventos[String(P3).toUpperCase()] || []).some(e => e.tipo === 'nao_agendou') && !(ini.eventos[String(P1).toUpperCase()] || []).some(e => e.tipo === 'nao_agendou'); })());
  prof('profCancelarSessao', { id: sA, periodo: PER, opcoes: { quem: 'profissional' } });
  ok('I6 cancelada a sessão, o aviso volta', sino().filter(e => e.sigla === String(P1).toUpperCase()).length === 1, [sino(), cel('Sessoes', sA, 'estado')]);
  grade({ avisos_sessao: 'Sim' });
  const ped = pac(P3, 'pacienteAgendarSessao', { dados: { id: uuid(), data: '2026-12-14', hora: '09:00', modalidade: 'presencial' } });
  ok('I7 com um pedido de agendamento esperando resposta, o aviso some', ped.ok === true && sino().filter(e => e.sigla === String(P3).toUpperCase()).length === 0, [ped, sino()]);
  zera();
  enviar({ pronto: 'agendar', sigla: P1, id_envio: 'ag-email-2' });
  ok('I8 outro lembrete recomeça o prazo', sino().filter(e => e.sigla === String(P1).toUpperCase()).length === 0);
  irPara(2026, 12, 17, 10, 0);
  ok('I9 e o aviso volta 7 dias depois do lembrete novo', sino().filter(e => e.sigla === String(P1).toUpperCase() && e.lembrado === '2026-12-10').length === 1, sino());
  const base = { ligado: true, assunto: msg('agendar').assunto, titulo: msg('agendar').titulo, texto: msg('agendar').texto };
  salvar('agendar', Object.assign({ avisar_dias: 14 }, base));
  ok('I10 com o prazo em 14 dias, ainda não é hora', sino().filter(e => e.sigla === String(P1).toUpperCase()).length === 0);
  salvar('agendar', Object.assign({ avisar_dias: 3 }, base));
  ok('I11 com 3 dias, o aviso é de 13/12', sino().filter(e => e.sigla === String(P1).toUpperCase() && e.em === '2026-12-13 10:00').length === 1, sino());
  salvar('agendar', Object.assign({ avisar_dias: 0 }, base));
  ok('I12 "não avisar": nenhum aviso', sino().length === 0);
  salvar('agendar', { restaurar: true });
  prof('profDesativarPaciente', { siglaPaciente: P1 });
  ok('I13 paciente inativo não gera aviso', sino().filter(e => e.sigla === String(P1).toUpperCase()).length === 0);
});

/* ---------------------------------------------------------------- J */
console.log('J. Quem agendou depois do lembrete, pedido vencido, reenvio e limpeza');
tenta('J', () => {
  const U = s => String(s).toUpperCase();
  const doInicio = () => { h.memo(); return S('_ageInicio_')(h.ctrl).eventos; };
  const P6 = novo('Quico Sexto', 'p6@exemplo.test'), P7 = novo('Rita Setima', 'p7@exemplo.test'), P8 = novo('Saulo Oitavo', 'p8@exemplo.test');
  irPara(2027, 1, 4, 10, 0);
  zera();
  let r = enviar({ pronto: 'agendar', sigla: P6, id_envio: 'j-ag-6' });
  let r2 = enviar({ pronto: 'agendar', sigla: P6, id_envio: 'j-ag-6' });
  ok('J1 o mesmo pedido de lembrete por e-mail repetido não manda outro e-mail', r.enviado === true && r2.ok && r2.enviado === true && r2.duplicado === true && h.EMAILS.length === 1, [r2, h.EMAILS.length]);
  enviar({ pronto: 'agendar', sigla: P7, id_envio: 'j-ag-7' });
  enviar({ pronto: 'agendar', sigla: P8, id_envio: 'j-ag-8' });
  const s6 = uuid(), s7 = uuid();
  sessao(P6, { id: s6, data: '2027-01-06', hora: '10:00' });   // agendou e foi atendido antes de o prazo completar
  sessao(P7, { id: s7, data: '2027-01-20', hora: '10:00' });   // tem sessão futura e vai pedir para reagendar
  irPara(2027, 1, 5, 10, 0);
  const ped7 = pedir(P7, s7, { data: '2027-01-21', hora: '10:00' });
  const ped8 = pac(P8, 'pacienteAgendarSessao', { dados: { id: uuid(), data: '2027-01-08', hora: '09:00', modalidade: 'presencial' } }); // pedido que vai vencer sem resposta
  irPara(2027, 1, 11, 10, 0);
  let s = sino();
  ok('J2 quem agendou depois do lembrete e já foi atendido não recebe "ainda não agendou"', s.filter(e => e.sigla === U(P6)).length === 0, s);
  ok('J3 quem pediu para reagendar e espera a resposta também não', ped7.r.ok === true && cel('Sessoes', s7, 'estado') === 'cancelada' && s.filter(e => e.sigla === U(P7)).length === 0, [ped7.r, s]);
  ok('J4 pedido de agendar que venceu sem resposta: o aviso aparece no sino', ped8.ok === true && s.filter(e => e.sigla === U(P8)).length === 1, [ped8, s]);
  ok('J5 e aparece igual no bloco do Início', (doInicio()[U(P8)] || []).filter(e => e.tipo === 'nao_agendou').length === 1 && !(doInicio()[U(P6)] || []).some(e => e.tipo === 'nao_agendou') && !(doInicio()[U(P7)] || []).some(e => e.tipo === 'nao_agendou'), doInicio()[U(P8)]);
  prof('profCancelarSessao', { id: s6, periodo: PER, opcoes: { quem: 'profissional' } });
  ok('J6 se a sessão marcada depois do lembrete é cancelada, o aviso passa a valer', cel('Sessoes', s6, 'estado') === 'cancelada' && sino().filter(e => e.sigla === U(P6)).length === 1, sino());
  ok('J7 nem a resposta do lembrete nem os avisos levam telefone ou e-mail de paciente', !/1999999000|exemplo\.test/.test(JSON.stringify([r, r2, sino(), doInicio()]).replace(/np@exemplo\.test/g, '')));
  irPara(2027, 2, 25, 10, 0);
  let leuMensagens = 0;
  av('globalThis.__msgLerDeAntes = _msgLer_; _msgLer_ = function (c) { globalThis.__leuMsg = (globalThis.__leuMsg || 0) + 1; return globalThis.__msgLerDeAntes(c); };');
  globalThis.__leuMsg = 0;
  h.memo(); const velho = S('_ageInicio_')(h.ctrl).eventos; leuMensagens = globalThis.__leuMsg;
  av('_msgLer_ = globalThis.__msgLerDeAntes;');
  ok('J8 lembrete antigo demais não gera aviso e o Início nem lê a configuração dos e-mails', !Object.keys(velho).some(k => velho[k].some(e => e.tipo === 'nao_agendou')) && leuMensagens === 0, leuMensagens);
  const base = { ligado: true, assunto: msg('agendar').assunto, titulo: msg('agendar').titulo, texto: msg('agendar').texto };
  salvar('agendar', Object.assign({ avisar_dias: 14 }, base));
  salvar('agendar', Object.assign({}, base, { texto: base.texto + ' Até breve.' }));
  ok('J9 tela antiga, que não manda o prazo, não desfaz a escolha de 14 dias', msg('agendar').avisar_dias === 14, msg('agendar').avisar_dias);
  salvar('agendar', { restaurar: true });
  const antesLimpeza = aba('Envios_Email').getLastRow();
  h.memo(); S('_agendaApagarDoPaciente_')(h.ctrl, P8); h.memo();
  ok('J10 paciente excluído: os envios feitos só para ele saem (a sigla pode ser reaproveitada sem herdar o aviso)', aba('Envios_Email').getLastRow() === antesLimpeza - 1 && !meus().envios.some(e => e.id === 'j-ag-8') && meus().envios.some(e => e.id === 'j-ag-6'), [antesLimpeza, aba('Envios_Email').getLastRow()]);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE é 14.36.1 ou posterior', /^(14\.(36\.[1-9]|3[7-9]|[4-9]\d)|2\d\.)/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 nenhuma ação nova: 110 no doPost', (src.match(/\n      case '/g) || []).length === 110, (src.match(/\n      case '/g) || []).length);
  ok('T3 as colunas novas entram no fim das duas abas', S('COLUNAS_MENSAGENS').slice(-1)[0] === 'avisar_dias' && S('COLUNAS_ENVIOS_EMAIL').slice(-1)[0] === 'canal');
  ok('T4 o aviso é calculado na leitura: `_ageNaoAgendou_` não grava', (() => { const a = src.indexOf('function _ageNaoAgendou_'), b = src.indexOf('\n}', a); const corpo = src.slice(a, b); return a > 0 && !/_ageGravar_|setValue|appendRow|_enviarEmail_/.test(corpo); })());
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T5 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
