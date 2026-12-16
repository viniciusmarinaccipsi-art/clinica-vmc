/* Pacote 21.2.1 — "Montar o meu modelo" de notas (aba `Modelos_Notas` na Controle). Um modelo por linha; apagar só marca
   `apagado_em` (as notas que o usaram continuam legíveis); as notas aceitam o modelo do profissional.
   Blocos: A criar, ler e editar · B apagar · C recusas e limites · D notas com o modelo próprio · T estrutura.
   Uso: node scripts/testes/backend_21_2_1.js */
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




const modAba = () => aba('Modelos_Notas');
const linhasM = () => { const a = modAba(); return a ? Math.max(a.getLastRow() - 1, 0) : -1; };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
const salvarM = (d) => prof('profSalvarModeloNotas', { dados: d });
const BL = [{ k: 'meu-1', t: 'Queixa do dia' }, { k: 'meu-2', t: 'O que foi feito' }, { k: 'meu-3', t: '' }];

irPara(2026, 11, 10, 9, 0);
const sR = uuid();
sessao(P1, { id: sR, data: '2026-11-18', hora: '10:00' });
irPara(2026, 11, 25, 14, 0);
prof('profMarcarSituacao', { id: sR, situacao: 'realizada', periodo: PER });

console.log('A. Criar, ler e editar');
let M1 = '';
tenta('A', () => {
  ok('A1 antes do primeiro modelo a aba não existe e a leitura traz a lista vazia', linhasM() === -1 && JSON.stringify(hist(P1).modelos_notas) === '[]');
  const idE = uuid();
  let r = salvarM({ id: '', id_envio: idE, nome: '  Meu   modelo <b>breve</b> ', blocos: BL });
  ok('A2 criado: uma linha, nome limpo, só os blocos com título', r.ok === true && linhasM() === 1 && r.modelos_notas.length === 1 && r.modelos_notas[0].nome === 'Meu modelo bbreve/b' && r.modelos_notas[0].blocos.length === 2, r);
  M1 = r.id;
  ok('A3 o id nasce do envio e o mesmo envio repetido não cria outro', M1 === 'mm-' + idE && salvarM({ id: '', id_envio: idE, nome: 'x', blocos: BL }).ok === true && linhasM() === 1);
  ok('A4 a leitura das sessões do paciente traz os modelos', hist(P1).modelos_notas[0].id === M1 && hist(P1).modelos_notas[0].apagado === false);
  r = salvarM({ id: M1, nome: 'Meu modelo', blocos: [{ k: 'meu-2', t: 'O que foi feito' }, { k: 'meu-1', t: 'Queixa do dia' }, { k: 'meu-4', t: 'Combinados' }] });
  ok('A5 editar: mesma linha, nova ordem e bloco novo', r.ok === true && linhasM() === 1 && r.modelos_notas[0].blocos.map(b => b.k).join() === 'meu-2,meu-1,meu-4');
  ok('A6 na planilha: os blocos em JSON como texto', JSON.parse(h.celula(modAba(), 2, 'blocos')).length === 3 && h.celula(modAba(), 2, 'apagado_em') === '');
});

console.log('B. Apagar');
let M2 = '';
tenta('B', () => {
  M2 = salvarM({ id: '', id_envio: uuid(), nome: 'Outro', blocos: [{ k: 'meu-1', t: 'Único' }] }).id;
  const r = prof('profApagarModeloNotas', { id: M2 });
  ok('B1 apagar: a linha fica, marcada; a lista devolvida o traz marcado como apagado', r.ok === true && linhasM() === 2 && h.celula(modAba(), 3, 'apagado_em') !== '' && r.modelos_notas.filter(m => m.id === M2)[0].apagado === true);
  ok('B2 a leitura das sessões traz o apagado marcado (para mostrar notas antigas)', hist(P1).modelos_notas.filter(m => m.id === M2)[0].apagado === true);
  const rb = salvarM({ id: M2, nome: 'x', blocos: BL });
  ok('B3 editar um apagado é recusado, com o código "sumiu" e a lista completa', rb.ok === false && rb.codigo === 'sumiu' && rb.modelos_notas.filter(m => m.id === M2)[0].apagado === true, rb);
  ok('B3b salvar outro modelo devolve a lista com os apagados marcados (as notas antigas não perdem o nome)', salvarM({ id: M1, nome: 'Meu modelo', blocos: [{ k: 'meu-1', t: 'Queixa do dia' }] }).modelos_notas.some(m => m.id === M2 && m.apagado === true));
  ok('B4 apagar de novo ou id que não existe: ok, nada muda', prof('profApagarModeloNotas', { id: M2 }).ok === true && prof('profApagarModeloNotas', { id: 'mm-nada' }).ok === true && linhasM() === 2);
});

console.log('C. Recusas e limites');
tenta('C', () => {
  const antes = linhasM();
  ok('C1 sem nome', salvarM({ id: '', id_envio: uuid(), nome: '  ', blocos: BL }).ok === false);
  ok('C2 sem nenhum bloco com título', salvarM({ id: '', id_envio: uuid(), nome: 'x', blocos: [{ k: 'a', t: ' ' }] }).ok === false);
  ok('C3 mais de 15 blocos', salvarM({ id: '', id_envio: uuid(), nome: 'x', blocos: Array.from({ length: 16 }, (_, i) => ({ k: 'k' + i, t: 't' })) }).ok === false);
  ok('C4 chave inválida ou repetida', salvarM({ id: '', id_envio: uuid(), nome: 'x', blocos: [{ k: 'a b', t: 't' }] }).ok === false && salvarM({ id: '', id_envio: uuid(), nome: 'x', blocos: [{ k: 'a', t: 't' }, { k: 'a', t: 'u' }] }).ok === false);
  ok('C5 sem id_envio no modelo novo', salvarM({ id: '', nome: 'x', blocos: BL }).ok === false);
  ok('C6 crachá de paciente e sem crachá', pac(P1, 'profSalvarModeloNotas', { dados: { id: '', id_envio: uuid(), nome: 'x', blocos: BL } }).ok === false && h.post({ acao: 'profApagarModeloNotas', id: M1 }).ok === false);
  ok('C7 nenhuma recusa gravou linha', linhasM() === antes);
  for (let i = 0; i < 19; i++) salvarM({ id: '', id_envio: uuid(), nome: 'm' + i, blocos: [{ k: 'a', t: 't' }] });
  ok('C8 até 20 modelos vivos; o 21º é recusado', hist(P1).modelos_notas.filter(m => !m.apagado).length === 20 && salvarM({ id: '', id_envio: uuid(), nome: 'demais', blocos: [{ k: 'a', t: 't' }] }).ok === false);
});

console.log('D. Notas com o modelo próprio');
tenta('D', () => {
  let r = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sR, base: '', id_envio: uuid(), modelo: M1, blocos: [{ k: 'meu-2', t: 'O que foi feito', h: 'Revisão.', p: false }] } });
  ok('D1 as notas aceitam o modelo do profissional', r.ok === true && r.notas.modelo === M1, r);
  r = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sR, base: r.notas.id, id_envio: uuid(), modelo: M2, blocos: [{ k: 'meu-1', t: 'Único', h: 'x', p: false }] } });
  ok('D2 e também um modelo apagado (as notas antigas continuam editáveis)', r.ok === true && r.notas.modelo === M2);
  ok('D3 modelo que não existe é recusado', prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sR, base: r.notas.id, id_envio: uuid(), modelo: 'mm-inventado', blocos: [{ k: 'a', t: 't', h: 'x' }] } }).ok === false);
  ok('D4 nada dos modelos chega ao paciente', JSON.stringify(pac(P1, 'lerMinhasSessoes', {})).indexOf('Queixa do dia') === -1);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  ok('T1 VERSAO_PACOTE = 21.4.4 (o 21.3.1 tirou a ação sem uso do 14.6; o 21.4 trouxe as do envio da sessão; o 21.4.1, a extração do texto; o 21.4.2, o lote do Prontuário; o 21.4.3, IA nas notas e evolução; o 21.4.4, barra Rich-Text 1B)', S('VERSAO_PACOTE') === '21.4.4', S('VERSAO_PACOTE'));
  const novas = ['profSalvarModeloNotas', 'profApagarModeloNotas'];
  ok('T2 duas ações novas, com crachá, na trava e fora das leituras; 112 no doPost (a do 14.6 saiu no 21.3.1)', novas.every(a => S('ACOES_COM_TRAVA').indexOf(a) !== -1 && S('ACOES_DA_AGENDA').indexOf(a) !== -1 && S('ACOES_PUBLICAS').indexOf(a) === -1 && S('ACOES_SO_LEITURA').indexOf(a) === -1) && (fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n').match(/\n      case '/g) || []).length === 120);
  ok('T3 colunas da aba nova', S('COLUNAS_MODELOS_NOTAS').join() === 'id,nome,blocos,criado_em,atualizado_em,apagado_em');
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T4 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
