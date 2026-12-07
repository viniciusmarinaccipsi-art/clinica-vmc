/* Pacote 14.41 — leitura mais rápida: o segredo do crachá, "é o dono do script?" e a chave do botão do Google são lidos uma vez por pedido.
   Blocos: L contagem de leituras por pedido · M a memória é só do pedido · T estrutura.
   Uso: node scripts/testes/backend_14_41.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
const agoraMs = new Real(2026, 10, 25, 14, 0, 0).getTime(); // quarta-feira, 25/11/2026, 14:00 (hora local)
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(agoraMs); else super(...a); }
  static now() { return agoraMs; }
}
const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
av("AGENDAR_ULTIMO_PADRAO = '24s'");
const logServidor = [];
console.error = (...a) => { logServidor.push(a.map(String).join(' ')); };
const CACHE = new Map();
const cacheObj = { get: k => (CACHE.has(k) ? CACHE.get(k) : null), getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); }, putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); }, remove: k => { CACHE.delete(k); }, removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); } };
global.CacheService = { getScriptCache: () => cacheObj };
const DONO = 'np@exemplo.test'; // a profissional das provas é a dona do script
let emailDeQuemExecuta = DONO;
let perguntouQuemExecuta = 0;
global.Session = { getEffectiveUser: () => ({ getEmail: () => { perguntouQuemExecuta++; return emailDeQuemExecuta; } }) };
global.ScriptApp.getOAuthToken = () => 'tok';
global.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ items: [] }) }) };

// contador de leituras das propriedades do script
const LEITURAS = {};
const propsReal = global.PropertiesService.getScriptProperties;
global.PropertiesService.getScriptProperties = () => { const p = propsReal(); return Object.assign({}, p, { getProperty: k => { LEITURAS[k] = (LEITURAS[k] || 0) + 1; return p.getProperty(k); } }); };

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, sProf: sProf, hashProf: hashProf, memo: _memoZerar_, aceite: _gravarAceitePolitica_ })');
const S = nome => av(nome);
let falhas = 0, passo = 0;
const ok = (nome, cond, extra) => { passo++; if (cond) console.log('  ok    ' + nome); else { falhas++; console.log('  FALHA ' + nome + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 500) : '')); } };
const tenta = (bloco, f) => { try { f(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' exceção: ' + String(e && e.stack || e).slice(0, 600)); } };
const tok = () => h.cracha('profissional', h.sProf.sigla, h.sProf.profissional_id, h.hashProf);
const prof = (acao, extra) => h.post(Object.assign({ acao: acao, token: tok() }, extra || {}));
const zera = () => { Object.keys(LEITURAS).forEach(k => delete LEITURAS[k]); perguntouQuemExecuta = 0; };
const PER = { de: '2026-11-23', ate: '2026-12-06' };

/* ---------------------------------------------------------------- preparo */
const pac = (() => { const sg = h.novoPaciente('Paciente Da Prova', 'pp@exemplo.test'); h.memo(); h.aceite(sg, h.sProf.profissional_id); h.memo(); return sg; })();
const grade = prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, google_calendar: 'Sim' }, grade: [1, 2, 3, 4, 5, 6, 7].map(d => ({ dia_semana: d, hora_inicio: '07:00', hora_fim: '21:00', modalidade: 'ambas' })), periodo: PER });
av("_comTrava_(function () { _ageConfigGravar_(abrirControleDoProfissional('" + h.sProf.profissional_id + "'), 'google_calendar', 'Sim'); }); _memoZerar_();");
const N = 12;
const criadas = [];
for (let i = 0; i < N; i++) {
  const r = prof('profSalvarSessao', { periodo: PER, dados: { id: crypto.randomUUID(), sigla: pac, data: '2026-11-' + String(26 + (i % 4)).padStart(2, '0'), hora: String(8 + Math.floor(i / 4) * 2).padStart(2, '0') + ':00', duracao_min: 60, modalidade: 'presencial', valor: '100', notas: '', avisos: {} } });
  criadas.push(!!(r && r.ok));
}

/* ---------------------------------------------------------------- L */
console.log('L. Leituras por pedido');
tenta('L', () => {
  ok('L0 o preparo gravou a grade e as ' + N + ' sessões', grade && grade.ok && criadas.every(Boolean), [grade && grade.erro, criadas]);
  zera();
  const r = prof('profLerAgenda', PER);
  const agendadas = (r.sessoes || []).filter(x => x.estado === 'agendada');
  ok('L1 a leitura devolve as ' + N + ' sessões, cada uma com o seu link de confirmar', r.ok && agendadas.length === N && agendadas.every(x => /\?confirmar=/.test(x.link_confirmar)) && new Set(agendadas.map(x => x.link_confirmar)).size === N, [r.ok, agendadas.length]);
  ok('L2 o segredo do crachá é lido uma vez no pedido (eram ' + (N + 1) + ' ou mais)', LEITURAS.SEGREDO_SESSAO === 1, LEITURAS.SEGREDO_SESSAO);
  ok('L3 "é o dono do script?" é respondido uma vez no pedido (a conta de quem executa é consultada no máximo duas vezes: a resposta e o nome da conta na tela)', perguntouQuemExecuta >= 1 && perguntouQuemExecuta <= 2 && Object.keys(S('_MEMO_').dono || {}).length === 1, perguntouQuemExecuta);
  ok('L4 a chave do botão do Google é lida no máximo uma vez (duas propriedades)', (LEITURAS.GOOGLE_OAUTH_CLIENT_ID || 0) <= 1 && (LEITURAS.GOOGLE_OAUTH_CLIENT_SECRET || 0) <= 1, LEITURAS);
  ok('L5 o estado da conta continua certo: dona do script, espelho ligado', r.agenda_externa && r.agenda_externa.direta === true && r.agenda_externa.conectada === true, r.agenda_externa);
  zera();
  const g = prof('profSalvarSessao', { periodo: PER, dados: { id: crypto.randomUUID(), sigla: pac, data: '2026-11-30', hora: '09:00', duracao_min: 60, modalidade: 'presencial', valor: '100', notas: '', avisos: {} } });
  ok('L6 uma gravação que devolve a agenda também lê cada valor uma vez', g.ok && LEITURAS.SEGREDO_SESSAO === 1 && perguntouQuemExecuta <= 2, [g.ok, LEITURAS.SEGREDO_SESSAO, perguntouQuemExecuta]);
  const links = (g.agenda.sessoes || []).map(x => x.link_confirmar).filter(Boolean);
  const t = links[0].split('?confirmar=')[1];
  h.memo();
  const lido = S('_ageLerTokenConfirmar_')(t);
  ok('L7 o link assinado com o segredo guardado continua valendo', !!lido && lido.profId === h.sProf.profissional_id, lido);
});

/* ---------------------------------------------------------------- M */
console.log('M. A memória é só do pedido');
tenta('M', () => {
  h.memo();
  ok('M1 começo de pedido: nada guardado', S('_MEMO_').segredo === undefined && S('_MEMO_').dono === undefined && S('_MEMO_').gcalCliente === undefined);
  const id = h.sProf.profissional_id;
  emailDeQuemExecuta = DONO;
  const a = S('_calDoDono_')(id);
  emailDeQuemExecuta = 'outra@exemplo.test';
  const b = S('_calDoDono_')(id);            // mesmo pedido: a resposta guardada
  h.memo();
  const c = S('_calDoDono_')(id);            // pedido novo: lê de novo
  emailDeQuemExecuta = DONO; h.memo();
  ok('M2 dentro do pedido a resposta é a mesma; no pedido seguinte é lida de novo', a === true && b === true && c === false, [a, b, c]);
  ok('M3 profissional que não existe não é o dono, e pergunta sem profissional também não', S('_calDoDono_')('PROF_NAO_EXISTE') === false && S('_calDoDono_')('') === false && S('_calDoDono_')(undefined) === false);
  h.memo();
  const antes = S('_gcalCliente_')();
  av("PropertiesService.getScriptProperties().setProperty('GOOGLE_OAUTH_CLIENT_ID', 'id-de-prova'); PropertiesService.getScriptProperties().setProperty('GOOGLE_OAUTH_CLIENT_SECRET', 'seg-de-prova');");
  const mesmo = S('_gcalCliente_')();
  h.memo();
  const depois = S('_gcalCliente_')();
  av("PropertiesService.getScriptProperties().deleteProperty('GOOGLE_OAUTH_CLIENT_ID'); PropertiesService.getScriptProperties().deleteProperty('GOOGLE_OAUTH_CLIENT_SECRET');");
  h.memo();
  ok('M4 a chave do botão preenchida vale a partir do pedido seguinte', antes === null && mesmo === null && !!depois && depois.id === 'id-de-prova', [antes, mesmo, depois && depois.id]);
  const r = prof('profLerAgenda', PER);
  const texto = JSON.stringify(r);
  ok('M5 nada da memória vai para a resposta (nem o segredo, nem a chave)', texto.indexOf(av('PROPS.SEGREDO_SESSAO')) === -1 && texto.indexOf('seg-de-prova') === -1);
  // os dois "não guarda": segredo ausente e falha ao perguntar quem executa
  const segredoReal = av('PROPS.SEGREDO_SESSAO');
  av('delete PROPS.SEGREDO_SESSAO'); h.memo();
  const semSegredo = S('_segredoSessao_')();
  av("PROPS.SEGREDO_SESSAO = '" + segredoReal + "'");
  const voltou = S('_segredoSessao_')();   // mesmo pedido: o vazio não ficou guardado
  h.memo();
  ok('M7 segredo ausente não é guardado: quando existe, é lido no mesmo pedido', !semSegredo && voltou === segredoReal, [semSegredo, voltou === segredoReal]);
  const sessaoBoa = global.Session;
  global.Session = { getEffectiveUser: () => { throw new Error('sem resposta'); } };
  const naFalha = S('_calDoDono_')(id);
  global.Session = sessaoBoa;
  const depoisDaFalha = S('_calDoDono_')(id);  // mesmo pedido: a falha não ficou guardada
  h.memo();
  ok('M8 falha ao perguntar quem executa não é guardada', naFalha === false && depoisDaFalha === true, [naFalha, depoisDaFalha]);
  const semToken = h.post({ acao: 'profLerAgenda', token: 'cracha-falso' });
  ok('M6 crachá inválido continua recusado', semToken && semToken.ok === false, semToken);
});

/* ---------------------------------------------------------------- T */
console.log('T. Estrutura');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('T1 VERSAO_PACOTE é 14.41 ou posterior', /^(14\.(4[1-9]|[5-9]\d)|2\d\.)/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 o segredo só é lido da propriedade dentro de _segredoSessao_', (src.match(/getProperty\('SEGREDO_SESSAO'\)/g) || []).length === 1);
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l));
  ok('T3 o servidor não registrou nenhum erro', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
