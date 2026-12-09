/* Pacote 14.36 — os e-mails do profissional: modelos, envio na hora, envio em dia e hora escolhidos, "Lembrar o paciente de agendar".
   Blocos: A modelos · B enviar agora · C envio marcado · D lembrar de agendar · E sem conta e limite do dia · F reenvio, fila, madrugada, interrompido · T estrutura.
   Uso: node scripts/testes/backend_14_36.js */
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

/* ================= 14.36 ================= */
const meus = () => prof('profLerMensagens', {}).meus;
const salvarMeu = d => prof('profSalvarEmailProprio', { dados: d });
const enviar = d => prof('profEnviarEmailProprio', { dados: d });
const cancelarEnvio = id => prof('profCancelarEnvioEmail', { id: id });
const marcados = d => { h.memo(); return S('enviarLembretes_')(d).marcados; };
const para = re => h.EMAILS.filter(x => re.test(String(x.to)));
const zera = () => { h.EMAILS.length = 0; };
const envioDe = assunto => meus().envios.filter(e => e.assunto === assunto)[0];
const BASE = { assunto: 'Recesso de fim de ano', titulo: 'Recesso', texto: 'Olá {paciente}, aqui é {profissional}.\nEstarei em recesso de 21/12 a 04/01.\n\n\n\nAté breve.' };
const P3 = novo('Sem Email Terceiro', 'p3@exemplo.test');
h.abaPac.getRange(h.linhaDe(h.abaPac, 'sigla', P3), h.cab(h.abaPac).indexOf('email') + 1).setValue(''); h.memo(); // o cadastro exige e-mail; este ficou sem depois
const P4 = novo('Quarta Inativa', 'p4@exemplo.test');
prof('profDesativarPaciente', { siglaPaciente: P4 });

/* ---------------------------------------------------------------- A */
console.log('A. Modelos do profissional');
tenta('A', () => {
  let m = meus();
  ok('A1 a leitura da tela traz os e-mails do profissional, vazios no começo', Array.isArray(m.modelos) && m.modelos.length === 0 && m.envios.length === 0 && m.objetivos.length === 6);
  ok('A2 destinatários: só ativos com e-mail, só sigla e nome', m.destinatarios.length === 2 && m.destinatarios.every(d => Object.keys(d).sort().join(',') === 'nome,sigla') && m.sem_email === 1, m.destinatarios);
  ok('A3 a resposta inteira não leva e-mail de paciente', !/exemplo\.test/.test(JSON.stringify(m).replace(/np@exemplo\.test/g, '')));
  let r = salvarMeu(Object.assign({ objetivo: 'Férias ou recesso' }, BASE));
  ok('A4 salvar devolve o id e a lista', r.ok === true && !!r.id && r.meus.modelos.length === 1 && r.meus.modelos[0].objetivo === 'Férias ou recesso', r);
  const id = r.id;
  ok('A5 o texto guarda as quebras de linha, no máximo uma linha em branco', r.meus.modelos[0].texto === 'Olá {paciente}, aqui é {profissional}.\nEstarei em recesso de 21/12 a 04/01.\n\nAté breve.', r.meus.modelos[0].texto);
  ok('A6 gravado como texto na aba Emails_Proprios', cel('Emails_Proprios', id, 'assunto') === 'Recesso de fim de ano' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cel('Emails_Proprios', id, 'atualizado_em')));
  r = salvarMeu({ id: id, objetivo: 'Qualquer coisa', assunto: '=SOMA(1;2)', titulo: '', texto: '' });
  ok('A7 editar troca a mesma linha; objetivo fora da lista fica vazio; fórmula vira texto', r.ok && r.meus.modelos.length === 1 && r.meus.modelos[0].objetivo === '' && cel('Emails_Proprios', id, 'assunto') === '=SOMA(1;2)', r.meus && r.meus.modelos);
  ok('A8 sem assunto não salva', salvarMeu({ assunto: '   ', texto: 'x' }).ok === false);
  ok('A9 id que não existe é recusado', salvarMeu({ id: 'nao-existe', assunto: 'x' }).ok === false);
  r = salvarMeu({ id: id, apagar: true });
  ok('A10 apagar tira o modelo', r.ok && r.apagado === true && r.meus.modelos.length === 0);
  ok('A11 apagar de novo é recusado', salvarMeu({ id: id, apagar: true }).ok === false);
});

/* ---------------------------------------------------------------- B */
console.log('B. Enviar agora');
tenta('B', () => {
  zera();
  let r = enviar(Object.assign({ para: { tipo: 'um', siglas: [P1] } }, BASE));
  let e = para(/p1@/);
  ok('B1 um paciente: sai um e-mail só para ele', r.ok === true && r.enviados === 1 && h.EMAILS.length === 1 && e.length === 1 && String(e[0].to) === 'p1@exemplo.test', r);
  ok('B2 assunto, título, saudação e marcadores preenchidos', e[0].subject === 'Recesso de fim de ano' && /Olá, Paula\./.test(html(e[0])) && /Olá Paula, aqui é /.test(html(e[0])) && !/\{paciente\}|\{profissional\}/.test(html(e[0]) + e[0].body), e[0].subject);
  ok('B3 as linhas do texto viram linhas do e-mail', /Estarei em recesso de 21\/12 a 04\/01\.<br><br>Até breve\./.test(html(e[0])), html(e[0]).slice(html(e[0]).indexOf('Estarei') - 80, html(e[0]).indexOf('Estarei') + 120));
  ok('B4 sem botão, sem link do sistema e sem anexo', !/border-radius:999px/.test(html(e[0])) && !/Confirmar presença|Reagendar|Cancelar/.test(html(e[0])) && !e[0].attachments && !/index-dev\.html/.test(html(e[0]) + e[0].body));
  ok('B5 sai com o nome do profissional', !!e[0].name && e[0].name !== 'COGNIATIVO', e[0].name);
  let env = envioDe('Recesso de fim de ano');
  ok('B6 o envio fica registrado como enviado, com a contagem e o nome de quem recebeu', env && env.estado === 'enviado' && env.enviados === 1 && env.falhas === 0 && env.para === 'Paula Primeira', env);
  zera();
  r = enviar({ assunto: 'Aviso dois', titulo: '', texto: 'Texto <b>com</b> sinais & "aspas".', para: { tipo: 'alguns', siglas: [P1, P2, P3, P4, 'ZZZ'] } });
  ok('B7 alguns: só quem pode receber; cada e-mail vai a um endereço só', r.ok && r.enviados === 2 && h.EMAILS.length === 2 && h.EMAILS.every(x => String(x.to).indexOf(',') === -1) && para(/p4@/).length === 0, r);
  ok('B8 o texto digitado é escapado no e-mail; título vazio usa o assunto', /Texto &lt;b&gt;com&lt;\/b&gt; sinais &amp; &quot;aspas&quot;\./.test(html(h.EMAILS[0])) && />Aviso dois<\/h1>/.test(html(h.EMAILS[0])));
  ok('B9 registro de "alguns" diz quantos', envioDe('Aviso dois').para === '2 pacientes', envioDe('Aviso dois'));
  zera();
  r = enviar({ assunto: 'Aviso a todos', titulo: 'T', texto: 'x', para: { tipo: 'todos' } });
  ok('B10 todos: os ativos com e-mail (a inativa e o sem e-mail ficam de fora)', r.ok && r.enviados === 2 && para(/p1@/).length === 1 && para(/p2@/).length === 1 && para(/p4@/).length === 0 && envioDe('Aviso a todos').para === 'Todos (2 pacientes)', r);
  zera();
  ok('B11 sem assunto ou sem texto não envia', enviar({ assunto: '', texto: 'x', para: { tipo: 'todos' } }).ok === false && enviar({ assunto: 'x', texto: ' ', para: { tipo: 'todos' } }).ok === false && h.EMAILS.length === 0);
  ok('B12 sem paciente não envia', enviar({ assunto: 'x', texto: 'y', para: { tipo: 'um', siglas: [] } }).ok === false && enviar({ assunto: 'x', texto: 'y', para: { tipo: 'alguns', siglas: [P3, P4] } }).ok === false && enviar({ assunto: 'x', texto: 'y' }).ok === false && h.EMAILS.length === 0);
  ok('B13 "um" com duas siglas manda só para a primeira', enviar({ assunto: 'So um', texto: 'y', para: { tipo: 'um', siglas: [P2, P1] } }).enviados === 1 && h.EMAILS.length === 1 && String(h.EMAILS[0].to) === 'p2@exemplo.test');
});

/* ---------------------------------------------------------------- C */
console.log('C. Envio em dia e hora escolhidos');
tenta('C', () => {
  zera();
  irPara(2026, 11, 25, 14, 0);
  let r = enviar({ assunto: 'Marcado um', titulo: 'M', texto: 'corpo', para: { tipo: 'todos' }, quando: { data: '2026-11-26', hora: '09:00' } });
  ok('C1 marcar grava e não envia nada', r.ok && r.marcado === true && r.quando === '2026-11-26 09:00' && h.EMAILS.length === 0 && envioDe('Marcado um').estado === 'marcado', r);
  ok('C2 entre 22h e 6h59 não marca', enviar({ assunto: 'N', texto: 'c', para: { tipo: 'todos' }, quando: { data: '2026-11-26', hora: '22:00' } }).ok === false && enviar({ assunto: 'N', texto: 'c', para: { tipo: 'todos' }, quando: { data: '2026-11-26', hora: '06:59' } }).ok === false &&
    enviar({ assunto: 'Borda', texto: 'c', para: { tipo: 'um', siglas: [P1] }, quando: { data: '2026-12-20', hora: '21:59' } }).ok === true && enviar({ assunto: 'Borda2', texto: 'c', para: { tipo: 'um', siglas: [P1] }, quando: { data: '2026-12-20', hora: '07:00' } }).ok === true);
  ok('C3 dia e hora que já passaram não marcam; data torta também não', enviar({ assunto: 'P', texto: 'c', para: { tipo: 'todos' }, quando: { data: '2026-11-25', hora: '13:00' } }).ok === false && enviar({ assunto: 'P', texto: 'c', para: { tipo: 'todos' }, quando: { data: '26/11/2026', hora: '09:00' } }).ok === false && h.EMAILS.length === 0);
  let g = marcados(quandoG(2026, 11, 26, 8, 55));
  ok('C4 antes da hora o gatilho não envia', g.vencendo === 0 && h.EMAILS.length === 0, g);
  const P5 = novo('Quinto Depois', 'p5@exemplo.test'); // entrou depois de o envio ser marcado
  g = marcados(quandoG(2026, 11, 26, 9, 0));
  ok('C5 na hora o gatilho envia a todos os que podem receber naquele momento', g.vencendo === 1 && g.enviados === 3 && h.EMAILS.length === 3 && para(/p5@/).length === 1, g);
  ok('C6 o envio fica como enviado, com a hora', envioDe('Marcado um').estado === 'enviado' && envioDe('Marcado um').enviado_em === '2026-11-26 09:00' && envioDe('Marcado um').enviados === 3, envioDe('Marcado um'));
  g = marcados(quandoG(2026, 11, 26, 9, 5));
  ok('C7 a rodada seguinte não envia de novo', g.vencendo === 0 && h.EMAILS.length === 3, g);
  prof('profDesativarPaciente', { siglaPaciente: P5 });
  zera();
  irPara(2026, 11, 26, 10, 0);
  r = enviar({ assunto: 'Marcado dois', texto: 'c', para: { tipo: 'um', siglas: [P1] }, quando: { data: '2026-11-27', hora: '10:00' } });
  const idDois = envioDe('Marcado dois').id;
  ok('C8 cancelar antes da hora: não sai', cancelarEnvio(idDois).ok === true && envioDe('Marcado dois').estado === 'cancelado' && marcados(quandoG(2026, 11, 27, 10, 0)).vencendo === 0 && h.EMAILS.length === 0);
  ok('C9 cancelar o que já foi cancelado ou enviado é recusado', cancelarEnvio(idDois).ok === false && cancelarEnvio(envioDe('Marcado um').id).ok === false && cancelarEnvio('nao-existe').ok === false);
  irPara(2026, 11, 27, 11, 0);
  enviar({ assunto: 'Marcado tres', texto: 'c', para: { tipo: 'um', siglas: [P1] }, quando: { data: '2026-11-28', hora: '09:00' } });
  g = marcados(quandoG(2026, 11, 29, 9, 30));
  ok('C10 gatilho parado por mais de um dia: o envio atrasado não sai e fica marcado como não enviado', g.atrasados === 1 && h.EMAILS.length === 0 && envioDe('Marcado tres').estado === 'falhou' && envioDe('Marcado tres').motivo === 'atrasado', [g, envioDe('Marcado tres')]);
  // os dois da borda (20/12) continuam marcados; cancela para não sobrarem
  meus().envios.filter(e => e.estado === 'marcado').forEach(e => cancelarEnvio(e.id));
  ok('C11 nenhum envio marcado sobrou', meus().envios.every(e => e.estado !== 'marcado'));
});

/* ---------------------------------------------------------------- D */
console.log('D. Lembrar o paciente de agendar');
tenta('D', () => {
  zera();
  irPara(2026, 11, 30, 10, 0);
  ok('D1 o e-mail aparece na lista da tela, ligado, com o seu clique', msg('agendar') && msg('agendar').ligado === true && msg('agendar').auto === false && msg('agendar').nome === 'Lembrar de agendar', msg('agendar'));
  let r = enviar({ pronto: 'agendar', sigla: P1 });
  let e = para(/p1@/)[0];
  ok('D2 sai para o paciente com o texto aprovado', r.ok && r.enviado === true && h.EMAILS.length === 1 && e.subject === 'Vamos agendar a sua próxima sessão? — COGNIATIVO' && /Agende a sua próxima sessão/.test(html(e)) && /Você ainda não tem a próxima sessão marcada com /.test(html(e)), [r, e && e.subject]);
  ok('D3 o botão é "Agendar sessão" e abre Minhas sessões', />Agendar sessão<\/a>/.test(html(e)) && /index-dev\.html\?ir=sessoes/.test(html(e)) && !/Confirmar presença/.test(html(e)) && !e.attachments);
  salvar('agendar', { ligado: true, assunto: 'Assunto meu', titulo: 'Título meu', texto: 'Oi {paciente}, marque com {profissional}.' });
  zera();
  enviar({ pronto: 'agendar', sigla: P2 });
  ok('D4 o texto que o profissional escreveu na tela vale', h.EMAILS.length === 1 && h.EMAILS[0].subject === 'Assunto meu' && /Oi Pedro, marque com /.test(html(h.EMAILS[0])), h.EMAILS[0] && h.EMAILS[0].subject);
  salvar('agendar', { ligado: false, assunto: 'Assunto meu', titulo: 'Título meu', texto: 'Oi.' });
  zera();
  r = enviar({ pronto: 'agendar', sigla: P1 });
  ok('D5 desligado não sai nem com o clique', r.ok && r.enviado === false && r.motivo === 'desligado_msg' && h.EMAILS.length === 0, r);
  salvar('agendar', { restaurar: true });
  ok('D6 sem e-mail, inativo ou de fora: não sai e diz o motivo', enviar({ pronto: 'agendar', sigla: P3 }).motivo === 'sem_email' && enviar({ pronto: 'agendar', sigla: P4 }).motivo === 'inativo' && enviar({ pronto: 'agendar', sigla: 'ZZZ' }).motivo === 'inativo' && h.EMAILS.length === 0);
  ok('D7 a Agenda sabe se este e-mail está ligado', prof('profLerAgenda', PER).mensagens.agendar.ligado === true);
});

/* ---------------------------------------------------------------- E */
console.log('E. Sem a conta de e-mail e limite do dia');
tenta('E', () => {
  zera();
  const donoDeAntes = global.Session.getEffectiveUser;
  global.Session.getEffectiveUser = () => ({ getEmail: () => 'outra@exemplo.test' }); // a profissional deixa de ser a dona do script e não tem conta conectada
  global.Session.getEffectiveUser = donoDeAntes; const nAntes = aba('Envios_Email').getLastRow(); global.Session.getEffectiveUser = () => ({ getEmail: () => 'outra@exemplo.test' });
  let r = enviar(Object.assign({ para: { tipo: 'todos' } }, BASE));
  ok('E1 sem a conta de e-mail o envio é recusado com a frase de conectar e nada é gravado', r.ok === false && r.erro === S('MSG_EMAIL_CONECTE') && h.EMAILS.length === 0 && aba('Envios_Email').getLastRow() === nAntes, [r, nAntes, aba('Envios_Email').getLastRow()]);
  ok('E2 a tela sabe que não pode enviar', meus().pode_enviar === false);
  ok('E3 o lembrete de agendar também não sai', enviar({ pronto: 'agendar', sigla: P1 }).motivo === 'sem_conexao' && h.EMAILS.length === 0);
  global.Session.getEffectiveUser = donoDeAntes;
  ok('E4 com a conta de volta, pode', meus().pode_enviar === true);
  av('PROPRIOS_EMAIL_DIA_MAX = 1');
  irPara(2026, 12, 5, 10, 0); // dia novo: a cota começa do zero
  r = enviar({ assunto: 'Cota estourada', texto: 'c', para: { tipo: 'todos' } });
  ok('E5 acima do limite do dia nada sai e o envio fica como não enviado', r.ok === false && r.erro === S('MSG_MEU_COTA') && h.EMAILS.length === 0 && envioDe('Cota estourada').estado === 'falhou' && envioDe('Cota estourada').motivo === 'cota', [r, envioDe('Cota estourada')]);
  r = enviar({ assunto: 'Marcado cota', texto: 'c', para: { tipo: 'todos' }, quando: { data: '2026-12-05', hora: '11:00' } });
  let g = marcados(quandoG(2026, 12, 5, 11, 0));
  ok('E6 envio marcado sem cota continua marcado para a rodada seguinte', g.sem_cota === 1 && h.EMAILS.length === 0 && envioDe('Marcado cota').estado === 'marcado', g);
  av('PROPRIOS_EMAIL_DIA_MAX = 150');
  g = marcados(quandoG(2026, 12, 5, 11, 5));
  ok('E7 com cota, sai na rodada seguinte', g.enviados === 2 && envioDe('Marcado cota').estado === 'enviado', g);
});

/* ---------------------------------------------------------------- F */
console.log('F. Reenvio, fila, madrugada, envio interrompido e falha parcial');
tenta('F', () => {
  const por = (id, col, v) => { const a = aba('Envios_Email'); a.getRange(h.linhaDe(a, 'id', id), h.cab(a).indexOf(col) + 1).setValue(v); h.memo(); };
  const cota = () => parseInt(av("PropertiesService.getScriptProperties().getProperty('proprios:PROF_NP:' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'))") || '0', 10);
  irPara(2026, 12, 8, 10, 0);
  zera();
  const antes = meus().envios.length;
  let r = enviar({ id_envio: 'pedido-um-1', assunto: 'Uma vez so', texto: 'c', para: { tipo: 'todos' } });
  let r2 = enviar({ id_envio: 'pedido-um-1', assunto: 'Uma vez so', texto: 'c', para: { tipo: 'todos' } });
  ok('F1 o mesmo pedido repetido não envia de novo e não grava outra linha', r.ok && r.enviados === 2 && r2.ok && r2.duplicado === true && r2.enviados === 2 && h.EMAILS.length === 2 && meus().envios.length === antes + 1, [r2, h.EMAILS.length]);
  ok('F2 nenhuma resposta de envio leva e-mail de paciente', !/exemplo\.test/.test(JSON.stringify([r, r2, cancelarEnvio('x')]).replace(/np@exemplo\.test/g, '')));
  zera();
  av('MEU_AGORA_MAX = 1');
  r = enviar({ assunto: 'Para a fila', texto: 'c', para: { tipo: 'todos' } });
  ok('F3 "Enviar agora" para muita gente não envia na chamada: vai para a fila do gatilho', r.ok && r.marcado === true && r.fila === true && h.EMAILS.length === 0 && envioDe('Para a fila').estado === 'marcado', r);
  let g = marcados(quandoG(2026, 12, 8, 23, 30));
  ok('F4 a fila do "Enviar agora" sai na rodada seguinte, mesmo de noite (o clique foi dele)', g.enviados === 2 && h.EMAILS.length === 2 && envioDe('Para a fila').estado === 'enviado', g);
  av('MEU_AGORA_MAX = 15');
  zera();
  irPara(2026, 12, 9, 10, 0);
  enviar({ assunto: 'Quase dez da noite', texto: 'c', para: { tipo: 'um', siglas: [P1] }, quando: { data: '2026-12-09', hora: '21:59' } });
  g = marcados(quandoG(2026, 12, 9, 22, 2));
  ok('F5 envio marcado para 21:59 que o gatilho só alcança às 22:02 não sai de madrugada', g.vencendo === 0 && h.EMAILS.length === 0 && envioDe('Quase dez da noite').estado === 'marcado', g);
  g = marcados(quandoG(2026, 12, 10, 3, 0));
  ok('F6 às 3h continua esperando', g.vencendo === 0 && h.EMAILS.length === 0);
  g = marcados(quandoG(2026, 12, 10, 7, 0));
  ok('F7 e sai às 7h', g.enviados === 1 && h.EMAILS.length === 1 && envioDe('Quase dez da noite').estado === 'enviado', g);
  zera();
  irPara(2026, 12, 10, 10, 0);
  enviar({ assunto: 'Vai ser cancelado por fora', texto: 'c', para: { tipo: 'um', siglas: [P1] }, quando: { data: '2026-12-10', hora: '11:00' } });
  const idC = envioDe('Vai ser cancelado por fora').id;
  // a rodada do gatilho já leu a planilha (envio ainda marcado) quando o profissional cancela: a conferência de dentro da trava tem de ver o cancelamento
  h.memo(); S('_memoZerar_')(true);
  const ctrl = S('abrirControleDoProfissional')('PROF_NP'), abaE = S('_ageAba_')(ctrl, 'Envios_Email', S('COLUNAS_ENVIOS_EMAIL'), false);
  S('_ageLer_')(abaE); // a memória da chamada guarda "marcado"
  const a2 = aba('Envios_Email'); a2.getRange(h.linhaDe(a2, 'id', idC), h.cab(a2).indexOf('estado') + 1).setValue('cancelado'); // gravado por outra execução
  irPara(2026, 12, 10, 11, 0);
  g = S('enviarEmailsMarcados_')(new Real(2026, 11, 10, 11, 0, 0));
  ok('F8 cancelado enquanto a rodada corria: não sai (a trava relê a planilha, não a memória)', h.EMAILS.length === 0 && cel('Envios_Email', idC, 'estado') === 'cancelado', [g, cel('Envios_Email', idC, 'estado')]);
  h.memo();
  zera();
  enviar({ assunto: 'Ficou preso', texto: 'c', para: { tipo: 'um', siglas: [P1] } });
  const idP = envioDe('Ficou preso').id;
  por(idP, 'estado', 'enviando'); por(idP, 'enviado_em', '2026-12-10 11:00');
  zera();
  g = marcados(quandoG(2026, 12, 10, 11, 20));
  ok('F9 envio que está "enviando" há pouco tempo não é mexido', g.presos === 0 && cel('Envios_Email', idP, 'estado') === 'enviando');
  g = marcados(quandoG(2026, 12, 10, 11, 45));
  ok('F10 depois de meia hora preso, vira "não saiu" com o motivo e não é reenviado', g.presos === 1 && h.EMAILS.length === 0 && envioDe('Ficou preso').estado === 'falhou' && envioDe('Ficou preso').motivo === 'interrompido', [g, envioDe('Ficou preso')]);
  irPara(2026, 12, 11, 10, 0);
  zera();
  const enviarDeVerdade = global.MailApp.sendEmail, c0 = cota();
  global.MailApp.sendEmail = m => { if (/p2@/.test(String(m.to))) throw new Error('recusado'); enviarDeVerdade(m); };
  r = enviar({ assunto: 'Metade sai', texto: 'c', para: { tipo: 'todos' } });
  global.MailApp.sendEmail = enviarDeVerdade;
  ok('F11 falha parcial: a resposta e o registro contam quem recebeu e quem não', r.ok && r.enviados === 1 && r.falhas === 1 && envioDe('Metade sai').estado === 'enviado' && envioDe('Metade sai').falhas === 1 && h.EMAILS.length === 1, r);
  ok('F12 o que não saiu volta para o limite do dia, que é contado por profissional', cota() - c0 === 1, [c0, cota()]);
  ok('F13 "um paciente" sem e-mail ou inativo: frase própria, nada gravado', (() => { const n = meus().envios.length; const a = enviar({ assunto: 'x', texto: 'y', para: { tipo: 'um', siglas: [P3] } }), b = enviar({ assunto: 'x', texto: 'y', para: { tipo: 'um', siglas: [P4] } }); return a.ok === false && a.erro === S('MSG_MEU_UM') && b.erro === S('MSG_MEU_UM') && meus().envios.length === n; })());
  ok('F14 o envio na hora acontece fora da trava de gravação', (() => { let dentro = null; const e0 = global.MailApp.sendEmail; global.MailApp.sendEmail = m => { dentro = av('_TRAVA_ATIVA_'); e0(m); }; enviar({ assunto: 'Fora da trava', texto: 'c', para: { tipo: 'um', siglas: [P1] } }); global.MailApp.sendEmail = e0; return dentro === false; })());
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  const NOVAS = ['profSalvarEmailProprio', 'profEnviarEmailProprio', 'profCancelarEnvioEmail'];
  ok('T1 VERSAO_PACOTE é 14.36 ou posterior', /^(14\.(3[6-9]|[4-9]\d)|2\d\.)/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 três ações novas: 110 no doPost', (src.match(/\n      case '/g) || []).length === 117, (src.match(/\n      case '/g) || []).length);
  ok('T3 salvar e cancelar gravam dentro da trava da ação; enviar trava só as gravações (o envio fica fora); nenhuma é pública', ['profSalvarEmailProprio', 'profCancelarEnvioEmail'].every(a => S('ACOES_COM_TRAVA').indexOf(a) !== -1) && S('ACOES_COM_TRAVA').indexOf('profEnviarEmailProprio') === -1 && NOVAS.every(a => S('ACOES_PUBLICAS').indexOf(a) === -1));
  ok('T4 sem crachá, as três são recusadas', NOVAS.every(a => { h.memo(); return h.post({ acao: a, dados: BASE, id: 'x' }).ok === false; }));
  ok('T5 o paciente não chama nenhuma das três', NOVAS.every(a => pac(P1, a, { dados: Object.assign({ para: { tipo: 'todos' } }, BASE), id: 'x' }).ok === false));
  ok('T6 e-mail próprio passa sempre o profissional ao envio', /_enviarEmail_\(p\.email, _meuMontar_\(m, p\.primeiro, nome, ass\), profId\)/.test(src) && /_enviarEmail_\(pacA\.email, emailA, alvo\.profissionalId\)/.test(src));
  ok('T7 as abas novas têm a coluna id e o envio marcado grava a marca antes de enviar', S('COLUNAS_EMAILS_PROPRIOS')[0] === 'id' && S('COLUNAS_ENVIOS_EMAIL')[0] === 'id' && /_ageEsquecer_\(aba\);\s+var atual = _ageLer_\(aba\)/.test(src) && src.indexOf("{ estado: 'enviando', enviado_em: agora.carimbo });") !== -1 && src.indexOf("{ estado: 'enviando', enviado_em: agora.carimbo });") < src.indexOf('lote = _meuEnviarLote_(controle, prof.profissional_id'));
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l) && !/^_enviarEmail_: recusado$/.test(l)); // a recusa é a falha provocada na prova F11
  ok('T8 o servidor não registrou nenhum erro e nenhum texto de e-mail foi para o log', inesperados.length === 0 && !logServidor.some(l => /recesso|Aviso dois|corpo/i.test(l)), inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
