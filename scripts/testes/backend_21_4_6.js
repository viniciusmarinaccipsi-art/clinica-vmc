/* Pacote 21.4.6 (1A) — Motor Psicométrico v2, Débito 8.89 (cálculo no servidor em salvarEscala),
   colunas item_27..item_36 (DERS/CORE-OM/SAS-LV/BIS-11) e correção da ASRS-18.
   Uso: node scripts/testes/backend_21_4_6.js */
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
const cacheObj = {
  get: k => (CACHE.has(k) ? CACHE.get(k) : null),
  getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); },
  putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); },
  remove: k => { CACHE.delete(k); },
  removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); }
};
global.CacheService = { getScriptCache: () => cacheObj };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, planilhaDe: planilhaDe, ind: ind, versao: VERSAO_PACOTE })');
const corpoDe = (src, nome) => {
  const i = src.indexOf('function ' + nome + '(');
  if (i < 0) throw new Error('função ausente: ' + nome);
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') d++;
    if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
  throw new Error('função sem fim: ' + nome);
};
const blocoDe = (src, ini) => { const i = src.indexOf(ini); if (i < 0) throw new Error('bloco ausente: ' + ini); return src.slice(i, src.indexOf('\n};', i) + 3); };

let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sig => h.cracha('paciente', sig, 'PROF_NP', av("abaPac.getRange(linhaDe(abaPac,'sigla','" + sig + "'), cab(abaPac).indexOf('senha_hash')+1).getValue()"));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const pac = (sig, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sig) }, extra || {})); };
const comSenha = sig => {
  const wb = h.planilhaDe(sig);
  const aba = wb.getSheetByName('Escalas');
  av("_gravarHashDaConta_('paciente', '" + sig + "', 'PROF_NP', gerarHashSenha('SenhaForte123'))");
  return aba;
};

const P1 = h.novoPaciente('Paciente Um A', 'p1a@exemplo.test');
h.memo(); h.aceite(P1, 'PROF_NP'); h.memo();
const abaEsc1 = comSenha(P1);

console.log('A. Débito 8.89 (salvarEscala calcula escore, faixa e alerta no servidor)');
tenta('A', () => {
  const itens = { item_01: 2, item_02: 2, item_03: 2, item_04: 2, item_05: 2, item_06: 2, item_07: 2, item_08: 1, item_09: 2 };
  const id1 = uuid();
  const r = pac(P1, 'salvarEscala', {
    dados: Object.assign({
      id_envio: id1, instrumento: 'PHQ-9', versao_instrumento: 'v1', data_aplicacao: '2026-12-16',
      escore_total: 0, faixa: 'Inventada pelo cliente', alerta_risco_flag: 'NAO', alerta_risco_item: '', alerta_risco_valor: ''
    }, itens)
  });
  const L = abaEsc1.getLastRow();
  ok('A1 servidor recalcula PHQ-9 do paciente (17, Depressão moderadamente grave, alerta item 9 = 2) e devolve escores',
    r.ok && r.escores && r.escores.escore_total === 17 && r.escores.faixa === 'Depressão moderadamente grave' &&
    r.escores.alerta_risco_flag === 'SIM' && Number(h.celula(abaEsc1, L, 'escore_total')) === 17 &&
    h.celula(abaEsc1, L, 'faixa') === 'Depressão moderadamente grave' && h.celula(abaEsc1, L, 'alerta_risco_flag') === 'SIM' &&
    h.celula(abaEsc1, L, 'alerta_risco_item') === 'PHQ9_item9' && String(h.celula(abaEsc1, L, 'alerta_risco_valor')) === '2', r);
  const al = JSON.parse(h.ind(P1, 'ind_alertas_json'));
  const ue = JSON.parse(h.ind(P1, 'ind_ultima_escala'));
  ok('A2 indicadores da Controle gravam o escore/alerta recalculados pelo servidor', al.item === 'PHQ9_item9' && al.valor === '2' && ue.faixa === 'Depressão moderadamente grave', { al, ue });
  const rDup = pac(P1, 'salvarEscala', { dados: Object.assign({ id_envio: id1, instrumento: 'PHQ-9', data_aplicacao: '2026-12-16' }, itens) });
  ok('A3 reenvio com mesmo id_envio retorna duplicado: true sem criar segunda linha', rDup.ok && rDup.duplicado === true && abaEsc1.getLastRow() === L);
  const semItem = Object.assign({ id_envio: uuid(), instrumento: 'PHQ-9', data_aplicacao: '2026-12-16' }, itens); delete semItem.item_05;
  const fora = Object.assign({ id_envio: uuid(), instrumento: 'PHQ-9', data_aplicacao: '2026-12-16' }, itens, { item_03: 9 });
  const desc = Object.assign({ id_envio: uuid(), instrumento: 'ESCALA_X', data_aplicacao: '2026-12-16' }, itens);
  ok('A4 payload incompleto, fora da faixa ou desconhecido é recusado sem gravar',
    [semItem, fora, desc].every(d => pac(P1, 'salvarEscala', { dados: d }).ok === false) && abaEsc1.getLastRow() === L);
});

console.log('B. Colunas item_27..item_36 (DERS 36 itens: paciente salva, leitura devolve, profissional edita)');
tenta('B', () => {
  const ders = { id_envio: uuid(), instrumento: 'DERS', versao_instrumento: 'v1', data_aplicacao: '2026-12-16' };
  for (let i = 1; i <= 36; i++) ders['item_' + String(i).padStart(2, '0')] = 3;
  const r = pac(P1, 'salvarEscala', { dados: ders });
  const L = abaEsc1.getLastRow();
  ok('B1 DERS enviada pelo paciente grava item_27..item_36 e calcula total 108',
    r.ok && Number(h.celula(abaEsc1, L, 'item_27')) === 3 && Number(h.celula(abaEsc1, L, 'item_36')) === 3 && Number(h.celula(abaEsc1, L, 'escore_total_ders')) === 108, r);
  const lidas = pac(P1, 'lerEscalas', {}).escalas;
  const ult = lidas[lidas.length - 1];
  ok('B2 lerEscalas devolve item_27..item_36 preenchidos', Number(ult.item_27) === 3 && Number(ult.item_36) === 3, ult);
  const rEdit = prof('profEditarEscala', { siglaPaciente: P1, timestamp: ult.timestamp, campos: { item_36: 5 }, id_envio: uuid() });
  ok('B3 profEditarEscala na DERS altera item_36 e recalcula escore_total_ders (110) e estrategias (26) sem erro',
    rEdit.ok && Number(rEdit.registro.item_36) === 5 && Number(rEdit.registro.escore_total_ders) === 110 && Number(rEdit.registro.escore_estrategias) === 26, rEdit);
  const dersProf = { id_envio: uuid(), instrumento: 'DERS', versao_instrumento: 'v1', data_aplicacao: '2026-12-16' };
  for (let i = 1; i <= 36; i++) dersProf['item_' + String(i).padStart(2, '0')] = 1;
  const rProf = prof('profCriarEscala', { siglaPaciente: P1, dados: dersProf });
  const L2 = abaEsc1.getLastRow();
  ok('B4 profCriarEscala também garante HEADERS_ESCALAS e grava item_36 (total 80)',
    rProf.ok && Number(h.celula(abaEsc1, L2, 'item_36')) === 1 && Number(h.celula(abaEsc1, L2, 'escore_total_ders')) === 80, rProf);
});

console.log('C. Motor Psicométrico v2 e ASRS-18 (extraído de index-dev.html)');
tenta('C', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index-dev.html'), 'utf8').replace(/\r\n/g, '\n');
  const fns = [
    'esc', 'escapeHtmlAuto', 'escValorNumerico', 'escPainelDia_', 'escPainelNumero_', 'escPainelValorTxt_',
    'escHistChaveTemporal', 'escSeriesPsicometricas_', 'escClassificarDelta_', 'escMudancaDeFaixa_',
    'escCalcularIndicadoresSerie_', 'escIndicadoresDaAplicacao_', 'escDeltaSinal_', 'escChipsPsicoHtml_',
    'escRrBlocoTriagemSintomas_'
  ].map(n => corpoDe(html, n)).join('\n');
  const M = new Function('const ESC_ESCALAS = ' + blocoDe(html, 'const ESC_ESCALAS = {').slice('const ESC_ESCALAS = '.length) +
    '\n' + fns +
    '\nreturn { ESC_ESCALAS, indApp: escIndicadoresDaAplicacao_, chips: escChipsPsicoHtml_, triagem: escRrBlocoTriagemSintomas_ };')();

  ok('C0 todas as 40 escalas têm tipoInstrumento e direcaoEscore válidos',
    Object.keys(M.ESC_ESCALAS).length === 40 &&
    Object.values(M.ESC_ESCALAS).every(d => d.tipoInstrumento === 'escala_padronizada' && ['maior_pior', 'maior_melhor', 'neutro'].indexOf(d.direcaoEscore) !== -1));

  // C1 PHQ-9 (maior_pior): 18 -> 14 -> 10 -> 7
  const phqRegs = [
    { id_envio: 'p1', instrumento: 'PHQ-9', data_aplicacao: '2026-10-01', timestamp: '2026-10-01T10:00:00Z', escore_total: 18 },
    { id_envio: 'p2', instrumento: 'PHQ-9', data_aplicacao: '2026-10-15', timestamp: '2026-10-15T10:00:00Z', escore_total: 14 },
    { id_envio: 'p3', instrumento: 'PHQ-9', data_aplicacao: '2026-11-01', timestamp: '2026-11-01T10:00:00Z', escore_total: 10 },
    { id_envio: 'p4', instrumento: 'PHQ-9', data_aplicacao: '2026-11-15', timestamp: '2026-11-15T10:00:00Z', escore_total: 7 }
  ];
  const indPhq1 = M.indApp('PHQ-9', M.ESC_ESCALAS['PHQ-9'], phqRegs[0], phqRegs);
  const indPhq4 = M.indApp('PHQ-9', M.ESC_ESCALAS['PHQ-9'], phqRegs[3], phqRegs);
  const sPhq4 = indPhq4.series[0];
  ok('C1 PHQ-9 (maior_pior): baseline tem ordem=1; 4ª (7) tem Δ ant=-3, Δ 1ª=-11, faixa melhorou, sequência 3 de melhora',
    indPhq1.ordem === 1 && sPhq4.deltaAnterior === -3 && sPhq4.deltaBaseline === -11 &&
    sPhq4.statusAnterior === 'melhora' && sPhq4.faixaAnterior.status === 'melhorou' &&
    sPhq4.faixaBaseline.status === 'melhorou' && sPhq4.sequencia && sPhq4.sequencia.tipo === 'melhora' && sPhq4.sequencia.passos === 3, sPhq4);
  const chipsPhq4 = M.chips(indPhq4);
  ok('C2 chips HTML trazem Δ ant., Δ 1ª, Faixa melhorou e 3 seguidas em melhora',
    /3 vs ant\./.test(chipsPhq4) && /11 vs 1ª/.test(chipsPhq4) && /Faixa melhorou/.test(chipsPhq4) && /3 seguidas em melhora/.test(chipsPhq4), chipsPhq4);

  // C3 SWLS (maior_melhor): 12 -> 18 -> 26 -> 19
  const swlsRegs = [
    { id_envio: 's1', instrumento: 'SWLS', data_aplicacao: '2026-10-01', escore_total: 12 },
    { id_envio: 's2', instrumento: 'SWLS', data_aplicacao: '2026-10-15', escore_total: 18 },
    { id_envio: 's3', instrumento: 'SWLS', data_aplicacao: '2026-11-01', escore_total: 26 },
    { id_envio: 's4', instrumento: 'SWLS', data_aplicacao: '2026-11-15', escore_total: 19 }
  ];
  const sSwls3 = M.indApp('SWLS', M.ESC_ESCALAS['SWLS'], swlsRegs[2], swlsRegs).series[0];
  const sSwls4 = M.indApp('SWLS', M.ESC_ESCALAS['SWLS'], swlsRegs[3], swlsRegs).series[0];
  ok('C3 SWLS (maior_melhor): subida 12->18->26 = melhora + faixa melhorou + seq 2; queda 26->19 = piora + faixa piorou',
    sSwls3.deltaBaseline === 14 && sSwls3.statusBaseline === 'melhora' && sSwls3.faixaBaseline.status === 'melhorou' && sSwls3.sequencia.passos === 2 &&
    sSwls4.deltaAnterior === -7 && sSwls4.statusAnterior === 'piora' && sSwls4.faixaAnterior.status === 'piorou', { sSwls3, sSwls4 });

  // C4 PANAS (direcao por subescala) e SCS (composto maior_melhor)
  const panasRegs = [
    { id_envio: 'pn1', instrumento: 'PANAS', data_aplicacao: '2026-10-01', escore_afeto_positivo: 20, escore_afeto_negativo: 35 },
    { id_envio: 'pn2', instrumento: 'PANAS', data_aplicacao: '2026-10-15', escore_afeto_positivo: 28, escore_afeto_negativo: 22 }
  ];
  const indPanas = M.indApp('PANAS', M.ESC_ESCALAS['PANAS'], panasRegs[1], panasRegs);
  ok('C4 PANAS: AP +8 = melhora, AN -13 = melhora',
    indPanas.series[0].chave === 'escore_afeto_positivo' && indPanas.series[0].statusAnterior === 'melhora' &&
    indPanas.series[1].chave === 'escore_afeto_negativo' && indPanas.series[1].statusAnterior === 'melhora', indPanas);

  const scsRegs = [
    { id_envio: 'sc1', instrumento: 'SCS', data_aplicacao: '2026-10-01', escore_autocompaixao: 2.1 },
    { id_envio: 'sc2', instrumento: 'SCS', data_aplicacao: '2026-11-01', escore_autocompaixao: 3.4 }
  ];
  const indScs = M.indApp('SCS', M.ESC_ESCALAS['SCS'], scsRegs[1], scsRegs);
  ok('C5 SCS (composto maior_melhor): +1,3 = melhora',
    indScs.series.length === 1 && indScs.series[0].deltaAnterior === 1.3 && indScs.series[0].statusAnterior === 'melhora', indScs);

  // C6 ASRS-18 triagem por sintomas frequentes (so >= 3 conta; 2 nao conta)
  const regAsrs = {};
  for (let i = 1; i <= 18; i++) regAsrs['item_' + String(i).padStart(2, '0')] = 2; // tudo em "algumas vezes" -> 0 sintomas
  const hNeg = M.triagem(M.ESC_ESCALAS['ASRS-18'], regAsrs);
  ok('C6 ASRS-18 com todos os itens em 2 ("algumas vezes"): 0 de 9 nos dois domínios, abaixo do critério',
    /Desatenção: <strong>0 de 9<\/strong>/.test(hNeg) && /Abaixo do critério/.test(hNeg), hNeg);
  [1, 2, 3, 4, 5].forEach(i => { regAsrs['item_0' + i] = 3; });
  regAsrs.item_06 = 4; regAsrs.item_10 = 3; regAsrs.item_11 = 4;
  const hPos = M.triagem(M.ESC_ESCALAS['ASRS-18'], regAsrs);
  ok('C7 ASRS-18 com 6 itens >= 3 em Desatenção e 2 em Hiperatividade: Triagem positiva',
    /Desatenção: <strong>6 de 9<\/strong>/.test(hPos) && /Hiperatividade e impulsividade: <strong>2 de 9<\/strong>/.test(hPos) && /Triagem positiva/.test(hPos), hPos);

  ok('C8 ficha e texto da ASRS-18 sem "Não há ponto de corte validado no Brasil" e com Leite (2011)',
    !/Não há ponto de corte validado no Brasil/.test(M.ESC_ESCALAS['ASRS-18'].eduGeralDesc) &&
    M.ESC_ESCALAS['ASRS-18'].ficha.interpretacao.some(t => /Leite \(2011/.test(t) && /21 ou mais/.test(t)));
});

console.log('T. Versão do pacote');
ok('T1 VERSAO_PACOTE >= 21.4.6', ['21.4.6', '21.4.7'].indexOf(h.versao) !== -1, h.versao);

console.log('\nRESULTADO: ' + (falhas === 0 ? 'OK — ' + passo + '/' + passo + ' provas' : falhas + ' FALHA(S) em ' + passo + ' provas'));
process.exit(falhas === 0 ? 0 : 1);
