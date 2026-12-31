/* Pacote 21.20.0 (@163 · 213ª edição — Onda 4B IA Clínica · Frentes 10A + 10B + 10C + P2 21.19.0):
   Suíte determinística e adversarial (85ª suíte backend_*.js):
   - A: Baseline 21.20.0, IA_VERSAO_PROMPT === '1c1-v6', 152 ações no doPost, 12 abas em _loteProntuario_(),
        paridade 1:1 dos 40 códigos ESCALAS_MENU e 45 grupos AUTO_GRUPOS_CATALOGO (0 emojis, 0 termo vetado),
        preservação do acordeão de 10 cartões verticais de #sec-prof-paciente (21.17.0);
   - B: Frente 10A — Studio de Mapas v2:
        * temas_sessao v2 em colunas verticais paralelas + subcards tipados + nota de cautela epistemológica (0 colisão, gap >= 28px);
        * cinco_ps v2 no eixo evolutivo horizontal (Antes -> No início -> Hoje [Problema + Perpetuadores] | A favor [Protetores]) + paridade 1:1 Código.js <-> index-dev.html;
        * qdrSvgCabecalhoModeloHtml_ posicionado acima de geo.minY sem sobrepor nós e 0 inline style em qdrSvgDiagramaEditorialHtml_;
        * Badge "IA · A revisar" restrito à tela do profissional (revisao_ia === 'pendente') e 0 ocorrência de "IA" na visão do paciente ou PDF Família 4 (OBS-10);
        * Seletor/gerador rápido no topo do Studio bloqueados/ocultos em somenteLeitura (VAC-027 + CFP);
        * Citações rastreáveis (<= 2): exclusão 100% de blocos Privada, remoção 100% em lerMeusQuadros/lerMeuQuadro e máscara prtSensivel_() sob PRT.ocultarDados;
   - C: Frente 10B Podada — Auditoria Metodológica de Unidimensionalidade no GAS (Krasny-Pacini et al., 2013; Bard-Pondarré et al., 2023):
        * _gasAuditarUnidimensionalidade_ detecta multi_comportamento, observabilidade e assimetria_ancoras, sem falso positivo em meta limpa;
        * _gasTScore_ (w = 1, rho = 0.3) 100% intocado; lerMinhasMetas 100% livre de analise_json; UI .gas-unidim-box sem vermelho decorativo e mascarada por prtSensivel_();
   - D: Frente 10C Podada — Copiloto Clínico Multi-Entidade Acionável:
        * _iaBlocoEhPrivado_ canônico (true/1/'1'/'Sim') e 0 leitura de Anotacoes_Comp;
        * fontes_citadas estruturadas + retrocompatibilidade com strings antigas + retorno 1-clique (VMC_NAV_MEM.retornoCopiloto / copRestaurarRetorno1Clique_);
        * instrumentos_sugeridos validado estritamente contra as 40 escalas e 45 grupos (descartando códigos alucinados) + bloqueio sob PRT.ocultarDados;
        * Prompt starters contextuais dinâmicos Zero-PII com fallback elegante no início do prontuário;
   - E: Frente 4 — Polimentos P2 absorvidos da auditoria de 21.19.0 (P2-01 recibo PDF/modal mascarados, P2-02 aria-disabled + .fin-btn-priv-bloq, P2-04b granAtiva).
   Uso: node scripts/testes/backend_21_20_0_onda4b_mapas_copiloto.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-30T16:30:00-03:00').getTime();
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
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 750) : ''));
  }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, celula, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, memo: _memoZerar_, PROPS, FILES, FOLDERS, pastaProfId })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
const getFolderBase = global.DriveApp.getFolderById;
function wrapPastaArnes(id) {
  const base = getFolderBase(id);
  const f = h.FOLDERS[id];
  return Object.assign({}, base, {
    isTrashed: () => !!(f && f.naLixeira),
    setTrashed: v => { if (f) f.naLixeira = !!v; },
    getFoldersByName: n => {
      const sid = f && f.subfolders && f.subfolders[n];
      const okSub = sid && h.FOLDERS[sid] && !h.FOLDERS[sid].naLixeira;
      let lido = false;
      return { hasNext: () => !!(okSub && !lido), next: () => { lido = true; return wrapPastaArnes(sid); } };
    },
    createFolder: n => wrapPastaArnes(base.createFolder(n).getId())
  });
}
global.DriveApp.getFolderById = wrapPastaArnes;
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

const codigoSrc = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');

function extrairEntre(src, ini, fim) {
  const i = src.indexOf(ini);
  if (i === -1) throw new Error('Marcador inicial não achado: ' + ini);
  const j = src.indexOf(fim, i);
  if (j === -1) throw new Error('Marcador final não achado: ' + fim);
  return src.slice(i, j);
}

function inspecionarGeometria(blocos) {
  let minX = Infinity, minY = Infinity, minGap = Infinity;
  const colisoes = [];
  for (let i = 0; i < blocos.length; i++) {
    const a = blocos[i];
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    for (let j = i + 1; j < blocos.length; j++) {
      const b = blocos[j];
      const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
      const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
      const gap = Math.hypot(dx, dy);
      if (gap < minGap) minGap = gap;
      if (dx === 0 && dy === 0) colisoes.push([a.id, b.id]);
    }
  }
  return { minX, minY, minGap: blocos.length < 2 ? 999 : minGap, colisoes };
}

(async function rodar() {
  console.log('Pacote 21.20.0 — Onda 4B IA Clínica (Mapas v2, GAS Unidimensionalidade, Copiloto Acionável e P2)');

  /* ============================================================
     A. BASELINE, CATÁLOGOS HOMOLOGADOS & INVARIANTES GLOBAIS
     ============================================================ */
  const ping = h.post({ acao: 'ping' });
  const vp = ping && ping.versao_pacote;
  const ip = S('IA_VERSAO_PROMPT');
  ok('A1. VERSAO_PACOTE >= 21.20.0, IA_VERSAO_PROMPT === 1c1-v6 e linha 2 de index-dev.html sincronizada',
    /^21\.(2\d|[3-9]\d)\./.test(vp) && ip === '1c1-v6' &&
    new RegExp('Pacote ' + String(vp).replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(indexSrc.split(/\r?\n/)[1] || ''),
    { vp, ip });

  const casosDoPost = (codigoSrc.replace(/\r\n/g, '\n').match(/\n      case '/g) || []).length;
  const abasLote = S('Object.keys(_loteProntuario_(planilhaDe(pastaProfId)))');
  ok('A2. Mantidas exatamente 152 ações no doPost e 12 abas em _loteProntuario_()',
    casosDoPost === 153 && abasLote.length === 12,
    { casosDoPost, abas: abasLote.length });

  const escMenu = S('ESCALAS_MENU');
  const autoCat = S('AUTO_GRUPOS_CATALOGO');
  const autoKeys = Object.keys(autoCat);
  const vocabProibidoAuto = autoKeys.some(k => /\bconsultas?\b/i.test(autoCat[k]));
  ok('A3. Catálogo homologado no servidor: exatamente 40 escalas em ESCALAS_MENU e 45 grupos em AUTO_GRUPOS_CATALOGO com vocabulário AGENTS.md §5',
    Object.keys(escMenu).length === 40 && autoKeys.length === 45 && !vocabProibidoAuto,
    { nEsc: Object.keys(escMenu).length, nAuto: autoKeys.length, vocabProibidoAuto });

  ok('A4. Ficha do Paciente (#sec-prof-paciente) preserva 100% o acordeão de 10 cartões verticais de 21.17.0 e Débito 8.3 fora do escopo',
    indexSrc.includes("['dados', 'Dados Cadastrais']") &&
    indexSrc.includes("['financeiro', 'Financeiro']") &&
    indexSrc.includes('class="prof-pv-mod-head"') &&
    !indexSrc.includes('Formulacao_Longitudinal'),
    true);

  /* ============================================================
     B. FRENTE 10A — STUDIO DE MAPAS V2 (TEMAS, 5 PS, SELO IA, CITAÇÕES & SOMENTE LEITURA)
     ============================================================ */
  // Extrai motor real de mapas do frontend para testar paridade 1:1 e SVG editorial
  const frontCtx = {
    window: { scrollY: 120, pageYOffset: 120, scrollTo: () => {}, innerWidth: 1280, innerHeight: 800 },
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    PRT: { ocultarDados: false, sigla: 'PAC1', vista: 'lista', id: '', origemDiretaSecao: '', origemDiretaScrollY: 0 },
    QDR_PROF: { ocultarDados: false, quadros: [], sigla: 'PAC1' },
    GAS_PROF: { ocultarDados: false, planos: [], sigla: 'PAC1' },
    PROF_SESSAO: { token: 'tok' },
    PROF_PACIENTE_SEL: { sigla: 'PAC1', escalasLiberadas: ['phq9'] },
    PROF_PACIENTES_MEM: {},
    PROF_PRE: { andamento: {} },
    PROF_LISTA: [{ sigla: 'PAC1', total_sessoes: 4 }],
    HIS: { sigla: 'PAC1', dados: { historico: [] }, lido: Date.now() },
    HIS_MEM: {},
    FIN: { granul: 'mensal', aba: 'resumo' },
    FIN_MESES: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
    FIN_SIT_REC: { a_emitir: ['aberto', 'A emitir'], emitido: ['ok', 'Emitido'] },
    ESC_ESCALAS: {
      'PHQ-9': { instrumentoId: 'phq9', nomeCurto: 'PHQ-9' },
      'GAD-7': { instrumentoId: 'gad7', nomeCurto: 'GAD-7' },
      'BDI-II': { instrumentoId: 'bdi2', nomeCurto: 'BDI-II' }
    },
    COP_MEM: {},
    VMC_GERACAO_SESSAO: 1,
    secaoAtivaId: () => 'sec-prof-copiloto',
    abrirSecao: function (id) { frontCtx._ultimaSecao = id; },
    vmcRolagem_: () => 'auto',
    vmcPacMemPorSigla_: function (s) { return frontCtx.PROF_PACIENTES_MEM[s] || null; },
    vmcSincronizarSwitchesPrivacidade_: () => {},
    profRenderPaciente_: () => {},
    profAbrirAbaPaciente_: function (aba) { frontCtx._ultimaAbaFicha = aba; },
    prtAbrirSessao_: function (sid) { frontCtx._ultimaSessaoAberta = sid; },
    prtMostrar_: () => {},
    prtDados_: () => ({ realizadas: [{ id: 'ses-1', numero: 1, data: '2026-12-10' }, { id: 'ses-2', numero: 2, data: '2026-12-17' }], outras: [] }),
    hisHidratarMem_: () => null,
    hisCarregar_: async () => {},
    chamarServidor: async function (acao, payload) { frontCtx._ultimaChamada = { acao, payload }; return { ok: true, escalas_liberadas: ['phq9', 'gad7'] }; },
    mostrarToast: function (msg, erro) { frontCtx._ultimoToast = { msg, erro: !!erro }; },
    esc: s => String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    prtSensivel_: s => {
      const t = String(s === undefined || s === null ? '' : s).trim();
      return t ? '********' : '—';
    },
    prtMascararSeOculto_: (txt, ocultar) => (ocultar ? '********' : String(txt || '')),
    copChaveSigla_: s => String(s || '').trim().toUpperCase(),
    vmcSanitizarVocabPdf_: s => String(s || '').replace(/\bconsultas\b/gi, 'sessões').replace(/\bconsulta\b/gi, 'sessão'),
    vmcAgoraCarimboPdf_: () => ({ br: '30/12/2026 às 16:30', iso: '2026-12-30' }),
    vmcDadosEmissorPdf_: () => ({ nome: 'Vinícius Marinacci Cardim', titulo: 'Psicólogo Clínico', crp: '06/165128', cpf: '111.222.333-44' }),
    vmcAssinaturaEditorialHtml_: () => '<div class="signature-block"></div>',
    vmcImprimirDocumentoEditorial_: function (cfg) { frontCtx._ultimoPdfCfg = cfg; return Promise.resolve({ ok: true, cfg }); },
    vmcResolverNomePacPorSiglaPdf_: () => 'Paciente Teste',
    iniDiasDesde: () => 5,
    vmcBgInlineBannerHtml_: () => '',
    vmcBgObterEmVooPorAlvo_: () => null,
    lemHojeIso_: () => '2026-12-30',
    lemDia_: iso => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
      return m ? Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) : null;
    },
    formatarDataBR: iso => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
      return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso || '');
    },
    lemDataBR_: iso => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
      return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso || '');
    },
    finBRL_: v => 'R$ ' + (Number(v || 0) / 100).toFixed(2).replace('.', ','),
    finFormatarCpfPdf_: s => String(s || ''),
    finMaiuscula_: s => String(s || ''),
    finMesNome_: s => String(s || ''),
    finRecDescricaoOficial_: (datas, unit) => 'Recebimento de ' + datas.join(', ') + ' (' + unit + ')',
    finDescricaoReciboLocalPdf_: (datas, unit) => 'Recebimento de ' + datas.join(', ') + ' (' + unit + ')',
    vmcValorExtensoBrlPdf_: () => 'setecentos reais',
    finDataBR_: iso => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
      return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso || '');
    },
    setTimeout: fn => { fn(); return 1; },
    clearTimeout: () => {}
  };
  vm.createContext(frontCtx);

  const trechoNav = extrairEntre(indexSrc, 'var PROF_ORIGEM_PACIENTE =', 'var PROF_ATUALIZACOES_DIAS =');
  const trechoGasUi = extrairEntre(indexSrc, 'var GAS_PLANOS_CACHE = {};', 'function gasAvalOculto_(');
  const trechoQdr = extrairEntre(indexSrc, 'var QDR_MODELOS = {', '/* ---- 1. Preparação e Aba Mapas dentro da Sessão');
  const trechoQdrSvg = extrairEntre(indexSrc, 'var QDR_CAT_SELO_CURTO = {', 'function qdrSvgElementosMapa_(');
  const trechoQdrPdf = extrairEntre(indexSrc, '/* ---- Família 4: Quadros / Mapas Terapêuticos Colaborativos', '/* Fim do Pacote 21.8.0 (OS-3)');
  const idxCopIni = indexSrc.indexOf('var COP_MEM = {};');
  const idxCopFim = indexSrc.lastIndexOf('</script>');
  const trechoCop = indexSrc.slice(idxCopIni, idxCopFim);
  const trechoFinPdf = extrairEntre(indexSrc, 'function finCentavos_(', 'function finSeg_(') + '\n' +
                       extrairEntre(indexSrc, 'function finRecNormalizarDatas_(', 'async function finLoteGerar_(') + '\n' +
                       extrairEntre(indexSrc, 'function finRecExportarPdfEditorial_(', 'function finResumoExportarPdf_()');

  vm.runInContext(trechoNav, frontCtx);
  vm.runInContext(trechoQdr, frontCtx);
  vm.runInContext(trechoQdrSvg, frontCtx);
  vm.runInContext(trechoQdrPdf, frontCtx);
  vm.runInContext(trechoGasUi, frontCtx);
  vm.runInContext(trechoCop, frontCtx);
  vm.runInContext(trechoFinPdf, frontCtx);

  ok('B0. Paridade 1:1 de chaves e rótulos entre AUTO_GRUPOS_CATALOGO (Código.js) e COP_AUTO_GRUPOS_CATALOGO (index-dev.html)',
    JSON.stringify(autoCat) === JSON.stringify(frontCtx.COP_AUTO_GRUPOS_CATALOGO));

  // B1: temas_sessao v2 em colunas verticais paralelas com subcards tipados
  const blTemasBack = [
    { id: 't1', categoria: 'tema', titulo: 'Autocrítica no trabalho' },
    { id: 't2', categoria: 'tema', titulo: 'Evitação de conversas difíceis' },
    { id: 't3', categoria: 'tema', titulo: 'Higiene do sono irregular' },
    { id: 's1', categoria: 'subcard', titulo: 'Relato de revisão excessiva de relatórios' },
    { id: 's2', categoria: 'evidencia', titulo: 'Adiamento de reunião com liderança' },
    { id: 's3', categoria: 'intervencao', titulo: 'Registro de rotina noturna combinado' },
    { id: 's4', categoria: 'subcard', titulo: 'Tensão muscular antes de entregas' },
    { id: 'sin', categoria: 'sintese', titulo: 'Síntese colaborativa da sessão' }
  ];
  const arestasTemas = [
    { id: 'e1', de: 't1', para: 's1' },
    { id: 'e2', de: 't2', para: 's2' },
    { id: 'e3', de: 't3', para: 's3' },
    { id: 'e4', de: 't1', para: 's4' }
  ];
  const blTemasFront = JSON.parse(JSON.stringify(blTemasBack));
  S('_qdrCalcularLayoutDeterministico_')('temas_sessao', blTemasBack, arestasTemas);
  frontCtx.qdrCalcularLayoutDeterministico_('temas_sessao', blTemasFront, arestasTemas);
  const geoTemas = inspecionarGeometria(blTemasBack);
  const mt = Object.fromEntries(blTemasBack.map(b => [b.id, b]));
  ok('B1. temas_sessao v2: colunas verticais paralelas com subcards alinhados sob cada tema pai, gap >= 28px, 0 colisão e paridade 1:1 backend <-> frontend',
    mt.t1.y === mt.t2.y && mt.t2.y === mt.t3.y &&
    mt.t1.x < mt.t2.x && mt.t2.x < mt.t3.x &&
    mt.s1.x === mt.t1.x && mt.s4.x === mt.t1.x && mt.s4.y > mt.s1.y &&
    mt.s2.x === mt.t2.x && mt.s3.x === mt.t3.x &&
    mt.sin.y >= mt.s4.y + mt.s4.h + 28 &&
    geoTemas.colisoes.length === 0 && geoTemas.minGap >= 28 &&
    JSON.stringify(blTemasBack) === JSON.stringify(blTemasFront),
    { geoTemas });

  // B2: cinco_ps v2 eixo evolutivo horizontal + paridade 1:1
  const bl5Back = [
    { id: 'p1', categoria: 'predisponente', titulo: 'Histórico de exigência elevada' },
    { id: 'p2', categoria: 'precipitante', titulo: 'Mudança recente de equipe' },
    { id: 'p3', categoria: 'problema', titulo: 'Sobrecarga e insônia inicial' },
    { id: 'p4', categoria: 'perpetuador', titulo: 'Checagem noturna de mensagens' },
    { id: 'p5', categoria: 'protetor', titulo: 'Rede de apoio e abertura ao diálogo' }
  ];
  const bl5Front = JSON.parse(JSON.stringify(bl5Back));
  S('_qdrCalcularLayoutDeterministico_')('cinco_ps', bl5Back, []);
  frontCtx.qdrCalcularLayoutDeterministico_('cinco_ps', bl5Front, []);
  const geo5 = inspecionarGeometria(bl5Back);
  const m5 = Object.fromEntries(bl5Back.map(b => [b.categoria, b]));
  ok('B2. cinco_ps v2: eixo evolutivo horizontal Antes -> No início -> Hoje (Problema + Perpetuador) | A favor (Protetores), 0 colisão e paridade 1:1',
    m5.predisponente.x < m5.precipitante.x &&
    m5.precipitante.x < m5.problema.x &&
    m5.problema.x < m5.protetor.x &&
    m5.perpetuador.x === m5.problema.x &&
    m5.perpetuador.y >= m5.problema.y + m5.problema.h + 28 &&
    geo5.colisoes.length === 0 && geo5.minGap >= 28 &&
    JSON.stringify(bl5Back) === JSON.stringify(bl5Front),
    { geo5, m5 });

  // B3: Cabeçalhos SVG (nota de cautela em temas_sessao e faixas evolutivas em cinco_ps) sem sobrepor nós e 0 inline style no PDF Família 4
  const geoCabT = { minX: 48, minY: 94, maxX: 980, maxY: 560 };
  const geoCab5 = { minX: 36, minY: 86, maxX: 1120, maxY: 520 };
  const cabTemasHtml = frontCtx.qdrSvgCabecalhoModeloHtml_({ modelo: 'temas_sessao', blocos: blTemasFront }, geoCabT, true);
  const cab5PsHtml = frontCtx.qdrSvgCabecalhoModeloHtml_({ modelo: 'cinco_ps', blocos: bl5Front }, geoCab5, true);
  const svgEdTemas = frontCtx.qdrSvgDiagramaEditorialHtml_({ modelo: 'temas_sessao', blocos: blTemasFront, arestas: arestasTemas }, false, 'PAC1', []);
  const svgEd5Ps = frontCtx.qdrSvgDiagramaEditorialHtml_({ modelo: 'cinco_ps', blocos: bl5Front, arestas: [] }, false, 'PAC1', []);
  ok('B3. Cabeçalhos SVG de temas_sessao (cautela epistemológica) e cinco_ps (4 faixas evolutivas) ficam acima de geo.minY, com 0 inline style= e 0 menção a "IA" no SVG Editorial Família 4 (OBS-10)',
    geoCabT.minY < 94 && cabTemasHtml.includes('Hipótese clínica em construção — validar colaborativamente') &&
    geoCab5.minY < 86 && cab5PsHtml.includes('ANTES · PREDISPONENTES') && cab5PsHtml.includes('A FAVOR · PROTETORES E FORÇAS') &&
    !/\sstyle\s*=/i.test(svgEdTemas) && !/\sstyle\s*=/i.test(svgEd5Ps) &&
    !/\bIA\b/.test(svgEdTemas) && !/\bIA\b/.test(svgEd5Ps),
    { geoCabT, geoCab5 });

  // B4: Badge "IA · A revisar" exclusivo do profissional em tela (OBS-10)
  const seloProfPend = frontCtx.qdrSeloNoMapa_({ autoria: 'ia', atualizado_por: 'ia' }, { perfil: 'prof', modoPdf: false, revisaoPendente: true });
  const seloProfRev = frontCtx.qdrSeloNoMapa_({ autoria: 'ia', atualizado_por: 'ia' }, { perfil: 'prof', modoPdf: false, revisaoPendente: false });
  const seloPac = frontCtx.qdrSeloNoMapa_({ autoria: 'ia', atualizado_por: 'ia' }, { perfil: 'pac', modoPdf: false, revisaoPendente: true });
  const seloPdf = frontCtx.qdrSeloNoMapa_({ autoria: 'ia', atualizado_por: 'ia' }, { perfil: 'prof', modoPdf: true, revisaoPendente: true });
  const cardBadgePend = frontCtx.qdrSeloAcessoHtml_({ acesso_paciente: 'privado', revisao_ia: 'pendente' });
  ok('B4. Badge "IA · A revisar" aparece para o profissional quando revisao_ia === "pendente" e NUNCA vaza para paciente ou PDF (OBS-10)',
    seloProfPend === 'IA · A revisar' &&
    seloProfRev === 'Ponto clínico' && seloPac === 'Ponto clínico' && seloPdf === 'Ponto clínico' &&
    cardBadgePend.includes('IA · A revisar'),
    { seloProfPend, seloProfRev, seloPac, seloPdf, cardBadgePend });

  // B5: Citações rastreáveis (<= 2), exclusão 100% de blocos Privada e blindagem total no portal do paciente (lerMeusQuadros / lerMeuQuadro)
  const uid = p => (p || 'id') + '-' + crypto.randomUUID().slice(0, 12);
  const tokProf = h.cracha('profissional', 'NP', h.sProf.profissional_id, h.hashProf);
  const P2120 = h.novoPaciente('Mariana Silva Teste', 'mariana.2120@exemplo.test');
  const tokPac = h.cracha('paciente', P2120, h.sProf.profissional_id, h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', P2120), 'senha_hash'));

  // Registra uma sessão realizada com nota pública + nota Privada (VAC-003)
  const sidReal = 'ses-2120-01';
  h.post({
    acao: 'profSalvarSessao',
    token: tokProf,
    dados: { id: sidReal, sigla: P2120, data: '2026-12-20', hora: '14:00', duracao_min: 50, modalidade: 'online' }
  });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: sidReal, situacao: 'realizada' });
  h.post({
    acao: 'profSalvarNotas',
    token: tokProf,
    siglaPaciente: P2120,
    dados: {
      sessao_id: sidReal,
      base: '',
      id_envio: uid('nt'),
      modelo: 'TCC',
      blocos: [
        { k: 'summary', t: 'Relato em sessão', h: '<p>Fiquei revisando o relatório até tarde com receio de errar após a consulta médica. Relatou receio intenso antes de apresentar o relatório semanal.</p>', p: false },
        { k: 'priv', t: 'Hipótese reservada do terapeuta', h: '<p>SEGREDO_PRIVADO_TERAPEUTA_NAO_ENVIAR_IA</p>', p: true }
      ]
    }
  });

  // Intercepta UrlFetchApp.fetch para inspecionar prompt enviado ao Gemini e devolver quadro com citações (2 ancoradas + 1 alucinada + 1 excedente)
  let ultimoPromptGemini = '';
  global.PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', 'chave-teste-2120');
  const fetchOriginal = global.UrlFetchApp.fetch;
  global.UrlFetchApp.fetch = function (url, opts) {
    const body = opts && opts.payload ? JSON.parse(opts.payload) : {};
    ultimoPromptGemini = JSON.stringify(body);
    return {
      getResponseCode: () => 200,
      getHeaders: () => ({}),
      getContentText: () => JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                titulo: 'Temas da Sessão',
                foco_terapeutico: 'Mapeamento inicial dos temas relatados.',
                orientacao_paciente: 'Revise colaborativamente os temas discutidos.',
                blocos: [
                  {
                    id: 'b1',
                    categoria: 'tema',
                    titulo: 'Receio em apresentações',
                    conteudo: 'Antecipação de crítica diante da equipe.',
                    citacoes: [
                      'Turno 1: "Fiquei revisando o relatório até tarde com receio de errar após a consulta médica."',
                      'Turno 99: "Frase completamente inventada que nao existe na sessao."',
                      'Nota pública: receio intenso antes de apresentar.',
                      'Quarta citação excedente que deve ser truncada em 2'
                    ]
                  },
                  {
                    id: 'b2',
                    categoria: 'subcard',
                    titulo: 'Revisão repetida',
                    conteudo: 'Checagem prolongada na véspera.',
                    citacoes: ['Turno 88: "Outra frase inventada sem lastro na fonte."']
                  }
                ],
                arestas: [{ de: 'b1', para: 'b2', rotulo: 'desencadeia' }]
              })
            }]
          }
        }],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 80 }
      })
    };
  };

  const rGerarQdr = h.post({
    acao: 'profGerarQuadroIa',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { modelo: 'temas_sessao', sessao_id: sidReal, id_envio: uid('iaqdr'), modo: 'agora' }
  });
  ok('B5. profGerarQuadroIa exclui 100% de blocos Privada, descarta citações sem lastro na fonte (P1-3), preserva literal "consulta médica" dentro da citação e limita em <= 2 itens',
    rGerarQdr && rGerarQdr.ok &&
    !ultimoPromptGemini.includes('SEGREDO_PRIVADO_TERAPEUTA_NAO_ENVIAR_IA') &&
    !ultimoPromptGemini.includes('Mariana Silva') &&
    rGerarQdr.quadro.revisao_ia === 'pendente' &&
    Array.isArray(rGerarQdr.doc.blocos[0].citacoes) &&
    rGerarQdr.doc.blocos[0].citacoes.length === 2 &&
    rGerarQdr.doc.blocos[0].citacoes[0].trecho.includes('consulta médica') &&
    rGerarQdr.doc.blocos[1].citacoes.length === 0,
    rGerarQdr);

  // Prova adversária P1-3 (limite de palavra, mínimo por segmento, ordem monotônica e mínimo de 2 palavras)
  const citInversao = S('_qdrHigienizarCitacoesBloco_')([
    'capaz de sair para o trabalho',
    'Sim... quero falar disso',
    'para',
    'trabalho',
    'sim... eu... me... para',
    'falar disso... sinto incapaz',
    'sinto incapaz... quero falar disso',
    'não quero falar disso'
  ], 'Sim, eu me sinto incapaz de sair para o trabalho e não quero falar disso.');
  ok('B5b. P1-3: _qdrHigienizarCitacoesBloco_ bloqueia truncamento ("capaz"), palavra solta ("para"/"trabalho"), colagem curta ("sim... eu... me... para") e ordem invertida ("falar disso... sinto incapaz"), aceitando apenas trechos literais ordenados',
    citInversao.length === 2 &&
    citInversao[0].trecho === 'sinto incapaz... quero falar disso' &&
    citInversao[1].trecho === 'não quero falar disso',
    citInversao);

  const qdrId = rGerarQdr.quadro.id;
  // Tenta compartilhar enquanto revisao_ia === 'pendente' -> deve bloquear!
  const rCompBloq = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { operacao: 'acesso', id: qdrId, id_envio: uid('blq'), revisao_base: 1, acesso_paciente: 'consultar' }
  });
  ok('B6. Trava OBS-10: quadro com revisao_ia === "pendente" permanece bloqueado para compartilhamento ao paciente',
    !rCompBloq.ok && rCompBloq.codigo === 'revisao_pendente', rCompBloq);

  // Profissional confirma revisão e compartilha em modo 'consultar'
  const rSalvarRev = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { operacao: 'revisar', id: qdrId, id_envio: uid('rev'), revisao_base: 1, acesso_paciente: 'consultar' }
  });
  const rPacLista = h.post({ acao: 'lerMeusQuadros', token: tokPac });
  const rPacDet = h.post({ acao: 'lerMeuQuadro', token: tokPac, id: qdrId });
  const jsonPacQuadros = JSON.stringify({ rPacLista, rPacDet });
  ok('B7. Blindagem de Sigilo do Paciente: lerMeusQuadros e lerMeuQuadro removem 100% de citacoes e de autoria "ia"',
    rSalvarRev.ok && rPacLista.ok && rPacDet.ok &&
    !jsonPacQuadros.includes('citacoes') &&
    !jsonPacQuadros.includes('revisando o relatório até tarde') &&
    !jsonPacQuadros.includes('"autoria":"ia"'),
    { rPacDet });

  // B8: Studio somenteLeitura (VAC-027 + CFP)
  ok('B8. Studio de Mapas bloqueia mutação e omite gerador IA do DOM quando somenteLeitura === true (VAC-027 + CFP)',
    indexSrc.includes('function qdrStudioEhSomenteLeitura_()') &&
    indexSrc.includes('if (!soLeitSt && sidAlvoIa)') &&
    indexSrc.includes('if (qdrStudioEhSomenteLeitura_()) return;'));

  // P2-7: predisponente com "problema" no título não rouba o centro de categoria === 'problema'
  const bl5Adv = [
    { id: 'x1', categoria: 'predisponente', titulo: 'Vulnerabilidade histórica ao problema' },
    { id: 'x2', categoria: 'problema', titulo: 'Insônia inicial e tensão' },
    { id: 'x3', categoria: 'precipitante', titulo: 'Mudança de cargo' }
  ];
  S('_qdrCalcularLayoutDeterministico_')('cinco_ps', bl5Adv, []);
  ok('B8b. P2-7: em cinco_ps, bloco predisponente com "problema" no título permanece em Antes (x=36) e categoria==="problema" ocupa Hoje (x=580)',
    bl5Adv[0].x === 36 && bl5Adv[1].x === 580);

  /* ============================================================
     C. FRENTE 10B PODADA — AUDITORIA METODOLÓGICA DE UNIDIMENSIONALIDADE NO GAS
     ============================================================ */
  const auditarGas = S('_gasAuditarUnidimensionalidade_');
  const metasCompostas = [
    {
      id: 'gas2120-m1',
      titulo: 'Caminhar 30 minutos e meditar à noite e dormir cedo',
      nivel_inicial: -1,
      n_m2: 'Sente-se muito pior na rotina',
      n_m1: 'Tenta melhorar',
      n_0: 'Caminhar 30 minutos 3x/semana e meditar 10 minutos todas as noites',
      n_p1: 'Sentir-se mais disposto',
      n_p2: 'Sentir-se mais disposto'
    }
  ];
  const metasLimpas = [
    {
      id: 'gas2120-m2',
      titulo: 'Comunicar necessidades e limites nas conversas semanais',
      nivel_inicial: -1,
      n_m2: 'Em 7 dias, expressou limites em 0 conversas necessárias e não fez nada diferente',
      n_m1: 'Em 7 dias, expressou limites em 1 conversa necessária pela manhã',
      n_0: 'Em 7 dias, expressou limites em 2 conversas necessárias',
      n_p1: 'Em 7 dias, expressou limites em 3 conversas necessárias',
      n_p2: 'Em 7 dias, sem nenhuma ajuda externa, expressou limites em 4 ou mais conversas necessárias'
    }
  ];
  const metasInversaoNenhuma = [
    {
      id: 'gas2120-m3',
      titulo: 'Frequência semanal de caminhada',
      nivel_inicial: -2,
      n_m2: 'Em 7 dias, nenhuma caminhada realizada',
      n_m1: 'Em 7 dias, 4 caminhadas realizadas',
      n_0: 'Em 7 dias, 3 caminhadas realizadas',
      n_p1: 'Em 7 dias, 2 caminhadas realizadas',
      n_p2: 'Em 7 dias, 5 caminhadas realizadas'
    }
  ];
  const apComposta = auditarGas(metasCompostas);
  const apLimpa = auditarGas(metasLimpas);
  const apInvNenhuma = auditarGas(metasInversaoNenhuma);
  const tiposDetectados = apComposta.map(a => a.criterio);
  ok('C1. _gasAuditarUnidimensionalidade_ detecta multi_comportamento, observabilidade e assimetria_ancoras (incluindo inversão com "nenhuma"), com 0 falso positivo em "Comunicar... / nada / Em 7 dias, ... N conversas" (P2-4)',
    tiposDetectados.includes('multi_comportamento') &&
    tiposDetectados.includes('observabilidade') &&
    tiposDetectados.includes('assimetria_ancoras') &&
    apInvNenhuma.some(a => a.criterio === 'assimetria_ancoras') &&
    apLimpa.length === 0,
    { apComposta, apLimpa, apInvNenhuma });

  // _gasTScore_ 100% intocado (Kiresuk & Sherman, 1968: w=1, rho=0.3 -> _gasTScore_(soma, n))
  const calcT = S('_gasTScore_');
  ok('C2. _gasTScore_(soma, n) (w = 1, rho = 0.3) permanece 100% intocado matematicamente',
    calcT(0, 3) === 50 && calcT(2, 2) === 62 && calcT(-2, 2) === 38);

  // profAnalisarGasIa persiste auditoria_unidimensionalidade e lerMinhasMetas remove 100% de analise_json
  const planoGasId = uid('plgas');
  const rPlanoGas = h.post({
    acao: 'profSalvarPlanoGas',
    token: tokProf,
    siglaPaciente: P2120,
    dados: {
      id: planoGasId,
      operacao: 'salvar',
      titulo: 'Plano de Retomada de Rotina',
      data_inicio: '2026-12-01',
      data_alvo: '2027-01-15',
      metas: metasCompostas
    }
  });
  const planoCriado = (rPlanoGas.planos_gas || []).filter(p => p.id === planoGasId)[0];
  const metaIdReal = planoCriado.metas[0].id;
  h.post({
    acao: 'profRegistrarRespostaGas',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { id: uid('rg1'), plano_id: planoGasId, data: '2026-12-10', respostas: [{ meta_id: metaIdReal, nota: -1 }] }
  });
  h.post({
    acao: 'profRegistrarRespostaGas',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { id: uid('rg2'), plano_id: planoGasId, data: '2026-12-20', respostas: [{ meta_id: metaIdReal, nota: 0 }] }
  });

  global.UrlFetchApp.fetch = function () {
    return {
      getResponseCode: () => 200,
      getHeaders: () => ({}),
      getContentText: () => JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                sintese_geral: 'Evolução de T-Score de 40 para 50 entre as duas avaliações.',
                tendencias_padroes: 'Progressão gradual entre a linha de base e a segunda avaliação.',
                analise_por_meta: [{ ordem: 1, titulo: 'Caminhar 30 minutos e meditar à noite', analise: 'Atingiu o nível esperado (0).' }],
                recomendacoes_clinicas: [{ titulo: 'Calibrar âncoras', intervencao: 'Separar ações distintas em metas próprias.', nivel_evidencia: 'A' }],
                auditoria_unidimensionalidade: [
                  {
                    ordem: 1,
                    titulo: 'Caminhar 30 minutos e meditar à noite',
                    criterio: 'multi_comportamento',
                    apontamento: 'A meta combina caminhada, meditação e sono na mesma escala.',
                    sugestao_ajuste: 'Desmembrar em metas independentes com um único comportamento observável por escala.'
                  }
                ]
              })
            }]
          }
        }],
        usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 70 }
      })
    };
  };

  const rAnGas = h.post({
    acao: 'profAnalisarGasIa',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { plano_id: planoGasId, id_envio: uid('angas'), modo: 'agora' }
  });
  const rGasPac = h.post({ acao: 'lerMinhasMetas', token: tokPac });
  const jsonGasPac = JSON.stringify(rGasPac);
  const planoPosAnalise = ((rAnGas && rAnGas.planos_gas) || []).filter(p => p.id === planoGasId)[0];
  const analiseObj = (rAnGas && rAnGas.analise) || (planoPosAnalise && (planoPosAnalise.analise || planoPosAnalise.analise_ia)) || null;

  frontCtx.GAS_PROF.sigla = P2120;
  frontCtx.GAS_PROF.planoId = planoGasId;
  frontCtx.GAS_PLANOS_CACHE[P2120] = [planoPosAnalise];
  frontCtx.PRT.ocultarDados = false;
  const htmlGasVis = frontCtx.gasProfDetalheHtml_();
  frontCtx.PRT.ocultarDados = true;
  const htmlGasMasc = frontCtx.gasProfDetalheHtml_();
  frontCtx.PRT.ocultarDados = false;

  ok('C3. profAnalisarGasIa retorna auditoria_unidimensionalidade, lerMinhasMetas não expõe nada ao paciente, e UI usa .gas-unidim-box mascarada sob PRT.ocultarDados',
    rAnGas && rAnGas.ok &&
    analiseObj && Array.isArray(analiseObj.auditoria_unidimensionalidade) &&
    analiseObj.auditoria_unidimensionalidade.length >= 1 &&
    rGasPac.ok && !jsonGasPac.includes('auditoria_unidimensionalidade') && !jsonGasPac.includes('analise_json') && !jsonGasPac.includes('analise_ia') &&
    htmlGasVis.includes('id="gasAuditoriaUnidimBox"') &&
    htmlGasVis.includes('Caminhar 30 minutos e meditar') &&
    !htmlGasMasc.includes('Caminhar 30 minutos e meditar'),
    { rAnGas, analiseObj });

  /* ============================================================
     D. FRENTE 10C PODADA — COPILOTO MULTI-ENTIDADE ACIONÁVEL
     ============================================================ */
  const ehPriv = S('_iaBlocoEhPrivado_');
  ok('D1. _iaBlocoEhPrivado_ barra true, 1, "1", "sim", "SIM" e libera false/0/""',
    ehPriv({ p: true }) && ehPriv({ p: 1 }) && ehPriv({ p: '1' }) && ehPriv({ p: 'sim' }) && ehPriv({ p: 'SIM' }) &&
    !ehPriv({ p: false }) && !ehPriv({ p: 0 }) && !ehPriv({ p: '' }) && !ehPriv(null));

  // Registra anotação complementar privada para provar 0 leitura de Anotacoes_Comp pelo Copiloto
  h.post({
    acao: 'profSalvarAnotacaoComp',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { id_envio: uid('anot'), texto: 'ANOTACAO_COMPLEMENTAR_SIGILOSA_JAMAIS_LER_NO_COPILOTO' }
  });

  let promptCopiloto = '';
  global.UrlFetchApp.fetch = function (url, opts) {
    const body = opts && opts.payload ? JSON.parse(opts.payload) : {};
    promptCopiloto = JSON.stringify(body);
    return {
      getResponseCode: () => 200,
      getHeaders: () => ({}),
      getContentText: () => JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                titulo_sugerido: 'Revisão transversal do caso',
                sintese_clinica: 'Observa-se convergência entre os temas da Sessão #1 e o plano GAS ativo.',
                fontes_citadas: [
                  { tipo: 'sessao', modulo: 'Sessão #1', data: '20/12/2026', detalhe: 'Relato público da sessão' },
                  { tipo: 'gas', modulo: 'Metas GAS', data: '20/12/2026', detalhe: 'Plano de Retomada de Rotina' },
                  { tipo: 'mapa', modulo: 'Mapa Terapêutico', data: '20/12/2026', detalhe: 'Temas da Sessão' },
                  { tipo: 'escala', codigo: 'GAD-7', modulo: 'Escala GAD-7', data: '20/12/2026', detalhe: 'Rastreio ansioso' }
                ],
                instrumentos_sugeridos: [
                  { tipo: 'escala', codigo: 'gad7', motivo: 'Monitorar sintomas ansiosos relatados antes de apresentações.' },
                  { tipo: 'automonitoramento', codigo: 'neg_emo_ansiedade', motivo: 'Acompanhar gatilhos de ansiedade entre sessões.' },
                  { tipo: 'escala', codigo: 'ESCALA_ALUCINADA_999', motivo: 'Deve ser descartada no servidor.' },
                  { tipo: 'automonitoramento', codigo: 'grupo_inventado_xyz', motivo: 'Deve ser descartado no servidor.' }
                ],
                chips_followup: ['Quais tarefas entre sessões foram combinadas na Sessão #1?']
              })
            }]
          }
        }],
        usageMetadata: { promptTokenCount: 140, candidatesTokenCount: 110 }
      })
    };
  };

  const rCop = h.post({
    acao: 'profPerguntarProntuarioIa',
    token: tokProf,
    siglaPaciente: P2120,
    dados: { id_envio: uid('cop'), pergunta: 'Quais padrões aparecem nos registros recentes?' }
  });
  global.UrlFetchApp.fetch = fetchOriginal;

  const msgIa = rCop && rCop.mensagens && rCop.mensagens.filter(m => m.papel === 'assistente')[0];
  ok('D2. profPerguntarProntuarioIa exclui 100% de blocos Privada e Anotacoes_Comp, resolve sessao_id/id_ref reais em fontes_citadas e descarta códigos alucinados em instrumentos_sugeridos',
    rCop && rCop.ok &&
    !promptCopiloto.includes('SEGREDO_PRIVADO_TERAPEUTA_NAO_ENVIAR_IA') &&
    !promptCopiloto.includes('ANOTACAO_COMPLEMENTAR_SIGILOSA_JAMAIS_LER_NO_COPILOTO') &&
    !promptCopiloto.includes('Mariana Silva') &&
    msgIa &&
    msgIa.fontes_citadas[0].tipo === 'sessao' &&
    msgIa.fontes_citadas[0].sessao_id === sidReal &&
    msgIa.fontes_citadas[1].tipo === 'gas' &&
    msgIa.fontes_citadas[1].id_ref === planoGasId &&
    msgIa.fontes_citadas[2].tipo === 'mapa' &&
    msgIa.fontes_citadas[2].id_ref === qdrId &&
    msgIa.instrumentos_sugeridos.length === 2 &&
    msgIa.instrumentos_sugeridos[0].codigo === 'GAD-7' &&
    msgIa.instrumentos_sugeridos[1].codigo === 'neg_emo_ansiedade',
    { msgIa });

  // D3: Retrocompatibilidade de fontes_citadas + P2-5 ("Baixa autoestima, sessão #3" NÃO vira escala BAI!)
  const fnStr = frontCtx.copNormalizarFonteItem_('Sessão #2 · 17/12/2026');
  const fnBaixa = frontCtx.copNormalizarFonteItem_('Baixa autoestima, sessão #3 · 20/12/2026');
  const fnBaixaSrv = S('_copNormalizarFonteCitada_')({ modulo: 'Sessão #1', data: '20/12/2026', detalhe: 'Baixa autoestima relatada' }, { _entidades: { sessoesRealizadas: [{ id: sidReal, numero: 1, data_br: '20/12/2026' }] } });
  const fnLeg = frontCtx.copNormalizarFonteItem_({ modulo: 'Escala PHQ-9', data: '10/12/2026', detalhe: 'Escore 12' });
  const fnNovo = frontCtx.copNormalizarFonteItem_(msgIa.fontes_citadas[0]);
  ok('D3. copNormalizarFonteItem_ e _copNormalizarFonteCitada_ mantêm retrocompatibilidade e exigem limite de palavra em siglas de escala ("Baixa" != BAI, P2-5)',
    fnStr && fnStr.tipo === 'sessao' && fnStr.data === '17/12/2026' &&
    fnBaixa && fnBaixa.tipo === 'sessao' && fnBaixa.codigo === '' &&
    fnBaixaSrv && fnBaixaSrv.tipo === 'sessao' && fnBaixaSrv.codigo === '' &&
    fnLeg && fnLeg.tipo === 'escala' && fnLeg.codigo === 'PHQ-9' &&
    fnNovo && fnNovo.tipo === 'sessao' && fnNovo.sessao_id === sidReal,
    { fnBaixa, fnBaixaSrv });

  // D4: Prompt starters contextuais dinâmicos Zero-PII + fallback elegante
  frontCtx.PROF_PACIENTES_MEM.PAC1 = {
    nome_cadastro: 'Nome Civil Nunca Deve Aparecer No Starter',
    cpf_cadastro: '123.456.789-00',
    anamnese_preenchida: true,
    escalas: [{ instrumento: 'PHQ-9', escore_total: 11 }, { instrumento: 'GAD-7', escore_total: 9 }],
    planos_gas: [{ id: 'g1', status: 'ativo' }],
    quadros_clinicos: [{ id: 'q1', status: 'ativo' }],
    automonitoramento: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }]
  };
  frontCtx.HIS.sigla = 'PAC1';
  // P2-01 (VAC-032): _ageHistorico_ devolve s.estado (sem .status); garante leitura de s.estado || s.status
  frontCtx.HIS.dados = { historico: [{ id: 's1', estado: 'realizada' }, { id: 's2', estado: 'realizada' }, { id: 's3', estado: 'realizada' }] };
  const stRico = frontCtx.copGerarStartersContextuais_('PAC1');
  frontCtx.PROF_PACIENTES_MEM.PAC_INI = { nome_cadastro: 'Paciente Inicial', anamnese_preenchida: false, escalas: [], planos_gas: [], quadros_clinicos: [], automonitoramento: [] };
  frontCtx.HIS.sigla = 'PAC_INI';
  frontCtx.HIS.dados = { historico: [] };
  const stIni = frontCtx.copGerarStartersContextuais_('PAC_INI');
  const joinedSt = stRico.concat(stIni).join(' | ');
  ok('D4. P2-01 (VAC-032): copGerarStartersContextuais_ lê s.estado real de _ageHistorico_ (sem .status), gerando starter das 3 sessões realizadas e 4 perguntas Zero-PII',
    stRico.length === 4 && stIni.length === 4 &&
    stRico[0].includes('PHQ-9, GAD-7') && stRico[0].includes('metas GAS') &&
    stRico.some(s => s.includes('últimas 3 sessões realizadas')) &&
    stIni[0].includes('linha de base') &&
    !joinedSt.includes('Nome Civil') && !joinedSt.includes('123.456.789-00'),
    { stRico, stIni });

  // D5: Retorno 1-clique ao chat ativo do Copiloto + bloqueio de liberação de escala sob PRT.ocultarDados
  frontCtx.COP_STATE.sigla = 'PAC1';
  frontCtx.COP_STATE.pacienteNome = 'Paciente Teste';
  frontCtx.COP_STATE.chatId = 'chat-ativo-42';
  frontCtx.COP_STATE.rascunhoPergunta = 'Rascunho preservado';
  frontCtx.copCapturarRetorno1Clique_('PAC1');
  frontCtx._ultimaSecao = 'sec-prof-paciente';
  frontCtx.COP_STATE.chatId = '';
  const retornou = frontCtx.copRestaurarRetorno1Clique_();

  frontCtx.PRT.ocultarDados = true;
  frontCtx._ultimaChamada = null;
  await frontCtx.copLiberarEscalaSugerida_('GAD-7');
  const bloqueouSobMascara = frontCtx._ultimaChamada === null && frontCtx._ultimoToast && frontCtx._ultimoToast.msg.includes('Dados do paciente');
  frontCtx.PRT.ocultarDados = false;
  await frontCtx.copLiberarEscalaSugerida_('GAD-7');
  const liberouSemMascara = frontCtx._ultimaChamada && frontCtx._ultimaChamada.acao === 'profLiberarEscala' && frontCtx._ultimaChamada.payload.instrumento === 'gad7';

  ok('D5. Retorno 1-clique restaura sec-prof-copiloto + chatId + rascunho, e copLiberarEscalaSugerida_ bloqueia mutação sob PRT.ocultarDados === true',
    retornou === true &&
    frontCtx._ultimaSecao === 'sec-prof-copiloto' &&
    frontCtx.COP_STATE.chatId === 'chat-ativo-42' &&
    frontCtx.COP_STATE.rascunhoPergunta === 'Rascunho preservado' &&
    bloqueouSobMascara && liberouSemMascara);

  /* ============================================================
     E. FRENTE 4 — POLIMENTOS P2 ABSORVIDOS DE 21.19.0 (P2-01, P2-02, P2-04b)
     ============================================================ */
  frontCtx.PRT.ocultarDados = true;
  frontCtx._ultimoPdfCfg = null;
  await frontCtx.finRecExportarPdfEditorial_({
    ignorarDom: true,
    recibo: {
      id: 'rec-2120-1',
      numero: '2026-0048',
      data: '2026-12-28',
      unitario: 35000,
      valor: 70000,
      mes: '2026-12',
      mes_nome: 'dezembro de 2026',
      sigla: 'PAC1',
      nome: 'Mariana Silva Teste',
      titular: 'Mariana Silva Teste',
      titular_doc: '123.456.789-00',
      datas: ['07/12/2026', '14/12/2026']
    }
  });
  const cfgRecMasc = frontCtx._ultimoPdfCfg;
  const dumpRecMasc = JSON.stringify(cfgRecMasc);
  frontCtx.PRT.ocultarDados = false;

  ok('E1. P2-01: finRecExportarPdfEditorial_ sob PRT.ocultarDados === true mascara nº do recibo (****), valores (R$ ****) e datas das sessões (**/**/****), além de #finRecDatas no modal sem mutar r.datas',
    cfgRecMasc &&
    !dumpRecMasc.includes('2026-0048') &&
    !dumpRecMasc.includes('350,00') &&
    !dumpRecMasc.includes('700,00') &&
    !dumpRecMasc.includes('07/12/2026') &&
    !dumpRecMasc.includes('14/12/2026') &&
    dumpRecMasc.includes('R$ ****') &&
    dumpRecMasc.includes('**/**/****') &&
    indexSrc.includes("document.getElementById('finRecDatas').value = finOcultar_() ? (Array.isArray(r.datas) ? r.datas.map(function () { return '**/**/****'; }).join('\\n') : '') : r.datas.join('\\n');"),
    dumpRecMasc);

  ok('E2. P2-02 & P2-04b: aria-disabled="true" + .fin-btn-priv-bloq em #finRecBtnSalvar, #finBtnLoteRecibos e #finBtnLoteDespesas sob máscara + var granAtiva = r.granul || FIN.granul em finResumoExportarPdfEditorial_',
    indexSrc.includes('id="finRecBtnSalvar"\' + (ocultar ? \' aria-disabled="true"\' : \'\')') &&
    indexSrc.includes('id="finBtnLoteRecibos"\' + (ocultar ? \' aria-disabled="true"\' : \'\')') &&
    indexSrc.includes('id="finBtnLoteDespesas"\' + (ocultar ? \' aria-disabled="true"\' : \'\')') &&
    indexSrc.includes('.fin-btn-priv-bloq') &&
    indexSrc.includes('var granAtiva = r.granul || FIN.granul;'));

  /* ============================================================
     F. HOTFIX PÓS-QA 21.20.0.1 — P2-02, P2-03, P2-04 & VAC-032
     ============================================================ */
  // F1: P2-04 — profSalvarNotas persiste p via _iaBlocoEhPrivado_(b) (1:1 com leitura)
  const sidNotasDef = 'ses-2120-02';
  h.post({
    acao: 'profSalvarSessao',
    token: tokProf,
    dados: { id: sidNotasDef, sigla: P2120, data: '2026-12-22', hora: '15:00', duracao_min: 50, modalidade: 'online' }
  });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: sidNotasDef, situacao: 'realizada' });
  const rNotasDef = h.post({
    acao: 'profSalvarNotas',
    token: tokProf,
    siglaPaciente: P2120,
    dados: {
      sessao_id: sidNotasDef,
      base: '',
      id_envio: uid('ntdef'),
      modelo: 'TCC',
      blocos: [
        { k: 'b_pub', t: 'Pública', h: '<p>Nota aberta</p>', p: 0 },
        { k: 'b_p1', t: 'Privada num', h: '<p>Priv 1</p>', p: 1 },
        { k: 'b_pstr', t: 'Privada sim', h: '<p>Priv sim</p>', p: 'sim' }
      ]
    }
  });
  const mapaP = Object.fromEntries(((rNotasDef && rNotasDef.notas && rNotasDef.notas.blocos) || []).map(b => [b.k, b.p]));
  ok('F1. P2-04: profSalvarNotas normaliza b.p via _iaBlocoEhPrivado_(b) em paridade 1:1 com os leitores (0->false, 1->true, "sim"->true)',
    rNotasDef && rNotasDef.ok && mapaP.b_pub === false && mapaP.b_p1 === true && mapaP.b_pstr === true,
    { rNotasDef, mapaP });

  // F2: P2-02 (VAC-032) — .cop-fonte-chip e DOM de #sec-prof-copiloto sem data-rotulo / data-data / códigos em claro sob PRT.ocultarDados === true + resolução por índice em memória
  const domCopMap = Object.create(null);
  domCopMap.copConteudo = { innerHTML: '' };
  const oldGetById = frontCtx.document.getElementById;
  frontCtx.document.getElementById = function (id) { return domCopMap[id] || null; };
  frontCtx.COP_STATE.sigla = 'PAC1';
  frontCtx.COP_STATE.pacienteNome = 'Mariana Silva Teste';
  frontCtx.COP_STATE.chatId = 'chat-p202';
  const slotP202 = frontCtx.copGarantirSlotMem_('PAC1');
  slotP202.chats = [{ id: 'chat-p202', titulo: 'Revisão Mariana Silva', pasta: 'Pasta Sensível', total_mensagens: 2, atualizado_em: '2026-12-30T19:00:00Z' }];
  slotP202.msgsPorChat['chat-p202'] = [
    { papel: 'profissional', texto: 'Resumo das sessões', criado_em: '2026-12-30T19:00:00Z' },
    {
      papel: 'ia',
      texto: 'Síntese transversal registrada.',
      criado_em: '2026-12-30T19:00:05Z',
      fontes_citadas: [
        { tipo: 'sessao', rotulo: 'Sessão #1 (10/12/2026) — Crise aguda', sessao_id: 'ses-1', data: '10/12/2026' },
        { tipo: 'gas', rotulo: 'Meta GAS: Retomar caminhada diária', id_ref: 'g1' }
      ],
      instrumentos_sugeridos: [
        { tipo: 'escala', codigo: 'GAD-7', motivo: 'Rastrear ansiedade relatada na sessão.' }
      ]
    }
  ];
  frontCtx.PRT.ocultarDados = true;
  frontCtx.copRender_({});
  const htmlCopMasc = domCopMap.copConteudo.innerHTML;
  frontCtx._ultimaSessaoAberta = '';
  await frontCtx.copAbrirFonteCitada_({
    getAttribute: function (k) {
      return ({ 'data-tipo': 'sessao', 'data-msg-idx': '1', 'data-fonte-idx': '0' })[k] || '';
    }
  });
  frontCtx.PRT.ocultarDados = false;
  frontCtx.document.getElementById = oldGetById;

  ok('F2. P2-02 (VAC-032): sob PRT.ocultarDados === true, .cop-fonte-chip não grava data-rotulo, data-data, sessao_id nem códigos clínicos no DOM, e copAbrirFonteCitada_ resolve a fonte por índice em memória',
    htmlCopMasc.includes('class="cop-fonte-chip"') &&
    !htmlCopMasc.includes('data-rotulo') &&
    !htmlCopMasc.includes('data-data') &&
    !htmlCopMasc.includes('10/12/2026') &&
    !htmlCopMasc.includes('Crise aguda') &&
    !htmlCopMasc.includes('Retomar caminhada') &&
    !htmlCopMasc.includes('GAD-7') &&
    !htmlCopMasc.includes('Mariana Silva') &&
    frontCtx._ultimaSessaoAberta === 'ses-1',
    { _ultimaSessaoAberta: frontCtx._ultimaSessaoAberta });

  // F3: P2-03 (VAC-032) — finLoteModal_ mascara coluna Data (**/**/****) e finRecModal_ oculta #finRecData sob finOcultar_() preservando rascunho/r.data ao desmascarar e mantendo "" quando vazio
  const domFinMap = Object.create(null);
  const mkInp = (id, type) => ({
    id, type: type || 'text', value: '', checked: false,
    focus: () => {}, setAttribute: () => {}, removeAttribute: () => {}
  });
  const resetDomFin = () => {
    domFinMap.finRecData = mkInp('finRecData', 'date');
    domFinMap.finRecUnit = mkInp('finRecUnit', 'text');
    domFinMap.finRecDatas = mkInp('finRecDatas', 'textarea');
    domFinMap.finRecModalidade = mkInp('finRecModalidade', 'select');
    domFinMap.finRecNumero = mkInp('finRecNumero', 'text');
    domFinMap.finRecArquivo = { id: 'finRecArquivo', type: 'file', files: [] };
    domFinMap.finRecDesc = { id: 'finRecDesc', textContent: '' };
    domFinMap.finRecDescMeta = { id: 'finRecDescMeta', textContent: '' };
    domFinMap.finSwDados = mkInp('finSwDados', 'button');
    domFinMap.finModalSwDados = mkInp('finModalSwDados', 'button');
    domFinMap.finModalCorpo = {
      id: 'finModalCorpo',
      innerHTML: '',
      querySelectorAll: () => [domFinMap.finRecData, domFinMap.finRecUnit, domFinMap.finRecDatas, domFinMap.finRecModalidade, domFinMap.finRecNumero, domFinMap.finRecArquivo]
    };
  };
  resetDomFin();
  frontCtx.document.getElementById = id => domFinMap[id] || null;
  frontCtx.finRender_ = () => {};
  frontCtx.FIN.dados = {
    pacientes: [{ sigla: 'PAC1', nome: 'Mariana Silva Teste', pagadores: [] }],
    recibos: [
      { id: 'rec-com-data', sigla: 'PAC1', nome: 'Mariana Silva Teste', titular: 'Mariana Silva Teste', titular_doc: '123.456.789-00', cpf_ok: true, mes: '2026-12', mes_nome: 'dezembro de 2026', data: '2026-12-15', unitario: 35000, datas: ['07/12/2026', '14/12/2026'], modalidade: 'on-line', numero: '2026-99', descricao: 'Duas sessões', situacao: 'a_emitir' },
      { id: 'rec-novo-vazio', sigla: 'PAC1', nome: 'Mariana Silva Teste', titular: 'Mariana Silva Teste', titular_doc: '123.456.789-00', cpf_ok: true, mes: '2026-12', mes_nome: 'dezembro de 2026', data: '', unitario: 35000, datas: ['21/12/2026'], modalidade: '', numero: '', descricao: 'Uma sessão', situacao: 'a_emitir' }
    ],
    lote: {
      pronto: true,
      recibos: {
        fora: [],
        itens: [{ id: 'rec-com-data', data: '2026-12-15', titular: 'Mariana Silva Teste', valor: 70000, descricao: 'Duas sessões' }],
        linhas: ['LINHA_CARNE_LEAO_SENSIVEL\r\n']
      },
      despesas: { fora: 0, em_lote: 0, itens: [], linhas: [] }
    }
  };
  frontCtx.finModalRender_ = function () {
    const p = frontCtx.finRecModal_(frontCtx.FIN.dados, frontCtx.FIN.modal);
    domFinMap.finModalCorpo.innerHTML = p.corpo;
    if (p.depois) p.depois();
  };

  // (a) finLoteModal_ sob máscara: Data vira **/**/**** (zero 15/12 ou 2026-12-15)
  frontCtx.PRT.ocultarDados = true;
  const loteMasc = frontCtx.finLoteModal_(frontCtx.FIN.dados);
  const loteSemDataReal = loteMasc.corpo.includes('**/**/****') && !loteMasc.corpo.includes('15/12') && !loteMasc.corpo.includes('2026-12-15');

  // (b) finRecModal_ aberto desmascarado -> rascunho '2026-12-20' -> mascarar ('') -> desmascarar ('2026-12-20')
  frontCtx.PRT.ocultarDados = false;
  frontCtx.FIN.modal = { tipo: 'recibo', id: 'rec-com-data', comprovante: '' };
  frontCtx.finModalRender_();
  const dataInicialAberta = domFinMap.finRecData.value;
  domFinMap.finRecData.value = '2026-12-20';
  frontCtx.finAlternarPrivacidade_('finModalSwDados'); // mascara -> salva rascunho e oculta
  const dataOcultaDuranteMascara = domFinMap.finRecData.value;
  frontCtx.finAlternarPrivacidade_('finModalSwDados'); // desmascara -> restaura rascunho '2026-12-20'
  const dataRestauradaPosMascara = domFinMap.finRecData.value;

  // (c) finRecModal_ aberto JÁ mascarado com r.data='2026-12-15' -> value='' -> desmascarar -> '2026-12-15'
  resetDomFin();
  frontCtx.PRT.ocultarDados = true;
  frontCtx.FIN.modal = { tipo: 'recibo', id: 'rec-com-data', comprovante: '' };
  frontCtx.finModalRender_();
  const dataAbertaJaMascarada = domFinMap.finRecData.value;
  frontCtx.finAlternarPrivacidade_('finModalSwDados');
  const dataDesmascaradaDoServidor = domFinMap.finRecData.value;

  // (d) finRecModal_ para recibo novo (r.data === '') -> permanece '' sempre (jamais inventa data)
  resetDomFin();
  frontCtx.PRT.ocultarDados = false;
  frontCtx.FIN.modal = { tipo: 'recibo', id: 'rec-novo-vazio', comprovante: '' };
  frontCtx.finModalRender_();
  const dataVaziaInicial = domFinMap.finRecData.value;
  frontCtx.finAlternarPrivacidade_('finModalSwDados');
  const dataVaziaMasc = domFinMap.finRecData.value;
  frontCtx.finAlternarPrivacidade_('finModalSwDados');
  const dataVaziaPosMasc = domFinMap.finRecData.value;
  frontCtx.document.getElementById = oldGetById;

  ok('F3. P2-03 (VAC-032): finLoteModal_ mascara coluna Data (**/**/****) e finRecModal_ oculta #finRecData sob máscara, preservando r.data/rascunho ao desmascarar e mantendo "" quando vazio',
    loteSemDataReal &&
    dataInicialAberta === '2026-12-15' &&
    dataOcultaDuranteMascara === '' &&
    dataRestauradaPosMascara === '2026-12-20' &&
    dataAbertaJaMascarada === '' &&
    dataDesmascaradaDoServidor === '2026-12-15' &&
    dataVaziaInicial === '' && dataVaziaMasc === '' && dataVaziaPosMasc === '',
    { loteSemDataReal, dataInicialAberta, dataOcultaDuranteMascara, dataRestauradaPosMascara, dataAbertaJaMascarada, dataDesmascaradaDoServidor, dataVaziaPosMasc });

  if (falhas > 0) {
    console.log('\nFALHOU — ' + falhas + ' falha(s) em ' + passo + ' verificações.');
    process.exit(1);
  }
  console.log('\nOK — ' + passo + '/' + passo + ' verificações aprovadas no Pacote 21.20.0.2.');
})();
