/* Pacote 14.40 — bloqueio por local: o bloqueio pode fechar um local só; os outros continuam abertos no mesmo horário.
   Blocos: A bloqueio de antes (todos os locais) · B bloqueio de um local · T estrutura.
   Arnês e Google de mentira: os de backend_14_38.js. Agora simulado: quarta, 25/11/2026, 14:00. Uso: node scripts/testes/backend_14_40.js */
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
const livres = (sig, de) => pac(sig, 'lerHorariosLivres', { de: de });
const doDia = (r, iso) => (r.livres || []).filter(x => x.data === iso);
const noHorario = (sig, iso, hora) => doDia(livres(sig, iso), iso).filter(x => x.hora === hora)[0] || null;
const salvarGrade = grade => prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, avisos_sessao: 'Sim', endereco: 'Rua de Prova, 100, sala 12' }, grade: grade });
const bloq = d => prof('profSalvarBloqueio', { periodo: PER, dados: Object.assign({ id: uuid(), data_inicio: '2026-11-30', hora_inicio: '08:00', data_fim: '2026-11-30', hora_fim: '12:00', dia_todo: false, nome: 'Recesso de teste' }, d || {}) });
const bloqLido = id => prof('profLerAgenda', PER).bloqueios.filter(b => b.id === id)[0];
const pedir = (sig, d) => pac(sig, 'pacienteAgendarSessao', { dados: Object.assign({ id: uuid() }, d) });
salvarGrade(GRADE);

console.log('A. Bloqueio de antes (sem local): fecha o horário para todos os locais, como sempre');
tenta('A', () => {
  const b = uuid(); let r = bloq({ id: b, data_inicio: '2026-11-27', data_fim: '2026-11-27', hora_inicio: '09:00', hora_fim: '11:00' });
  ok('A1 salvo sem local: a coluna fica vazia e a leitura diz "todos"', r.ok === true && cel('Bloqueios', b, 'local') === '' && bloqLido(b).local === '' && bloqLido(b).local_nome === '', r.erro);
  const d = doDia(livres(P1, '2026-11-26'), '2026-11-27').map(x => x.hora);
  ok('A2 o paciente não vê 09:00 nem 10:00 de 27/11, e vê 08:00 e 11:00', d.indexOf('09:00') === -1 && d.indexOf('10:00') === -1 && d.indexOf('08:00') !== -1 && d.indexOf('11:00') !== -1, d);
  r = sessao(P1, { data: '2026-11-27', hora: '09:00', modalidade: 'online' });
  ok('A3 nenhuma sessão entra, em local nenhum, com a frase de sempre', r.ok === false && r.codigo === 'bloqueado' && r.local !== true && r.erro === S('MSG_AGE_BLOQUEADO'), r);
});

console.log('B. Bloqueio de um local só');
let CAM, bCons;
tenta('B', () => {
  CAM = uuid(); local({ id: CAM, nome: 'Consultório Cambuí' });
  bCons = uuid(); let r = bloq({ id: bCons, local: 'loc-consultorio' });
  ok('B1 salvo: o id do local em texto na planilha; a leitura traz o local e o nome dele', r.ok === true && cel('Bloqueios', bCons, 'local') === 'loc-consultorio' && bloqLido(bCons).local === 'loc-consultorio' && bloqLido(bCons).local_nome === 'Consultório', r.erro);
  let h = noHorario(P1, '2026-11-30', '09:00');
  ok('B2 30/11 às 09:00 continua livre para o paciente, só no on-line', !!h && h.locais.map(l => l.id).join() === 'loc-online' && h.modalidades.join() === 'online', h);
  h = noHorario(P1, '2026-11-30', '13:00');
  ok('B3 fora do bloqueio (13:00) os dois locais continuam', !!h && h.locais.length === 2 && h.modalidades.length === 2, h);
  r = sessao(P1, { data: '2026-11-30', hora: '09:00', local: 'loc-consultorio' });
  ok('B4 sessão no local bloqueado: recusada, com a frase do local', r.ok === false && r.codigo === 'bloqueado' && r.local === true && r.erro === S('MSG_AGE_BLOQUEADO_LOCAL'), r);
  r = sessao(P1, { data: '2026-11-30', hora: '09:00', modalidade: 'presencial' });
  ok('B5 sessão presencial sem local escolhido cai no consultório padrão: também recusada', r.ok === false && r.local === true, r);
  const sOn = uuid(); r = sessao(P1, { id: sOn, data: '2026-11-30', hora: '09:00', modalidade: 'online' });
  ok('B6 no mesmo horário, a sessão on-line entra', r.ok === true, r.erro);
  const sCam = uuid(); r = sessao(P2, { id: sCam, data: '2026-11-30', hora: '10:00', local: CAM });
  ok('B7 e a sessão no outro consultório também', r.ok === true && cel('Sessoes', sCam, 'local') === CAM, r.erro);
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: sCam, sigla: P2, data: '2026-11-30', hora: '10:00', duracao_min: 60, local: 'loc-consultorio', valor: '300', notas: '', avisos: TODAS } });
  ok('B8 trocar o local de uma sessão para o local bloqueado, sem mudar o horário: recusado', r.ok === false && r.local === true, r);
  r = bloq({ local: CAM, hora_inicio: '10:00', hora_fim: '11:00' });
  ok('B9 bloquear um local que tem sessão no período: recusado, como o bloqueio comum', r.ok === false && r.codigo === 'sessoes', r);
  r = bloq({ local: CAM, hora_inicio: '11:00', hora_fim: '12:00' });
  ok('B10 bloquear o Cambuí depois da sessão dele passa (a sessão on-line das 09:00 não é desse local)', r.ok === true, r.erro);
  r = bloq({ local: 'nao-existe' });
  ok('B11 local que não existe: recusado', r.ok === false && r.codigo === 'sem_local', r);
  const u = uuid(); let p = pedir(P1, { id: u, data: '2026-11-30', hora: '11:00', local: 'loc-consultorio', modalidade: 'presencial' });
  ok('B12 o paciente pede o local bloqueado por fora da tela: o pedido vale o local que o horário oferece (on-line)', p.ok === true && cel('Pedidos_Agenda', u, 'local') === 'loc-online', p.erro);
  const u2 = uuid(); p = pedir(P2, { id: u2, data: '2026-12-01', hora: '10:00', local: 'loc-consultorio' });
  bloq({ local: 'loc-consultorio', data_inicio: '2026-12-01', data_fim: '2026-12-01', dia_todo: true, hora_inicio: '', hora_fim: '' });
  r = prof('profDecidirPedido', { id: u2, aprovar: true, periodo: PER });
  ok('B13 pedido feito antes do bloqueio: ao aprovar, o local bloqueado é recusado e nenhuma sessão nasce', p.ok === true && r.ok === false && r.erro === S('MSG_AGE_BLOQUEADO_LOCAL') && cel('Pedidos_Agenda', u2, 'estado') === 'pendente', r);
  salvarGrade([1, 2, 3, 4, 5].map(d => (d === 4 ? { dia_semana: 4, hora_inicio: '08:00', hora_fim: '12:00', ativo: 'sim', locais: ['loc-consultorio'] } : { dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' })));
  bloq({ local: 'loc-consultorio', data_inicio: '2026-12-03', data_fim: '2026-12-03', hora_inicio: '08:00', hora_fim: '10:00' });
  const q = doDia(livres(P1, '2026-12-01'), '2026-12-03').map(x => x.hora);
  ok('B14 período que só atende no local bloqueado: o horário some para o paciente (08:00 e 09:00 fora; 10:00 e 11:00 ficam)', q.join() === '10:00,11:00', q);
  ok('B15 a leitura da Agenda traz o bloqueio do local também em bloqueios_futuros', prof('profLerAgenda', PER).bloqueios_futuros.filter(b => b.local === 'loc-consultorio').length === 3);
});

console.log('C. Sessões recorrentes e o bloqueio de um local');
tenta('C', () => {
  bloq({ local: CAM, data_inicio: '2026-12-21', data_fim: '2026-12-21', dia_todo: true, hora_inicio: '', hora_fim: '' });
  const rep = { cada: 1, unidade: 'semana', dias_semana: [1], fim_tipo: 'n', fim_n: 3 };
  let r = sessao(P1, { data: '2026-12-14', hora: '09:00', local: CAM, simular: true, repeticao: rep });
  ok('C1 recorrentes no local bloqueado em 21/12: a data é pulada e a série segue (14/12, 28/12 e 04/01)', r.ok === true && r.simulacao.datas.join() === '2026-12-14,2026-12-28,2027-01-04' && r.simulacao.puladas.join() === '2026-12-21', r.simulacao || r);
  r = sessao(P1, { data: '2026-12-14', hora: '09:00', modalidade: 'online', simular: true, repeticao: rep });
  ok('C2 as mesmas recorrentes on-line não pulam nada: o bloqueio é só do Cambuí', r.ok === true && r.simulacao.datas.join() === '2026-12-14,2026-12-21,2026-12-28' && r.simulacao.puladas.length === 0, r.simulacao || r);
});

console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE do 14.40 ou de um pacote publicado depois (o número de hoje é conferido em backend_16_11.js)', /^(14\.\d+|2\d\.)/.test(S('VERSAO_PACOTE')));
  ok('T2 nenhuma ação nova (110 (106 até o 14.35; as 3 dos e-mails do profissional são do 14.36)) e nenhuma aba nova; a coluna do bloqueio fica no fim e nasce na planilha', (src.match(/\n      case '/g) || []).length === 112 && S('COLUNAS_BLOQUEIOS').join() === 'id,data_inicio,hora_inicio,data_fim,hora_fim,dia_todo,nome,local' && h.cab(aba('Bloqueios')).indexOf('local') === 7);
  const oc = S('_ageOcupado_'), ctx = { sessoes: [], cfg: { duracao_slot_min: 60 }, bloqueios: [{ data_inicio: '2026-12-10', data_fim: '2026-12-10', hora_inicio: '08:00', hora_fim: '10:00', dia_todo: 'Nao', local: 'x' }, { data_inicio: '2026-12-11', data_fim: '2026-12-11', dia_todo: 'Sim', local: '' }] };
  ok('T3 a regra é pura: bloqueio de um local só conta para sessão daquele local; o de todos conta sempre', oc(ctx, '2026-12-10', '09:00', 60, null) === '' && oc(ctx, '2026-12-10', '09:00', 60, null, 'y') === '' && oc(ctx, '2026-12-10', '09:00', 60, null, 'x') === 'bloqueado_local' && oc(ctx, '2026-12-10', '10:00', 60, null, 'x') === '' && oc(ctx, '2026-12-11', '09:00', 60, null) === 'bloqueado' && oc(ctx, '2026-12-11', '09:00', 60, null, 'x') === 'bloqueado');
  const tudo = JSON.stringify(livres(P1, '2026-11-26')) + JSON.stringify(pac(P1, 'lerMinhasSessoes', {}));
  ok('T4 o paciente não recebe nada sobre bloqueio (nem nome, nem motivo)', !/bloque|Recesso/i.test(tudo));
  ok('T5 crachá de paciente não salva bloqueio', pac(P1, 'profSalvarBloqueio', { dados: { id: uuid(), data_inicio: '2026-12-20', data_fim: '2026-12-20', dia_todo: true, local: 'loc-online' } }).ok === false);
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T6 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
