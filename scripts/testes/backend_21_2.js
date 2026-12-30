/* Pacote 21.2 — Notas da sessão (aba `Notas_Sessao` na Controle). Mesma aba-molde das evoluções: uma linha por salvamento, que
   aponta para a anterior; base velha = conflito; só sessão Realizada; nunca vai ao paciente; ficam na exclusão do paciente.
   O texto de cada bloco só guarda negrito, lista, parágrafo, quebra e o realce do risco (_notasHtml_).
   Blocos: A ler e salvar · B versões e conflito · C recusas · D limpeza do texto · E sigilo e exclusão · T estrutura.
   Uso: node scripts/testes/backend_21_2.js */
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



const notasAba = () => aba('Notas_Sessao');
const linhasN = () => { const a = notasAba(); return a ? Math.max(a.getLastRow() - 1, 0) : -1; };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
const salvarN = (sig, sessaoId, base, blocos, modelo, idEnvio) => prof('profSalvarNotas', { siglaPaciente: sig, dados: { sessao_id: sessaoId, base: base || '', id_envio: idEnvio || uuid(), modelo: modelo || 'TCC', blocos: blocos } });
const TCC = [
  { k: 'summary', t: 'Síntese da sessão', h: '<p>Fez o experimento.</p>', p: false },
  { k: 'situationsAndThoughts', t: 'Situações, pensamentos, emoções e comportamentos', h: '<p><mark>Risco:</mark> nega ideação.</p>', p: true },
  { k: 'nextSteps', t: 'Tarefa de casa e combinados', h: '<ul><li><b>Paciente:</b> registro.</li></ul>', p: false }
];

irPara(2026, 11, 10, 9, 0);
const sR = uuid(), sF = uuid(), sFut = uuid();
sessao(P1, { id: sR, data: '2026-11-18', hora: '10:00' });
sessao(P1, { id: sF, data: '2026-11-11', hora: '10:00' });
sessao(P1, { id: sFut, data: '2026-12-09', hora: '10:00' });
irPara(2026, 11, 25, 14, 0);
prof('profMarcarSituacao', { id: sR, situacao: 'realizada', periodo: PER });
prof('profMarcarSituacao', { id: sF, situacao: 'falta', periodo: PER });

console.log('A. Ler e salvar');
let N1 = '';
tenta('A', () => {
  let r = hist(P1);
  ok('A1 antes das primeiras notas a aba não existe e a leitura traz notas vazio', linhasN() === -1 && r.ok === true && r.notas && Object.keys(r.notas).length === 0, r.notas);
  const emails = h.EMAILS.length;
  r = salvarN(P1, sR, '', TCC);
  ok('A2 salva: a aba nasce, uma linha, e a resposta traz o modelo e os blocos', r.ok === true && linhasN() === 1 && r.notas && r.notas.modelo === 'TCC' && r.notas.blocos.length === 3, r);
  N1 = r.notas.id;
  ok('A3 cada bloco volta com chave, título, texto e privada', JSON.stringify(r.notas.blocos[1]) === JSON.stringify({ k: 'situationsAndThoughts', t: 'Situações, pensamentos, emoções e comportamentos', h: '<p><mark>Risco:</mark> nega ideação.</p>', p: true }), r.notas.blocos[1]);
  ok('A4 na planilha: o JSON como texto literal, com o modelo', h.celula(notasAba(), 2, 'modelo') === 'TCC' && JSON.parse(h.celula(notasAba(), 2, 'blocos')).length === 3 && h.celula(notasAba(), 2, 'substitui') === '');
  ok('A5 a leitura das sessões do paciente traz as notas da sessão', hist(P1).notas[sR].id === N1 && hist(P1).evolucoes !== undefined);
  ok('A6 nenhum e-mail saiu', h.EMAILS.length === emails);
  const id = uuid(), a = salvarN(P1, sR, N1, TCC, 'TCC', id), b = salvarN(P1, sR, N1, TCC, 'TCC', id);
  ok('A7 o mesmo envio repetido não grava de novo', a.ok === true && b.duplicado === true && linhasN() === 2);
  N1 = a.notas.id;
});

console.log('B. Versões e conflito');
tenta('B', () => {
  const antes = linhasN();
  let r = salvarN(P1, sR, N1, [{ k: 'summary', t: 'Síntese da sessão', h: 'Outra versão', p: false }], 'SOAP');
  ok('B1 versão nova aponta para a anterior; o modelo pode mudar', r.ok === true && linhasN() === antes + 1 && h.celula(notasAba(), antes + 2, 'substitui') === N1 && r.notas.modelo === 'SOAP');
  const N2 = r.notas.id;
  r = salvarN(P1, sR, N1, TCC);
  ok('B2 base velha: conflito com as notas atuais, nada gravado', r.ok === false && r.codigo === 'conflito' && r.atual.id === N2 && linhasN() === antes + 1, r);
  ok('B3 as notas e a evolução são independentes (a evolução não muda)', Object.keys(hist(P1).evolucoes).length === 0);
});

console.log('C. Recusas');
tenta('C', () => {
  const antes = linhasN(), base = hist(P1).notas[sR].id;
  ok('C1 sessão com falta e sessão inexistente (21.15.0: agendada é aceita para preparo)', salvarN(P1, sF, '', TCC).ok === false && salvarN(P1, 'ses-inexistente-0001', '', TCC).ok === false);
  ok('C2 modelo desconhecido', salvarN(P1, sR, base, TCC, 'FREUD').ok === false);
  ok('C3 tudo vazio', salvarN(P1, sR, base, [{ k: 'summary', t: 'x', h: '<p> </p><br>', p: false }]).ok === false);
  ok('C4 chave inválida ou repetida', salvarN(P1, sR, base, [{ k: 'a b', t: 'x', h: 'y' }]).ok === false && salvarN(P1, sR, base, [{ k: 'a', t: 'x', h: 'y' }, { k: 'a', t: 'x', h: 'z' }]).ok === false);
  ok('C5 bloco com mais de 10 mil caracteres e mais de 30 blocos', salvarN(P1, sR, base, [{ k: 'a', t: 'x', h: 'a'.repeat(10001) }]).ok === false && salvarN(P1, sR, base, Array.from({ length: 31 }, (_, i) => ({ k: 'k' + i, t: 'x', h: 'y' }))).ok === false);
  ok('C6 crachá de paciente e sem crachá', pac(P1, 'profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sR, base: base, id_envio: uuid(), modelo: 'TCC', blocos: TCC } }).ok === false && h.post({ acao: 'profSalvarNotas', siglaPaciente: P1, dados: { sessao_id: sR, base: base, id_envio: uuid(), modelo: 'TCC', blocos: TCC } }).ok === false);
  ok('C7 paciente que não é do profissional', salvarN('ZZZ999', sR, '', TCC).ok === false);
  ok('C8 nenhuma recusa gravou linha', linhasN() === antes);
});

console.log('D. Limpeza do texto');
tenta('D', () => {
  const L = S('_notasHtml_');
  ok('D1 a formatação permitida fica', L('<p><b>a</b></p><ul><li>b</li></ul><mark>c</mark><br>') === '<p><b>a</b></p><ul><li>b</li></ul><mark>c</mark><br>');
  ok('D2 strong vira b, div vira p, ol fica ol (1B)', L('<strong>a</strong><div>b</div><ol><li>c</li></ol>') === '<b>a</b><p>b</p><ol><li>c</li></ol>');
  ok('D3 atributos saem (onclick, style, href)', L('<b onclick="x()" style="color:red">a</b><p class="z">b</p>') === '<b>a</b><p>b</p>');
  ok('D4 script, iframe e svg saem com o conteúdo', L('a<script>alert(1)</script>b<iframe src=x></iframe>c<svg onload=x><g/></svg>d') === 'abcd', L('a<script>alert(1)</script>b<iframe src=x></iframe>c<svg onload=x><g/></svg>d'));
  ok('D5 outras tags saem e o texto fica', L('<a href="javascript:x">link</a> <img src=x onerror=y> <span>z</span>') === 'link  z');
  ok('D6 "<" solto vira texto, nunca abre tag', L('3 < 4 e <b') === '3 &lt; 4 e &lt;b' && L('<<b>>') === '&lt;<b>>');
  const base = hist(P1).notas[sR].id;
  const r = salvarN(P1, sR, base, [{ k: 'summary', t: '<i>Título</i>', h: '<p onmouseover="x">ok</p><script>roubar()</script>', p: false }]);
  ok('D7 o servidor limpa antes de gravar (título sem tag, texto sem atributo nem script)', r.ok === true && r.notas.blocos[0].h === '<p>ok</p>' && r.notas.blocos[0].t === 'iTítulo/i', r.notas && r.notas.blocos[0]);
});

console.log('E. Sigilo e exclusão');
tenta('E', () => {
  const tudo = JSON.stringify([pac(P1, 'lerMinhasSessoes', {}), pac(P1, 'lerHistorico', {}), pac(P1, 'lerEscalas', {})]);
  ok('E1 nada das notas chega ao paciente', tudo.indexOf('Fez o experimento') === -1 && tudo.indexOf('notas') === -1 && tudo.indexOf('Outra versão') === -1);
  ok('E2 a Agenda do período não leva as notas', JSON.stringify(prof('profLerAgenda', PER)).indexOf('Outra versão') === -1);
  const sim = prof('profExcluirPaciente', { siglaPaciente: P1, simular: true });
  ok('E3 a simulação da exclusão diz que 1 sessão com notas fica guardada e que algo fica', sim.ok === true && sim.simulacao.ficam.notas === 1 && sim.simulacao.fica_algo === true, sim.simulacao && sim.simulacao.ficam);
  const antes = linhasN();
  av("(function (sig) { _agendaApagarDoPaciente_(ctrl, sig, {}); _memoZerar_(); })")(P1);
  ok('E4 depois de apagar a agenda do paciente, as notas continuam na planilha', linhasN() === antes);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  ok('T1 VERSAO_PACOTE = 21.2 ou posterior', /^21\.(2|[3-9]|\d{2})/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 uma ação nova, com crachá, na trava, na Agenda e fora das leituras; 112 no doPost (as 2 do 21.2.1; a do 14.6 saiu no 21.3.1)', S('ACOES_COM_TRAVA').indexOf('profSalvarNotas') !== -1 && S('ACOES_DA_AGENDA').indexOf('profSalvarNotas') !== -1 && S('ACOES_PUBLICAS').indexOf('profSalvarNotas') === -1 && S('ACOES_SO_LEITURA').indexOf('profSalvarNotas') === -1 && (fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n').match(/\n      case '/g) || []).length === 151);
  ok('T3 colunas da aba nova e os sete modelos', S('COLUNAS_NOTAS_SESSAO').join() === 'id,sigla,sessao_id,substitui,modelo,blocos,salvo_em,salvo_por' && S('NOTAS_MODELOS').join() === 'PADRAO,SOAP,TCC,ANALISE_COMPORTAMENTO,ACT,DBT,ESQUEMAS');
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T4 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
