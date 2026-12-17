/* Pacote 21.1 — Evolução Profissional da sessão (aba `Evolucoes` na Controle; registro de atendimento da Resolução CFP 001/2009).
   Cada salvamento é uma versão nova que aponta para a que substitui; a ativa é a que nenhuma outra substitui; quem salva com a tela
   desatualizada recebe conflito e nada é gravado. Só sessão Realizada; nunca vai ao paciente; fica guardada quando o paciente é excluído (decisão dele, 07/12/2026).
   Blocos: A ler e salvar · B versões e conflito · C recusas · D sigilo · E paciente excluído · T estrutura.
   Agora simulado: quarta, 25/11/2026, 14:00.
   Uso: node scripts/testes/backend_21_1.js */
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


const evoAba = () => aba('Evolucoes');
const linhasEvo = () => { const a = evoAba(); return a ? Math.max(a.getLastRow() - 1, 0) : -1; };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
const salvar = (sig, sessaoId, base, campos, idEnvio) => prof('profSalvarEvolucao', { siglaPaciente: sig, dados: { sessao_id: sessaoId, base: base || '', id_envio: idEnvio || uuid(), campos: campos } });
const CAMPOS = { tipo: 'Acompanhamento', registro: 'Atendimento realizado em 18/11/2026 às 10:00, na modalidade presencial.', demanda: '', evolucao: 'Relatou melhora do sono.\nRevisou os registros.', procedimentos: 'Exame de evidências.', encaminhamentos: '=Manter o registro.' };

// sessões de P1: duas no passado (uma realizada, uma falta) e uma futura
irPara(2026, 11, 10, 9, 0);
const sR = uuid(), sF = uuid(), sFut = uuid(), sQ = uuid();
sessao(P1, { id: sR, data: '2026-11-18', hora: '10:00' });
sessao(P1, { id: sF, data: '2026-11-11', hora: '10:00' });
sessao(P1, { id: sFut, data: '2026-12-09', hora: '10:00' });
sessao(P2, { id: sQ, data: '2026-11-19', hora: '10:00' });
irPara(2026, 11, 25, 14, 0);
prof('profMarcarSituacao', { id: sR, situacao: 'realizada', periodo: PER });
prof('profMarcarSituacao', { id: sF, situacao: 'falta', periodo: PER });
prof('profMarcarSituacao', { id: sQ, situacao: 'realizada', periodo: PER });

/* ---------------------------------------------------------------- A */
console.log('A. Ler e salvar');
let V1 = '';
tenta('A', () => {
  let r = hist(P1);
  ok('A1 antes da primeira evolução a aba não existe e a leitura traz evolucoes vazio', linhasEvo() === -1 && r.ok === true && r.evolucoes && Object.keys(r.evolucoes).length === 0, r.evolucoes);
  const emails = h.EMAILS.length;
  r = salvar(P1, sR, '', CAMPOS);
  ok('A2 salva: a aba nasce com uma linha e a resposta traz a versão ativa', r.ok === true && linhasEvo() === 1 && r.evolucao && r.evolucao.evolucao === CAMPOS.evolucao, r);
  V1 = r.evolucao.id;
  ok('A3 a versão traz só id, salvo_em e os seis campos', Object.keys(r.evolucao).sort().join() === 'demanda,encaminhamentos,evolucao,id,procedimentos,registro,salvo_em,tipo', Object.keys(r.evolucao));
  ok('A4 na planilha: texto literal (a quebra de linha fica; "=" não vira fórmula), sem substituir nada', h.celula(evoAba(), 2, 'evolucao') === CAMPOS.evolucao && h.celula(evoAba(), 2, 'encaminhamentos') === '=Manter o registro.' && h.celula(evoAba(), 2, 'substitui') === '' && h.celula(evoAba(), 2, 'salvo_por') === 'profissional');
  r = hist(P1);
  ok('A5 a leitura das sessões do paciente traz a evolução da sessão, e só dela', Object.keys(r.evolucoes).join() === sR && r.evolucoes[sR].id === V1);
  ok('A6 nenhum e-mail saiu', h.EMAILS.length === emails);
  const id = uuid();
  const r1 = salvar(P1, sR, V1, Object.assign({}, CAMPOS, { evolucao: 'x' }), id);
  const r2 = salvar(P1, sR, V1, Object.assign({}, CAMPOS, { evolucao: 'x' }), id);
  ok('A7 o mesmo envio repetido não grava de novo', r1.ok === true && r2.ok === true && r2.duplicado === true && linhasEvo() === 2, [r1.ok, r2, linhasEvo()]);
  V1 = r1.evolucao.id;
});

/* ---------------------------------------------------------------- B */
console.log('B. Versões e conflito');
tenta('B', () => {
  const antes = linhasEvo();
  let r = salvar(P1, sR, V1, Object.assign({}, CAMPOS, { evolucao: 'Segunda versão.' }));
  ok('B1 editar grava uma linha nova que aponta para a anterior; a anterior fica intacta', r.ok === true && linhasEvo() === antes + 1 && h.celula(evoAba(), antes + 2, 'substitui') === V1 && h.celula(evoAba(), h.linhaDe(evoAba(), 'id', V1), 'evolucao') === 'x');
  const V2 = r.evolucao.id;
  ok('B2 a ativa passa a ser a nova', hist(P1).evolucoes[sR].id === V2 && hist(P1).evolucoes[sR].evolucao === 'Segunda versão.');
  r = salvar(P1, sR, V1, Object.assign({}, CAMPOS, { evolucao: 'Escrito em outra tela.' }));
  ok('B3 quem salva sobre a versão antiga recebe conflito, com a versão atual, e nada é gravado', r.ok === false && r.codigo === 'conflito' && r.atual && r.atual.id === V2 && linhasEvo() === antes + 1, r);
  r = salvar(P1, sR, '', CAMPOS);
  ok('B4 "não havia evolução" quando já há também é conflito', r.ok === false && r.codigo === 'conflito');
  r = salvar(P1, sR, V2, Object.assign({}, CAMPOS, { evolucao: 'Terceira.' }));
  ok('B5 com a versão certa salva de novo', r.ok === true && hist(P1).evolucoes[sR].evolucao === 'Terceira.');
});

/* ---------------------------------------------------------------- C */
console.log('C. Recusas');
tenta('C', () => {
  const antes = linhasEvo(), base = hist(P1).evolucoes[sR].id;
  ok('C1 sessão com falta', salvar(P1, sF, '', CAMPOS).ok === false);
  ok('C2 sessão futura (ainda agendada)', salvar(P1, sFut, '', CAMPOS).ok === false);
  ok('C3 sessão de outro paciente pela sigla errada', salvar(P1, sQ, '', CAMPOS).ok === false);
  ok('C4 paciente que não é do profissional', salvar('ZZZ999', sR, '', CAMPOS).ok === false);
  ok('C5 tudo vazio (só o tipo não basta)', salvar(P1, sR, base, { tipo: 'Acompanhamento', registro: '  ', evolucao: '' }).ok === false);
  ok('C6 campo com mais de 10 mil caracteres', salvar(P1, sR, base, Object.assign({}, CAMPOS, { evolucao: 'a'.repeat(10001) })).ok === false);
  ok('C7 sessão ou envio sem id válido', salvar(P1, 'x', '', CAMPOS).ok === false && salvar(P1, sR, base, CAMPOS, 'x').ok === false);
  ok('C8 crachá de paciente não salva', pac(P1, 'profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sR, base: base, id_envio: uuid(), campos: CAMPOS } }).ok === false);
  ok('C9 sem crachá também não', h.post({ acao: 'profSalvarEvolucao', siglaPaciente: P1, dados: { sessao_id: sR, base: base, id_envio: uuid(), campos: CAMPOS } }).ok === false);
  ok('C10 nenhuma recusa gravou linha', linhasEvo() === antes);
  const abS = aba('Sessoes'); abS.getRange(h.linhaDe(abS, 'id', sQ), h.cab(abS).indexOf('cancelada_por') + 1).setValue('engano'); h.memo(); // como o "Apagar sessão" deixa a linha (14.24)
  ok('C11 sessão apagada por engano não recebe evolução', salvar(P2, sQ, '', CAMPOS).ok === false && linhasEvo() === antes);
});

/* ---------------------------------------------------------------- D */
console.log('D. Sigilo');
tenta('D', () => {
  const tudo = JSON.stringify([pac(P1, 'lerMinhasSessoes', {}), pac(P1, 'lerHistorico', {}), pac(P1, 'lerEscalas', {}), pac(P1, 'lerMeusLembretes', {})]);
  ok('D1 nada do texto da evolução chega ao paciente', tudo.indexOf('Terceira.') === -1 && tudo.indexOf('Exame de evidências') === -1 && tudo.indexOf('evolucoes') === -1);
  ok('D2 a Agenda do período não leva as evoluções (só a leitura do paciente aberto)', JSON.stringify(prof('profLerAgenda', PER)).indexOf('Terceira.') === -1);
  ok('D3 a leitura de outro paciente não traz as evoluções do primeiro', JSON.stringify(hist(P2).evolucoes || {}) === '{}');
});

/* ---------------------------------------------------------------- E */
console.log('E. Paciente excluído');
tenta('E', () => {
  const sR2 = uuid();
  irPara(2026, 11, 10, 9, 0); sessao(P2, { id: sR2, data: '2026-11-20', hora: '10:00' }); irPara(2026, 11, 25, 14, 0);
  prof('profMarcarSituacao', { id: sR2, situacao: 'realizada', periodo: PER });
  salvar(P2, sR2, '', CAMPOS);
  const antes = linhasEvo();
  const sim = prof('profExcluirPaciente', { siglaPaciente: P1, simular: true });
  ok('E1 a simulação da exclusão diz que 1 sessão com evolução fica guardada e que algo fica (a sigla não volta a ser usada)', sim.ok === true && sim.simulacao.ficam.evolucoes === 1 && sim.simulacao.fica_algo === true, sim.simulacao);
  ok('E2 a simulação não apagou nada', linhasEvo() === antes);
  av("(function (sig) { _agendaApagarDoPaciente_(ctrl, sig, {}); _memoZerar_(); })")(P1);
  ok('E3 depois de apagar a agenda do paciente, todas as evoluções continuam na planilha (as dele e as do outro)', linhasEvo() === antes && h.celula(evoAba(), 2, 'sigla') === P1, [antes, linhasEvo()]);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura e versão');
tenta('T', () => {
  ok('T1 VERSAO_PACOTE = 21.1 ou posterior', /^21\.([1-9]|\d{2})/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 uma ação nova, com crachá, na trava e fora das leituras; 110 no doPost', S('ACOES_COM_TRAVA').indexOf('profSalvarEvolucao') !== -1 && S('ACOES_PUBLICAS').indexOf('profSalvarEvolucao') === -1 && S('ACOES_SO_LEITURA').indexOf('profSalvarEvolucao') === -1 && (fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n').match(/\n      case '/g) || []).length === 137);
  ok('T3 colunas da aba nova', S('COLUNAS_EVOLUCOES').join() === 'id,sigla,sessao_id,substitui,tipo,registro,demanda,evolucao,procedimentos,encaminhamentos,salvo_em,salvo_por');
  ok('T4 nenhuma coluna nova antes do Meet (21.4.5): reagendada_para..local e, no fim, as 4 colunas do 21.4.5', S('COLUNAS_SESSOES').slice(-8).join(',') === 'reagendada_para,aviso_ultimo,lembrete_dia_em,local,meet_space,meet_auto,meet_sinc,meet_troca');
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T5 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
