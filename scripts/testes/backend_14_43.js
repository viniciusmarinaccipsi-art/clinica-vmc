/* Pacote 14.43 — sessão agendada em cima da hora (já começou e ainda não terminou).
   Blocos: A regra pura · B salvar · C e-mail pelo clique · D link sem senha · E mudar o horário · F link do Maps do local · T estrutura.
   Agora simulado: quarta, 25/11/2026, 14:05. Arnês: o da suíte 14.26.1.
   Uso: node scripts/testes/backend_14_43.js */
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


/* ---------------------------------------------------------------- A */
console.log('A. A fase da sessão (regra pura)');
tenta('A', () => {
  const f = S('_ageFase_'), ag = (d, h) => ({ data: d, hora: h });
  ok('A1 antes do início: antes', f('2026-11-25', '14:00', 60, ag('2026-11-25', '13:59')) === 'antes');
  ok('A2 no minuto do início: durante', f('2026-11-25', '14:00', 60, ag('2026-11-25', '14:00')) === 'durante');
  ok('A3 a um minuto do fim: durante', f('2026-11-25', '14:00', 60, ag('2026-11-25', '14:59')) === 'durante');
  ok('A4 no minuto do fim: depois', f('2026-11-25', '14:00', 60, ag('2026-11-25', '15:00')) === 'depois');
  ok('A5 a duração conta (30 minutos)', f('2026-11-25', '14:00', 30, ag('2026-11-25', '14:29')) === 'durante' && f('2026-11-25', '14:00', 30, ag('2026-11-25', '14:30')) === 'depois');
  ok('A6 sessão que atravessa a meia-noite', f('2026-11-25', '23:30', 60, ag('2026-11-26', '00:10')) === 'durante' && f('2026-11-25', '23:30', 60, ag('2026-11-26', '00:30')) === 'depois');
  ok('A7 dia anterior: depois; dia seguinte: antes', f('2026-11-24', '14:00', 60, ag('2026-11-25', '14:05')) === 'depois' && f('2026-11-26', '14:00', 60, ag('2026-11-25', '14:05')) === 'antes');
  ok('A9 duração vazia, zero ou que não é número: a sessão não tem "durante" (começou = terminou)', ['', 0, 'x', undefined].every(d => f('2026-11-25', '14:00', d, ag('2026-11-25', '14:00')) === 'depois' && f('2026-11-25', '14:00', d, ag('2026-11-25', '13:59')) === 'antes'));
  ok('A8 data ou hora que não se leem: vazio', f('', '14:00', 60, ag('2026-11-25', '14:05')) === '' && f('2026-11-25', '', 60, ag('2026-11-25', '14:05')) === '');
});

/* ---------------------------------------------------------------- B */
console.log('B. Salvar a sessão');
grade({ avisos_sessao: 'Sim', endereco: 'Rua de Exemplo, 100, sala 2' });
h.memo(); S('_ageConfigGravar_')(h.ctrl, 'google_calendar', 'Sim'); h.memo(); // o espelho do Google ligado (a profissional das provas é a dona do script)
irPara(2026, 11, 25, 14, 5);
const sAgora = uuid(), sLogo = uuid(), sOntem = uuid(), sAcabou = uuid();
tenta('B', () => {
  let r = sessao(P1, { id: sAgora, data: '2026-11-25', hora: '14:00', modalidade: 'online' });
  ok('B1 sessão das 14:00 agendada às 14:05: grava e oferece o envio (aviso = clique)', r.ok === true && r.aviso === 'clique' && r.em_andamento === undefined, { ok: r.ok, aviso: r.aviso, erro: r.erro });
  ok('B2 salvar não enviou e-mail nenhum', aoPaciente().length === 0, aoPaciente().length);
  r = sessao(P2, { id: sLogo, data: '2026-11-25', hora: '15:00', modalidade: 'presencial' });
  ok('B3 (controle) sessão que começa daqui a 55 minutos: como sempre (aviso = clique)', r.ok === true && r.aviso === 'clique', { aviso: r.aviso, erro: r.erro });
  r = sessao(P2, { id: sOntem, data: '2026-11-24', hora: '10:00' });
  ok('B4 (controle) sessão de ontem: grava e não oferece envio', r.ok === true && r.aviso === undefined, { aviso: r.aviso, erro: r.erro });
  r = sessao(P2, { id: sAcabou, data: '2026-11-25', hora: '13:00' });
  ok('B5 sessão de hoje que terminou há 5 minutos: grava e não oferece envio', r.ok === true && r.aviso === undefined, { aviso: r.aviso, erro: r.erro });
});

/* ---------------------------------------------------------------- C */
console.log('C. E-mail pelo clique');
tenta('C', () => {
  let antes = aoPaciente().length;
  let r = avisar(sAgora, { tipo: 'confirmacao' });
  const e = aoPaciente().slice(-1)[0] || {}, corpo = html(e) + ' ' + String(e.body || '');
  ok('C1 sessão em andamento: o e-mail do agendamento sai', r.ok === true && r.enviado === true && r.tipo === 'confirmacao' && aoPaciente().length === antes + 1 && /Sessão agendada/.test(String(e.subject)), { r: r, assunto: e.subject });
  ok('C2 sem "Confirmar presença", "Reagendar" e "Cancelar" (nenhum link sem senha)', !/Confirmar presen/.test(corpo) && !/[?]confirmar=/.test(corpo) && !/[?]reagendar=/.test(corpo) && !/[?]cancelar=/.test(corpo));
  ok('C3 com "Iniciar sessão on-line" e a sala da sessão', /Iniciar sess/.test(corpo) && /meet\.google\.com\/sala-/.test(corpo), corpo.slice(0, 200));
  ok('C4 a sala nasceu para a sessão criada depois do início', /^https:\/\/meet\.google\.com\/sala-/.test(String(lida(sAgora).meet_link)), lida(sAgora).meet_link);
  antes = aoPaciente().length;
  r = avisar(sAgora, { tipo: 'lembrete' });
  ok('C5 pedido de lembrete com a sessão em andamento vira o e-mail do agendamento ("está chegando" não cabe)', r.ok === true && r.tipo === 'confirmacao' && /Sessão agendada/.test(String(aoPaciente().slice(-1)[0].subject)), r);
  antes = aoPaciente().length;
  r = avisar(sOntem, { tipo: 'confirmacao' });
  ok('C6 sessão de ontem: o clique não envia (motivo terminou) e nenhum e-mail sai', r.ok === true && r.enviado === false && r.motivo === 'terminou' && aoPaciente().length === antes, r);
  r = avisar(sAcabou, { tipo: 'lembrete' });
  ok('C7 sessão que terminou há 5 minutos: também não envia', r.enviado === false && r.motivo === 'terminou' && aoPaciente().length === antes, r);
  r = avisar(sLogo, { tipo: 'lembrete' });
  ok('C8 (controle) sessão que ainda não começou: o lembrete continua saindo, com "Confirmar presença"', r.enviado === true && r.tipo === 'lembrete' && /Confirmar presen/.test(html(aoPaciente().slice(-1)[0])), r);
});

/* ---------------------------------------------------------------- D */
console.log('D. O link sem senha');
tenta('D', () => {
  const tA = tokenDe(sAgora), tL = tokenDe(sLogo);
  let r = pub({ t: tA });
  ok('D1 sessão em andamento: o link não vence — código andamento, com dia, hora e a sala', r.ok === false && r.codigo === 'andamento' && r.data === '2026-11-25' && r.hora === '14:00' && r.hoje === '2026-11-25' && r.modalidade === 'online' && /^https:\/\/meet\.google\.com\//.test(r.meet_link), r);
  ok('D2 a resposta não leva nome, sigla, telefone ou e-mail', Object.keys(r).sort().join(',') === 'codigo,data,endereco,erro,estado,hoje,hora,mapa,meet_link,modalidade,ok', Object.keys(r).sort());
  ok('D3 e não grava nada: a sessão continua sem confirmação', cel('Sessoes', sAgora, 'confirmada_em') === '' && cel('Sessoes', sAgora, 'estado') !== 'realizada', estadoDe(sAgora));
  r = pub({ t: tL });
  ok('D4 (controle) antes do início o link confirma, como sempre', r.ok === true && cel('Sessoes', sLogo, 'confirmada_em') !== '', r);
  irPara(2026, 11, 25, 15, 5);
  r = pub({ t: tL });
  ok('D5 a presencial em andamento: código andamento, com o campo do endereço e sem sala', r.ok === false && r.codigo === 'andamento' && r.modalidade === 'presencial' && r.meet_link === '' && r.endereco === 'Rua de Exemplo, 100, sala 2' && /^https:\/\//.test(r.mapa), r);
  r = pub({ t: tA });
  ok('D6 a das 14:00 terminou às 15:00: o link vence', r.ok === false && r.codigo === 'vencido', r);
  irPara(2026, 11, 25, 16, 0);
  r = pub({ t: tL });
  ok('D7 no minuto em que a sessão termina o link vence', r.ok === false && r.codigo === 'vencido', r);
  irPara(2026, 11, 25, 14, 5);
  const outra = (acao, id) => { h.memo(); return h.post({ acao: acao, t: String(S(acao === 'cancelarSessaoPorLink' ? '_ageLinkCancelar_' : '_ageLinkReagendar_')('PROF_NP', id)).split('=').slice(1).join('=') }); };
  r = outra('cancelarSessaoPorLink', sAgora);
  ok('D9 o link de cancelar, com a sessão em andamento, continua vencido', r.ok === false && r.codigo === 'vencido', r);
  r = outra('reagendarSessaoPorLink', sAgora);
  ok('D10 o link de reagendar, com a sessão em andamento, continua vencido', r.ok === false && r.codigo === 'vencido', r);
  r = pac(P1, 'pacienteConfirmarSessao', { id: sAgora });
  ok('D11 pelo perfil, o paciente continua sem poder confirmar a sessão que já começou', r.ok === false && cel('Sessoes', sAgora, 'confirmada_em') === '', r);
  prof('profMarcarSituacao', { id: sAgora, situacao: 'realizada', periodo: PER });
  r = pub({ t: tA });
  ok('D12 sessão em andamento com o status já informado (Realizada): o link vence', r.ok === false && r.codigo === 'vencido', r);
  r = pub({ t: 'x.y' });
  ok('D8 token inválido continua vencido', r.ok === false && r.codigo === 'vencido', r);
  irPara(2026, 11, 25, 14, 5);
});

/* ---------------------------------------------------------------- E */
console.log('E. Mudar o horário');
const sMuda = uuid();
tenta('E', () => {
  let r = sessao(P1, { id: sMuda, data: '2026-12-02', hora: '10:00' });
  ok('E0 sessão futura criada', r.ok === true && r.aviso === 'clique', r.erro);
  r = sessao(P1, { id: sMuda, data: '2026-11-23', hora: '10:00' });
  ok('E1 mudada para um horário que já terminou: grava e não oferece o e-mail de reagendamento', r.ok === true && r.remarcada === true && r.aviso === undefined, { ok: r.ok, aviso: r.aviso, erro: r.erro });
  irPara(2026, 11, 25, 17, 5);
  r = sessao(P1, { id: sMuda, data: '2026-11-25', hora: '17:00' });
  ok('E3 mudada para um horário em andamento (17:00, às 17:05): oferece o envio', r.ok === true && r.aviso === 'clique', { aviso: r.aviso, erro: r.erro });
  let nAnt = aoPaciente().length;
  let av2 = avisar(sMuda, { tipo: 'remarcacao', anterior: { data: '2026-11-23', hora: '10:00' } });
  ok('E4 o e-mail de reagendamento sai com a sessão em andamento, sem link de confirmar, reagendar ou cancelar', av2.enviado === true && av2.tipo === 'remarcacao' && aoPaciente().length === nAnt + 1 && !/[?](confirmar|reagendar|cancelar)=/.test(html(aoPaciente().slice(-1)[0])), av2);
  irPara(2026, 11, 25, 14, 5);
  r = sessao(P1, { id: sMuda, data: '2026-12-03', hora: '10:00' });
  ok('E2 (controle) mudada para o futuro: oferece, como sempre', r.ok === true && r.aviso === 'clique', { aviso: r.aviso, erro: r.erro });
});

/* ---------------------------------------------------------------- F */
console.log('F. O link do Google Maps do local');
tenta('F', () => {
  const limpo = S('_mapaLinkLimpo_'), LINK = 'https://maps.app.goo.gl/AbCdEf123456789';
  ok('F1 só endereço do Google Maps passa', [LINK, 'https://goo.gl/maps/AbC12', 'https://www.google.com/maps/place/Exemplo/@0.0,0.0,17z', 'https://maps.google.com/?q=Rua+de+Exemplo+100'].every(u => limpo(u) === u)
    && ['http://maps.app.goo.gl/x', 'https://exemplo.test/maps.app.goo.gl/x', 'https://maps.app.goo.gl.exemplo.test/x', 'https://www.google.com.exemplo.test/maps/x', 'https://maps.google.com/url?q=https://exemplo.test', 'https://www.google.com/maps/../url?q=https://exemplo.test', 'https://www.google.com/maps/%2e%2e/url?q=x', 'https://www.google.com/maps/%2E%2E%2Fx', 'https://www.google.com/maps/url', 'javascript:alert(1)', LINK + '" onclick="x', LINK + ' x', LINK + '<b>', 'https://maps.app.goo.gl/' + 'a'.repeat(1000), '', null, undefined].every(u => limpo(u) === ''));
  const local = d => prof('profSalvarLocal', { periodo: PER, dados: Object.assign({ id: 'loc-consultorio', nome: 'Consultório', tipo: 'presencial', endereco: 'Rua de Exemplo, 100, sala 2', cor: 'verde-agua' }, d) });
  const temAba = () => !!h.ctrl.getSheetByName('Locais');
  let r = local({ mapa_link: 'https://exemplo.test/mapa' });
  ok('F2 link que não é do Google Maps: recusado, com a frase, e nada é gravado', r.ok === false && r.codigo === 'mapa_link' && /Compartilhar/.test(r.erro) && !temAba(), r);
  r = local({ mapa_link: '  ' + LINK + ' ' });
  const doLocal = () => prof('profLerAgenda', PER).config.locais.filter(l => l.id === 'loc-consultorio')[0];
  ok('F3 link do Maps: gravado como texto na coluna nova e devolvido na lista de locais', r.ok === true && cel('Locais', 'loc-consultorio', 'mapa_link') === LINK && doLocal().mapa_link === LINK && cel('Locais', 'loc-online', 'mapa_link') === '', [r.erro, doLocal()]);
  irPara(2026, 11, 25, 15, 5);
  ok('F4 a sessão presencial do local leva o link colado (leitura do profissional)', lida(sLogo).mapa === LINK && lida(sLogo).endereco === 'Rua de Exemplo, 100, sala 2' && lida(sAgora).mapa === '', [lida(sLogo).mapa, lida(sAgora).mapa]);
  r = pub({ t: tokenDe(sLogo) });
  ok('F5 a página do link, com a sessão em andamento, abre o mapa pelo link colado', r.codigo === 'andamento' && r.mapa === LINK, r);
  const nAnt = aoPaciente().length, av = avisar(sLogo, { tipo: 'confirmacao' }), corpoE = html(aoPaciente().slice(-1)[0] || {});
  ok('F6 o botão "Abrir o endereço no mapa" do e-mail leva o link colado', av.enviado === true && aoPaciente().length === nAnt + 1 && corpoE.indexOf(LINK) !== -1 && corpoE.indexOf('maps/search') === -1, av);
  r = local({});
  ok('F7 salvar sem o campo (página antiga aberta) não apaga o link', r.ok === true && cel('Locais', 'loc-consultorio', 'mapa_link') === LINK, r.erro);
  r = local({ mapa_link: '' });
  ok('F8 campo apagado: o mapa volta a ser a busca pelo endereço', r.ok === true && cel('Locais', 'loc-consultorio', 'mapa_link') === '' && /^https:\/\/www\.google\.com\/maps\/search\//.test(lida(sLogo).mapa), [r.erro, lida(sLogo).mapa]);
  r = prof('profSalvarLocal', { periodo: PER, dados: { id: 'loc-online', nome: 'On-line', tipo: 'online', cor: 'azul', mapa_link: LINK } });
  ok('F9 local on-line nunca guarda link de mapa', r.ok === true && cel('Locais', 'loc-online', 'mapa_link') === '', r.erro);
  irPara(2026, 11, 25, 14, 5);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  ok('T1 VERSAO_PACOTE = 14.45 ou posterior (21.1)', /^(14\.45|2\d\.)/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 (controle) a confirmação continua fechando no início da sessão', S('_ageConfirmaAberta_')('2026-11-25', '14:00', { data: '2026-11-25', hora: '14:00' }, {}) === false);
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T3 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
