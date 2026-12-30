/* Pacote 21.16.0 (@157 · 207ª edição — Onda 3 UX Completa: OS-UX-07 + OS-UX-08 Podada):
   Suíte determinística e adversarial (backend real Código.js + motores puros do frontend):
   - A: Paridade de versão (>= 21.16.0), linha 2 de index-dev.html, 151 ações no doPost, 12 abas em _loteProntuario_(),
        lerDadosPaciente retornando tem_senha booleano (false -> true) com 0 exposição de senha_hash, e envio de convite
        (canal 'email' e 'link') desbloqueado para cadastros Doctoralia com anamnese_preenchida === false;
   - B: OS-UX-07: Arquitetura horizontal de 10 abas acessíveis role="tablist" (0 .prof-pv-mod-head órfãs),
        navegação por teclado (ArrowRight/ArrowLeft/Home/End), aliases legados profToggleModulo_, memória de aba
        em VMC_NAV_MEM.abaPorSigla, Anel SVG de Completude sem vermelho decorativo (VAC-010), Card Acesso ao Portal
        e Varredura LGPD PRT.ocultarDados nas 10 abas (VAC-014/VAC-017);
   - C: VAC-003 (0 vazamento de blocos Privada b.p === true) no Card Última sessão (Achado #8, com CTA inline
        "Abrir para gerar notas" quando houver envio sem notas) e no card "Continuidade da sessão anterior"
        (Achado #14-A1) no topo de prtPrepHtml_ (a partir da 2ª sessão ou agendada com >= 1 realizada anterior);
   - D: OS-UX-08: Congelamento histórico de T-Score e ΔT por sessão realizada (av <= fimDaSessao(s): Sessão #1 vs
        Sessão #19 vs Sessão agendada) + carona P2-RES-1 em qdrMapaSessaoSomenteLeitura_ (dados.historico || dados.sessoes);
   - E: OS-UX-08: Pré-aquecimento seletivo top 12 em profPreCarregar_ com lista de 150 pacientes e resiliência à
        1ª falha individual (Débito 8.92) + guarda completa de profInicioAutoRefresh_ TTL 180 s e limpeza em
        sairDoSistema() (Débito 8.94).
   Uso: node scripts/testes/backend_21_16_0_onda3_ficha_ux.js */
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
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl })');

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
global.ScriptApp.getOAuthToken = () => 'tok-script-21160';

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairFuncaoIndex(nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(html);
  if (!m) throw new Error('Função não encontrada em index-dev.html: ' + nome);
  let i = html.indexOf('{', m.index);
  let prof = 0, str = '', esc = false;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (str) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === str) str = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { str = ch; continue; }
    if (ch === '{') prof++;
    else if (ch === '}') {
      prof--;
      if (prof === 0) return html.slice(m.index, i + 1);
    }
  }
  throw new Error('Fim de função não encontrado: ' + nome);
}

const tokProf = S("cracha('profissional', 'NP', sProf.profissional_id, hashProf)");
const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf }, extra || {}));

console.log('Pacote 21.16.0 — Onda 3 UX Completa (OS-UX-07 + OS-UX-08 Podada + P2-RES-1)');

/* ============================================================
   A. PARIDADE DE VERSÃO, CONTRATOS & tem_senha EM lerDadosPaciente
   ============================================================ */
tenta('A. Paridade de versão, tem_senha booleano sem senha_hash e convite Doctoralia', () => {
  const ping = h.post({ acao: 'ping' });
  ok('A1. VERSAO_PACOTE >= 21.16.0 no ping do Código.js',
    ping && ping.ok === true && /^(21\.(1[6-9]|[2-9]\d)\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(ping.versao_pacote),
    ping);
  ok('A2. Linha 2 de index-dev.html termina com Pacote <VERSAO_PACOTE> (dd/mm/aaaa) -->',
    new RegExp('Pacote ' + String((ping && ping.versao_pacote) || '').replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1].trim()),
    linhasHtml[1].slice(-120));
  const casosDoPost = (srcCodigo.match(/\n      case '/g) || []).length;
  const abasLote = S('Object.keys(_loteProntuario_(planilhaDe(pastaProfId)))');
  ok('A3. 152 ações no doPost (com profArquivarAlertaCaixa) e 12 abas em _loteProntuario_()',
    casosDoPost === 152 && abasLote.length === 12,
    { casosDoPost, abasLote: abasLote.length });

  // Cadastro Doctoralia recém-importado: sem anamnese e sem senha
  const cad = prof('profCadastrarPaciente', {
    dados: {
      nomeCompleto: 'Caso Doctoralia Sem Anamnese',
      email: 'doctoralia.21160@exemplo.test',
      telefone: '11988776655'
    }
  });
  ok('A4. Cadastro sem anamnese e sem convite inicial criado com sucesso', cad && cad.ok === true && !!cad.sigla, cad);

  const lidoSemSenha = prof('profLerDadosPaciente', { siglaPaciente: cad.sigla });
  const jsonSemSenha = JSON.stringify(lidoSemSenha);
  ok('A5. lerDadosPaciente retorna tem_senha === false, anamnese_preenchida === false e 0 exposição de senha_hash',
    lidoSemSenha && lidoSemSenha.ok === true &&
    lidoSemSenha.tem_senha === false &&
    lidoSemSenha.anamnese_preenchida === false &&
    !Object.prototype.hasOwnProperty.call(lidoSemSenha, 'senha_hash') &&
    !jsonSemSenha.includes('senha_hash'),
    lidoSemSenha);

  // Desbloqueio Doctoralia: enviar convite por link/WhatsApp e por e-mail mesmo com anamnese_preenchida === false
  const convLink = prof('profEnviarConvite', { siglaPaciente: cad.sigla, canal: 'link' });
  const convEmail = prof('profEnviarConvite', { siglaPaciente: cad.sigla, canal: 'email' });
  ok('A6. profEnviarConvite (WhatsApp/link e e-mail oficial com cota convites) funciona com anamnese_preenchida === false',
    convLink && convLink.ok === true && typeof convLink.link === 'string' && convLink.link.length > 20 &&
    convEmail && convEmail.ok === true && convEmail.email === 'doctoralia.21160@exemplo.test',
    { convLink, convEmail });

  // Gravar hash de senha na conta e conferir tem_senha === true sem expor o hash
  const hashSecreto = 'v3$300$sal_secreto_21160$hash_secreto_jamais_expor_998877';
  S("_gravarSenhaDaConta_('paciente', " + JSON.stringify(cad.sigla) + ", sProf.profissional_id, " + JSON.stringify(hashSecreto) + ")");
  const lidoComSenha = prof('profLerDadosPaciente', { siglaPaciente: cad.sigla });
  const jsonComSenha = JSON.stringify(lidoComSenha);
  ok('A7. Após cadastrar senha, lerDadosPaciente retorna tem_senha === true e 0 bytes do hash secreto no JSON',
    lidoComSenha && lidoComSenha.ok === true &&
    lidoComSenha.tem_senha === true &&
    !Object.prototype.hasOwnProperty.call(lidoComSenha, 'senha_hash') &&
    !jsonComSenha.includes('senha_hash') &&
    !jsonComSenha.includes('hash_secreto_jamais_expor') &&
    !jsonComSenha.includes(hashSecreto));
});

/* ============================================================
   B. OS-UX-07: 10 ABAS HORIZONTAIS ACESSÍVEIS, ANEL SVG, PORTAL & LGPD 10 ABAS
   ============================================================ */
tenta('B. 10 cartões fechados por padrão <button class="prof-pv-mod-head" aria-expanded>, exclusividade 1-por-vez, teclado Arrow/Home/End, Anel SVG sem vermelho e PRT.ocultarDados nos 10 cartões', () => {
  ok('B1. Cabeçalhos de cartão da Ficha usam <button type="button" class="prof-pv-mod-head"> acessível e zero #pacFichaTablist horizontal',
    html.includes('class="prof-pv-mod-head"') && !html.includes('id="pacFichaTablist"'));

  // DOM leve para exercitar profRenderPaciente_, profAbrirAbaPaciente_, pacTabKeydown_ e repintura LGPD
  const els = {};
  function mkEl(id) {
    return {
      id,
      hidden: false,
      innerHTML: '',
      textContent: '',
      scrollLeft: 0,
      clientWidth: 360,
      offsetLeft: 0,
      offsetWidth: 110,
      dataset: {},
      attrs: {},
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      removeAttribute(k) { delete this.attrs[k]; },
      focus() { docStub.activeElement = this; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
  }
  function sincronizarDomDeHtml(hStr) {
    const rxId = /<([a-z0-9]+)\b([^>]*?\bid="([^"]+)"[^>]*)>/gi;
    let m;
    let tabPos = 0;
    while ((m = rxId.exec(hStr)) !== null) {
      const attrsRaw = m[2], id = m[3];
      if (!els[id]) els[id] = mkEl(id);
      const el = els[id];
      el.hidden = /\bhidden\b/.test(attrsRaw);
      const mSel = /aria-selected="([^"]+)"/.exec(attrsRaw);
      if (mSel) el.attrs['aria-selected'] = mSel[1];
      const mExp = /aria-expanded="([^"]+)"/.exec(attrsRaw);
      if (mExp) el.attrs['aria-expanded'] = mExp[1];
      const mTab = /tabindex="([^"]+)"/.exec(attrsRaw);
      if (mTab) el.attrs.tabindex = mTab[1];
      const mDis = /aria-disabled="([^"]+)"/.exec(attrsRaw);
      if (mDis) el.attrs['aria-disabled'] = mDis[1];
      if (id.indexOf('pacTab-') === 0) {
        el.offsetLeft = (tabPos++) * 115;
        el.offsetWidth = 110;
      }
    }
  }
  const containerPac = mkEl('profPacienteConteudo');
  Object.defineProperty(containerPac, 'innerHTML', {
    get() { return this._html || ''; },
    set(v) { this._html = String(v || ''); sincronizarDomDeHtml(this._html); }
  });
  els.profPacienteConteudo = containerPac;

  const docStub = {
    activeElement: null,
    visibilityState: 'visible',
    getElementById(id) { return els[id] || null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };

  const ctxUI = {
    Math, Number, String, Array, Object, Date: DataFixa, Intl, JSON, RegExp, Boolean,
    isFinite, isNaN, parseInt, parseFloat, Infinity, NaN, encodeURIComponent, console,
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 99, clearInterval: () => {},
    window: { scrollY: 0, scrollTo() {}, open: () => null },
    document: docStub,
    VMC_ICO_MAIL: '<svg class="ico"><use href="#i-mail"/></svg>',
    VMC_ICO_WHATS: '<svg class="ico"><use href="#i-whatsapp"/></svg>',
    ESC_ESCALAS: {},
    ESC_HIST_ORDEM: [],
    ESC_HIST_STATE: {},
    PRT_ARQ_COMP_ROT: { receita: 'Receita', informativo: 'Informativo', outro: 'Outro' },
    FIN_ENC_ROTULOS: [['indicacao', 'Indicação']],
    FIN_ENC_TXT: {},
    FIN_ENC_NOME: { indicacao: 'Quem indicou' },
    FIN_MODOS: [['mensal', 'Mensal']],
    FIN_QUANDO: [['depois', 'Depois da sessão']],
    HIS_SWR_TTL_MS: 120000,
    HIS_ANTERIORES: 8,
    HIS_DIAS: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    PRT_DIAS_ANTES: 7,
    PROF_SESSAO: { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim', genero: 'M' },
    PROF_PACIENTE_SEL: { sigla: 'DOC1' },
    PROF_PACIENTES_MEM: {},
    PROF_LEM: { editando: '', idNovo: '' },
    PROF_CONVITE: { cad: { sigla: '', telefone: '', link: '' }, ed: { sigla: '', telefone: '', link: '' }, ficha: { sigla: '', telefone: '', link: '' } },
    PROF_LINK_POR_SIGLA: {},
    PROF_LINK_VALIDADE_MS: 47 * 3600 * 1000,
    VMC_NAV_MEM: { origemPaciente: null, abaPorSigla: {} },
    PROF_ORIGEM_PACIENTE: 'sec-prof-dashboard',
    ANAM_PROF_STATE: { sigla: '', nome: '', dados: null },
    PRT: { sigla: 'DOC1', ocultarDados: false, vista: 'lista', id: '', aba: 'prep', anot: {}, arqComp: {} },
    QDR_PROF: { sigla: 'DOC1', ocultarDados: false },
    GAS_PROF: { sigla: 'DOC1', ocultarDados: false },
    HIS: { sigla: 'DOC1', dados: null, lido: Date.now(), todas: false, abrirPara: '' },
    HIS_MEM: {},
    FIN: { pacSigla: 'DOC1', pac: null, pacLido: Date.now() },
    FIN_PAC_MEM: {},
    secaoAtivaId: () => 'sec-prof-paciente',
    esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    profEscHtml_: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    escapeHtmlAuto: s => String(s || ''),
    formatarDataBR: iso => { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(iso || ''); },
    lemDataBR_: iso => { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(iso || ''); },
    lemDiaDaSemana_: () => 1,
    lemOQue_: l => (l.tipo === 'outro' ? String(l.texto || '') : String(l.instrumento || l.tipo || '')),
    lemRegra_: () => 'Toda semana',
    vmcFormatarTelefone: t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 11 ? (d.slice(0, 2) + ' ' + d.slice(2, 7) + '-' + d.slice(7)) : d; },
    iniPrimeiroNome: n => String(n || '').split(' ')[0] || '',
    pacMenuGerenciarInstalar_: () => {},
    profBuscaHtml_: () => '<div id="profBuscaStub"></div>',
    profRenderizarEscalas_: () => '<div id="profEscListStub"></div>',
    profRenderizarAutomonitoramento_: () => '<div id="profAutoListStub"></div>',
    profRenderizarAnamnese_: d => '<div>' + (ctxUI.PRT.ocultarDados ? '************************' : String(d.queixa_principal || '')) + '</div>',
    profAnamBarraAcoesHtml_: () => '<div id="anamBarraStub"></div>',
    hisHidratarMem_: () => ({ dados: ctxUI.HIS.dados, lido: Date.now() }),
    hisCarregar_: () => {},
    finPacCarregar_: () => {},
    finBRL_: c => 'R$ ' + ((Number(c) || 0) / 100).toFixed(2).replace('.', ','),
    finCartao_: (cls, r, v) => '<div>' + r + ':' + v + '</div>',
    finDia_: iso => String(iso || ''),
    finEncDef_: () => null,
    prtEnvioTam_: n => n + ' B',
    prtNotaVazia_: hStr => !String(hStr || '').replace(/<[^>]+>/g, '').trim(),
    prtDiasAntes_: iso => String(iso || ''),
    gasPlanosDoPaciente_: () => (ctxUI.PROF_PACIENTE_SEL && ctxUI.PROF_PACIENTE_SEL.planos_gas) || [],
    gasModMetaTxt_: () => '1 plano ativo',
    gasRecorrenciaPaciente_: () => '',
    gasStatusRot_: s => s,
    gasSeloFaixaCls_: () => 'gas-selo',
    gasDeltaTxt_: d => (d === null || d === undefined ? '—' : (d > 0 ? '+' + d : String(d))),
    gasSvgMiniTScore_: () => '<svg></svg>',
    qdrQuadrosDoPaciente_: () => (ctxUI.PROF_PACIENTE_SEL && ctxUI.PROF_PACIENTE_SEL.quadros_clinicos) || [],
    qdrModuloMetaTxt_: () => '1 mapa ativo',
    qdrGradeExtrasNome_: () => [],
    prtMascararSeOculto_: (txt, oculto) => (oculto ? '************************' : String(txt || ''))
  };

  const fnsB = [
    'prtSensivel_', 'profLinkGuardado_', 'profGuardarLink_', 'vmcLinkWhatsApp',
    'profConviteBtnWhatsId_', 'profConviteBtnEmailId_', 'profConviteMsgId_', 'profConvitePrefDeEl_',
    'profConviteAtualizar_', 'profCarimbarContextoPac_', 'vmcPacMemPorSigla_',
    'vmcNavMemZerar_', 'profLemMeta_', 'profLemItemHtml_', 'profLemCorpoHtml_',
    'prtQuantas_', 'prtAnotLista_', 'prtArqCompLista_', 'prtArqCompContarSigla_',
    'prtSessaoTemRegistro_', 'prtDados_', 'prtMeta_', 'prtSessaoTemNotasPublicas_',
    'prtHtmlParaTextoPlano_', 'prtTextoPublicoSessao_', 'pacSessaoTemEnvio_',
    'pacCardUltimaSessaoHtml_', 'hisGrupos_', 'hisMeta_', 'hisValor_', 'hisPill_', 'hisLinhaHtml_', 'hisCorpoHtml_', 'hisModuloHtml_',
    'pacAbaArquivosMeta_', 'pacAbaArquivosCorpoHtml_', 'pacAbaArquivosHtml_',
    'pacAbaAnotacoesMeta_', 'pacAbaAnotacoesCorpoHtml_', 'pacAbaAnotacoesHtml_',
    'gasOcultoProf_', 'gasSensivel_', 'gasCardResumoHtml_', 'gasModCorpoHtml_', 'gasModuloPacienteHtml_',
    'qdrVoltaCodificar_', 'qdrMapaSessaoSomenteLeitura_', 'qdrCardResumoProfHtml_', 'qdrModuloCorpoHtml_', 'qdrModuloPacienteHtml_',
    'finPacCorpoHtml_', 'finPacModuloHtml_',
    'pacNormalizarAbaFicha_', 'pacGarantirCargaAba_', 'profDefinirCartaoFicha_', 'profAbrirAbaPaciente_', 'pacModKeydown_',
    'pacAnelCompletudeHtml_', 'pacCardAcessoPortalHtml_', 'profBuildHeader_', 'prtCorpoFichaHtml_', 'pacBadgesFicha_', 'profToggleModulo_',
    'profRepintarPrivacidadeFicha_', 'profRenderPaciente_'
  ];
  ctxUI.PAC_FICHA_ABAS = [
    ['dados', 'Dados Cadastrais'], ['prt', 'Prontuário'], ['anam', 'Anamnese'], ['auto', 'Automonitoramento'], ['escalas', 'Escalas e Inventários'],
    ['gas', 'Metas Terapêuticas (GAS)'], ['mapas', 'Mapas Terapêuticos'], ['lembretes', 'Plano de lembretes'], ['sessoes', 'Histórico de sessões'], ['financeiro', 'Financeiro']
  ];
  ctxUI.PAC_FICHA_MAPA_LEGADO = {
    dados: 'dados', info: 'dados',
    prt: 'prt', prontuario: 'prt', arq: 'prt', arquivos: 'prt', anot: 'prt', anotacoes: 'prt',
    anam: 'anam', anamnese: 'anam', auto: 'auto',
    esc: 'escalas', escalas: 'escalas', gas: 'gas', quadros: 'mapas', mapas: 'mapas',
    lem: 'lembretes', lembretes: 'lembretes', his: 'sessoes', sessoes: 'sessoes', fin: 'financeiro', financeiro: 'financeiro'
  };
  vm.createContext(ctxUI);
  vm.runInContext(fnsB.map(extrairFuncaoIndex).join('\n\n'), ctxUI);

  // Fixture Doctoralia rica com PII único em todas as superfícies
  const respDoc = {
    ok: true,
    ativo: 'Sim',
    tem_senha: false,
    anamnese_preenchida: false,
    anamnese: null,
    nome_cadastro: 'Helena Doctoralia Silveira',
    cpf_cadastro: '52998224725',
    genero_cadastro: 'F',
    contato: { email: 'helena.doctoralia@clinica.test', telefone: '11988776655' },
    automonitoramento: [],
    escalas: [],
    escalas_liberadas: [],
    lembretes: [
      { id: 'lem-1', tipo: 'outro', texto: 'Lembrete pessoal Helena Doctoralia', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-01', hora: '09:00', ativo: 'Sim' }
    ],
    planos_gas: [
      { id: 'g-1', titulo: 'Plano Helena Doctoralia', status: 'ativo', data_inicio: '2026-12-01', t_inicial: 35, t_atual: 48, delta_t: 13, total_avaliacoes: 1, ultima_data: '2026-12-20', metas: [{ id: 'm1', titulo: 'Meta Helena', ativa: true }], avaliacoes: [] }
    ],
    quadros_clinicos: [
      { id: 'q-1', titulo: 'Mapa Helena Doctoralia', resumo_curto: 'Resumo Helena Doctoralia', escopo: 'paciente', status: 'ativo', acesso_paciente: 'privado' }
    ]
  };
  ctxUI.PROF_PACIENTES_MEM.DOC1 = respDoc;
  ctxUI.HIS.dados = {
    hoje: '2026-12-30',
    hora: '14:00',
    historico: [
      { id: 'ses-u1', data: '2026-12-20', hora: '15:00', estado: 'realizada', modalidade: 'online', confirmada: true }
    ],
    evolucoes: {},
    notas: {
      'ses-u1': {
        id: 'nt-u1',
        modelo: 'TCC',
        blocos: [
          { k: 'summary', t: 'Síntese', h: '<p>Nota pública com Helena Doctoralia Silveira</p>', p: false },
          { k: 'priv', t: 'Privado', h: '<p>BLOCO_PRIVADO_JAMAIS_VAZAR_9911</p>', p: true }
        ]
      }
    },
    envios: {},
    arquivos_comp: [
      { id: 'arq-1', nome: 'Laudo_Helena_Doctoralia.pdf', descricao: 'Exame Helena Doctoralia', categoria: 'receita', data_ref: '2026-12-18', tamanho: 2048, compartilhado_paciente: 'Nao' }
    ],
    anotacoes_comp: [
      { id: 'an-1', titulo: 'Contato psiquiatra Helena Doctoralia', texto: '<p>Conversa sobre Helena Doctoralia</p>', data_ref: '2026-12-19', privada: true }
    ]
  };
  ctxUI.FIN.pac = {
    em_aberto: 25000,
    credito: 0,
    valor_padrao: 25000,
    anamnese: { nome: 'Helena Doctoralia Silveira', cpf: '529.982.247-25' },
    cadastro: { valor: 25000, enc_item: 'indicacao', enc_sub: '', enc_texto: '', enc_nome: 'Dr. Marcos Indicador', modo: 'mensal', quando: 'depois', n: '4', pagador: 'paciente', pagadores: [], recibo: 'Sim', titular: 'outro', titular_nome: 'Carlos Pagador Silveira', titular_documento: '111.222.333-44', canal: 'email' },
    extrato: [{ id: 'ex-1', tipo: 'sessao', data: '2026-12-20', texto: 'Sessão Helena Doctoralia', situacao: 'aberta', valor: 25000 }]
  };
  ctxUI.FIN_PAC_MEM.DOC1 = { pac: ctxUI.FIN.pac, lido: Date.now() };

  ctxUI.profRenderPaciente_('DOC1', respDoc);
  const htmlRender = containerPac.innerHTML;
  const qtdModHeads = (htmlRender.match(/class="prof-pv-mod-head"/g) || []).length;
  const qtdModBodies = (htmlRender.match(/class="prof-pv-mod-body"/g) || []).length;
  const todosFechadosIni = ctxUI.PAC_FICHA_ABAS.every(([idM]) =>
    els['pacModBtn-' + idM] && els['pacModBtn-' + idM].getAttribute('aria-expanded') === 'false' &&
    els['pacPanel-' + idM] && els['pacPanel-' + idM].hidden === true
  );
  ok('B2. Ficha renderiza exatamente 10 cartões <button class="prof-pv-mod-head"> todos fechados por padrão (aria-expanded="false"), cabeçalho persistente com #prtBtnRegistros e #prtBtnCopiloto',
    qtdModHeads === 10 &&
    qtdModBodies === 10 &&
    todosFechadosIni &&
    htmlRender.includes('id="pacFichaSwDados"') &&
    htmlRender.includes('id="prtBtnRegistros"') &&
    htmlRender.includes('id="prtBtnCopiloto"'),
    { qtdModHeads, qtdModBodies, todosFechadosIni });

  // Teclado ArrowDown, ArrowUp (wrap), Home, End entre os cabeçalhos dos 10 cartões + exclusividade mútua 1-por-vez
  let prevDefaultCount = 0;
  const evKey = k => ({ key: k, preventDefault() { prevDefaultCount++; } });
  ctxUI.pacModKeydown_(evKey('ArrowDown'), 'dados');
  const focouPrt = docStub.activeElement === els['pacModBtn-prt'];
  ctxUI.pacModKeydown_(evKey('ArrowUp'), 'prt');
  ctxUI.pacModKeydown_(evKey('ArrowUp'), 'dados'); // wrap para financeiro
  const focouWrapFin = docStub.activeElement === els['pacModBtn-financeiro'];
  ctxUI.pacModKeydown_(evKey('Home'), 'financeiro');
  const focouHome = docStub.activeElement === els['pacModBtn-dados'];
  ctxUI.pacModKeydown_(evKey('End'), 'dados');
  const focouEnd = docStub.activeElement === els['pacModBtn-financeiro'];
  ctxUI.profAbrirAbaPaciente_('financeiro');
  const abriuFin = els['pacModBtn-financeiro'].getAttribute('aria-expanded') === 'true' && !els['pacPanel-financeiro'].hidden;
  ok('B3. Teclado ArrowDown, ArrowUp (com wrap), Home e End navega foco nos 10 cartões e profAbrirAbaPaciente_ atualiza VMC_NAV_MEM.abaPorSigla',
    focouPrt && focouWrapFin && focouHome && focouEnd && abriuFin &&
    prevDefaultCount === 5 &&
    ctxUI.VMC_NAV_MEM.abaPorSigla.DOC1 === 'financeiro',
    { focouPrt, focouWrapFin, focouHome, focouEnd, abriuFin, prevDefaultCount });

  // Aliases legados profToggleModulo_ + exclusividade mútua (abrir outro fecha o anterior; clicar no aberto fecha todos)
  ctxUI.profToggleModulo_('esc');
  const aliasEsc = els['pacModBtn-escalas'].getAttribute('aria-expanded') === 'true' &&
    !els['pacPanel-escalas'].hidden &&
    els['pacModBtn-financeiro'].getAttribute('aria-expanded') === 'false' &&
    els['pacPanel-financeiro'].hidden === true;
  ctxUI.profToggleModulo_('quadros');
  const aliasMapas = els['pacModBtn-mapas'].getAttribute('aria-expanded') === 'true' &&
    !els['pacPanel-mapas'].hidden &&
    els['pacModBtn-escalas'].getAttribute('aria-expanded') === 'false' &&
    els['pacPanel-escalas'].hidden === true;
  ctxUI.profToggleModulo_('mapas'); // clicar no cartão aberto fecha-o (0 abertos)
  const fechouTodos = ctxUI.PAC_FICHA_ABAS.every(([idM]) => els['pacModBtn-' + idM].getAttribute('aria-expanded') === 'false' && els['pacPanel-' + idM].hidden === true);
  ok('B4. Exclusividade mútua 1-por-vez e aliases retrocompatíveis profToggleModulo_("esc"/"quadros") abrem 1 cartão por vez e fecham ao clicar novamente',
    aliasEsc && aliasMapas && fechouTodos);

  // Anel SVG de Completude (0% / parcial / 100%) sem vermelho decorativo
  const anelVazio = ctxUI.pacAnelCompletudeHtml_({ nome_cadastro: 'X', anamnese_preenchida: false, contato: {} });
  const anel100 = ctxUI.pacAnelCompletudeHtml_({
    nome_cadastro: 'Helena Silveira',
    cpf_cadastro: '52998224725',
    anamnese_preenchida: true,
    anamnese: { nome_completo: 'Helena Silveira', data_nascimento: '1990-05-10', cpf: '52998224725', email: 'h@t.co', telefone: '11988776655' },
    contato: { email: 'h@t.co', telefone: '11988776655' }
  });
  ok('B5. Anel SVG de Completude calcula 0%..100% e nunca usa vermelho decorativo (--c-risk*) (VAC-010)',
    anelVazio.includes('0%') &&
    !anelVazio.includes('--c-risk') &&
    !htmlRender.includes('--c-risk') &&
    anel100.includes('100%') &&
    anel100.includes('var(--c-pos)') &&
    !anel100.includes('--c-risk'));

  // Card Acesso ao Portal (desbloqueio Doctoralia)
  ok('B6. Card Acesso ao Portal exibe "Anamnese pendente" + "Aguardando 1º acesso" e habilita #pacFichaBtnConviteEmail e #pacFichaBtnConviteWhats mesmo sem anamnese',
    htmlRender.includes('id="pacCardAcessoPortal"') &&
    htmlRender.includes('Anamnese pendente') &&
    htmlRender.includes('Aguardando 1º acesso') &&
    !/id="pacFichaBtnConviteEmail"[^>]*\bdisabled\b/.test(htmlRender) &&
    els.pacFichaBtnConviteWhats.getAttribute('aria-disabled') === 'false');

  // Varredura LGPD PRT.ocultarDados === true nas 10 abas
  ctxUI.PRT.ocultarDados = true;
  ctxUI.QDR_PROF.ocultarDados = true;
  ctxUI.GAS_PROF.ocultarDados = true;
  ctxUI.profRepintarPrivacidadeFicha_();
  const htmlOculto = containerPac.innerHTML;
  const termosSens = [
    'Helena', 'Doctoralia', 'Silveira', '52998224725', '529.982.247-25',
    'helena.doctoralia@clinica.test', '98877-6655', '988776655',
    'Laudo_Helena', 'Contato psiquiatra', 'Carlos Pagador', '111.222.333-44',
    'BLOCO_PRIVADO_JAMAIS_VAZAR_9911'
  ];
  const vazouAlgum = termosSens.filter(t => htmlOculto.includes(t));
  ok('B7. Com PRT.ocultarDados = true, 0 vazamentos de PII ou conteúdo clínico nas 10 abas e no cabeçalho persistente (VAC-014/VAC-017)',
    vazouAlgum.length === 0 && htmlOculto.includes('************************'),
    vazouAlgum);

  ctxUI.vmcNavMemZerar_();
  ok('B8. vmcNavMemZerar_() limpa abaPorSigla no logout',
    Object.keys(ctxUI.VMC_NAV_MEM.abaPorSigla).length === 0);
});

/* ============================================================
   C. VAC-003: CARD ÚLTIMA SESSÃO (#8) E CONTINUIDADE DA SESSÃO ANTERIOR (#14-A1)
   ============================================================ */
tenta('C. Exclusão 100% de blocos Privada (b.p === true) no Card Última sessão e na Continuidade da Preparação', () => {
  const ctxC = {
    Math, Number, String, Array, Object, Date: DataFixa, Intl, JSON, RegExp, Boolean,
    isFinite, isNaN, parseInt, parseFloat, Infinity, NaN,
    ESC_ESCALAS: {},
    PRT_NOTAS_MODELOS: [{ id: 'TCC' }],
    PRT_PREP_CHAVES: [['summary', 'Síntese da sessão anterior'], ['nextSteps', 'O que ficou para esta sessão'], ['nextSessionThemes', 'Temas para retomar']],
    PRT_PREP_TEXTOS: [],
    PRT_DIAS_ANTES: 7,
    PROF_PACIENTE_SEL: { sigla: 'P_VAC3', anamnese: { queixa_principal: 'Ansiedade social' }, escalas: [], automonitoramento: [], lembretes: [], planos_gas: [], quadros_clinicos: [] },
    PRT: { sigla: 'P_VAC3', ocultarDados: false },
    HIS: {
      sigla: 'P_VAC3',
      dados: {
        hoje: '2026-12-30',
        hora: '14:00',
        historico: [
          { id: 's-2', data: '2026-12-20', hora: '16:00', estado: 'realizada', modalidade: 'presencial' },
          { id: 's-1', data: '2026-12-10', hora: '16:00', estado: 'realizada', modalidade: 'online' }
        ],
        evolucoes: {},
        notas: {},
        envios: {}
      }
    },
    HIS_MEM: {},
    esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    lemDataBR_: iso => { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(iso || ''); },
    lemOQue_: () => '',
    lemRegra_: () => '',
    prtNotaVazia_: hStr => !String(hStr || '').replace(/<[^>]+>/g, '').trim(),
    prtDiasAntes_: iso => String(iso || ''),
    gasItensPreparacao_: () => ({ tem: false, itens: [], cards: [] }),
    qdrItensPreparacao_: () => ({ tem: false, itens: [] }),
    qdrQuadrosDoPaciente_: () => []
  };
  const fnsC = [
    'prtSensivel_', 'prtQuantas_', 'prtSessaoTemRegistro_', 'prtDados_',
    'prtSessaoTemNotasPublicas_', 'prtHtmlParaTextoPlano_', 'prtTextoPublicoSessao_',
    'pacSessaoTemEnvio_', 'pacCardUltimaSessaoHtml_',
    'vmcPartesBrtDeDate_', 'vmcHojeIsoBrt_', 'prtHojeSessaoIso_', 'prtDataIsoBrt_',
    'prtDataHoraLocalMs_', 'prtTetoSessaoBrt_', 'prtDentroJanela_', 'prtEscalaNoDiaDuranteSessao_',
    'prtLembreteVigenteNaSessao_', 'prtPrepAutoInfo_', 'prtPrepBlocos_', 'prtPrepAnamneseHtml_',
    'prtPrepBlocoEscalasHtml_', 'prtPrepBlocoAutoHtml_', 'prtVizinhosRealizados_', 'prtPrepHtml_'
  ];
  vm.createContext(ctxC);
  vm.runInContext(fnsC.map(extrairFuncaoIndex).join('\n\n'), ctxC);

  // Caso 1: Sessão #1 com nota mista (pública + privada), Sessão #2 sem notas mas com envio/transcrição
  ctxC.HIS.dados.notas['s-1'] = {
    id: 'nt-1',
    modelo: 'TCC',
    blocos: [
      { k: 'summary', t: 'Síntese', h: '<p>Exposição gradual bem-sucedida na semana.</p>', p: false },
      { k: 'nextSteps', t: 'Tarefa', h: '<p>Registrar 2 situações sociais.</p>', p: false },
      { k: 'priv', t: 'Anotação íntima', h: '<p>SEGREDO_PRIVADO_SESSAO_1_PROIBIDO</p>', p: true }
    ]
  };
  ctxC.HIS.dados.notas['s-2'] = {
    id: 'nt-2',
    modelo: 'TCC',
    blocos: [
      { k: 'privOnly', t: 'Hipótese privada', h: '<p>SEGREDO_PRIVADO_SESSAO_2_PROIBIDO</p>', p: true }
    ]
  };
  ctxC.HIS.dados.envios['s-2'] = [{ id: 'env-2', nome: 'transcricao.txt', tipo: 'texto' }];

  const cardUlt = ctxC.pacCardUltimaSessaoHtml_('P_VAC3');
  ok('C1. Card Última sessão ignora 100% de blocos Privada (b.p === true) e exibe CTA "Abrir para gerar notas" quando há transcrição sem notas públicas',
    cardUlt.includes('Última sessão · Sessão #2 · 20/12/2026') &&
    !cardUlt.includes('SEGREDO_PRIVADO_SESSAO_2_PROIBIDO') &&
    cardUlt.includes('Sem notas públicas ou evolução registradas nesta sessão.') &&
    cardUlt.includes('id="pacUltSesBtnAbrir"') &&
    cardUlt.includes('id="pacUltSesBtnGerarNotas"') &&
    cardUlt.includes('Abrir para gerar notas'));

  // Adicionar nota pública em s-2: CTA "Abrir para gerar notas" some e prévia mostra só o público
  ctxC.HIS.dados.notas['s-2'].blocos.unshift({
    k: 'summary', t: 'Síntese', h: '<p>Consolidação pública da Sessão 2.</p>', p: false
  });
  const cardUltComNota = ctxC.pacCardUltimaSessaoHtml_('P_VAC3');
  ok('C2. Com nota pública salva, Card Última sessão mostra prévia limpa sem Privada e oculta "Abrir para gerar notas"',
    cardUltComNota.includes('Consolidação pública da Sessão 2.') &&
    !cardUltComNota.includes('SEGREDO_PRIVADO_SESSAO_2_PROIBIDO') &&
    !cardUltComNota.includes('id="pacUltSesBtnGerarNotas"'));

  const dSes = ctxC.prtDados_('P_VAC3');
  const s1 = dSes.realizadas[0], s2 = dSes.realizadas[1];
  const prepS1 = ctxC.prtPrepHtml_(dSes, s1);
  const prepS2 = ctxC.prtPrepHtml_(dSes, s2);
  ok('C3. Sessão #1 não exibe Continuidade; Sessão #2 exibe "Continuidade da sessão anterior (#1 · 10/12/2026)" no topo com 0 blocos Privada',
    !prepS1.includes('id="prtPrepContinuidade"') &&
    prepS2.indexOf('id="prtPrepContinuidade"') < prepS2.indexOf('id="prtPrepUltima"') &&
    prepS2.includes('Continuidade da sessão anterior (#1 · 10/12/2026)') &&
    prepS2.includes('Exposição gradual bem-sucedida na semana.') &&
    prepS2.includes('Registrar 2 situações sociais.') &&
    !prepS2.includes('SEGREDO_PRIVADO_SESSAO_1_PROIBIDO'));

  // Sessão agendada futura quando já há realizadas anteriores -> recebe Continuidade da #2!
  const sAg = { id: 's-ag', n: null, estado: 'agendada', data: '2026-12-31', hora: '16:00', desde: '2026-12-21', modalidade: 'online' };
  const prepAg = ctxC.prtPrepHtml_(dSes, sAg);
  ok('C4. Sessão agendada após >= 1 realizada exibe "Continuidade da sessão anterior (#2 · 20/12/2026)" sem vazar bloco Privada',
    prepAg.includes('Continuidade da sessão anterior (#2 · 20/12/2026)') &&
    prepAg.includes('Consolidação pública da Sessão 2.') &&
    !prepAg.includes('SEGREDO_PRIVADO_SESSAO_2_PROIBIDO'));

  // Fallback para Evolução CFP quando sessão anterior não tem notas + máscara PRT.ocultarDados
  delete ctxC.HIS.dados.notas['s-1'];
  ctxC.HIS.dados.evolucoes['s-1'] = { id: 'ev-1', evolucao: 'Evolução CFP estruturada na primeira sessão.' };
  const dSesEvo = ctxC.prtDados_('P_VAC3');
  const prepS2Evo = ctxC.prtPrepHtml_(dSesEvo, dSesEvo.realizadas[1]);
  ctxC.PRT.ocultarDados = true;
  const prepS2Masc = ctxC.prtPrepHtml_(dSesEvo, dSesEvo.realizadas[1]);
  const cardUltMasc = ctxC.pacCardUltimaSessaoHtml_('P_VAC3');
  ok('C5. Continuidade faz fallback limpo para evolução CFP quando não há notas e respeita PRT.ocultarDados (****)',
    prepS2Evo.includes('Evolução CFP estruturada na primeira sessão.') &&
    !prepS2Masc.includes('Evolução CFP estruturada') &&
    prepS2Masc.includes('************************') &&
    !cardUltMasc.includes('Consolidação pública') &&
    cardUltMasc.includes('************************'));
});

/* ============================================================
   D. OS-UX-08: CONGELAMENTO HISTÓRICO T-SCORE/ΔT & CARONA P2-RES-1
   ============================================================ */
tenta('D. Congelamento histórico de T-Score/ΔT (Sessão #1 vs #19 vs agendada) e P2-RES-1 em qdrMapaSessaoSomenteLeitura_', () => {
  const ctxD = {
    Math, Number, String, Array, Object, Date: DataFixa, Intl, JSON, RegExp, Boolean,
    isFinite, isNaN, parseInt, parseFloat, Infinity, NaN,
    PRT: { sigla: 'P_GAS', ocultarDados: false },
    GAS_PROF: { sigla: 'P_GAS', ocultarDados: false },
    QDR_PROF: { sigla: 'P_GAS', ocultarDados: false },
    HIS: {
      sigla: 'P_GAS',
      dados: {
        hoje: '2026-12-30',
        hora: '14:00',
        historico: [
          { id: 'ses-falta-hist', data: '2026-12-10', hora: '10:00', estado: 'falta' },
          { id: 'ses-real-hist', data: '2026-12-17', hora: '10:00', estado: 'realizada' }
        ]
      }
    },
    PROF_PACIENTE_SEL: {
      sigla: 'P_GAS',
      lembretes: [],
      planos_gas: [
        {
          id: 'pl-hist',
          titulo: 'Plano Regulação Emocional',
          status: 'concluido',
          concluido_em: '2026-12-28 19:00:00',
          data_inicio: '2026-06-01',
          data_alvo: '2026-12-31',
          t_inicial: 35,
          t_atual: 58,
          delta_t: 23,
          total_avaliacoes: 3,
          ultima_data: '2026-12-28',
          metas: [{ id: 'm1', ordem: 1, titulo: 'Reduzir evitação', ativa: true }],
          avaliacoes: [
            { id: 'av-1', data: '2026-06-11', respondido_em: '2026-06-11 15:00:00', t_score: 43, delta_inicial: 8, metas: [] },
            { id: 'av-pos-s1', data: '2026-06-12', respondido_em: '2026-06-12 22:30:00', t_score: 49, delta_inicial: 14, metas: [] },
            { id: 'av-19', data: '2026-12-28', respondido_em: '2026-12-28 18:20:00', t_score: 58, delta_inicial: 23, metas: [] }
          ]
        }
      ]
    },
    GAS_PLANOS_CACHE: {},
    esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    lemDataBR_: iso => { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(iso || ''); },
    lemRegra_: () => '',
    prtQuantas_: (n, u, v) => n + ' ' + (n === 1 ? u : v),
    gasRecorrenciaPaciente_: () => '',
    gasStatusRot_: st => (st === 'ativo' ? 'Ativo' : 'Concluído'),
    gasSeloFaixaCls_: () => 'gas-selo',
    gasDeltaTxt_: d => (d === null || d === undefined ? '—' : (d > 0 ? '+' + d : String(d))),
    gasSvgMiniTScore_: pts => '<svg data-pts="' + pts.map(p => p.t_score).join(',') + '"></svg>',
    gasResumoDetalheTexto_: () => '',
    prtSessaoAtual_: () => null,
    vmcPacMemPorSigla_: () => ({ sessoes: [{ id: 'ses-canc-mem', estado: 'cancelada' }] })
  };
  const fnsD = [
    'prtSensivel_', 'vmcPartesBrtDeDate_', 'vmcHojeIsoBrt_', 'prtHojeSessaoIso_', 'prtDataIsoBrt_',
    'prtDataHoraLocalMs_', 'prtTetoSessaoBrt_', 'prtDentroJanela_',
    'gasPlanosDoPaciente_', 'gasOcultoProf_', 'gasSensivel_', 'gasFaixaContextualCli_',
    'gasPlanoRecorteAteData_', 'gasCardResumoHtml_', 'prtMetasHtml_', 'gasItensPreparacao_',
    'qdrMapaSessaoSomenteLeitura_'
  ];
  vm.createContext(ctxD);
  vm.runInContext(fnsD.map(extrairFuncaoIndex).join('\n\n'), ctxD);

  const s1 = { id: 'ses-1', n: 1, estado: 'realizada', data: '2026-06-12', hora: '17:00', duracao_min: 50 };
  const s2 = { id: 'ses-2', n: 2, estado: 'realizada', data: '2026-06-19', hora: '17:00', duracao_min: 50 };
  const s19 = { id: 'ses-19', n: 19, estado: 'realizada', data: '2026-12-28', hora: '18:00', duracao_min: 50 };
  const sAg = { id: 'ses-ag', n: null, estado: 'agendada', data: '2026-12-27', hora: '18:00', duracao_min: 50 };

  const htmlMetasS1 = ctxD.prtMetasHtml_(s1);
  const htmlMetasS19 = ctxD.prtMetasHtml_(s19);
  const htmlMetasAg = ctxD.prtMetasHtml_(sAg);
  const prepGasS2 = ctxD.gasItensPreparacao_(s1, s2);

  ok('D1. Sessão #1 (12/06 17:00) congela T-Score = 43 e ΔT = +8 (status Ativo, 1 avaliação), ignorando av das 22:30 pós-sessão e av de dezembro (T=58)',
    htmlMetasS1.includes('>43<') &&
    htmlMetasS1.includes('>+8<') &&
    htmlMetasS1.includes('>Ativo<') &&
    htmlMetasS1.includes('data-pts="43"') &&
    !htmlMetasS1.includes('>49<') &&
    !htmlMetasS1.includes('>58<'));

  ok('D2. Sessão #19 (28/12 18:00, av às 18:20 dentro da sessão) exibe T-Score = 58 e ΔT = +23, e sparkline da Sessão #2 (19/06) não plota T=58 de dezembro',
    htmlMetasS19.includes('>58<') &&
    htmlMetasS19.includes('>+23<') &&
    htmlMetasS19.includes('data-pts="43,49,58"') &&
    prepGasS2.tem === true &&
    prepGasS2.cards[0].includes('data-pts="43,49"') &&
    !prepGasS2.cards[0].includes('58'));

  ok('D3. Sessão agendada mantém visão atualizada até max(fimDaSessao(s), agora_BRT) (T-Score = 58, ΔT = +23)',
    htmlMetasAg.includes('>58<') &&
    htmlMetasAg.includes('>+23<'));

  // P2-RES-1: qdrMapaSessaoSomenteLeitura_ consultando dados.historico || dados.sessoes
  const soLeitFaltaHist = ctxD.qdrMapaSessaoSomenteLeitura_('P_GAS', { escopo: 'sessao', sessao_id: 'ses-falta-hist' });
  const soLeitRealHist = ctxD.qdrMapaSessaoSomenteLeitura_('P_GAS', { escopo: 'sessao', sessao_id: 'ses-real-hist' });
  const soLeitCancMem = ctxD.qdrMapaSessaoSomenteLeitura_('OUTRA_SIG', { escopo: 'sessao', sessao_id: 'ses-canc-mem' });
  ok('D4. P2-RES-1: qdrMapaSessaoSomenteLeitura_ detecta sessão falta/cancelada tanto em HIS.dados.historico quanto em dados.sessoes',
    soLeitFaltaHist === true &&
    soLeitRealHist === false &&
    soLeitCancMem === true);

  // D5 (P2-GAS-PREP-CORTE): gasItensPreparacao_ inclui avaliação respondida durante a própria sessão realizada (18:20 <= 18:00 + 50 + 30) sem duplicar na sessão seguinte
  const s20 = { id: 'ses-20', n: 20, estado: 'realizada', data: '2026-12-30', hora: '10:00', duracao_min: 50 };
  const prepGasS19 = ctxD.gasItensPreparacao_(s2, s19);
  const prepGasS20 = ctxD.gasItensPreparacao_(s19, s20);
  ok('D5. P2-GAS-PREP-CORTE: prtTetoSessaoBrt_ alinha fimDaSessao(s) com gasPlanoRecorteAteData_ (av 18:20 entra em avals e ptsMini da Sessão #19 às 18:00 e não duplica na #20)',
    prepGasS19.tem === true &&
    prepGasS19.cards[0].includes('→ 58') &&
    prepGasS19.cards[0].includes('data-pts="43,49,58"') &&
    prepGasS20.tem === false,
    { prepGasS19, prepGasS20 });
});

/* ============================================================
   E. OS-UX-08: profPreCarregar_ TOP 12 (8.92) & profInicioAutoRefresh_ 180s (8.94)
   ============================================================ */
(async () => {
  try {
    const timersFila = [];
    let intervalCriado = null, intervalLimpo = false;
    const chamadasPre = [];
    let chamadasInicio = [];

    const ctxE = {
      Math, Number, String, Array, Object, Date: DataFixa, Intl, JSON, RegExp, Boolean,
      isFinite, isNaN, parseInt, parseFloat, Infinity, NaN, Promise,
      setTimeout: fn => { timersFila.push(fn); return timersFila.length; },
      clearTimeout: () => {},
      setInterval: (fn, ms) => { intervalCriado = { fn, ms }; return 777; },
      clearInterval: id => { if (id === 777) { intervalLimpo = true; intervalCriado = null; } },
      document: {
        visibilityState: 'visible',
        querySelector: () => null,
        addEventListener: () => {}
      },
      VMC_GERACAO_SESSAO: 1,
      PROF_SESSAO: { sigla: 'VMC' },
      PROF_PACIENTES_MEM: {},
      PROF_PRE: { rodada: 0, andamento: {}, versao: {}, versaoTudo: 0, ultimaFila: [] },
      PROF_PRE_MAX: 12,
      CAL_SESSOES: [
        { sigla: 'PAC_HOJE_1', data: '2026-12-30', estado: 'agendada' },
        { sigla: 'PAC_PROX_2', data: '2027-01-03', estado: 'agendada' }
      ],
      FIN: { inicio: { status_pendente: { itens: [{ sigla: 'PAC_PEND_3', data: '2026-12-29' }] } }, inicioLido: 1000, inicioPedido: false, stpOcupado: false, inicioFalhou: false },
      VMC_OVERLAY_STACK: [],
      VMC_CHAMADAS_EM_VOO: 0,
      VMC_EM_ANDAMENTO: {},
      PROF_LISTA: [],
      PROF_EMAIL_PACIENTES: true,
      PROF_INICIO_TTL_MS: 180000,
      PROF_INICIO_REFRESH: { timer: null, emVoo: false, ultimoMs: 1000, listenerVis: false },
      secaoAtivaId: () => 'sec-prof-dashboard',
      profPreBuscar_: async sig => {
        chamadasPre.push(sig);
        if (chamadasPre.length === 1) return { ok: false, resp: null }; // 1ª falha individual!
        ctxE.PROF_PACIENTES_MEM[sig] = { ok: true, nome_cadastro: sig };
        return { ok: true, resp: ctxE.PROF_PACIENTES_MEM[sig] };
      },
      iniLerQuieto: async (acao) => {
        chamadasInicio.push(acao);
        if (acao === 'profListarPacientes') return { ok: true, pacientes: [{ sigla: 'P1', ativo: 'Sim' }] };
        if (acao === 'profLerFinanceiro') return { ok: true, inicio: { comprovantes: [], recibos: [], contas: [] }, por_paciente: {} };
        return { ok: true };
      },
      profIniHerdar_: () => {},
      profIniAplicar_: () => {},
      profRenderPacientes_: () => {},
      profRenderInicio_: () => {}
    };
    const fnsE = [
      'vmcPartesBrtDeDate_', 'vmcHojeIsoBrt_',
      'profPrioridadePreCarga_', 'profMapaSessoesPreCarga_', 'profPreCarregar_',
      'profInicioTemOverlayOuVoo_', 'profInicioPodeAutoRefresh_', 'profInicioAutoRefresh_',
      'profInicioIniciarAutoRefresh_', 'profInicioPararAutoRefresh_'
    ];
    vm.createContext(ctxE);
    vm.runInContext(fnsE.map(extrairFuncaoIndex).join('\n\n'), ctxE);

    // 150 pacientes simulados (3 com sessão na agenda/pendente + 147 importados)
    const lista150 = [
      { sigla: 'PAC_IDLE_001' },
      { sigla: 'PAC_HOJE_1' },
      { sigla: 'PAC_PROX_2' },
      { sigla: 'PAC_PEND_3' }
    ];
    for (let i = 2; i <= 147; i++) {
      lista150.push({
        sigla: 'PAC_DOC_' + String(i).padStart(3, '0'),
        ind_dias_desde_auto: i <= 15 ? i : undefined
      });
    }
    const filaSel = ctxE.profPreCarregar_(lista150);
    while (timersFila.length) {
      const fn = timersFila.shift();
      await fn();
    }
    ok('E1. Débito 8.92: profPreCarregar_ com 150 pacientes seleciona estritamente top 12 (<= 12 chamadas), prioriza agenda/recentes e não aborta na 1ª falha individual',
      filaSel.length === 12 &&
      chamadasPre.length === 12 &&
      chamadasPre.includes('PAC_HOJE_1') &&
      chamadasPre.includes('PAC_PROX_2') &&
      chamadasPre.includes('PAC_PEND_3') &&
      Object.keys(ctxE.PROF_PACIENTES_MEM).length === 11,
      { filaLen: filaSel.length, chamadasLen: chamadasPre.length, memCount: Object.keys(ctxE.PROF_PACIENTES_MEM).length });

    // Débito 8.94: guardas de profInicioAutoRefresh_ (TTL 180 s)
    ctxE.profInicioIniciarAutoRefresh_();
    const timerAtivo = intervalCriado && intervalCriado.ms === 180000 && ctxE.PROF_INICIO_REFRESH.timer === 777;

    // 1) Antes do TTL (100 s < 180 s) -> bloqueado
    const rAntesTtl = await ctxE.profInicioAutoRefresh_({ agora: 101000 });
    // 2) Aba oculta -> bloqueado
    ctxE.document.visibilityState = 'hidden';
    const rHidden = await ctxE.profInicioAutoRefresh_({ agora: 200000 });
    ctxE.document.visibilityState = 'visible';
    // 3) Fora de sec-prof-dashboard -> bloqueado
    ctxE.secaoAtivaId = () => 'sec-prof-paciente';
    const rOutraSec = await ctxE.profInicioAutoRefresh_({ agora: 200000 });
    ctxE.secaoAtivaId = () => 'sec-prof-dashboard';
    // 4) Com overlay aberto em VMC_OVERLAY_STACK -> bloqueado
    ctxE.VMC_OVERLAY_STACK.push({ id: 'pacEdModal' });
    const rOverlay = await ctxE.profInicioAutoRefresh_({ agora: 200000 });
    ctxE.VMC_OVERLAY_STACK.length = 0;
    // 5) Com requisição em voo -> bloqueado
    ctxE.VMC_CHAMADAS_EM_VOO = 1;
    const rEmVoo = await ctxE.profInicioAutoRefresh_({ agora: 200000 });
    ctxE.VMC_CHAMADAS_EM_VOO = 0;

    const bloqueiosOk = !rAntesTtl.rodou && !rHidden.rodou && !rOutraSec.rodou && !rOverlay.rodou && !rEmVoo.rodou && chamadasInicio.length === 0;

    // 6) Todas as guardas livres e TTL >= 180 s -> executa silenciosamente
    const rLivre = await ctxE.profInicioAutoRefresh_({ agora: 200000 });
    ctxE.profInicioPararAutoRefresh_(false);

    ok('E2. Débito 8.94: profInicioAutoRefresh_ respeita TTL 180 s, visibilityState, sec-prof-dashboard, VMC_OVERLAY_STACK vazia, 0 chamadas em voo e limpa timer no logout',
      timerAtivo &&
      bloqueiosOk &&
      rLivre.rodou === true &&
      chamadasInicio.length === 2 &&
      intervalLimpo === true &&
      ctxE.PROF_INICIO_REFRESH.timer === null,
      { timerAtivo, bloqueiosOk, rLivre, chamadasInicio, intervalLimpo });

    /* ============================================================
       F. HOTFIX 21.16.0.1 (VAC-028): C08B P1-FIN-MASK, C08C P1-LGPD-BYPASS,
          P2-MAPAS-MASK / P2-QDR-BADGE, P2-ANAM-PROFISSAO & P2-GAS-PREP-CORTE
       ============================================================ */
    console.log('\nF. Hotfix 21.16.0.1 (VAC-028) — Blindagem LGPD nas 10 abas e corte GAS Preparação');

    // F1 (C08B — P1-FIN-MASK): finPacCorpoHtml_ + finPacLer_/Alternar_/Salvar_ sob PRT.ocultarDados === true
    let chamadasFinSalvar = 0;
    const timersFin = [];
    const domFin = {
      finPacValor: { value: '250,00', readOnly: false, disabled: false },
      finPacN: { value: '4', readOnly: false, disabled: false },
      finPacEncItem: { value: 'indicacao', readOnly: false, disabled: false },
      finPacEncSub: { value: 'psiquiatra', readOnly: false, disabled: false },
      finPacEncTexto: { value: '************************', readOnly: false, disabled: false },
      finPacEncNome: { value: '************************', readOnly: false, disabled: false },
      finPacTitNome: { value: '************************', readOnly: false, disabled: false },
      finPacTitDoc: { value: '************************', readOnly: false, disabled: false },
      profModFinBody: { innerHTML: '' },
      finPacMsg: { textContent: '' }
    };
    const pgElsMock = [
      { dataset: { finPg: 'nome' }, value: '************************', readOnly: false, disabled: false },
      { dataset: { finPg: 'documento' }, value: '************************', readOnly: false, disabled: false },
      { dataset: { finPg: 'telefone' }, value: '************************', readOnly: false, disabled: false },
      { dataset: { finPg: 'email' }, value: '************************', readOnly: false, disabled: false }
    ];
    const ctxFin = {
      Math, Number, String, Array, Object, JSON, RegExp, Boolean,
      setTimeout: fn => { timersFin.push(fn); return timersFin.length; },
      document: {
        getElementById: id => domFin[id] || null,
        querySelector: () => ({ value: 'outro' }),
        querySelectorAll: sel => {
          if (sel === '[data-fin-pagador]') return [{ dataset: { finPagador: '0' }, querySelectorAll: () => pgElsMock }];
          if (sel.indexOf('[data-fin-pg]') !== -1) return pgElsMock;
          return [];
        }
      },
      PRT: { ocultarDados: true },
      PROF_PACIENTE_SEL: { sigla: 'PFIN' },
      PROF_LISTA: [],
      FIN_ENC_ROTULOS: [['indicacao', 'Indicação']],
      FIN_ENC_TXT: { indicacao: 'Observação' },
      FIN_ENC_NOME: { indicacao: 'Quem indicou' },
      FIN_MODOS: [['n', 'A cada N sessões'], ['mensal', 'Mensal']],
      FIN_QUANDO: [['depois', 'Depois']],
      FIN: {
        pacSigla: 'PFIN',
        pac: {
          valor_padrao: 25000,
          em_aberto: 0,
          credito: 0,
          anamnese: { nome: 'Helena Real', cpf: '123.456.789-00' },
          extrato: [],
          cadastro: {
            valor: 25000,
            n: '4',
            enc_item: 'indicacao',
            enc_sub: 'psiquiatra',
            enc_texto: 'Clínica Parceira Real',
            enc_nome: 'Dr. Roberto Real',
            modo: 'n',
            quando: 'depois',
            pagador: 'outro',
            recibo: 'Sim',
            titular: 'outro',
            titular_nome: 'Carlos Pagador Real',
            titular_documento: '987.654.321-00',
            canal: 'email',
            pagadores: [{
              nome: 'Carlos Pagador Real',
              documento: '987.654.321-00',
              telefone: '11999998888',
              email: 'carlos.real@exemplo.test'
            }]
          }
        }
      },
      esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      finEncDef_: () => ['indicacao', 'Indicação', [['psiquiatra', 'Psiquiatra']]],
      finBRL_: c => 'R$ ' + ((Number(c) || 0) / 100).toFixed(2).replace('.', ','),
      finCartao_: (cls, r, v) => '<div>' + r + ':' + v + '</div>',
      finDia_: s => String(s || ''),
      finCentavos_: v => parseInt(String(v || '').replace(/\D/g, ''), 10) || 0,
      prtMascararSeOculto_: () => '************************',
      vmcNovoIdEnvio_: () => 'env-fin-1',
      chamarServidor: async () => { chamadasFinSalvar++; return { ok: true }; }
    };
    vm.createContext(ctxFin);
    vm.runInContext(
      ['prtSensivel_', 'finPacCorpoHtml_', 'finPacLer_', 'finPacAlternar_', 'finPacMaisPagador_', 'finPacSalvar_', 'finPacEstornar_']
        .map(extrairFuncaoIndex).join('\n\n'),
      ctxFin
    );

    const htmlFinMask = ctxFin.finPacCorpoHtml_();
    while (timersFin.length) timersFin.shift()();
    ctxFin.finPacLer_();
    ctxFin.finPacAlternar_();
    ctxFin.finPacMaisPagador_();
    await ctxFin.finPacSalvar_();
    const cadDepoisJson = JSON.stringify(ctxFin.FIN.pac.cadastro);
    ok('F1. C08B (P1-FIN-MASK / VAC-028): sob PRT.ocultarDados === true, todos os inputs/selects financeiros recebem disabled/readonly e finPacLer_/Alternar_/Salvar_ preservam FIN.pac.cadastro 100% intacto (0 asteriscos)',
      htmlFinMask.includes('id="finPacValor" autocomplete="off" readonly disabled') &&
      htmlFinMask.includes('id="finPacEncItem" onchange="finPacAlternar_()" disabled') &&
      htmlFinMask.includes('id="finPacEncSub" onchange="finPacAlternar_()" disabled') &&
      htmlFinMask.includes('id="finPacN" readonly disabled') &&
      htmlFinMask.includes('id="finPacTitNome" maxlength="100" readonly disabled') &&
      htmlFinMask.includes('id="finPgNome0" data-fin-pg="nome" readonly disabled') &&
      !cadDepoisJson.includes('****') &&
      ctxFin.FIN.pac.cadastro.enc_nome === 'Dr. Roberto Real' &&
      ctxFin.FIN.pac.cadastro.titular_nome === 'Carlos Pagador Real' &&
      ctxFin.FIN.pac.cadastro.pagadores[0].nome === 'Carlos Pagador Real' &&
      ctxFin.FIN.pac.cadastro.pagadores[0].email === 'carlos.real@exemplo.test' &&
      ctxFin.FIN.pac.cadastro.pagadores.length === 1 &&
      chamadasFinSalvar === 0,
      { cadDepois: ctxFin.FIN.pac.cadastro, chamadasFinSalvar });

    // F2 (C08C — P1-LGPD-BYPASS): profRepintarPrivacidadeFicha_ com #profLemForm aberto em aba oculta
    let renderCountC08C = 0, abriuLemRestore = null, restaurouAjuste = false;
    const lemDomC08C = {
      profLemForm: { id: 'profLemForm' },
      profLemTexto: { value: 'Lembrete personalizado em rascunho' },
      profLemQuando: { value: 'recorrente' },
      profLemRepetir: { value: 'semanal' },
      profLemData: { value: '2026-12-30' },
      profLemHora: { value: '09:00' },
      profLemTermino: { value: '' },
      pacFichaTablist: { scrollLeft: 42 },
      pacFichaSwDados: { id: 'pacFichaSwDados', focused: false, focus() { this.focused = true; } }
    };
    lemDomC08C.activeElement = lemDomC08C.pacFichaSwDados;
    const chkMetasMock = { dataset: { lemRec: 'metas' }, checked: true, closest: () => ({ classList: { toggle: () => {} } }) };
    const ctxBypass = {
      String, Array, Object, Number, Boolean, JSON, parseInt, isNaN,
      window: { scrollY: 120, scrollTo: () => {} },
      document: {
        activeElement: lemDomC08C.pacFichaSwDados,
        getElementById: id => lemDomC08C[id] || null,
        querySelector: () => null,
        querySelectorAll: sel => {
          if (sel.indexOf('#profLemMultiBox') !== -1) return [chkMetasMock];
          if (sel.indexOf('#profLemDias') !== -1) return [];
          return [];
        }
      },
      PRT: { ocultarDados: true },
      PROF_LEM: { editando: '', idNovo: 'lem-novo-77' },
      PROF_PACIENTE_SEL: { sigla: 'VMCQA', nome: 'Mariana Teste Bypass' },
      PROF_PACIENTES_MEM: { VMCQA: { ok: true, nome_cadastro: 'Mariana Teste Bypass' } },
      VMC_NAV_MEM: { abaPorSigla: { VMCQA: 'info' } },
      PAC_RASCUNHO_FORM_PRIV_: null,
      vmcPacMemPorSigla_: () => ({ ok: true, nome_cadastro: 'Mariana Teste Bypass' }),
      profBuildHeader_: () => '<header></header>',
      pacMenuGerenciarInstalar_: () => {},
      profRenderPaciente_: (sig, resp, opts) => {
        renderCountC08C++;
        if (ctxBypass.PRT.ocultarDados) {
          // Simula que profRenderPaciente_ desmontou #profLemForm ao repintar #pacPanel-lembretes mascarado
          delete lemDomC08C.profLemForm;
        }
      },
      profLemAbrirForm_: (id, pre) => {
        abriuLemRestore = { id, pre };
        lemDomC08C.profLemForm = { id: 'profLemForm' };
        lemDomC08C.profLemTexto = { value: '' };
      },
      profLemAjustarForm_: () => { restaurouAjuste = true; }
    };
    vm.createContext(ctxBypass);
    vm.runInContext(
      ['pacCapturarRascunhoFormPriv_', 'pacRestaurarRascunhoFormPriv_', 'profRepintarPrivacidadeFicha_']
        .map(extrairFuncaoIndex).join('\n\n'),
      ctxBypass
    );

    // 1) #profLemForm estava aberto em #pacPanel-lembretes[hidden] e o profissional ligou a máscara na aba info:
    ctxBypass.profRepintarPrivacidadeFicha_();
    const repintouSobMascara = renderCountC08C === 1 && !lemDomC08C.profLemForm;

    // 2) Ao desligar a máscara, repinta todas as 10 abas desmascaradas e restaura o rascunho de #profLemForm:
    ctxBypass.PRT.ocultarDados = false;
    ctxBypass.profRepintarPrivacidadeFicha_();
    ok('F2. C08C (P1-LGPD-BYPASS / VAC-028): #profLemForm em aba oculta NÃO aborta profRepintarPrivacidadeFicha_ (repinta 10/10 abas) e restaura o rascunho ao desmascarar',
      repintouSobMascara &&
      renderCountC08C === 2 &&
      abriuLemRestore && abriuLemRestore.pre === 'metas' &&
      lemDomC08C.profLemTexto.value === 'Lembrete personalizado em rascunho' &&
      ctxBypass.PROF_LEM.idNovo === 'lem-novo-77' &&
      restaurouAjuste === true &&
      lemDomC08C.pacFichaSwDados.focused === true,
      { repintouSobMascara, renderCountC08C, abriuLemRestore, textoRestaurado: lemDomC08C.profLemTexto.value });

    // F3 (P2-MAPAS-MASK + P2-QDR-BADGE): qdrCardResumoProfHtml_ mascara título/resumo com prtSensivel_ e exibe selo Somente leitura
    const ctxQdr = {
      String, Array, Object, Boolean,
      PRT: { ocultarDados: false },
      QDR_PROF: { ocultarDados: false },
      QDR_ACESSO_ROT: { privado: 'Só profissional', consultar: 'Paciente visualiza', preencher: 'Paciente preenche' },
      esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      qdrVoltaCodificar_: () => 'v',
      qdrEhModoMapaCanvas_: () => true,
      qdrMapaSessaoSomenteLeitura_: () => true,
      prtQuandoBR_: s => String(s || '')
    };
    vm.createContext(ctxQdr);
    vm.runInContext(['prtSensivel_', 'qdrSeloAcessoHtml_', 'qdrCardResumoProfHtml_'].map(extrairFuncaoIndex).join('\n\n'), ctxQdr);

    const qMock = {
      id: 'q-sens-1',
      titulo: 'MAPA_CLINICO_SENSIVEL_21160',
      resumo_curto: 'RESUMO_MAPA_SENSIVEL_21160',
      modelo: 'conceituacao_cognitiva',
      modelo_nome: 'Conceituação Cognitiva',
      escopo: 'sessao',
      revisao: 2,
      status: 'ativo',
      acesso_paciente: 'privado'
    };
    const cardQdrVis = ctxQdr.qdrCardResumoProfHtml_('VMCQA', qMock, null, 'ses-falta-1', false);
    ctxQdr.PRT.ocultarDados = true;
    const cardQdrMask = ctxQdr.qdrCardResumoProfHtml_('VMCQA', qMock, null, 'ses-falta-1', false);
    ok('F3. P2-MAPAS-MASK + P2-QDR-BADGE: qdrCardResumoProfHtml_ exibe selo "Somente leitura" em sessão falta/cancelada e oculta 100% de título/resumo sob PRT.ocultarDados',
      cardQdrVis.includes('data-qdr-selo-soleitura="1">Somente leitura</span>') &&
      !cardQdrVis.includes('Abrir Studio') &&
      !cardQdrVis.includes('Registrar na Evolução') &&
      !cardQdrMask.includes('MAPA_CLINICO_SENSIVEL_21160') &&
      !cardQdrMask.includes('RESUMO_MAPA_SENSIVEL_21160') &&
      cardQdrMask.includes('************************'),
      { cardQdrVis, cardQdrMask });

    // F4 (P2-ANAM-PROFISSAO): profRenderizarAnamnese_ mascara profissao, escolaridade e estado_civil
    const ctxAnam = {
      String, Array, Object, Boolean, Date: DataFixa,
      PROF_SESSAO: { sigla: 'VMC' },
      PRT: { ocultarDados: true, sigla: 'VMCQA' },
      ANAM_PROF_STATE: { sigla: 'VMCQA', nome: 'Lucas Demográfico', dados: null },
      PROF_PACIENTE_SEL: { sigla: 'VMCQA' },
      profEscHtml_: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      formatarDataBR: s => String(s || ''),
      calcularIdade: () => 34,
      vmcCarimboHtml_: () => '',
      prtMascararNomePacienteTexto_: s => String(s || '')
    };
    vm.createContext(ctxAnam);
    vm.runInContext(extrairFuncaoIndex('profRenderizarAnamnese_'), ctxAnam);
    const htmlAnamMask = ctxAnam.profRenderizarAnamnese_({
      nome_completo: 'Lucas Demográfico',
      data_nascimento: '1992-05-10',
      cpf: '111.222.333-44',
      profissao: 'Engenheiro QA',
      escolaridade: 'Pós-graduação Stricto Sensu',
      estado_civil: 'Casado'
    });
    ok('F4. P2-ANAM-PROFISSAO: profRenderizarAnamnese_ mascara profissao, escolaridade e estado_civil sob PRT.ocultarDados === true',
      !htmlAnamMask.includes('Engenheiro QA') &&
      !htmlAnamMask.includes('Pós-graduação Stricto Sensu') &&
      !htmlAnamMask.includes('Casado') &&
      !htmlAnamMask.includes('Lucas Demográfico'));
  } catch (e) {
    falhas++;
    console.log('  FALHA E (exceção) — ' + (e && e.stack || e));
  }

  console.log('\n' + passo + ' verificações · ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})();
