/* Pacote 14.38 — locais de atendimento: aba Locais, a sessão escolhe o local e o endereço sai do local.
   Blocos: A sem a aba (deduzidos, tudo como antes) · B cadastro · C a sessão com local · D desativar · T estrutura.
   Arnês e Google de mentira: os de backend_14_31.js. Agora simulado: quarta, 25/11/2026, 14:00. Uso: node scripts/testes/backend_14_38.js */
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

console.log('A. Sem a aba Locais: os locais são deduzidos da configuração e tudo continua como antes');
let sPres, sOn;
tenta('A', () => {
  let ls = locais();
  ok('A1 dois locais deduzidos: o on-line e o consultório com o endereço da configuração; nenhuma aba nasce por ler', ls.length === 2 && ls[0].id === 'loc-online' && ls[0].tipo === 'online' && ls[1].id === 'loc-consultorio' && ls[1].endereco === 'Rua de Prova, 100, sala 12' && ls.every(l => l.deduzido && l.ativo) && linhasLocais() === -1, ls);
  let r = sessao(P1, { data: '2026-12-02', hora: '10:00' }); sPres = r.agenda.sessoes.filter(x => x.sigla === P1)[0].id;
  r = sessao(P2, { data: '2026-12-02', hora: '11:00', modalidade: 'online' }); sOn = r.agenda.sessoes.filter(x => x.sigla === P2)[0].id;
  ok('A2 sessão presencial sem local: vale o consultório e o endereço de sempre; a on-line vale o local on-line', lida(sPres).local === 'loc-consultorio' && lida(sPres).endereco === 'Rua de Prova, 100, sala 12' && lida(sOn).local === 'loc-online' && lida(sOn).endereco === '' && cel('Sessoes', sPres, 'local') === '');
  prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, avisos_sessao: 'Sim', endereco: 'Rua de Prova, 100, sala 12', endereco_novo: 'Praça Nova, 7', endereco_novo_desde: '2027-01-01' }, grade: GRADE });
  ls = locais();
  const sJan = sessao(P1, { data: '2027-01-06', hora: '10:00' }).agenda.sessoes.filter(x => x.data === '2027-01-06')[0].id;
  ok('A3 o "novo endereço a partir de" vira um terceiro local deduzido, com a data; a sessão depois da data usa o endereço novo e a de antes, o antigo', ls.length === 3 && ls[2].id === 'loc-consultorio-novo' && ls[2].desde === '2027-01-01' && lida(sJan).local === 'loc-consultorio-novo' && lida(sJan).endereco === 'Praça Nova, 7' && lida(sPres).endereco === 'Rua de Prova, 100, sala 12', [ls.map(l => l.id), lida(sJan).endereco]);
  ok('A4 o que o paciente lê e o link público continuam com o endereço certo', minha(P1, sPres).endereco === 'Rua de Prova, 100, sala 12' && pub({ t: tokenDe(sPres) }).endereco === 'Rua de Prova, 100, sala 12');
  h.EMAILS.length = 0;
  r = prof('profAvisarSessao', { id: sPres, dados: {} });
  ok('A5 o e-mail da sessão diz "Endereço: (endereço)", sem nome de local, como antes', r.enviado === true && h.EMAILS.length === 1 && h.EMAILS[0].body.indexOf('Endereço: Rua de Prova, 100, sala 12.') !== -1, h.EMAILS[0] && h.EMAILS[0].body.slice(0, 400));
});

console.log('B. Cadastro de locais');
let CAMBUI = uuid();
tenta('B', () => {
  ok('B1 recusas: sem nome, cor fora da paleta, id inválido e data inválida — nada é gravado e a aba não nasce por erro de validação', local({ nome: '  ' }).codigo === 'sem_nome' && local({ cor: 'vermelho' }).codigo === 'sem_cor' && local({ id: 'x' }).ok === false && local({ desde: '31/12' }).ok === false && linhasLocais() === -1, linhasLocais());
  let r = local({ id: CAMBUI });
  const ls = r.agenda.config.locais;
  ok('B2 primeiro Salvar: a aba nasce com os três deduzidos (mesmos ids) mais o novo; a resposta já traz os quatro', r.ok === true && linhasLocais() === 4 && ls.map(l => l.id).join() === 'loc-online,loc-consultorio,loc-consultorio-novo,' + CAMBUI && ls.every(l => l.deduzido === false && Object.keys(l).sort().join() === 'ativo,cor,deduzido,desde,duracao_min,endereco,id,mapa_link,nome,tipo,valor'), ls.map(l => Object.keys(l)));
  const celL = (id, col) => cel('Locais', id, col);
  const valor = aba('Locais').getRange(h.linhaDe(aba('Locais'), 'id', CAMBUI), h.cab(aba('Locais')).indexOf('valor') + 1).getValue();
  ok('B3 o que foi gravado, lido de volta, é texto literal: nome, tipo, endereço, cor, valor "320,00", duração 60 e ativo Sim', celL(CAMBUI, 'nome') === 'Consultório Cambuí' && celL(CAMBUI, 'tipo') === 'presencial' && celL(CAMBUI, 'endereco') === 'Avenida de Prova, 2000, sala 5' && celL(CAMBUI, 'cor') === 'rosa' && celL(CAMBUI, 'valor') === '320,00' && typeof valor === 'string' && celL(CAMBUI, 'duracao_min') === '60' && celL(CAMBUI, 'ativo') === 'Sim' && celL('loc-consultorio-novo', 'desde') === '2027-01-01', [celL(CAMBUI, 'valor'), typeof valor]);
  ok('B4 as sessões de antes continuam com o mesmo endereço depois que a aba nasceu', lida(sPres).endereco === 'Rua de Prova, 100, sala 12' && lida(sPres).local === 'loc-consultorio');
  ok('B5 nome repetido é recusado; editar o mesmo local com o mesmo nome passa (troca só a cor)', local({ nome: 'consultório cambuí' }).codigo === 'nome_repetido' && local({ id: CAMBUI, cor: 'turquesa' }).ok === true && celL(CAMBUI, 'cor') === 'turquesa' && linhasLocais() === 4);
  ok('B6 local on-line não guarda endereço; duração fora de 10 a 240 fica em branco', local({ nome: 'Sala virtual 2', tipo: 'online', endereco: 'não devia', duracao_min: 999 }).ok === true && locais().filter(l => l.nome === 'Sala virtual 2')[0].endereco === '' && locais().filter(l => l.nome === 'Sala virtual 2')[0].duracao_min === '');
  ok('B7 nome com sinais (= no começo, & < > " \') é guardado como texto e volta igual', local({ nome: '=Sala & <b>"2"</b>' }).ok === true && locais().some(l => l.nome === '=Sala & <b>"2"</b>'));
});

console.log('C. A sessão escolhe o local');
let sCam;
tenta('C', () => {
  let r = sessao(P1, { data: '2026-12-03', hora: '10:00', modalidade: 'online', local: CAMBUI });
  sCam = r.agenda.sessoes.filter(x => x.data === '2026-12-03' && x.sigla === P1)[0].id;
  ok('C1 sessão criada com o local: o local manda na modalidade (veio "online", gravou presencial) e fica gravado na sessão', r.ok === true && cel('Sessoes', sCam, 'local') === CAMBUI && cel('Sessoes', sCam, 'modalidade') === 'presencial' && lida(sCam).local === CAMBUI);
  ok('C2 o endereço daquela sessão é o do local, para o profissional, para o paciente e no link público', lida(sCam).endereco === 'Avenida de Prova, 2000, sala 5' && /maps/.test(lida(sCam).mapa) && minha(P1, sCam).endereco === 'Avenida de Prova, 2000, sala 5' && pub({ t: tokenDe(sCam) }).endereco === 'Avenida de Prova, 2000, sala 5', lida(sCam).endereco);
  h.EMAILS.length = 0;
  r = prof('profAvisarSessao', { id: sCam, dados: {} });
  ok('C3 o e-mail leva o nome do local e o endereço dele', r.enviado === true && h.EMAILS[0].body.indexOf('Endereço: Consultório Cambuí, Avenida de Prova, 2000, sala 5.') !== -1, h.EMAILS[0] && h.EMAILS[0].body.slice(0, 500));
  ok('C4 local que não existe é recusado e nada é gravado', sessao(P2, { data: '2026-12-04', hora: '09:00', local: 'loc-que-nao-existe' }).codigo === 'sem_local' && prof('profLerAgenda', PER).sessoes.filter(x => x.data === '2026-12-04').length === 0);
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: sCam, sigla: P1, data: '2026-12-03', hora: '11:00', duracao_min: 60, modalidade: 'presencial', valor: '300', notas: '', avisos: TODAS } });
  ok('C5 editar sem mandar o local (página antiga aberta num aparelho): a hora muda e o local continua', r.ok === true && lida(sCam).hora === '11:00' && cel('Sessoes', sCam, 'local') === CAMBUI);
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: sCam, sigla: P1, data: '2026-12-03', hora: '11:00', duracao_min: 60, modalidade: 'presencial', local: 'loc-online', valor: '300', notas: '', avisos: TODAS } });
  ok('C6 trocar para o local on-line: a sessão vira on-line e deixa de ter endereço', r.ok === true && lida(sCam).modalidade === 'online' && lida(sCam).local === 'loc-online' && lida(sCam).endereco === '');
  prof('profSalvarSessao', { periodo: PER, dados: { id: sCam, sigla: P1, data: '2026-12-03', hora: '11:00', duracao_min: 60, local: CAMBUI, valor: '300', notas: '', avisos: TODAS } });
  r = prof('profSalvarSessao', { periodo: PER, dados: { id: sCam, sigla: P1, data: '2026-12-03', hora: '11:00', duracao_min: 60, modalidade: 'online', valor: '300', notas: '', avisos: TODAS } });
  ok('C7 página antiga troca a modalidade sem mandar local: o local gravado não combina mais e vale o padrão on-line', lida(sCam).modalidade === 'online' && lida(sCam).local === 'loc-online');
  prof('profSalvarSessao', { periodo: PER, dados: { id: sCam, sigla: P1, data: '2026-12-03', hora: '11:00', duracao_min: 60, local: CAMBUI, valor: '300', notas: '', avisos: TODAS } });
  r = sessao(P2, { data: '2026-12-07', hora: '15:00', local: CAMBUI, repeticao: { cada: 1, unidade: 'semana', dias_semana: [1], fim_tipo: 'n', fim_n: 3 } });
  const serie = prof('profLerAgenda', PER).sessoes.filter(x => x.sigla === P2 && x.serie_id);
  ok('C8 sessões recorrentes criadas com o local: as três levam o local', r.ok === true && serie.length === 3 && serie.every(x => x.local === CAMBUI && x.endereco === 'Avenida de Prova, 2000, sala 5'), serie.map(x => x.local));
  ok('C9 mudar o tipo de um local que já tem sessão é recusado', local({ id: CAMBUI, tipo: 'online' }).codigo === 'tipo_em_uso' && locais().filter(l => l.id === CAMBUI)[0].tipo === 'presencial');
});

console.log('D. Desativar e o padrão por data');
tenta('D', () => {
  let r = local({ id: CAMBUI, ativo: false });
  ok('D1 local desativado some dos ativos, mas a sessão que já era dele continua com o endereço dele', r.ok === true && locais().filter(l => l.id === CAMBUI)[0].ativo === false && lida(sCam).local === CAMBUI && lida(sCam).endereco === 'Avenida de Prova, 2000, sala 5');
  ok('D2 o único on-line ativo... há dois (o deduzido e a Sala virtual 2): desativar um passa, desativar o último é recusado', local({ id: 'loc-online', nome: 'On-line', tipo: 'online', cor: 'azul', ativo: false }).ok === true && (function () { const o = locais().filter(l => l.tipo === 'online' && l.ativo)[0]; return local({ id: o.id, nome: o.nome, tipo: 'online', cor: o.cor, ativo: false }).codigo === 'ultimo'; })());
  ok('D3 com o on-line antigo desativado, a sessão on-line sem local passa a valer o on-line que sobrou', lida(sOn).local === locais().filter(l => l.tipo === 'online' && l.ativo)[0].id);
  local({ id: 'loc-consultorio-novo', nome: 'Consultório (novo endereço)', tipo: 'presencial', endereco: 'Praça Nova, 7', cor: 'lilas', desde: '2026-12-01', ativo: true });
  ok('D4 "Atendo aqui a partir de": mudando a data do local para 01/12, a sessão presencial sem local de 02/12 passa a valer o endereço novo', lida(sPres).endereco === 'Praça Nova, 7' && lida(sPres).local === 'loc-consultorio-novo');
});

console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE do 14.38 ou de um pacote publicado depois (o número de hoje é conferido em backend_16_11.js)', /^(14\.\d+|2\d\.)/.test(S('VERSAO_PACOTE')));
  ok('T2 uma ação nova (profSalvarLocal; 110 (106 até o 14.35; as 3 dos e-mails do profissional são do 14.36) no doPost desde o 14.34), com crachá, na trava e fora das públicas', (src.match(/\n      case '/g) || []).length === 125 && S('ACOES_COM_TRAVA').indexOf('profSalvarLocal') !== -1 && S('ACOES_PUBLICAS').indexOf('profSalvarLocal') === -1);
  ok('T3 crachá de paciente não salva local; sem crachá, recusado', pac(P1, 'profSalvarLocal', { dados: { id: uuid(), nome: 'X', tipo: 'presencial', cor: 'azul' } }).ok === false && h.post({ acao: 'profSalvarLocal', dados: { id: uuid(), nome: 'X', tipo: 'presencial', cor: 'azul' } }).ok === false);
  ok('T4 colunas da aba Locais e a coluna local antes das do 21.4.5 no fim de Sessoes', S('COLUNAS_LOCAIS').join() === 'id,nome,tipo,endereco,cor,valor,duracao_min,desde,ativo,criado_em,atualizado_em,mapa_link' && S('COLUNAS_SESSOES').slice(-5).join() === 'local,meet_space,meet_auto,meet_sinc,meet_troca' && S('LOCAIS_CORES').length === 12 && S('LOCAIS_CORES').indexOf('vermelho') === -1 && S('LOCAIS_CORES').indexOf('amarelo') === -1);
  ok('T5 o paciente não recebe a lista de locais nem valor de local', (function () { const m = pac(P1, 'lerMinhasSessoes', {}); return JSON.stringify(m).indexOf('"locais"') === -1 && JSON.stringify(m).indexOf('320,00') === -1; })());
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T6 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
