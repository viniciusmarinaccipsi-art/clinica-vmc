/* Pacote 21.4.3 (1C.1) — Rascunhos detalhados de Notas da sessão e Evolução Profissional (CFP 001/2009)
   gerados com IA (gemini-3.5-flash-lite) a partir do texto da sessão (Envios_Sessao) e/ou notas não privadas.
   Blocos: N notas com IA · E evolução CFP e sigilo de Privada · C cache/chave/trava/erros · R recusas · T estrutura.
   Uso: node scripts/testes/backend_21_4_3.js */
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
av("AGENDAR_ULTIMO_PADRAO = '24s'");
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
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.base64Encode = b => Buffer.from((b || []).map(x => (x < 0 ? x + 256 : x))).toString('base64');
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok';
global.MimeType = { PLAIN_TEXT: 'text/plain' };

// ---------- Drive + Gemini simulados ----------
const CHAVE_GEMINI_TESTE = 'AIzaSyFakeSecretKeyDoTeste999';
av("PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', '" + CHAVE_GEMINI_TESTE + "')");

const D = { sessoes: {}, arquivos: {}, docs: {}, seq: 0 };
const G = { chamadas: [], httpStatus: 200, lancarRede: false, respostaInvalida: false, travaAoChamar: [] };
const resp = (codigo, dados, headers, texto) => ({
  getResponseCode: () => codigo,
  getContentText: () => (texto !== undefined ? texto : JSON.stringify(dados || {})),
  getHeaders: () => headers || {}
});

global.UrlFetchApp = {
  fetch: (url, o) => {
    const metodo = String((o && o.method) || 'get').toLowerCase(), cab = (o && o.headers) || {};
    // Gemini API
    if (/generativelanguage\.googleapis\.com/.test(url)) {
      const corpo = JSON.parse(o.payload || '{}');
      G.chamadas.push({ url: url, headers: cab, corpo: corpo, trava: av('_TRAVA_ATIVA_') });
      G.travaAoChamar.push(av('_TRAVA_ATIVA_'));
      if (G.lancarRede) throw new Error('ConnectException https://generativelanguage.googleapis.com?key=' + CHAVE_GEMINI_TESTE);
      if (G.httpStatus !== 200) return resp(G.httpStatus, { error: { code: G.httpStatus, message: 'falha simulada ' + CHAVE_GEMINI_TESTE } });
      if (G.respostaInvalida) return resp(200, { candidates: [{ content: { parts: [{ text: '{invalido' }] } }] });
      const inst = String((corpo.systemInstruction && corpo.systemInstruction.parts && corpo.systemInstruction.parts[0] && corpo.systemInstruction.parts[0].text) || '');
      const usr = JSON.parse(String((corpo.contents && corpo.contents[0] && corpo.contents[0].parts && corpo.contents[0].parts[0] && corpo.contents[0].parts[0].text) || '{}'));
      if (Array.isArray(usr.modelBlocks)) {
        const blocos = usr.modelBlocks.map(b => {
          if (b.k === 'summary') {
            return { k: b.k, texto: '**Foco da sessão:** Discussão detalhada sobre rotina e <script>alerta(1)</script> & metas.\n\n**Encaminhamento:** Mantido monitoramento regular.' };
          }
          return { k: b.k, texto: '- **Ponto principal:** Relato de "' + (usr.sourceType || '') + '" (' + (inst.indexOf('DETALHADO') !== -1 ? 'DETALHADO' : '') + ').\n- **Observação:** Continuidade combinada.' };
        });
        return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ blocos: blocos }) }] } }] });
      }
      return resp(200, {
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                registro: 'Atendimento realizado em ' + usr.sessionDate + ' às ' + usr.sessionTime + ', na modalidade ' + usr.modality + '.',
                demanda: '**Demanda clínica:** Acompanhamento de estresse e organização de rotina.',
                evolucao: 'A pessoa atendida relatou dificuldades na rotina. O profissional conduziu reestruturação cognitiva.',
                procedimentos: ['Psicoeducação sobre o modelo cognitivo', '- Registro de pensamentos'],
                encaminhamentos: ['Manter automonitoramento até a próxima sessão']
              })
            }]
          }
        }]
      });
    }
    // Drive de mentira
    if (metodo === 'post' && /uploadType=resumable/.test(url)) {
      const meta = JSON.parse(o.payload), u = 'https://upload.local/s' + (++D.seq);
      D.sessoes[u] = { total: parseInt(cab['X-Upload-Content-Length'], 10), bytes: [], meta: meta };
      return resp(200, {}, { Location: u });
    }
    if (metodo === 'put' && D.sessoes[url]) {
      const s = D.sessoes[url], m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cab['Content-Range'] || '');
      if (!m || +m[1] !== s.bytes.length) return resp(400, {});
      s.bytes = s.bytes.concat(o.payload);
      if (s.bytes.length < s.total) return resp(308, {}, { Range: 'bytes=0-' + (s.bytes.length - 1) });
      const id = 'arq' + (++D.seq);
      D.arquivos[id] = { bytes: s.bytes.slice(), nome: s.meta.name, pai: s.meta.parents[0] };
      return resp(200, { id: id });
    }
    let m = /\/drive\/v3\/files\/([^/?]+)\/copy\?/.exec(url);
    if (metodo === 'post' && m) {
      const corpo = JSON.parse(o.payload), id = 'doc' + (++D.seq);
      D.docs[id] = { origem: decodeURIComponent(m[1]), pai: corpo.parents[0], nome: corpo.name };
      return resp(200, { id: id });
    }
    m = /\/drive\/v3\/files\/([^/?]+)\/export\?mimeType=text%2Fplain$/.exec(url);
    if (metodo === 'get' && m) {
      const d = D.docs[decodeURIComponent(m[1])];
      if (!d) return resp(404, {});
      return resp(200, null, {}, Buffer.from(D.arquivos[d.origem].bytes.map(x => (x < 0 ? x + 256 : x))).toString('utf8'));
    }
    m = /\/drive\/v3\/files\/([^/?]+)\?supportsAllDrives=true$/.exec(url);
    if (metodo === 'delete' && m) { delete D.docs[decodeURIComponent(m[1])]; return resp(204, {}); }
    return resp(404, {});
  }
};

const pastaDe = id => ({
  getId: () => id,
  getFilesByName: () => ({ hasNext: () => false }),
  createFile: (nome, texto, tipo) => {
    const nid = 'txt' + (++D.seq);
    D.arquivos[nid] = { bytes: Array.from(Buffer.from(String(texto), 'utf8')).map(x => (x > 127 ? x - 256 : x)), nome: nome, pai: id, tipo: tipo };
    return arquivoDe(nid);
  }
});
const arquivoDe = id => {
  const a = D.arquivos[id];
  const buf = () => Buffer.from(a.bytes.map(x => (x < 0 ? x + 256 : x)));
  return {
    getId: () => id, getName: () => a.nome, setTrashed: () => {},
    getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaDe(a.pai); } }; },
    getBlob: () => ({ getBytes: () => Array.from(buf()).map(x => (x > 127 ? x - 256 : x)), getDataAsString: cs => buf().toString(/8859/.test(String(cs)) ? 'latin1' : 'utf8') })
  };
};
const getFileAntigo = global.DriveApp.getFileById;
global.DriveApp.getFileById = id => (D.arquivos[id] ? arquivoDe(id) : getFileAntigo(id));

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf })');
const S = nome => av(nome);

let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sigla => h.cracha('paciente', sigla, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sigla), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const pac = (sigla, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sigla) }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const aba = nome => h.ctrl.getSheetByName(nome);
const PER = { de: '2026-11-01', ate: '2027-02-08' };
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));
const sessao = (sigla, d) => prof('profSalvarSessao', { periodo: PER, dados: Object.assign({ id: uuid(), sigla: sigla, data: '2026-12-02', hora: '10:00', duracao_min: 60, modalidade: 'online', valor: '300', notas: '', avisos: [] }, d || {}) });
const enviar = (sig, sid, nome, texto) => {
  const idEnvio = uuid(), buf = Buffer.from(texto, 'utf8');
  prof('profEnvioIniciar', { siglaPaciente: sig, dados: { sessao_id: sid, nome: nome, tamanho: buf.length, id_envio: idEnvio } });
  const r = prof('profEnvioParte', { siglaPaciente: sig, dados: { envio: idEnvio, inicio: 0, dados: buf.toString('base64') } });
  return (r.envios || []).filter(x => x.id === 'en-' + idEnvio)[0];
};

const P1 = novo('Paula Primeira', 'p1@exemplo.test');
const P2 = novo('Pedro Segundo', 'p2@exemplo.test');
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24 }, grade: GRADE });
agoraMs = new Real(2026, 10, 10, 9, 0, 0).getTime();
const s1 = uuid(), s2 = uuid(), s3 = uuid(), sAgendada = uuid();
sessao(P1, { id: s1, data: '2026-11-18', hora: '10:00', modalidade: 'online' });
sessao(P1, { id: s2, data: '2026-11-20', hora: '11:00', modalidade: 'presencial' });
sessao(P2, { id: s3, data: '2026-11-19', hora: '15:00', modalidade: 'online' });
sessao(P1, { id: sAgendada, data: '2026-12-10', hora: '14:00', modalidade: 'online' });
agoraMs = new Real(2026, 10, 25, 14, 0, 0).getTime();
[s1, s2, s3].forEach(id => prof('profMarcarSituacao', { id: id, situacao: 'realizada', periodo: PER }));

console.log('N. Notas com IA (sempre Detalhado)');
tenta('N', () => {
  const meetTxt = '# Resumo\nResumo curto\n\n# Transcrição\n00:01:12 Paciente: Senti dificuldade com a rotina.\n00:02:05 Terapeuta: Vamos mapear os gatilhos.';
  enviar(P1, s1, 'meet_sessao1.txt', meetTxt);
  const c0 = G.chamadas.length;
  const r1 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'TCC', id_envio: uuid() } });
  const req1 = G.chamadas[c0];
  ok('N1 TCC gera 6 blocos sempre em DETALHADO; HTML sanitizado escapa <script> e converte ** e listas', r1.ok === true && r1.detalhe === 'DETALHADO' && r1.blocos.length === 6 &&
    r1.blocos[0].h.indexOf('&lt;script&gt;') !== -1 && r1.blocos[0].h.indexOf('<script>') === -1 && r1.blocos[0].h.indexOf('<b>Foco da sessão:</b>') !== -1 &&
    r1.blocos[1].h.indexOf('<ul><li><b>Ponto principal:</b>') !== -1, r1);
  ok('N2 detectou MEET_EXPORT_FULL e instrução proíbe reticências dentro de aspas', req1 && JSON.parse(req1.corpo.contents[0].parts[0].text).sourceType === 'MEET_EXPORT_FULL' &&
    req1.corpo.systemInstruction.parts[0].text.indexOf('reticências') !== -1);
  ok('N3 nada foi gravado em Notas_Sessao (só devolve rascunho para revisão)', !aba('Notas_Sessao') || aba('Notas_Sessao').getLastRow() === 1);

  // Word extraído (21.4.1) em outra sessão + modelo próprio (21.2.1) + preservação de blocos ocupados/privados
  const doc = enviar(P1, s2, 'anotacao.docx', 'Transcrição da sessão presencial sobre sono e estudos.');
  prof('profExtrairEnvio', { siglaPaciente: P1, id: doc.id });
  const mod = prof('profSalvarModeloNotas', { dados: { id: '', id_envio: uuid(), nome: 'Modelo Meu', blocos: [{ k: 'meu-1', t: 'Abertura' }, { k: 'meu-2', t: 'Fechamento' }] } });
  const rMeu = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s2, modelo: mod.id, blocos: [{ k: 'meu-2', t: 'Fechamento' }], id_envio: uuid() } });
  ok('N4 modelo próprio + lista parcial preenche só os blocos pedidos a partir do .txt extraído do Word', rMeu.ok === true && rMeu.modelo === mod.id && rMeu.blocos.length === 1 && rMeu.blocos[0].k === 'meu-2', rMeu);

  // Notas salvas no servidor: se não passar `blocos`, blocos preenchidos ou privados ficam fora do pedido
  prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: s2, base: '', id_envio: uuid(), modelo: mod.id, blocos: [{ k: 'meu-1', t: 'Abertura', h: '<p>Texto manual</p>', p: false }, { k: 'meu-2', t: 'Fechamento', h: '', p: true }] } });
  const rBloq = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s2, modelo: mod.id, id_envio: uuid() } });
  ok('N5 todos os blocos preenchidos ou marcados como Privada são preservados (recusa sem chamar IA)', rBloq.ok === false && /privados/.test(rBloq.erro), rBloq);
});

console.log('E. Evolução CFP com IA e sigilo de Privada');
tenta('E', () => {
  // Sessão s2 tem notas salvas: bloco público e bloco privado com segredo
  const rSav = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: s2, base: aba('Notas_Sessao') ? prof('profLerAgenda', { siglaPaciente: P1 }).notas[s2].id : '', id_envio: uuid(), modelo: 'TCC',
    blocos: [{ k: 'summary', t: 'Síntese', h: '<p>Resumo público da sessão sobre rotina.</p>', p: false }, { k: 'interventions', t: 'Privado', h: '<p>SEGREDO_PRIVADO_991 confidencial</p>', p: true }] } });
  ok('E0 salvou notas mista (pública + privada)', rSav.ok === true);
  const c0 = G.chamadas.length;
  const rEvo = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: s2, tipo: 'Acompanhamento', id_envio: uuid() } });
  const payloadEvo = G.chamadas[c0] ? JSON.stringify(G.chamadas[c0].corpo) : '';
  ok('E1 gera os 5 campos CFP limpos (sem ** de Markdown) e requer_revisao', rEvo.ok === true && rEvo.requer_revisao === true &&
    rEvo.campos.registro.indexOf('20/11/2026') !== -1 && rEvo.campos.demanda.indexOf('**') === -1 && /^- /.test(rEvo.campos.procedimentos), rEvo);
  ok('E2 SIGILO ABSOLUTO: bloco marcado como Privada nunca entra no payload enviado ao Gemini', payloadEvo.indexOf('SEGREDO_PRIVADO_991') === -1 && payloadEvo.indexOf('Resumo público') !== -1, payloadEvo);
  ok('E3 nada foi gravado em Evolucoes pela IA', !aba('Evolucoes') || aba('Evolucoes').getLastRow() === 1);

  // Sessão s3 tem APENAS nota privada e nenhum texto em Envios_Sessao → recusa sem chamar Gemini
  prof('profSalvarNotas', { siglaPaciente: P2, dados: { sessao_id: s3, base: '', id_envio: uuid(), modelo: 'TCC', blocos: [{ k: 'summary', t: 'Síntese', h: '<p>SEGREDO_SO_PRIVADO</p>', p: true }] } });
  const antes = G.chamadas.length;
  const rSem = prof('profGerarEvolucaoIA', { siglaPaciente: P2, dados: { sessao_id: s3, id_envio: uuid() } });
  ok('E4 sessão só com bloco Privada e sem texto no Envio recusa (sem_fonte) sem chamar Gemini', rSem.ok === false && rSem.codigo === 'sem_fonte' && G.chamadas.length === antes, rSem);
});

console.log('C. Cache, chave no cabeçalho, trava e falhas');
tenta('C', () => {
  ok('C1 nenhuma chamada ao Gemini rodou dentro de _comTrava_', G.travaAoChamar.length > 0 && G.travaAoChamar.every(t => t === false), G.travaAoChamar);
  ok('C2 GEMINI_API_KEY vai só no header x-goog-api-key e nunca na URL', G.chamadas.every(c => c.headers['x-goog-api-key'] === CHAVE_GEMINI_TESTE && c.url.indexOf(CHAVE_GEMINI_TESTE) === -1 && c.url.indexOf('key=') === -1));

  // Idempotência por id_envio (timeout) e por inputHash
  const idDup = uuid();
  const antes = G.chamadas.length;
  const a1 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'SOAP', id_envio: idDup } });
  const a2 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'SOAP', id_envio: idDup } });
  const a3 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'SOAP', id_envio: uuid() } });
  const a4 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'SOAP', id_envio: uuid(), forcar: true } });
  ok('C3 retry id_envio e inputHash reaproveitam sem chamar IA; forcar:true chama de novo', a1.ok && a2.reaproveitado === true && a3.reaproveitado === true && !a4.reaproveitado && G.chamadas.length === antes + 2, [G.chamadas.length - antes, a2.reaproveitado, a3.reaproveitado, a4.reaproveitado]);

  // Falhas 500 / 429 / JSON inválido / chave ausente
  G.httpStatus = 500;
  const f500 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'ACT', id_envio: uuid(), forcar: true } });
  G.httpStatus = 429;
  const f429 = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'DBT', id_envio: uuid(), forcar: true } });
  G.httpStatus = 200; G.lancarRede = true;
  const fRede = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: s1, id_envio: uuid(), forcar: true } });
  G.lancarRede = false;
  av("PropertiesService.getScriptProperties().deleteProperty('GEMINI_API_KEY')");
  const fSemChave = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, modelo: 'ESQUEMAS', id_envio: uuid(), forcar: true } });
  av("PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', '" + CHAVE_GEMINI_TESTE + "')");
  ok('C4 falhas 500, 429, rede e chave ausente devolvem erro amigável', f500.ok === false && f500.codigo === 'falha_ia' && f429.ok === false && f429.codigo === 'ocupado_ia' && fRede.ok === false && fSemChave.codigo === 'sem_chave');
  const logs = logServidor.join(' ');
  ok('C5 log seguro: sem chave secreta, sem URL do googleapis e sem texto clínico', logs.indexOf(CHAVE_GEMINI_TESTE) === -1 && logs.indexOf('googleapis') === -1 && logs.indexOf('Senti dificuldade') === -1, logServidor);
});

console.log('R. Recusas');
tenta('R', () => {
  const antes = G.chamadas.length;
  ok('R1 crachá de paciente recusado', pac(P1, 'profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: s1, id_envio: uuid() } }).ok === false && pac(P1, 'profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: s1, id_envio: uuid() } }).ok === false);
  ok('R2 sessão de outro paciente recusada', prof('profGerarNotasIA', { siglaPaciente: P2, dados: { sessao_id: s1, id_envio: uuid() } }).ok === false);
  ok('R3 Evolução IA recusada em sessão agendada (CFP) e Notas IA sem texto devolve sem_texto', prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sAgendada, id_envio: uuid() } }).codigo === 'sem_texto' && prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: sAgendada, id_envio: uuid() } }).ok === false);
  ok('R4 sessão sem texto para Notas devolve codigo sem_texto', prof('profGerarNotasIA', { siglaPaciente: P2, dados: { sessao_id: s3, id_envio: uuid() } }).codigo === 'sem_texto');
  ok('R5 nenhuma recusa chamou Gemini', G.chamadas.length === antes);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE >= 21.4.3', /^21\.(4\.[3-9]|[5-9]|\d{2})/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 120 ações no doPost; ambas fora da trava e das públicas, dentro de ACOES_SO_LEITURA', (src.match(/\n      case '/g) || []).length === 152 &&
    ['profGerarNotasIA', 'profGerarEvolucaoIA'].every(a => S('ACOES_COM_TRAVA').indexOf(a) === -1 && S('ACOES_PUBLICAS').indexOf(a) === -1 && S('ACOES_SO_LEITURA').indexOf(a) !== -1));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
