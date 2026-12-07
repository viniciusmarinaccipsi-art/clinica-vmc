/* Pacote 14.39 — horários por local: a Grade diz onde o profissional atende em cada período, o horário livre traz os locais e o pedido do paciente leva o local.
   Blocos: A Grade de antes (sem locais marcados) · B locais marcados · C reagendar · T estrutura.
   Arnês e Google de mentira: os de backend_14_38.js. Agora simulado: quarta, 25/11/2026, 14:00. Uso: node scripts/testes/backend_14_39.js */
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
av('CONFIRMAR_ABRE_PADRAO = 100000'); // 14.26.1: esta suíte confirma a presença com muita antecedência (regra de antes); a janela de 48 horas é provada em backend_14_26_1.js
av('MSG_PADRAO.lembrete.horas = 24'); // 14.30: esta suíte foi escrita com o segundo lembrete 24 horas antes; o padrão passou a 36 (provado em backend_14_30.js)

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
prof('profAgendaConectar', { periodo: PER });

const minha = (sig, id) => (pac(sig, 'lerMinhasSessoes', {}).sessoes || []).filter(x => x.id === id)[0];
const locais = () => prof('profLerAgenda', PER).config.locais;
const local = d => prof('profSalvarLocal', { periodo: PER, dados: Object.assign({ id: uuid(), nome: 'Consultório Cambuí', tipo: 'presencial', endereco: 'Avenida de Prova, 2000, sala 5', cor: 'rosa', valor: '320,00', duracao_min: 60, desde: '', ativo: true }, d || {}) });
const linhasLocais = () => (aba('Locais') ? aba('Locais').getLastRow() - 1 : -1);
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, avisos_sessao: 'Sim', endereco: 'Rua de Prova, 100, sala 12' }, grade: GRADE });

av("AGENDAR_ULTIMO_PADRAO = '4s'"); // a suíte pede horários até quatro semanas à frente
const livres = (sig, de, sessaoId) => pac(sig, 'lerHorariosLivres', Object.assign({ de: de }, sessaoId ? { sessao: sessaoId } : {}));
const doDia = (r, iso) => (r.livres || []).filter(x => x.data === iso);
const lerGrade = () => prof('profLerGrade', {});
const salvarGrade = grade => prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, avisos_sessao: 'Sim', endereco: 'Rua de Prova, 100, sala 12' }, grade: grade });
const pedir = (sig, d) => pac(sig, 'pacienteAgendarSessao', { dados: Object.assign({ id: uuid() }, d) });
const pedidoDe = id => ({ local: cel('Pedidos_Agenda', id, 'local'), modalidade: cel('Pedidos_Agenda', id, 'modalidade'), estado: cel('Pedidos_Agenda', id, 'estado') });
const aprovar = (id, quando) => prof('profDecidirPedido', Object.assign({ id: id, aprovar: true, periodo: PER }, quando ? { quando: quando } : {}));
const sessaoDe = id => ({ local: cel('Sessoes', id, 'local'), modalidade: cel('Sessoes', id, 'modalidade'), dur: cel('Sessoes', id, 'duracao_min'), valor: cel('Sessoes', id, 'valor'), data: cel('Sessoes', id, 'data') });
const colGrade = n => { const a = aba('Grade_Horarios'), c = h.cab(a).indexOf(n); return a.getDataRange().getDisplayValues().slice(1).map(l => l[c]); };
salvarGrade(GRADE);

console.log('A. Grade de antes do 14.39 (sem locais marcados): tudo como antes, e o horário livre já diz onde é');
tenta('A', () => {
  const g = lerGrade();
  ok('A1 a leitura da Grade traz os locais do profissional e, em cada período, nenhum local marcado e os que valem hoje (consultório e on-line)', g.ok === true && g.locais.length === 2 && g.grade.length === 5 && g.grade.every(j => j.locais.length === 0 && j.locais_hoje.join() === 'loc-consultorio,loc-online'), g.grade[0]);
  const r = livres(P1, '2026-11-26'), d = doDia(r, '2026-11-27');
  ok('A2 os horários livres são os mesmos de antes (sexta 27/11, 08:00 a 17:00) e cada um traz as duas modalidades e os dois locais, com o endereço do consultório', d.length === 10 && d[0].hora === '08:00' && d.every(x => x.modalidades.join() === 'presencial,online' && x.locais.length === 2) && d[0].locais.filter(l => l.id === 'loc-consultorio')[0].endereco === 'Rua de Prova, 100, sala 12' && d[0].locais.filter(l => l.id === 'loc-online')[0].endereco === '', d[0]);
  ok('A3 o local que o paciente recebe tem só id, nome, tipo e endereço', Object.keys(d[0].locais[0]).sort().join() === 'endereco,id,nome,tipo');
  const u = uuid(); let p = pedir(P1, { id: u, data: '2026-11-27', hora: '09:00', modalidade: 'online' });
  ok('A4 pedido sem local, só com a modalidade (página antiga): vale o local da modalidade', p.ok === true && pedidoDe(u).local === 'loc-online' && pedidoDe(u).modalidade === 'online', p.erro);
  ok('A5 o pedido chega ao profissional com o nome do local; o paciente também o vê', prof('profLerAgenda', PER).pedidos.filter(x => x.id === u)[0].local_nome === 'On-line' && p.pedidos_agendar.filter(x => x.id === u)[0].local_nome === 'On-line');
  ok('A5b nos blocos do Início o pedido também vem com o nome do local', JSON.stringify(prof('profLerFinanceiro', { so: 'inicio', por_paciente: true })).indexOf('"local_nome":"On-line"') !== -1);
  const a = aprovar(u);
  ok('A6 aprovado: a sessão nasce on-line, no local on-line, com a duração da Grade', a.ok === true && sessaoDe('ag-' + u).local === 'loc-online' && sessaoDe('ag-' + u).modalidade === 'online' && sessaoDe('ag-' + u).dur === '60', a.erro);
  ok('A7 salvar a Grade sem locais continua valendo: a coluna nasce vazia e a modalidade fica a que veio', colGrade('locais').every(v => v === '') && colGrade('modalidade').every(v => v === 'ambas'));
});

console.log('B. Locais marcados em cada período');
let CAM, NOVO;
tenta('B', () => {
  CAM = uuid(); NOVO = uuid();
  local({ id: CAM, nome: 'Consultório Cambuí', duracao_min: 50 });
  local({ id: NOVO, nome: 'Consultório Novo', endereco: 'Praça Nova, 7', cor: 'lilas', valor: '', duracao_min: '', desde: '2026-12-01' });
  const G2 = [
    { dia_semana: 1, hora_inicio: '08:00', hora_fim: '12:00', ativo: 'sim', locais: [CAM] },
    { dia_semana: 2, hora_inicio: '08:00', hora_fim: '18:00', ativo: 'sim', locais: ['loc-online', 'loc-consultorio'] },
    { dia_semana: 3, hora_inicio: '08:00', hora_fim: '12:00', ativo: 'sim', locais: [NOVO] },
    { dia_semana: 4, hora_inicio: '08:00', hora_fim: '18:00', ativo: 'sim', modalidade: 'ambas' },
    { dia_semana: 5, hora_inicio: '08:00', hora_fim: '12:00', ativo: 'sim', locais: [NOVO] }];
  let r = salvarGrade(G2);
  ok('B1 salvar: os ids ficam na coluna locais e a modalidade de cada período vem dos locais (presencial, ambas, presencial); o período sem locais guarda a modalidade que veio', r.ok === true && colGrade('locais').join('|') === [CAM, 'loc-online loc-consultorio', NOVO, '', NOVO].join('|') && colGrade('modalidade').join() === 'presencial,ambas,presencial,ambas,presencial', [r.erro, colGrade('locais'), colGrade('modalidade')]);
  const g = lerGrade();
  ok('B2 a Grade lê de volta os locais de cada período', g.grade[0].locais.join() === CAM && g.grade[1].locais.join() === 'loc-online,loc-consultorio' && g.grade[3].locais.length === 0 && g.locais.length === 4);
  r = livres(P1, '2026-11-26');
  const seg = doDia(r, '2026-11-30'), ter = doDia(livres(P1, '2026-12-01'), '2026-12-01');
  ok('B3 segunda, 30/11: só o Consultório Cambuí, com o endereço dele, das 08:00 às 11:00', seg.length === 4 && seg.every(x => x.modalidades.join() === 'presencial' && x.locais.length === 1 && x.locais[0].id === CAM && x.locais[0].endereco === 'Avenida de Prova, 2000, sala 5'), seg[0]);
  ok('B4 terça, 01/12: o on-line e o consultório, e nenhum outro local', ter.length === 10 && ter.every(x => x.locais.map(l => l.id).sort().join() === 'loc-consultorio,loc-online' && x.modalidades.length === 2), ter[0]);
  ok('B5 "Atendo aqui a partir de" 01/12: sexta 27/11 não tem horário (o local ainda não vale) e quarta 02/12 tem, no Consultório Novo', doDia(r, '2026-11-27').length === 0 && doDia(livres(P1, '2026-12-01'), '2026-12-02').length === 4 && doDia(livres(P1, '2026-12-01'), '2026-12-02')[0].locais[0].id === NOVO);
  ok('B6 quinta (período sem locais marcados) continua como antes: o padrão de cada modalidade', doDia(r, '2026-11-26').every(x => x.locais.map(l => l.id).join() === 'loc-consultorio,loc-online'));
  const u1 = uuid(); h.EMAILS.length = 0;
  let p = pedir(P1, { id: u1, data: '2026-11-30', hora: '10:00', local: 'loc-online', modalidade: 'online' });
  ok('B7 pedir um local que o horário não oferece: vale o que o horário oferece (Cambuí, presencial)', p.ok === true && pedidoDe(u1).local === CAM && pedidoDe(u1).modalidade === 'presencial', p.erro);
  ok('B8 o aviso ao profissional diz o local', h.EMAILS.length === 1 && h.EMAILS[0].body.indexOf('pediu para agendar uma sessão em 30/11 às 10:00 (Consultório Cambuí).') !== -1 && h.EMAILS[0].to !== 'p1@exemplo.test', h.EMAILS.map(e => e.body.slice(0, 200)));
  let a = aprovar(u1);
  ok('B9 aprovado: a sessão nasce no Cambuí, presencial, com a duração padrão do local (50) e, sem valor no cadastro do paciente, o valor padrão do local', a.ok === true && sessaoDe('ag-' + u1).local === CAM && sessaoDe('ag-' + u1).modalidade === 'presencial' && sessaoDe('ag-' + u1).dur === '50' && sessaoDe('ag-' + u1).valor === '320,00', sessaoDe('ag-' + u1));
  ok('B10 a sessão aprovada vai ao paciente com o endereço do local', minha(P1, 'ag-' + u1).endereco === 'Avenida de Prova, 2000, sala 5');
  const u2 = uuid(); p = pedir(P2, { id: u2, data: '2026-12-01', hora: '09:00', local: 'loc-online', modalidade: 'presencial' });
  ok('B11 o local escolhido manda na modalidade: on-line', p.ok === true && pedidoDe(u2).local === 'loc-online' && pedidoDe(u2).modalidade === 'online');
  a = aprovar(u2, { data: '2026-11-30', hora: '08:00' });
  ok('B12 aprovado em OUTRO horário, que só oferece o Cambuí: a sessão nasce onde a Grade atende ali (Cambuí, presencial)', a.ok === true && sessaoDe('ag-' + u2).local === CAM && sessaoDe('ag-' + u2).modalidade === 'presencial' && sessaoDe('ag-' + u2).data === '2026-11-30', [a.erro, sessaoDe('ag-' + u2)]);
  r = salvarGrade([{ dia_semana: 1, hora_inicio: '08:00', hora_fim: '12:00', ativo: 'sim', locais: ['nao-existe'] }]);
  ok('B13 local que não existe na Grade: recusado, e a Grade continua a de antes', r.ok === false && r.codigo === 'sem_local' && colGrade('locais').length === 5, r);
  local({ id: CAM, nome: 'Consultório Cambuí', duracao_min: 50, ativo: false });
  ok('B14 local desativado: o período dele deixa de oferecer horário, e não pode ser marcado na Grade', doDia(livres(P1, '2026-11-26'), '2026-11-30').length === 0 && salvarGrade([{ dia_semana: 1, hora_inicio: '08:00', hora_fim: '12:00', ativo: 'sim', locais: [CAM] }]).ok === false);
  ok('B15 na leitura da Grade, o período do local desativado mostra que hoje não vale nenhum', lerGrade().grade[0].locais.join() === CAM && lerGrade().grade[0].locais_hoje.length === 0);
  local({ id: CAM, nome: 'Consultório Cambuí', duracao_min: 50, ativo: true });
});

console.log('C. Reagendar e repor: o paciente escolhe o local');
tenta('C', () => {
  const s1 = uuid(); let r = sessao(P2, { id: s1, data: '2026-12-01', hora: '15:00', local: 'loc-consultorio' });
  const s2 = uuid(); sessao(P1, { id: s2, data: '2026-12-01', hora: '14:00', local: 'loc-consultorio' });
  const u1 = uuid();
  let p = pac(P2, 'pacientePedirAgenda', { dados: { id: u1, tipo: 'remarcar', sessao_id: s1, data: '2026-12-02', hora: '09:00', local: NOVO } });
  ok('C1 pedido de reagendar com o local escolhido: o pedido guarda o local', p.ok === true && pedidoDe(u1).local === NOVO, p.erro);
  let a = aprovar(u1);
  const n1 = ('rg-' + s1).slice(0, 60);
  ok('C2 aprovado: a sessão nova nasce no local escolhido, com o endereço dele', a.ok === true && sessaoDe(n1).local === NOVO && sessaoDe(n1).modalidade === 'presencial' && minha(P2, n1).endereco === 'Praça Nova, 7', [a.erro, sessaoDe(n1)]);
  const u2 = uuid();
  p = pac(P1, 'pacientePedirAgenda', { dados: { id: u2, tipo: 'remarcar', sessao_id: s2, data: '2026-12-01', hora: '16:00' } });
  ok('C3 sem escolher (página antiga): vale o local da sessão original, se o horário o oferece', p.ok === true && pedidoDe(u2).local === 'loc-consultorio', p.erro);
  a = aprovar(u2);
  ok('C4 aprovado: a sessão nova continua no consultório', a.ok === true && sessaoDe(('rg-' + s2).slice(0, 60)).local === 'loc-consultorio');
  const s3 = uuid(); sessao(P1, { id: s3, data: '2026-12-08', hora: '14:00', local: 'loc-consultorio' });
  const u3 = uuid();
  p = pac(P1, 'pacientePedirAgenda', { dados: { id: u3, tipo: 'remarcar', sessao_id: s3, data: '2026-12-10', hora: '19:30', preferido: true } });
  ok('C5 dia e hora preferidos (fora dos livres): o pedido não leva local e, aprovado, a sessão mantém o da original', p.ok === true && pedidoDe(u3).local === '' && aprovar(u3).ok === true && sessaoDe(('rg-' + s3).slice(0, 60)).local === 'loc-consultorio', p.erro);
});

console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE do 14.39 ou de um pacote publicado depois (o número de hoje é conferido em backend_16_11.js)', /^(14\.\d+|2\d\.)/.test(S('VERSAO_PACOTE')));
  ok('T2 nenhuma ação nova (110 (106 até o 14.35; as 3 dos e-mails do profissional são do 14.36) desde o 14.34) e nenhuma aba nova; a coluna do pedido fica no fim', (src.match(/\n      case '/g) || []).length === 111 && S('COLUNAS_PEDIDOS_AGENDA').slice(-1)[0] === 'local' && h.cab(aba('Pedidos_Agenda')).indexOf('local') !== -1 && h.cab(aba('Grade_Horarios')).join() === 'dia_semana,hora_inicio,hora_fim,modalidade,ativo,locais');
  const jl = S('_ageJanelaLocais_'), ls = [{ id: 'a', tipo: 'online', ativo: true, desde: '' }, { id: 'b', tipo: 'presencial', ativo: true, desde: '' }, { id: 'c', tipo: 'presencial', ativo: true, desde: '2026-12-01' }, { id: 'd', tipo: 'presencial', ativo: false, desde: '' }];
  ok('T3 a regra dos locais do período é pura: marcados que valem na data; sem marcar, o padrão da modalidade naquela data', jl({ locais: ls }, { locais: ['b', 'c', 'd'] }, '2026-11-30').map(l => l.id).join() === 'b' && jl({ locais: ls }, { locais: ['b', 'c', 'd'] }, '2026-12-01').map(l => l.id).join() === 'b,c' && jl({ locais: ls }, { modalidade: 'ambas', locais: [] }, '2026-12-05').map(l => l.id).join() === 'c,a' && jl({ locais: ls }, { modalidade: 'online', locais: [] }, '2026-12-05').map(l => l.id).join() === 'a');
  const tudo = JSON.stringify(livres(P1, '2026-11-26')) + JSON.stringify(pac(P1, 'lerMinhasSessoes', {}));
  ok('T4 o paciente não recebe valor de local nem a cor', tudo.indexOf('320,00') === -1 && tudo.indexOf('"cor"') === -1);
  ok('T5 crachá de paciente não lê nem salva a Grade', pac(P1, 'profLerGrade', {}).ok === false && pac(P1, 'profSalvarGrade', { config: {}, grade: [] }).ok === false);
  ok('T5b o link público de reagendar (14.34) não devolve a lista de locais', /semLocais\(l\.livres\), sugeridos: semLocais\(l\.sugeridos\)/.test(src));
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T6 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
