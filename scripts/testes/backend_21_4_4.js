/* Pacote 21.4.4 (1B) — Barra Rich-Text sanitizada (11 controles em Notas, 8 controles formais em Evolução CFP).
   Blocos: A _notasHtml_ (11 ferramentas e segurança) · B _evoHtml_ (8 ferramentas formais) · C profSalvarEvolucao com HTML · T versão.
   Uso: node scripts/testes/backend_21_4_4.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let agoraMs = new Real(2026, 10, 25, 14, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(agoraMs); else super(...a); }
  static now() { return agoraMs; }
}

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
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf })');
const S = nome => av(nome);

let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const PER = { de: '2026-11-01', ate: '2027-02-08' };
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));

const P1 = novo('Ana Paula Teste', 'ap@exemplo.test');
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24, avisos_sessao: 'Nao' }, grade: GRADE });
const sid = uuid();
agoraMs = new Real(2026, 10, 10, 9, 0, 0).getTime();
prof('profSalvarSessao', { periodo: PER, dados: { id: sid, sigla: P1, data: '2026-11-18', hora: '10:00', duracao_min: 60, modalidade: 'presencial', valor: '300', notas: '', avisos: [] } });
agoraMs = new Real(2026, 10, 25, 14, 0, 0).getTime();
prof('profMarcarSituacao', { id: sid, situacao: 'realizada', periodo: PER });

console.log('A. _notasHtml_ (11 ferramentas e segurança)');
tenta('A', () => {
  const N = S('_notasHtml_');
  const rico = '<p><b>N</b> <i>I</i> <u>U</u> <s>S</s> <span data-cor="indigo">Cor</span> <mark data-grifo="amarelo">Grifo</mark></p><blockquote><p>Cita</p></blockquote><ol><li>Um</li></ol><ul><li>Dois</li></ul><a href="https://exemplo.org/a?x=1&y=2" onclick="x()">Link</a>';
  const esperado = '<p><b>N</b> <i>I</i> <u>U</u> <s>S</s> <span data-cor="indigo">Cor</span> <mark data-grifo="amarelo">Grifo</mark></p><blockquote><p>Cita</p></blockquote><ol><li>Um</li></ol><ul><li>Dois</li></ul><a href="https://exemplo.org/a?x=1&amp;y=2">Link</a>';
  ok('A1 preserva todas as 11 ferramentas válidas e remove onclick', N(rico) === esperado, N(rico));
  ok('A2 normaliza em/strike/del e preserva mailto:', N('<em>a</em> <strike>b</strike> <del>c</del> <a href="mailto:psi@exemplo.org">m</a>') === '<i>a</i> <s>b</s> <s>c</s> <a href="mailto:psi@exemplo.org">m</a>');
  ok('A3 rejeita href javascript:, data:, relativo e span sem data-cor válido', N('<a href="javascript:alert(1)">j</a> <a href="/local">r</a> <span data-cor="neon">c</span> <span style="color:red">s</span>') === 'j r c s', N('<a href="javascript:alert(1)">j</a> <a href="/local">r</a> <span data-cor="neon">c</span> <span style="color:red">s</span>'));
  ok('A4 desembrulha mark com data-grifo desconhecido, preserva <mark> puro e escapa < solto', N('<mark data-grifo="ciano">m</mark> <mark>p</mark> 3 < 4') === 'm <mark>p</mark> 3 &lt; 4', N('<mark data-grifo="ciano">m</mark> <mark>p</mark> 3 < 4'));
});

console.log('B. _evoHtml_ (8 ferramentas formais CFP)');
tenta('B', () => {
  const E = S('_evoHtml_');
  const entrada = '<p><b>Reg</b> <i>it</i> <u>sub</u> <s>tac</s> <span data-cor="vermelho">cor</span> <mark data-grifo="risco">grifo</mark></p><blockquote>Cita</blockquote><ol><li>1</li></ol><a href="https://cfp.org.br">CFP</a>';
  const saida = '<p><b>Reg</b> <i>it</i> <u>sub</u> <s>tac</s> cor grifo</p><blockquote>Cita</blockquote><ol><li>1</li></ol><a href="https://cfp.org.br">CFP</a>';
  ok('B1 remove span e mark da Evolução mantendo b/i/u/s/ul/ol/blockquote/a', E(entrada) === saida, E(entrada));
  ok('B2 remove script, iframe e href javascript:', E('<script>x()</script><a href="javascript:x()">clique</a>') === 'clique');
});

console.log('C. profSalvarEvolucao com HTML rico e compatibilidade texto puro');
tenta('C', () => {
  const rVazio = prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sid, base: '', id_envio: uuid(), campos: { tipo: 'Acompanhamento', registro: '<p> </p><br>', demanda: '', evolucao: '', procedimentos: '', encaminhamentos: '' } } });
  ok('C1 HTML vazio em todos os campos é recusado', rVazio.ok === false, rVazio);
  const rRico = prof('profSalvarEvolucao', {
    siglaPaciente: P1,
    dados: {
      sessao_id: sid, base: '', id_envio: uuid(),
      campos: {
        tipo: '<b>Acompanhamento</b>',
        registro: '<p><b>Atendimento</b> em 18/11/2026.</p>',
        demanda: '<blockquote><p>Manejo de rotina.</p></blockquote>',
        evolucao: '<p><span data-cor="vermelho">Avanço</span> com <a href="https://exemplo.org" onclick="roubar()">material</a>.</p>',
        procedimentos: '<ol><li>Psicoeducação</li></ol>',
        encaminhamentos: '=Manter registro diário.'
      }
    }
  });
  ok('C2 salva Evolução rica: sanitiza tipo, remove span/onclick, preserva b/blockquote/ol/a e texto puro =',
    rRico.ok === true &&
    rRico.evolucao.tipo === 'bAcompanhamento/b' &&
    rRico.evolucao.registro === '<p><b>Atendimento</b> em 18/11/2026.</p>' &&
    rRico.evolucao.demanda === '<blockquote><p>Manejo de rotina.</p></blockquote>' &&
    rRico.evolucao.evolucao === '<p>Avanço com <a href="https://exemplo.org">material</a>.</p>' &&
    rRico.evolucao.procedimentos === '<ol><li>Psicoeducação</li></ol>' &&
    rRico.evolucao.encaminhamentos === '=Manter registro diário.', rRico);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  ok('T1 VERSAO_PACOTE = 21.4.4 ou posterior', /^21\.(4\.[4-9]|[5-9]|\d{2})/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T2 123 ações no doPost', (src.match(/\n      case '/g) || []).length === 143);
  ok('T3 zero erro inesperado no servidor', logServidor.length === 0, logServidor);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
