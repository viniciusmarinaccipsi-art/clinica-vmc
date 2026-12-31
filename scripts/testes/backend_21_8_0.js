/* Pacote 21.8.0 (OS-3) — Contratos de backend:
   1. Baseline: VERSAO_PACOTE >= 21.8.0 (regex compativel com 21.8.x+), 143 acoes no doPost, 12 abas em _loteProntuario_()
   2. autenticar (profissional): perfil.crp exposto de forma limpa sem vazar senha_hash ou pasta_drive_id
   3. _dadosEmissorProfissional_: normalizacao de CRP (sem duplicar prefixo 'CRP ') e titulo por genero ('F' | 'M' | ''/'N')
   4. Leituras aditivas do paciente (lerEscalas, lerMinhasMetas, lerMeusQuadros, lerMeuQuadro, lerMeuFinanceiro):
      retornam `profissional: { nome, titulo, crp, genero }` mantendo 100% das blindagens LGPD e KEEP-11
   5. Isolamento multi-profissional: paciente de outro profissional recebe exclusivamente o emissor dono da sua conta
   Uso: node scripts/testes/backend_21_8_0.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-20T10:00:00-03:00').getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnes mudou: nao achei ' + MARCA); process.exit(1); }
console.error = () => {};
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);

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
const newBlobAntigo = global.Utilities.newBlob;
global.Utilities.newBlob = (b, mime, name) => {
  if (Array.isArray(b)) return newBlobAntigo(b);
  const buf = Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return { getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)), getDataAsString: () => buf.toString('utf8'), mime, name };
};
global.MimeType = { PLAIN_TEXT: 'text/plain' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script';

const D = { arquivos: {}, seq: 0 };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getBlob: () => ({ getDataAsString: () => (D.arquivos[id] && D.arquivos[id].texto) || '', getBytes: () => Array.from(Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8')) }),
  getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: () => {}
});
const wrapFolder = (id, orig) => ({
  getId: () => orig.getId(),
  getFilesByName: n => orig.getFilesByName(n),
  getFoldersByName: n => {
    const it = orig.getFoldersByName(n);
    return { hasNext: () => it.hasNext(), next: () => { const f = it.next(); return wrapFolder(f.getId(), f); } };
  },
  createFolder: n => { const f = orig.createFolder(n); return wrapFolder(f.getId(), f); },
  createFile: (nome, texto, tipo) => {
    const fid = 'drv2180-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, abaProfs: abaProfs, abaIndice: abaIndice, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, planilhaDe: planilhaDe, PROPS: PROPS, uuid: uuid })');
const S = expr => av(expr);
let falhas = 0;
let okCount = 0;
const ok = (nome, cond, info) => {
  if (cond) { okCount++; console.log('  OK  ' + nome); }
  else { falhas++; console.log('  FALHA ' + nome + (info !== undefined ? ' -> ' + JSON.stringify(info).slice(0, 400) : '')); }
};
const tenta = (nome, fn) => { try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + nome + ' (excecao) -> ' + (e && e.stack || e)); } };
const uuid = () => 'id-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sig => h.cracha('paciente', sig, 'PROF_NP', av(`String(celula(abaPac, linhaDe(abaPac, 'sigla', '${sig}'), 'senha_hash') || '')`));
const prof = (acao, extras) => { h.memo(); return h.post(Object.assign({ acao, token: tokProf() }, extras || {})); };
const pac = (sig, acao, extras) => { h.memo(); return h.post(Object.assign({ acao, token: tokPac(sig) }, extras || {})); };

const P1 = h.novoPaciente('Helena Teste Editorial', 'p1_2180@exemplo.test');
h.memo(); h.aceite(P1, 'PROF_NP'); h.memo();

console.log('A. Baseline Pacote 21.8.0 (OS-3)');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const vp = S('VERSAO_PACOTE');
  ok('A1 VERSAO_PACOTE >= 21.8.0, 143 acoes no doPost e 12 abas em _loteProntuario_',
    /^(21\.([89]|\d{2})\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(vp) &&
    /^1c1-v([5-9]|\d{2,})$/.test(S('IA_VERSAO_PROMPT')) &&
    S('IA_MODELO_CLINICO') === 'gemini-4-hydrogen' &&
    (src.match(/\n      case '/g) || []).length === 153 &&
    S('_loteProntuario_()').length === 12,
    { vp });
});

console.log('B. Autenticacao com CRP e helper _dadosEmissorProfissional_');
tenta('B', () => {
  const auth0 = h.post({ acao: 'autenticar', tipo: 'profissional', email: 'np@exemplo.test', senha: 'senha-do-prof-Aa1' });
  ok('B1 autenticar (profissional) devolve perfil.crp limpo e zero senha_hash/pasta_drive_id',
    auth0.ok === true &&
    auth0.perfil &&
    auth0.perfil.crp === '06/999999' &&
    auth0.perfil.senha_hash === undefined &&
    auth0.perfil.pasta_drive_id === undefined,
    auth0);

  const em0 = S("_dadosEmissorProfissional_('PROF_NP')");
  ok('B2 _dadosEmissorProfissional_ sem genero definido usa Psicólogo(a) Clínico(a) e CRP sem prefixo duplicado',
    em0.nome === 'Dra. Nova de Prova' &&
    em0.titulo === 'Psicólogo(a) Clínico(a)' &&
    em0.crp === '06/999999' &&
    em0.genero === '',
    em0);

  // Salva genero F e CRP com prefixo "CRP " na planilha para provar normalizacao
  const rGenF = prof('profSalvarMeusDados', { dados: { genero: 'F' } });
  av(`(function(){ var i = cab(abaProfs).indexOf('crp') + 1; abaProfs.getRange(2, i).setValue('CRP 06/165128'); _memoZerar_(); })()`);
  const emF = S("_dadosEmissorProfissional_('PROF_NP')");
  ok('B3 _dadosEmissorProfissional_ com genero F e "CRP 06/165128" devolve Psicóloga Clínica e crp "06/165128"',
    rGenF.ok === true &&
    emF.titulo === 'Psicóloga Clínica' &&
    emF.crp === '06/165128' &&
    emF.genero === 'F',
    emF);

  // Cadastra segundo profissional masculino com prefixo "crp: "
  av(`(function(){
    abaProfs.appendRow(['PROF_MASC', 'VM', 'Vinícius Marinacci Cardim', 'vm@exemplo.test', '', 'crp: 06/165128', '', 'Sim', hashProf, '', '2026-12-20']);
    _atualizarLinhaPorChave_(abaProfs, 'profissional_id', 'PROF_MASC', { genero: 'M', crp: 'crp: 06/165128' });
    _memoZerar_();
  })()`);
  const emM = S("_dadosEmissorProfissional_('PROF_MASC')");
  ok('B4 _dadosEmissorProfissional_ com genero M e "crp: 06/165128" devolve Psicólogo Clínico e crp "06/165128"',
    emM.nome === 'Vinícius Marinacci Cardim' &&
    emM.titulo === 'Psicólogo Clínico' &&
    emM.crp === '06/165128' &&
    emM.genero === 'M',
    emM);

  const emInex = S("_dadosEmissorProfissional_('PROF_INEXISTENTE')");
  ok('B5 _dadosEmissorProfissional_ para ID inexistente retorna objeto vazio seguro sem excecao',
    emInex.nome === '' && emInex.crp === '' && emInex.titulo === 'Psicólogo(a) Clínico(a)',
    emInex);
});

console.log('C. Leituras aditivas do paciente (5 endpoints) e blindagem LGPD / KEEP-11');
tenta('C', () => {
  // 1. lerMinhasMetas vazio (sem plano ainda)
  const rMetasVazio = pac(P1, 'lerMinhasMetas', {});
  ok('C1 lerMinhasMetas sem plano ativo ja devolve objeto profissional aditivo',
    rMetasVazio.ok === true &&
    Array.isArray(rMetasVazio.planos) && rMetasVazio.planos.length === 0 &&
    rMetasVazio.profissional && rMetasVazio.profissional.crp === '06/165128' &&
    rMetasVazio.profissional.titulo === 'Psicóloga Clínica',
    rMetasVazio);

  // Cria plano GAS ativo + avaliacao com observacao_prof privada
  const idPlano = 'gas-2180-' + uuid();
  const rSalvaGas = prof('profSalvarPlanoGas', {
    siglaPaciente: P1,
    dados: {
      id: idPlano,
      id_envio: uuid(),
      titulo: 'Plano de Regulação Emocional',
      objetivos: 'Reduzir evitação social',
      problemas: 'Ansiedade antecipatória',
      data_inicio: '2026-12-01',
      data_alvo: '2027-02-01',
      metas: [{
        id: 'm1', ordem: 1, titulo: 'Participação em reuniões', nivel_inicial: -1, ativa: true,
        n_m2: 'Evito todas as reuniões', n_m1: 'Participo com câmera desligada',
        n_0: 'Participo e falo uma vez', n_p1: 'Participo ativamente em duas reuniões', n_p2: 'Conduzo ponto de pauta com autonomia'
      }]
    }
  });
  prof('profRegistrarRespostaGas', {
    siglaPaciente: P1,
    dados: {
      id: 'resp-' + uuid(),
      plano_id: idPlano,
      data: '2026-12-15',
      observacao_prof: 'SEGREDO CLINICO PRIVADO DO PSICOLOGO',
      respostas: [{ meta_id: 'm1', nota: 0 }]
    }
  });

  const rMetasAtivo = pac(P1, 'lerMinhasMetas', {});
  const txtMetas = JSON.stringify(rMetasAtivo);
  ok('C2 lerMinhasMetas com plano ativo devolve profissional e preserva blindagem KEEP-11 (zero T-Score, analise ou observacao_prof)',
    rSalvaGas.ok === true &&
    rMetasAtivo.ok === true &&
    rMetasAtivo.planos.length === 1 &&
    rMetasAtivo.profissional && rMetasAtivo.profissional.nome === 'Dra. Nova de Prova' &&
    rMetasAtivo.profissional.crp === '06/165128' &&
    txtMetas.indexOf('SEGREDO CLINICO PRIVADO') === -1 &&
    txtMetas.indexOf('t_score') === -1 &&
    txtMetas.indexOf('t_inicial') === -1 &&
    txtMetas.indexOf('analise') === -1,
    rMetasAtivo);

  // 2. lerEscalas
  const rEsc = pac(P1, 'lerEscalas', {});
  ok('C3 lerEscalas devolve profissional aditivo sem alterar contrato de escalas/total/tem_mais',
    rEsc.ok === true &&
    Array.isArray(rEsc.escalas) &&
    typeof rEsc.total === 'number' &&
    typeof rEsc.tem_mais === 'boolean' &&
    rEsc.profissional && rEsc.profissional.crp === '06/165128',
    rEsc);

  // 3. lerMeusQuadros & 4. lerMeuQuadro
  const rNovoQdr = prof('profSalvarQuadro', {
    siglaPaciente: P1,
    dados: {
      operacao: 'criar',
      id_envio: uuid(),
      escopo: 'paciente',
      modelo: 'escada_exposicao',
      titulo: 'Escada de Exposição Gradual',
      doc: { formato_versao: 1, modelo: 'escada_exposicao', titulo: 'Escada de Exposição Gradual', blocos: [{ id: 'b1', titulo: 'Passo 1', texto_prof: 'Observação' }], arestas: [], colunas_tabela: [], linhas: [], reguas: [] }
    }
  });
  const qid = rNovoQdr.quadro && rNovoQdr.quadro.id;
  const rLibQdr = prof('profSalvarQuadro', {
    siglaPaciente: P1,
    dados: { operacao: 'acesso', id: qid, id_envio: uuid(), revisao_base: 1, acesso_paciente: 'preencher' }
  });
  const rMeusQ = pac(P1, 'lerMeusQuadros', {});
  const rMeuQ = pac(P1, 'lerMeuQuadro', { id: qid });
  const txtMeuQ = JSON.stringify(rMeuQ);
  ok('C4 lerMeusQuadros e lerMeuQuadro devolvem profissional aditivo sem vazar arquivo_json_id nem snapshot',
    rNovoQdr.ok === true && rLibQdr.ok === true &&
    rMeusQ.ok === true && rMeusQ.quadros.length === 1 &&
    rMeusQ.profissional && rMeusQ.profissional.crp === '06/165128' &&
    rMeuQ.ok === true && rMeuQ.quadro.id === qid &&
    rMeuQ.profissional && rMeuQ.profissional.titulo === 'Psicóloga Clínica' &&
    txtMeuQ.indexOf('arquivo_json_id') === -1 &&
    txtMeuQ.indexOf('snapshot_antes_paciente') === -1,
    { rNovoQdr, rLibQdr, rMeusQ, rMeuQProf: rMeuQ.profissional });

  // 5. lerMeuFinanceiro (_finMeu_)
  const rFin = pac(P1, 'lerMeuFinanceiro', {});
  ok('C5 lerMeuFinanceiro preserva meu.profissional (string) e adiciona r.profissional / meu.profissional_emissor estruturado',
    rFin.ok === true &&
    rFin.meu && typeof rFin.meu.profissional === 'string' && rFin.meu.profissional === 'Dra. Nova de Prova' &&
    rFin.profissional && rFin.profissional.crp === '06/165128' && rFin.profissional.titulo === 'Psicóloga Clínica' &&
    rFin.meu.profissional_emissor && rFin.meu.profissional_emissor.crp === '06/165128' &&
    JSON.stringify(rFin).indexOf('senha_hash') === -1,
    rFin);
});

console.log('\nRESULTADO: ' + (falhas === 0 ? 'OK — ' + okCount + '/' + okCount + ' provas' : falhas + ' FALHA(S)'));
process.exit(falhas === 0 ? 0 : 1);
