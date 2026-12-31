/* Pacote 21.17.0 (@159 · 209ª edição — Reforma Sistêmica Dark Mode 78 Regras CSS, Scrollbars thin WCAG 1.4.11,
   Clinical Inbox 9 Pastas + Alertas_Caixa_Vistos, Status em Lote 0 ms Heterogêneo e Ficha 10 Cartões 1-por-vez):
   Suíte determinística e adversarial (backend real Código.js + motores puros do frontend):
   - A: Paridade 21.17.0, linha 2 de index-dev.html, 152 ações no doPost (profArquivarAlertaCaixa em ACOES_COM_TRAVA
        e ACOES_DA_AGENDA, fora de ACOES_PUBLICAS e ACOES_SO_LEITURA) e 12 abas em _loteProntuario_();
   - B: Auditoria estática VAC-029: 0 regras CSS em <style> com background(-color): var(--c-action*), 5 grandes
        cabeçalhos convertidos para superfície contida, scrollbars thin globais + fallback @supports, e contraste
        matemático WCAG 1.4.3 (>= 4.5:1) / WCAG 1.4.11 (>= 3.0:1) nos temas claro e escuro;
   - C: profMarcarStatusLote heterogêneo (realizada + falta + cancelada_sem_cobranca em 1 única transação _comTrava_),
        proteção contra sessões futuras/inválidas e retrocompatibilidade 100% com { ids, situacao };
   - D: Persistência ética Alertas_Caixa_Vistos + profArquivarAlertaCaixa (arquivar, restaurar, arquivar_lote para
        alerta e recente), isolamento multi-tenant, imutabilidade 100% byte a byte da aba Escalas (CFP 001/2009),
        retorno caixa_vistos + eventos_vistos_ate em _finInicio_ e reativação imediata diante de novo id_alerta;
   - E: Motores frontend Clinical Inbox (9 pastas, seleção automática alertas vs hoje, 4 KPIs, Master-Detail desktop vs
        acordeão exclusivo mobile, STP_FILA_LOTE 0 ms) e Ficha do Paciente em 10 cartões fechados 1-por-vez com badges.
   Uso: node scripts/testes/backend_21_17_0_inbox_darkmode_lote.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-30T14:00:00-03:00').getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(AGORA); else super(...a); }
  static now() { return AGORA; }
}

let falhas = 0, passo = 0;
function ok(nome, cond, det) {
  passo++;
  if (cond) console.log('  ok   ' + nome);
  else {
    falhas++;
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 700) : ''));
  }
}
function tenta(bloco, fn) {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, escala, semMemo, salvarEscala })');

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
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.sleep = () => {};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script-21170';

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairFuncaoIndex(nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(html);
  if (!m) throw new Error('Função não encontrada em index-dev.html: ' + nome);
  let i = html.indexOf('{', m.index);
  let prof = 0, aspas = '', escCh = false;
  for (; i < html.length; i++) {
    const c = html[i];
    if (aspas) {
      if (escCh) { escCh = false; continue; }
      if (c === '\\') { escCh = true; continue; }
      if (c === aspas) aspas = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { aspas = c; continue; }
    if (c === '/' && html[i + 1] === '/') {
      const nl = html.indexOf('\n', i + 2);
      i = nl === -1 ? html.length : nl;
      continue;
    }
    if (c === '/' && html[i + 1] === '*') {
      const fim = html.indexOf('*/', i + 2);
      i = fim === -1 ? html.length : fim + 1;
      continue;
    }
    if (c === '{') prof++;
    else if (c === '}') {
      prof--;
      if (prof === 0) return html.slice(m.index, i + 1);
    }
  }
  throw new Error('Bloco não fechado para ' + nome);
}

const tokProf = S("cracha('profissional', 'NP', sProf.profissional_id, hashProf)");
const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf }, extra || {}));

console.log('Pacote 21.17.0 — Reforma Dark Mode 78 Regras, Scrollbars thin, Clinical Inbox 9 Pastas, Lote 0 ms e Ficha 10 Cartões 1-por-vez');

/* ============================================================
   A. PARIDADE DE VERSÃO, 152 AÇÕES NO DOPOST & CONTRATOS
   ============================================================ */
tenta('A. Paridade de versão 21.17.0, 152 ações no doPost e contratos de trava/cache', () => {
  const ping = h.post({ acao: 'ping' });
  ok('A1. VERSAO_PACOTE >= 21.17.0 no ping do Código.js',
    ping && ping.ok === true && /^(21\.(1[7-9]|[2-9]\d)\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(ping.versao_pacote),
    ping);
  ok('A2. Linha 2 de index-dev.html termina com Pacote <VERSAO_PACOTE> (dd/mm/aaaa) -->',
    new RegExp('Pacote ' + String((ping && ping.versao_pacote) || '').replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1].trim()),
    linhasHtml[1].slice(-120));

  const casosDoPost = (srcCodigo.match(/\n      case '/g) || []).length;
  const abasLote = S('Object.keys(_loteProntuario_(planilhaDe(pastaProfId)))');
  ok('A3. 152 ações no doPost e 12 abas preservadas em _loteProntuario_()',
    casosDoPost === 153 && abasLote.length === 12,
    { casosDoPost, abasLote: abasLote.length });

  const comTrava = S('ACOES_COM_TRAVA');
  const daAgenda = S('ACOES_DA_AGENDA');
  const publicas = S('ACOES_PUBLICAS');
  const soLeitura = S('ACOES_SO_LEITURA');
  ok('A4. profArquivarAlertaCaixa exige crachá, roda sob _comTrava_ e ACOES_DA_AGENDA, fora de ACOES_PUBLICAS e ACOES_SO_LEITURA',
    comTrava.includes('profArquivarAlertaCaixa') &&
    daAgenda.includes('profArquivarAlertaCaixa') &&
    !publicas.includes('profArquivarAlertaCaixa') &&
    !soLeitura.includes('profArquivarAlertaCaixa') &&
    html.includes("'profArquivarAlertaCaixa'") &&
    html.includes("acao !== 'profArquivarAlertaCaixa'"));

  const semToken = h.post({ acao: 'profArquivarAlertaCaixa', operacao: 'arquivar', id_item: 'X|PHQ-9|1|01/12/2026', tipo: 'alerta', sigla: 'X' });
  ok('A5. profArquivarAlertaCaixa sem crachá retorna sessao_expirada',
    semToken && semToken.ok === false && semToken.codigo === 'sessao_expirada', semToken);
});

/* ============================================================
   B. AUDITORIA ESTÁTICA VAC-029: 78 REGRAS CSS, SCROLLBARS & WCAG
   ============================================================ */
tenta('B. Auditoria estática VAC-029 das 78 regras CSS, scrollbars thin e contraste matemático WCAG 1.4.3 / 1.4.11', () => {
  const css = html.slice(0, html.indexOf('</style>'));
  const blocosBgAction = [];
  const rxBloco = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = rxBloco.exec(css)) !== null) {
    if (/background(?:-color)?\s*:[^;]*var\(--c-action(?:|-hover|-press)\)/.test(m[2])) {
      blocosBgAction.push(m[1].trim());
    }
  }
  ok('B1. Zero regras CSS em <style> pintando background(-color): var(--c-action*) (todas as 78 regras migradas)',
    blocosBgAction.length === 0, blocosBgAction);

  ok('B2. Os 5 grandes cabeçalhos estruturais (.prof-header, .p11-mhead, .instr-table th, .rr-header, .rr-submodal-head) usam superfície editorial contida',
    /\.prof-header\s*\{[^}]*background:var\(--c-surface\)/.test(css) &&
    /\.p11-mhead\s*\{[^}]*background:var\(--c-surface-sub\)/.test(css) &&
    /\.instr-table th\s*\{[^}]*background:var\(--c-surface-sub\)/.test(css) &&
    /\.rr-header\s*\{[^}]*background:var\(--c-surface\)/.test(css) &&
    /\.rr-submodal-head\s*\{[^}]*background:var\(--c-surface-sub\)/.test(css));

  ok('B3. Scrollbars finas globais (scrollbar-width: thin + scrollbar-color + fallback @supports not (scrollbar-color: auto)) configuradas',
    css.includes('scrollbar-width:thin;') &&
    css.includes('scrollbar-color:var(--c-scroll-thumb) var(--c-scroll-track);') &&
    css.includes('@supports not (scrollbar-color: auto)'));

  function extrairTokensRoot(blocoCss) {
    const out = {};
    const rxVar = /(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g;
    let mv;
    while ((mv = rxVar.exec(blocoCss)) !== null) out[mv[1]] = mv[2].toUpperCase();
    return out;
  }
  const idxEscuro = css.indexOf(':root[data-tema="escuro"]');
  const tokClaro = extrairTokensRoot(css.slice(0, idxEscuro));
  const tokEscuro = extrairTokensRoot(css.slice(idxEscuro));

  function lum(hex) {
    const h6 = hex.replace('#', '');
    const rgb = [0, 2, 4].map(i => parseInt(h6.slice(i, i + 2), 16) / 255);
    const lin = rgb.map(v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function cr(a, b) {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  const crBtnClaro = cr(tokClaro['--c-btn-pri-ink'], tokClaro['--c-btn-pri-bg']);
  const crBtnEscuro = cr(tokEscuro['--c-btn-pri-ink'], tokEscuro['--c-btn-pri-bg']);
  const crRingClaro = Math.min(cr(tokClaro['--c-action-ring'], tokClaro['--c-surface']), cr(tokClaro['--c-action-ring'], tokClaro['--c-surface-sub']));
  const crRingEscuro = Math.min(cr(tokEscuro['--c-action-ring'], tokEscuro['--c-surface']), cr(tokEscuro['--c-action-ring'], tokEscuro['--c-surface-sub']));
  const crThumbClaro = Math.min(cr(tokClaro['--c-scroll-thumb'], tokClaro['--c-surface']), cr(tokClaro['--c-scroll-thumb'], tokClaro['--c-surface-sub']));
  const crThumbEscuro = Math.min(cr(tokEscuro['--c-scroll-thumb'], tokEscuro['--c-surface']), cr(tokEscuro['--c-scroll-thumb'], tokEscuro['--c-surface-sub']));

  ok('B4. Contraste matemático WCAG 1.4.3 (>= 4.5:1 em --c-btn-pri-*) e WCAG 1.4.11 (>= 3.0:1 em --c-action-ring e --c-scroll-thumb) aprovado nos dois temas',
    tokEscuro['--c-btn-pri-bg'] === '#4C4A8F' &&
    crBtnClaro >= 4.5 && crBtnEscuro >= 4.5 &&
    crRingClaro >= 3.0 && crRingEscuro >= 3.0 &&
    crThumbClaro >= 3.0 && crThumbEscuro >= 3.0,
    { crBtnClaro, crBtnEscuro, crRingClaro, crRingEscuro, crThumbClaro, crThumbEscuro });

  const temBp1160 = /@media\s*\(min-width:\s*1160px\)\s*\{\s*\.stp-linha\.hoje-linha/.test(html) &&
    /@media\s*\(max-width:\s*1159px\)\s*\{\s*\.stp-linha\.hoje-linha/.test(html);
  const temFocusTitulo = /h1\[tabindex="-1"\]:focus[\s\S]*?outline:\s*none/.test(html);
  ok('B5. VAC-030 (P1-HOJE-920 + Foco programático): breakpoint 1160px/1159px em .stp-linha.hoje-linha e outline: none em h1..h3[tabindex="-1"]',
    temBp1160 && temFocusTitulo,
    { temBp1160, temFocusTitulo });
});

/* ============================================================
   C. PROFMARCARSTATUSLOTE HETEROGÊNEO & RETROCOMPATIBILIDADE
   ============================================================ */
let P_CAIXA = '';
tenta('C. profMarcarStatusLote heterogêneo (realizada + falta + cancelada_sem_cobranca) e retrocompatibilidade { ids, situacao }', () => {
  P_CAIXA = h.novoPaciente('Caso Caixa Lote 21170', 'lote21170@exemplo.test');
  const PER = { de: '2026-12-01', ate: '2026-12-31' };
  const criarSes = (id, data, hora, mod) => prof('profSalvarSessao', {
    periodo: PER,
    dados: { id, sigla: P_CAIXA, data, hora, duracao_min: 50, modalidade: mod, valor: '', notas: '', avisos: [] }
  });
  const s1 = criarSes('ses-lote-1', '2026-12-26', '09:00', 'online');
  const s2 = criarSes('ses-lote-2', '2026-12-27', '10:00', 'presencial');
  const s3 = criarSes('ses-lote-3', '2026-12-28', '11:00', 'online');
  const s4 = criarSes('ses-lote-4', '2026-12-29', '12:00', 'presencial');
  const sFut = criarSes('ses-lote-fut', '2026-12-31', '15:00', 'online');
  ok('C1. Quatro sessões passadas pendentes e uma futura criadas com sucesso',
    s1.ok && s2.ok && s3.ok && s4.ok && sFut.ok);

  // Lote heterogêneo em 1 única chamada (incluindo tentativa de tocar sessão futura, que deve ser ignorada)
  const rHet = prof('profMarcarStatusLote', {
    itens: [
      { id: 'ses-lote-1', situacao: 'realizada' },
      { id: 'ses-lote-2', situacao: 'falta' },
      { id: 'ses-lote-3', situacao: 'cancelada_sem_cobranca' },
      { id: 'ses-lote-fut', situacao: 'realizada' }
    ]
  });
  ok('C2. profMarcarStatusLote heterogêneo aplica 3 status distintos em 1 única chamada e ignora sessão futura',
    rHet && rHet.ok === true &&
    rHet.marcadas === 3 &&
    Array.isArray(rHet.aplicados_ids) &&
    rHet.aplicados_ids.join(',') === 'ses-lote-1,ses-lote-2,ses-lote-3' &&
    rHet.inicio.status_pendente.itens.some(x => x.id === 'ses-lote-4'),
    rHet);

  const abaSes = h.ctrl.getSheetByName('Sessoes');
  const cols = h.cab(abaSes);
  const lerSes = id => {
    const ln = h.linhaDe(abaSes, 'id', id);
    const vals = abaSes.getRange(ln, 1, 1, cols.length).getValues()[0];
    const o = {};
    cols.forEach((c, idx) => { o[c] = vals[idx]; });
    return o;
  };
  const g1 = lerSes('ses-lote-1'), g2 = lerSes('ses-lote-2'), g3 = lerSes('ses-lote-3'), gFut = lerSes('ses-lote-fut');
  ok('C3. Planilha Sessoes gravou realizada, falta e cancelada (cobrada=Nao, cancelada_por=profissional) mantendo futura agendada',
    g1.estado === 'realizada' &&
    g2.estado === 'falta' &&
    g3.estado === 'cancelada' && g3.cobrada === 'Nao' && g3.cancelada_por === 'profissional' &&
    gFut.estado === 'agendada',
    { g1, g2, g3, gFut });

  // Retrocompatibilidade { ids, situacao }
  const rLeg = prof('profMarcarStatusLote', { ids: ['ses-lote-4'], situacao: 'realizada' });
  ok('C4. Chamada legada { ids, situacao } permanece 100% funcional',
    rLeg && rLeg.ok === true && rLeg.marcadas === 1 && lerSes('ses-lote-4').estado === 'realizada', rLeg);

  // Rejeição de situação inválida
  const rInv = prof('profMarcarStatusLote', { itens: [{ id: 'ses-lote-4', situacao: 'inventada' }] });
  ok('C5. profMarcarStatusLote rejeita situacao desconhecida', rInv && rInv.ok === false, rInv);
});

/* ============================================================
   D. PERSISTÊNCIA ÉTICA ALERTAS_CAIXA_VISTOS & IMUTABILIDADE CFP
   ============================================================ */
tenta('D. Alertas_Caixa_Vistos + profArquivarAlertaCaixa, imutabilidade de Escalas e reativação por novo id_alerta', () => {
  const salvarPhq9Risco = (dataBr, valorItem9) => h.semMemo(() =>
    h.salvarEscala(P_CAIXA, h.escala({
      instrumento: 'PHQ-9',
      data_aplicacao: dataBr,
      alerta_risco_flag: 'Sim',
      alerta_risco_item: 'PHQ9_item9',
      alerta_risco_valor: valorItem9
    }))
  );

  AGORA = new Real('2026-12-28T10:15:00-03:00').getTime();
  const rEsc1 = salvarPhq9Risco('28/12/2026', 2);
  ok('D1. Escala PHQ-9 com item 9 crítico registrada com sucesso', rEsc1 && rEsc1.ok === true, rEsc1);

  const wbPac = h.planilhaDe(P_CAIXA);
  const abaEsc = wbPac.getSheetByName('Escalas');
  const snapshotEscalasAntes = JSON.stringify(abaEsc.getDataRange().getValues());

  const lista1 = prof('profListarPacientes');
  const pac1 = lista1.pacientes.find(p => p.sigla === P_CAIXA);
  const alerta1 = pac1 && pac1.ind_alertas && pac1.ind_alertas[0];
  ok('D2. listarPacientes expõe id_alerta determinístico prefixado pela sigla do paciente',
    alerta1 && typeof alerta1.id_alerta === 'string' && alerta1.id_alerta.indexOf(P_CAIXA + '|PHQ-9|') === 0,
    alerta1);

  // Arquivar alerta na caixa
  const rArq = prof('profArquivarAlertaCaixa', {
    operacao: 'arquivar',
    id_item: alerta1.id_alerta,
    tipo: 'alerta',
    sigla: P_CAIXA
  });
  const iniAposArq = prof('profLerFinanceiro', { so: 'inicio' });
  const snapshotEscalasDepoisArq = JSON.stringify(abaEsc.getDataRange().getValues());

  ok('D3. profArquivarAlertaCaixa grava em Alertas_Caixa_Vistos, retorna caixa_vistos em _finInicio_ e altera 0 bytes na aba Escalas (CFP 001/2009)',
    rArq && rArq.ok === true &&
    rArq.caixa_vistos[alerta1.id_alerta] === true &&
    iniAposArq && iniAposArq.ok === true &&
    iniAposArq.inicio.caixa_vistos[alerta1.id_alerta] === true &&
    typeof iniAposArq.inicio.eventos_vistos_ate === 'string' &&
    snapshotEscalasDepoisArq === snapshotEscalasAntes,
    { rArq, inicioVistos: iniAposArq && iniAposArq.inicio && iniAposArq.inicio.caixa_vistos });

  // Verificar colunas Zero-PII na aba Alertas_Caixa_Vistos
  const abaVistos = h.ctrl.getSheetByName('Alertas_Caixa_Vistos');
  const cabVistos = h.cab(abaVistos);
  const dumpVistos = JSON.stringify(abaVistos.getDataRange().getValues());
  ok('D4. Aba Alertas_Caixa_Vistos possui as 6 colunas Zero-PII exatas e 0 nome/e-mail do paciente',
    cabVistos.join(',') === 'id_item,tipo,sigla,acao,registrado_em,profissional_id' &&
    !dumpVistos.includes('Caso Caixa Lote') &&
    !dumpVistos.includes('lote21170@exemplo.test'),
    cabVistos);

  // Restaurar e arquivar em lote (alerta + recente)
  const rRest = prof('profArquivarAlertaCaixa', {
    operacao: 'restaurar',
    id_item: alerta1.id_alerta,
    tipo: 'alerta',
    sigla: P_CAIXA
  });
  const idRecEsc = P_CAIXA + '|esc|PHQ-9|28/12/2026|1';
  const rLote = prof('profArquivarAlertaCaixa', {
    operacao: 'arquivar_lote',
    itens: [
      { id_item: alerta1.id_alerta, tipo: 'alerta', sigla: P_CAIXA },
      { id_item: idRecEsc, tipo: 'recente', sigla: P_CAIXA }
    ]
  });
  ok('D5. Restaurar remove o item de caixa_vistos e arquivar_lote grava alerta + recente append-only',
    rRest.ok === true && !rRest.caixa_vistos[alerta1.id_alerta] &&
    rLote.ok === true && rLote.gravados === 2 &&
    rLote.caixa_vistos[alerta1.id_alerta] === true &&
    rLote.caixa_vistos[idRecEsc] === true &&
    abaVistos.getLastRow() === 5); // 1 header + 1 arq + 1 rest + 2 lote

  // Isolamento multi-tenant: rejeita sigla inexistente / de outro profissional
  const rOutro = prof('profArquivarAlertaCaixa', {
    operacao: 'arquivar',
    id_item: 'OUTRO99|PHQ-9|item_09|28/12/2026',
    tipo: 'alerta',
    sigla: 'OUTRO99'
  });
  ok('D6. Isolamento multi-tenant: rejeita arquivar item de sigla que não pertence ao profissional',
    rOutro && rOutro.ok === false, rOutro);

  // Reativação automática: nova escala com risco em instante futuro gera novo id_alerta fora de caixa_vistos
  AGORA = new Real('2026-12-30T14:20:00-03:00').getTime();
  const rEsc2 = salvarPhq9Risco('30/12/2026', 3);
  const lista2 = prof('profListarPacientes');
  const pac2 = lista2.pacientes.find(p => p.sigla === P_CAIXA);
  const alerta2 = pac2 && pac2.ind_alertas && pac2.ind_alertas[0];
  const iniReativado = prof('profLerFinanceiro', { so: 'inicio' });
  ok('D7. Novo alerta futuro gera novo id_alerta não arquivado, reativando imediatamente a caixa de entrada',
    rEsc2.ok === true &&
    alerta2 && alerta2.id_alerta !== alerta1.id_alerta &&
    !iniReativado.inicio.caixa_vistos[alerta2.id_alerta],
    { antigo: alerta1.id_alerta, novo: alerta2 && alerta2.id_alerta });

  // Blindagens Red-Team /claude-review (P2-4, P2-5, P2-6 e prefixo <SIGLA>|)
  const rProto = prof('profMarcarStatusLote', { itens: [{ id: 'constructor', situacao: 'constructor' }] });
  const rSemPrefixo = prof('profArquivarAlertaCaixa', { operacao: 'arquivar', id_item: 'LIVRE_SEM_SIGLA', tipo: 'alerta', sigla: P_CAIXA });
  const rDel = prof('profExcluirPaciente', { siglaPaciente: P_CAIXA, confirmacaoSigla: true });
  const iniPosDel = prof('profLerFinanceiro', { so: 'inicio' });
  const mapaCru = S('_caixaVistosMapa_(planilhaDe(ctrl.id) || ctrl)');
  ok('D8. Hardening /claude-review + VAC-030: rejeita chaves de protótipo em profMarcarStatusLote, Object.create(null) em _caixaVistosMapa_, exige prefixo <SIGLA>| em id_item e limpa Alertas_Caixa_Vistos em profExcluirPaciente',
    rProto.ok === false &&
    rSemPrefixo.ok === false &&
    rDel.ok === true &&
    Object.getPrototypeOf(mapaCru) === null &&
    !iniPosDel.inicio.caixa_vistos[alerta1.id_alerta] &&
    abaVistos.getLastRow() === 1,
    { rProto, rSemPrefixo, rDel, protoNull: Object.getPrototypeOf(mapaCru) === null, lastRowVistos: abaVistos.getLastRow() });
});

/* ============================================================
   E. MOTORES FRONTEND: CLINICAL INBOX 9 PASTAS, 4 KPIS & FICHA 10 CARTÕES
   ============================================================ */
tenta('E. Motores frontend Clinical Inbox (9 pastas desktop/mobile + 4 KPIs + STP_FILA_LOTE) e Ficha 10 cartões com badges', () => {
  const els = {};
  function mkEl(id) {
    return {
      id,
      hidden: false,
      innerHTML: '',
      textContent: '',
      attrs: {},
      classList: {
        _s: new Set(),
        add(c) { this._s.add(c); },
        remove(c) { this._s.delete(c); },
        toggle(c, on) { if (on) this._s.add(c); else this._s.delete(c); },
        contains(c) { return this._s.has(c); }
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      focus() { docE.activeElement = this; },
      getBoundingClientRect: () => ({ top: 100 }),
      scrollIntoView() {}
    };
  }
  function syncDom(str) {
    const rx = /<([a-z0-9]+)\b([^>]*?\bid="([^"]+)"[^>]*)>/gi;
    let m;
    while ((m = rx.exec(str)) !== null) {
      const attrs = m[2], id = m[3];
      if (!els[id]) els[id] = mkEl(id);
      els[id].hidden = /\bhidden\b/.test(attrs);
      const ms = /aria-selected="([^"]+)"/.exec(attrs);
      if (ms) els[id].attrs['aria-selected'] = ms[1];
      const me = /aria-expanded="([^"]+)"/.exec(attrs);
      if (me) els[id].attrs['aria-expanded'] = me[1];
    }
  }
  ['profDashboardConteudo', 'profKpiStrip', 'sec-prof-dashboard'].forEach(id => {
    const e = mkEl(id);
    Object.defineProperty(e, 'innerHTML', {
      get() { return this._h || ''; },
      set(v) { this._h = String(v || ''); syncDom(this._h); }
    });
    els[id] = e;
  });
  els['sec-prof-dashboard'].classList.add('active');

  const docE = {
    activeElement: null,
    getElementById: id => els[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };

  let larguraTela = 1280;
  const ctxE = {
    Math, Number, String, Array, Object, Date: DataFixa, JSON, RegExp, Boolean, parseInt, isNaN,
    window: { get innerWidth() { return larguraTela; }, scrollY: 0, scrollTo() {}, matchMedia: () => ({ addEventListener() {} }) },
    document: docE,
    VMC_GERACAO_SESSAO: 1,
    VMC_SITE_URL: 'https://viniciusmarinaccipsi-art.github.io/clinica-vmc/index-dev.html',
    VMC_ICO_WHATS: '<svg></svg>',
    VMC_ICO_MAIL: '<svg></svg>',
    ESC_ESCALAS: { 'PHQ-9': { nomeCompleto: 'PHQ-9' }, 'GAD-7': { nomeCompleto: 'GAD-7' } },
    PROF_LEM_INI: { sigla: '', id: '', texto: '' },
    PROF_ATUALIZACOES_DIAS: 7,
    STP_DIAS: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    PROF_SESSAO: { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim' },
    PRT: { ocultarDados: false },
    AGE: { agenda: { eventos_vistos_ate: '2026-12-25 10:00' } },
    CAL_SESSOES: [],
    PROF_INBOX_PASTA: '',
    PROF_INBOX_MANUAL: false,
    PROF_INBOX_MQ_LIGADO: true,
    PROF_CAIXA_VER_ARQUIVADOS: false,
    PROF_CAIXA_VISTOS: Object.create(null),
    PROF_EVENTOS_VISTOS_ATE: '',
    PROF_CAIXA_VISTOS_LOCAL: {},
    PROF_HUB_ABERTO: '',
    ATR_LOTE_SEL: Object.create(null),
    ATR_LOTE_OCUPADO: false,
    ATR_LOTE_MSG: '',
    ATR_PENDENTES_CACHE: [],
    STP_FILA_LOTE: {},
    STP_FILTRO_PAC: '',
    STP_MAIS_ABERTO_ID: '',
    PROF_LISTA: [
      {
        sigla: 'P1',
        nome_completo: 'Paciente Um',
        ativo: 'Sim',
        ind_total_auto: 2,
        ind_ultimo_auto_data: '29/12/2026',
        ind_ultimo_humor: 4,
        ind_total_escalas: 1,
        ind_ultima_escala_nome: 'PHQ-9',
        ind_ultima_escala_faixa: 'Moderado',
        ind_ultima_escala_data: '30/12/2026',
        ind_alertas: [{ id_alerta: 'P1|PHQ-9|item_09|2026-12-30 09:00:00', instrumento: 'PHQ-9', item: 'item_09', valor: '2', data: '30/12/2026' }],
        pedidos_agenda: [{ id: 'ped-1', sigla: 'P1', data: '2026-12-31', hora: '10:00', modalidade: 'online' }],
        eventos_agenda: [{ id: 'ev-1', sigla: 'P1', tipo: 'confirmou', data: '2026-12-30', hora: '16:00', em: '2026-12-30 08:00' }],
        lembretes: [
          { id: 'l-h', tipo: 'auto', hora: '09:00', hoje: true, respondido_hoje: false },
          { id: 'l-a', tipo: 'escala', instrumento: 'GAD-7', hora: '10:00', atrasado: '2026-12-28' }
        ],
        telefone: '11999998888',
        tem_email: true
      }
    ],
    FIN: {
      stpOcupado: false,
      stpMsg: '',
      inicioFalhou: false,
      inicioLido: Date.now(),
      inicio: {
        caixa_vistos: {},
        eventos_vistos_ate: '2026-12-25 10:00',
        sessoes_hoje: [{ id: 'sh-1', sigla: 'P1', nome: 'Paciente Um', data: '2026-12-30', hora: '16:00', modalidade: 'online', estado: 'agendada', meet_link: 'https://meet.google.com/abc-defg-hij' }],
        lembretes_hoje: [],
        status_pendente: { total: 2, itens: [{ id: 'sp-1', sigla: 'P1', nome: 'Paciente Um', data: '2026-12-29', hora: '14:00' }, { id: 'sp-2', sigla: 'P1', nome: 'Paciente Um', data: '2026-12-29', hora: '15:00' }] },
        comprovantes: [{ id: 'cp-1', sigla: 'P1', nome: 'Paciente Um', valor: 25000, data: '2026-12-29' }],
        recibos: [{ sigla: 'P1', nome: 'Paciente Um', data: '2026-12-29' }],
        contas: [{ nome: 'Aluguel Consultório', valor: 180000, vence: '2026-12-31' }]
      }
    },
    esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    prtSensivel_: () => '************************',
    profHomonimo_: p => (p && p.email_homonimo) || '',
    iniPrimeiroNome: s => String(s || '').trim().split(/\s+/)[0] || '',
    ageModNome_: m => m === 'online' ? 'On-line' : 'Presencial',
    vmcNumeroDoItem_: s => String(s || '').replace(/\D+/g, ''),
    vmcHumorIcone: () => '<svg></svg>',
    iniDiasDesde: () => 1,
    iniTextoDias: () => 'há 1 dia',
    profEmailOk_: () => true,
    lemDataBR_: s => s,
    stpHora_: hStr => hStr,
    stpDia_: dStr => dStr,
    finBRL_: v => 'R$ ' + (v / 100).toFixed(2),
    finDia_: d => d,
    finInicioCarregar_: () => {},
    profMemEsquecer_: () => {},
    chamarServidor: async () => ({ ok: true, inicio: ctxE.FIN.inicio })
  };

  const fnsE = [
    'profDiasDesdeBR_', 'profEvHtml_', 'profOrdenarEv_', 'profBlocoHtml_', 'profIniEsperaHtml_',
    'profInboxZerar_', 'profHidratarVistosInicio_', 'profCaixaVistosMapa_', 'profChaveAtrasoDe_', 'profIdAlertaDe_', 'profIdRecenteDe_',
    'profInboxEhMobile_', 'profInboxGarantirMq_', 'profInboxSelecionarPasta_', 'profInboxAlternarAcordeao_',
    'profInboxKeydown_', 'profInboxContarResumo_', 'profKpiStripHtml_', 'profRenderKpiStrip_', 'profInboxBadgeHtml_',
    'profHubBotaoIdDe_', 'profHubSubitensHtml_', 'profHubModulosHtml_', 'profHubSincronizarDom_', 'profHubAlternar_', 'profHubFechar_',
    'profInboxConteudoPastaHtml_', 'profRenderInicio_', 'profRenderAlertas_', 'profRenderAtualizacoes_',
    'lemOQue_', 'lemDetalhe_', 'lemLinkWhats_', 'lemBotaoWhats_', 'profLemLinhaHtml_',
    'profRenderLembretesHoje_', 'profAtrLinhaHtml_', 'profRenderAtrasados_',
    'agePedidoTexto_', 'agePedidosHtml_', 'profRenderPedidos_',
    'ageHaQuanto_', 'ageEventoTexto_', 'ageEventosHtml_', 'profRenderEventosAgenda_',
    'ageSalaBotoes_', 'hojeInicioHtml_', 'finInicioHtml_',
    'stpAlternarFila_', 'stpSelecionarTodasRealizadas_', 'stpLimparFilaLote_', 'stpInvalidarCachesSiglas_',
    'stpSalvarFilaLote_', 'stpInicioHtml_', 'pacBadgesFicha_'
  ];
  vm.createContext(ctxE);
  vm.runInContext(fnsE.map(extrairFuncaoIndex).join('\n\n'), ctxE);

  // 1) Com alerta não arquivado, abre automaticamente em 'alertas' e renderiza 9 pastas em Master-Detail (desktop 1280px) + Hub de 5 cards + 4 KPIs acoplados
  ctxE.profRenderInicio_();
  const htmlDesk = els.profDashboardConteudo.innerHTML;
  const qtdHubCards = (htmlDesk.match(/class="prof-hub-card"/g) || []).length;
  const qtdInboxTabs = (htmlDesk.match(/class="prof-inbox-tab"/g) || []).length;
  const qtdKpis = (htmlDesk.match(/class="prof-kpi-card/g) || []).length;
  ok('E1. Desktop (1280px): renderiza Hub de 5 cards (#profHubModulos), 4 KPIs acoplados em #profInboxWrap, 9 pastas role="tab" e seleciona "alertas" automaticamente quando há alerta ativo',
    qtdHubCards === 5 &&
    qtdKpis === 4 &&
    qtdInboxTabs === 9 &&
    ctxE.PROF_INBOX_PASTA === 'alertas' &&
    els['profInboxTab-alertas'].getAttribute('aria-selected') === 'true' &&
    htmlDesk.includes('Confirmar ciência e limpar da caixa'),
    { qtdHubCards, qtdKpis, qtdInboxTabs, pasta: ctxE.PROF_INBOX_PASTA });

  // 2) Ao arquivar o alerta e resetar seleção manual, abre automaticamente em 'hoje' com os 4 botões da sessão on-line
  ctxE.FIN.inicio.caixa_vistos['P1|PHQ-9|item_09|2026-12-30 09:00:00'] = true;
  ctxE.PROF_INBOX_MANUAL = false;
  ctxE.profRenderInicio_();
  const htmlHoje = els.profDashboardConteudo.innerHTML;
  ok('E2. Com alertas arquivados, seleção inicial cai automaticamente em "hoje" exibindo os 4 botões concisos (Abrir prontuário, Iniciar Meet, Copiar link, Agenda)',
    ctxE.PROF_INBOX_PASTA === 'hoje' &&
    htmlHoje.includes('Abrir prontuário') &&
    htmlHoje.includes('Iniciar Meet') &&
    htmlHoje.includes('Copiar link') &&
    htmlHoje.includes('> Agenda</button>'));

  // 3) Pasta financeiro unifica comprovantes, recibos e contas 7d
  ctxE.profInboxSelecionarPasta_('financeiro');
  const htmlFin = els.profDashboardConteudo.innerHTML;
  ok('E3. Pasta "financeiro" unifica Comprovantes para conferir, Pedidos de recibo e Contas a vencer (7 dias) com 0 perda funcional',
    htmlFin.includes('finBlocoComprovantes') &&
    htmlFin.includes('finBlocoRecibos') &&
    htmlFin.includes('finBlocoContas'));

  // 4) Pasta pendentes: lote 0 ms heterogêneo em memória
  ctxE.profInboxSelecionarPasta_('pendentes');
  ctxE.stpAlternarFila_('sp-1', 'realizada');
  ctxE.stpAlternarFila_('sp-2', 'cancelada_sem_cobranca');
  const htmlPend = els.profDashboardConteudo.innerHTML;
  ok('E4. Pasta "pendentes" acumula lote heterogêneo em 0 ms (STP_FILA_LOTE) e exibe barra "Salvar 2 alterações"',
    ctxE.STP_FILA_LOTE['sp-1'] === 'realizada' &&
    ctxE.STP_FILA_LOTE['sp-2'] === 'cancelada_sem_cobranca' &&
    htmlPend.includes('Salvar 2 alterações'));

  // 5) Mobile (390px): acordeão exclusivo 1-por-vez (<button class="prof-inbox-acc-head" aria-expanded>)
  larguraTela = 390;
  ctxE.profRenderInicio_();
  const htmlMob1 = els.profDashboardConteudo.innerHTML;
  const abertosMob1 = (htmlMob1.match(/aria-expanded="true"/g) || []).length;
  ctxE.profInboxAlternarAcordeao_('pendentes'); // tocar na aberta fecha todas
  const htmlMobFechado = els.profDashboardConteudo.innerHTML;
  const abertosMob0 = (htmlMobFechado.match(/aria-expanded="true"/g) || []).length;
  ok('E5. Mobile (390px): renderiza 9 pastas em acordeão exclusivo 1-por-vez e fecha todas ao tocar na pasta aberta',
    (htmlMob1.match(/class="prof-inbox-acc-head"/g) || []).length === 9 &&
    abertosMob1 === 1 &&
    abertosMob0 === 0,
    { abertosMob1, abertosMob0 });

  // 6) Badges discretos dos 10 cartões da Ficha do Paciente
  delete ctxE.FIN.inicio.caixa_vistos['P1|PHQ-9|item_09|2026-12-30 09:00:00'];
  const badgesP1 = ctxE.pacBadgesFicha_('P1', { tem_senha: false, anamnese_preenchida: false });
  ok('E6. pacBadgesFicha_ calcula badges discretos reais por cartão (1º acesso, Prontuário hoje, Anamnese, Auto 7d, Alerta risco, Lembrete atrasado, Status pendente e Financeiro)',
    badgesP1.dados && badgesP1.dados.txt === '1º acesso pendente' &&
    badgesP1.prt && badgesP1.prt.txt === 'Sessão hoje' &&
    badgesP1.anam && badgesP1.anam.txt === 'Pendente' &&
    badgesP1.auto && badgesP1.auto.txt === 'Novo (7d)' &&
    badgesP1.escalas && badgesP1.escalas.tom === 'risco' &&
    badgesP1.lembretes && badgesP1.lembretes.txt.includes('atrasado') &&
    badgesP1.sessoes && badgesP1.sessoes.txt.includes('status pendente') &&
    badgesP1.financeiro && badgesP1.financeiro.txt.includes('pendência'),
    badgesP1);

  // 7) VAC-030 (P1-LGPD-INBOX): varredura completa das 9/9 pastas reais sob PRT.ocultarDados === true (incluindo href WhatsApp e homônimo)
  ctxE.PROF_LISTA[0].nome_completo = 'PACIENTE_SECRETO_QA_XYZ';
  ctxE.PROF_LISTA[0].email_homonimo = 'homonimo.secreto@exemplo.test';
  ctxE.PROF_LISTA[0].telefone = '11999998888';
  ctxE.PROF_LISTA[0].pedidos_agenda.push({ id: 'ped-2', sigla: 'P1', tipo: 'repor', sessao_data: '2026-12-20', data: '', sugestao: 'SUGESTAO_PII_XYZ' });
  ctxE.PROF_LISTA[0].lembretes.push({ id: 'l-o', tipo: 'outro', texto: 'LEM_LIVRE_PII_XYZ', hora: '11:00', hoje: true, atrasado: '2026-12-27' });
  ctxE.FIN.inicio.sessoes_hoje[0].nome = 'PACIENTE_SECRETO_QA_XYZ';
  ctxE.FIN.inicio.lembretes_hoje = [{ id: 'lh-ag', hora: '08:30', nome: 'AG_LEM_PII_XYZ', paciente: 'PACIENTE_SECRETO_QA_XYZ', data: '2026-12-30' }];
  ctxE.FIN.inicio.status_pendente.itens.forEach(it => { it.nome = 'PACIENTE_SECRETO_QA_XYZ'; });
  ctxE.FIN.inicio.comprovantes[0].nome = 'PACIENTE_SECRETO_QA_XYZ';
  ctxE.FIN.inicio.recibos[0].nome = 'PACIENTE_SECRETO_QA_XYZ';
  ctxE.PRT.ocultarDados = true;

  const pastas9 = ['alertas', 'hoje', 'pendentes', 'pedidos', 'agenda', 'lembretes_hoje', 'atrasados', 'financeiro', 'recentes'];
  const vazamentosPorPasta = [];
  pastas9.forEach(pid => {
    const htmlPasta = ctxE.profInboxConteudoPastaHtml_(pid, ctxE.PROF_LISTA);
    ['PACIENTE_SECRETO', 'homonimo.secreto', '11999998888', 'wa.me', 'SUGESTAO_PII_XYZ', 'LEM_LIVRE_PII_XYZ', 'AG_LEM_PII_XYZ'].forEach(proib => {
      if (htmlPasta.includes(proib)) vazamentosPorPasta.push(pid + ':' + proib);
    });
  });
  ctxE.PRT.ocultarDados = false;
  ok('E7. VAC-030 (P1-LGPD-INBOX): sob PRT.ocultarDados === true, 9/9 pastas do Clinical Inbox têm 0 vazamentos de nome_completo, e-mail homônimo, texto livre ou href WhatsApp',
    vazamentosPorPasta.length === 0,
    vazamentosPorPasta);
});

console.log('\n' + passo + ' verificações · ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
