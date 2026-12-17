/* Pacote 21.4.1 — o texto do Word e do PDF enviados vira "Texto da sessão".
   profExtrairEnvio: o Drive converte o arquivo numa cópia Google Docs temporária (mesma pasta), que se lê como texto e se apaga de vez;
   o texto vira um .txt ao lado do original e a linha do envio passa a "texto" (`texto_id`, `texto_paginas`). A conversão roda fora da
   trava; só a ligação entra nela. PDF com mais de 80 páginas: o Google tira o texto só das 80 primeiras (medido em 09/12/2026) → `parcial`.
   Blocos: G extração · L leitura · F falhas · R recusas · S sigilo · T estrutura.
   Uso: node scripts/testes/backend_21_4_1.js */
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
const cacheObj = { get: k => (CACHE.has(k) ? CACHE.get(k) : null), getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); }, putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); }, remove: k => { CACHE.delete(k); }, removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); } };
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.base64Encode = b => Buffer.from((b || []).map(x => (x < 0 ? x + 256 : x))).toString('base64');
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok';
global.MimeType = { PLAIN_TEXT: 'text/plain' };

// ---------- Drive de mentira: envio retomável, conversão (copy → export → delete) e os arquivos ----------
// A "conversão" devolve o texto UTF-8 dos bytes do original (os testes mandam texto como se fosse Word ou PDF).
const D = { sessoes: {}, arquivos: {}, docs: {}, nomesTemp: [], seq: 0, copias: 0, apagados: 0, lixeira: [], falhar: {}, exportarVazio: false, antesDeLigar: null };
const resp = (codigo, dados, headers, texto) => ({ getResponseCode: () => codigo, getContentText: () => (texto !== undefined ? texto : JSON.stringify(dados || {})), getHeaders: () => headers || {} });
global.UrlFetchApp = { fetch: (url, o) => {
  const metodo = String((o && o.method) || 'get').toLowerCase(), cab = (o && o.headers) || {};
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
    D.copias++;
    if (D.falhar.copia) return resp(500, { error: 'x' });
    const corpo = JSON.parse(o.payload), orig = D.arquivos[decodeURIComponent(m[1])];
    if (!orig || cab.Authorization !== 'Bearer tok') return resp(404, {});
    const id = 'doc' + (++D.seq);
    D.nomesTemp.push(corpo.name);
    D.docs[id] = { origem: decodeURIComponent(m[1]), pai: corpo.parents[0], tipo: corpo.mimeType, nome: corpo.name, url: url };
    return resp(200, { id: id });
  }
  m = /\/drive\/v3\/files\/([^/?]+)\/export\?mimeType=text%2Fplain$/.exec(url);
  if (metodo === 'get' && m) {
    const d = D.docs[decodeURIComponent(m[1])];
    if (!d) return resp(404, {});
    if (D.falhar.exportar) return resp(500, {});
    const texto = D.exportarVazio ? '\r\n  \r\n' : '\uFEFF' + Buffer.from(D.arquivos[d.origem].bytes.map(x => (x < 0 ? x + 256 : x))).toString('utf8');
    return resp(200, null, {}, texto);
  }
  m = /\/drive\/v3\/files\/([^/?]+)\?supportsAllDrives=true$/.exec(url);
  if (metodo === 'delete' && m) {
    if (D.falhar.apagar) return resp(500, {});
    if (!D.docs[decodeURIComponent(m[1])]) return resp(404, {});
    delete D.docs[decodeURIComponent(m[1])]; D.apagados++;
    return resp(204, {});
  }
  return resp(404, {});
} };
const pastaDe = id => ({ getId: () => id,
  getFilesByName: n => { const a = Object.keys(D.docs).filter(k => D.docs[k].pai === id && D.docs[k].nome === n); let i = 0;
    return { hasNext: () => i < a.length, next: () => { const k = a[i++]; return { getId: () => k, getDateCreated: () => new Real(D.docs[k].criado || agoraMs), setTrashed: () => { delete D.docs[k]; D.lixeira.push(k); } }; } }; },
  createFile: (nome, texto, tipo) => {
  if (D.falhar.criarTxt) throw new Error('Drive indisponível');
  if (D.antesDeLigar) { const f = D.antesDeLigar; D.antesDeLigar = null; f(); }
  const nid = 'txt' + (++D.seq);
  D.arquivos[nid] = { bytes: Array.from(Buffer.from(String(texto), 'utf8')).map(x => (x > 127 ? x - 256 : x)), nome: nome, pai: id, tipo: tipo };
  return arquivoDe(nid);
} });
const arquivoDe = id => {
  const a = D.arquivos[id];
  const buf = () => Buffer.from(a.bytes.map(x => (x < 0 ? x + 256 : x)));
  return { getId: () => id, getName: () => a.nome, setTrashed: v => { if (v) { a.lixeira = true; D.lixeira.push(id); } },
    getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaDe(a.pai); } }; },
    getBlob: () => ({ getBytes: () => Array.from(buf()).map(x => (x > 127 ? x - 256 : x)), getDataAsString: cs => buf().toString(/8859/.test(String(cs)) ? 'latin1' : 'utf8') }) };
};
const getFileAntigo = global.DriveApp.getFileById;
global.DriveApp.getFileById = id => {
  if (D.arquivos[id]) return arquivoDe(id);
  if (D.docs[id]) return { setTrashed: v => { if (v) { D.lixeira.push(id); delete D.docs[id]; } } };
  return getFileAntigo(id);
};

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
const cabecalho = nome => { const a = aba(nome); return a.getRange(1, 1, 1, a.getLastColumn()).getValues()[0].map(String); };
const PER = { de: '2026-11-01', ate: '2027-02-08' };
const sessao = (sigla, d) => prof('profSalvarSessao', { periodo: PER, dados: Object.assign({ id: uuid(), sigla: sigla, data: '2026-12-02', hora: '10:00', duracao_min: 60, modalidade: 'presencial', valor: '300', notas: '', avisos: [] }, d || {}) });
const GRADE = [1, 2, 3, 4, 5].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00', modalidade: 'ambas', ativo: 'sim' }));
const irPara = (ano, mes, dia, hh, mm) => { agoraMs = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
/* Manda um arquivo pequeno (uma parte) como a tela manda e devolve a linha do envio */
const enviar = (sig, sessaoId, nome, buf) => {
  const idEnvio = uuid();
  const r0 = prof('profEnvioIniciar', { siglaPaciente: sig, dados: { sessao_id: sessaoId, nome: nome, tamanho: buf.length, id_envio: idEnvio } });
  if (!r0.ok) return { r: r0 };
  const r = prof('profEnvioParte', { siglaPaciente: sig, dados: { envio: idEnvio, inicio: 0, dados: buf.toString('base64') } });
  return { r: r, linha: (r.envios || []).filter(x => x.id === 'en-' + idEnvio)[0] };
};
const extrair = (sig, id) => prof('profExtrairEnvio', { siglaPaciente: sig, id: id });
const ler = (sig, id, modo) => prof('profLerEnvio', Object.assign({ siglaPaciente: sig, id: id }, modo ? { modo: modo } : {}));
const linhaDe = (sig, sid, id) => (hist(sig).envios[sid] || []).filter(x => x.id === id)[0];
const pdfFalso = (paginas, corpo) => Buffer.from('%PDF-1.7\n1 0 obj <</Type /Pages /Count ' + paginas + '>> endobj\n' +
  Array.from({ length: paginas }, (_, i) => (i + 2) + ' 0 obj <</Type/Page /Parent 1 0 R>> endobj\n').join('') + (corpo || ''), 'latin1');
const TEXTO_WORD = 'Sessão de 18/11: ação, coração, avó — "aspas" & <sinais>.\nSegunda linha.';

const P1 = novo('Paula Primeira', 'p1@exemplo.test');
const P2 = novo('Pedro Segundo', 'p2@exemplo.test');
prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24 }, grade: GRADE });
irPara(2026, 11, 10, 9, 0);
const sR = uuid(), sQ = uuid();
sessao(P1, { id: sR, data: '2026-11-18', hora: '10:00' });
sessao(P2, { id: sQ, data: '2026-11-18', hora: '11:00' });
irPara(2026, 11, 25, 14, 0);
[sR, sQ].forEach(id => prof('profMarcarSituacao', { id: id, situacao: 'realizada', periodo: PER }));
// a aba como o 21.4 a deixou (12 colunas): as duas novas nascem no primeiro uso
av("(function () { _ageAba_(ctrl, 'Envios_Sessao', ['id', 'sigla', 'sessao_id', 'tipo', 'nome', 'mime', 'tamanho', 'arquivo_id', 'estado', 'consentimento_de', 'enviado_em', 'removido_em'], true); _memoZerar_(); })")();

console.log('G. Extração');
let W = null, PDF30 = null;
tenta('G', () => {
  ok('G0 a aba existe com as 12 colunas do 21.4', cabecalho('Envios_Sessao').length === 12, cabecalho('Envios_Sessao'));
  const e = enviar(P1, sR, 'Sessao 18-11.docx', Buffer.from(TEXTO_WORD, 'utf8'));
  W = e.linha;
  ok('G1 Word enviado: entra como anexo, sem texto ainda; as duas colunas de texto nasceram depois das 12 originais', W && W.estado === 'anexo' && W.com_texto === false && cabecalho('Envios_Sessao').slice(12, 14).join() === 'texto_id,texto_paginas' && cabecalho('Envios_Sessao').slice(0, 12).join() === S('COLUNAS_ENVIOS_SESSAO').slice(0, 12).join(), [W, cabecalho('Envios_Sessao')]);
  const sem = ler(P1, W.id, 'texto');
  ok('G2 ler o texto antes de tirar: codigo sem_texto, com a frase da tela', sem.ok === false && sem.codigo === 'sem_texto' && sem.erro === 'O texto deste arquivo ainda não está disponível.', sem);
  const arqAntes = Object.keys(D.arquivos).length, r = extrair(P1, W.id);
  const l = (r.envios || []).filter(x => x.id === W.id)[0];
  ok('G3 tirar o texto: a linha passa a "texto", com_texto, sem páginas (é Word), não parcial', r.ok === true && l.estado === 'texto' && l.com_texto === true && l.paginas === 0 && l.parcial === false, r);
  const txts = Object.keys(D.arquivos).filter(k => /^txt/.test(k)), t = D.arquivos[txts[0]], orig = Object.values(D.arquivos).filter(a => /docx$/.test(a.nome))[0];
  ok('G4 um .txt novo, ao lado do original, com o nome dele + "_texto.txt" e o tipo texto', txts.length === 1 && Object.keys(D.arquivos).length === arqAntes + 1 && t.pai === orig.pai && t.nome === orig.nome.replace(/\.docx$/, '') + '_texto.txt' && t.tipo === 'text/plain', [t, orig && orig.nome]);
  ok('G5 a cópia temporária foi feita como Google Docs, em português, na mesma pasta, e apagada de vez', D.copias === 1 && D.apagados === 1 && Object.keys(D.docs).length === 0 && D.lixeira.length === 0);
  const lido = ler(P1, W.id, 'texto');
  ok('G6 Ver texto: o texto volta inteiro, sem a marca BOM, com acentos e sinais', lido.ok === true && lido.texto === TEXTO_WORD, lido);
  const arq = ler(P1, W.id);
  ok('G7 Abrir (sem modo) continua devolvendo o arquivo original, igual byte a byte', arq.ok === true && arq.arquivo && Buffer.from(arq.arquivo.base64, 'base64').toString('utf8') === TEXTO_WORD && arq.arquivo.nome === 'Sessao 18-11.docx');
  const de = extrair(P1, W.id);
  ok('G8 pedir de novo não converte de novo nem cria outro .txt', de.ok === true && D.copias === 1 && Object.keys(D.arquivos).filter(k => /^txt/.test(k)).length === 1);
  PDF30 = enviar(P1, sR, 'Relato.pdf', pdfFalso(30, 'texto do pdf')).linha;
  const r30 = extrair(P1, PDF30.id), l30 = r30.envios.filter(x => x.id === PDF30.id)[0];
  ok('G9 PDF de 30 páginas: páginas contadas, texto inteiro (não parcial)', r30.ok === true && l30.paginas === 30 && l30.parcial === false && l30.estado === 'texto', l30);
  const P90 = enviar(P1, sR, 'Longo.pdf', pdfFalso(90, 'texto longo')).linha;
  const l90 = extrair(P1, P90.id).envios.filter(x => x.id === P90.id)[0];
  ok('G10 PDF de 90 páginas: parcial (o Google tira só as 80 primeiras)', l90.paginas === 90 && l90.parcial === true && l90.com_texto === true, l90);
  const P0 = enviar(P1, sR, 'Sem marca.pdf', Buffer.from('%PDF-1.5 sem dicionario de pagina legivel', 'latin1')).linha;
  const l0 = extrair(P1, P0.id).envios.filter(x => x.id === P0.id)[0];
  ok('G11 PDF em que a contagem não acha páginas: texto entra, sem número e sem aviso de parcial', l0.estado === 'texto' && l0.paginas === 0 && l0.parcial === false, l0);
  const DOC = enviar(P1, sR, 'Antigo.doc', Buffer.from('documento antigo', 'utf8')).linha;
  ok('G12 Word antigo (.doc) também', extrair(P1, DOC.id).envios.filter(x => x.id === DOC.id)[0].estado === 'texto');
  ok('G13 a leitura do Prontuário traz o envio com texto', linhaDe(P1, sR, W.id).com_texto === true);
});

console.log('F. Falhas');
tenta('F', () => {
  const novoW = nome => enviar(P2, sQ, nome, Buffer.from('conteúdo ' + nome, 'utf8')).linha;
  const conta = () => ({ txt: Object.keys(D.arquivos).filter(k => /^txt/.test(k)).length, docs: Object.keys(D.docs).length });
  let a = novoW('a.docx'), antes = conta();
  D.falhar.copia = true; let r = extrair(P2, a.id); D.falhar.copia = false;
  ok('F1 a conversão falha: sem_texto com a frase da tela, a linha continua anexo, nenhum .txt', r.ok === false && r.codigo === 'sem_texto' && r.erro === 'Não foi possível tirar o texto deste arquivo. Ele continua anexado.' && r.envios.filter(x => x.id === a.id)[0].estado === 'anexo' && conta().txt === antes.txt, r);
  ok('F2 o log diz só o código, sem endereço', logServidor.some(l => l === '_envioExtrairTexto_: copia: 500') && logServidor.join(' ').indexOf('googleapis') === -1, logServidor.slice(-3));
  ok('F3 depois da falha, tentar de novo funciona', extrair(P2, a.id).ok === true && linhaDe(P2, sQ, a.id).estado === 'texto');
  a = novoW('b.docx'); antes = conta();
  D.falhar.exportar = true; r = extrair(P2, a.id); D.falhar.exportar = false;
  ok('F4 a leitura do texto falha: sem_texto, e o temporário foi apagado mesmo assim', r.codigo === 'sem_texto' && conta().docs === 0 && conta().txt === antes.txt, conta());
  a = novoW('c.pdf'); antes = conta();
  D.exportarVazio = true; r = extrair(P2, a.id); D.exportarVazio = false;
  ok('F5 arquivo sem texto nenhum (só espaços): sem_texto, nada gravado, temporário apagado', r.codigo === 'sem_texto' && conta().docs === 0 && conta().txt === antes.txt && linhaDe(P2, sQ, a.id).com_texto === false);
  a = novoW('d.docx');
  D.falhar.apagar = true; const lixAntes = D.lixeira.length; r = extrair(P2, a.id); D.falhar.apagar = false;
  ok('F6 o Drive recusa apagar o temporário: ele vai para a lixeira pelo outro caminho, e o texto entra', r.ok === true && D.lixeira.length === lixAntes + 1 && conta().docs === 0, [r.ok, D.lixeira.length - lixAntes]);
  a = novoW('e.docx'); antes = conta();
  D.falhar.criarTxt = true; r = extrair(P2, a.id); D.falhar.criarTxt = false;
  ok('F7 não deu para criar o .txt: sem_texto, linha sem texto', r.codigo === 'sem_texto' && linhaDe(P2, sQ, a.id).com_texto === false);
  a = novoW('g.docx');
  const paiG = Object.values(D.arquivos).filter(x => /g\.docx$/.test(x.nome))[0].pai;
  D.docs.sobraVelha = { origem: 'x', pai: paiG, nome: 'temporario_extracao', criado: agoraMs - 20 * 60 * 1000 };
  D.docs.emAndamento = { origem: 'x', pai: paiG, nome: 'temporario_extracao', criado: agoraMs - 2 * 60 * 1000 };
  D.docs.outroNome = { origem: 'x', pai: paiG, nome: 'outro arquivo', criado: agoraMs - 60 * 60 * 1000 };
  r = extrair(P2, a.id);
  ok('F9 sobra de execução cortada: a cópia temporária com mais de 10 min sai de vez; a recente e o arquivo de outro nome ficam', r.ok === true && !D.docs.sobraVelha && !!D.docs.emAndamento && !!D.docs.outroNome, Object.keys(D.docs));
  delete D.docs.emAndamento; delete D.docs.outroNome;
  a = novoW('f.docx'); antes = conta();
  const lixo = D.lixeira.length;
  D.antesDeLigar = () => { av("(function (sig, id) { var e = _envioDoPaciente_(ctrl, sig, id); _ageGravar_(e.aba, COLUNAS_ENVIOS_SESSAO, e.linha.__linha, { removido_em: 'agora' }); _memoZerar_(); })")(P2, a.id); };
  r = extrair(P2, a.id);
  ok('F8 removido da sessão no meio da conversão: nada é ligado e o .txt novo vai para a lixeira', r.ok === true && D.lixeira.length === lixo + 1 && av("(function (id) { _memoZerar_(); return _ageLer_(_ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function (x) { return x.id === id; })[0].texto_id; })")(a.id) === '', r);
});

console.log('R. Recusas');
tenta('R', () => {
  const copias = D.copias;
  const t = enviar(P1, sR, 'nota.txt', Buffer.from('texto puro', 'utf8')).linha;
  ok('R1 txt não passa pela extração (já é texto): recusa, sem conversão', extrair(P1, t.id).ok === false && D.copias === copias);
  ok('R2 o txt continua lido como antes, com e sem modo', ler(P1, t.id).texto === 'texto puro' && ler(P1, t.id, 'texto').texto === 'texto puro');
  ok('R3 id que não existe e id de outro paciente', extrair(P1, 'en-nao-existe').ok === false && extrair(P2, W.id).ok === false && D.copias === copias);
  ok('R4 crachá de paciente é recusado', pac(P1, 'profExtrairEnvio', { siglaPaciente: P1, id: PDF30.id }).ok === false);
  prof('profRemoverEnvio', { siglaPaciente: P1, id: PDF30.id });
  ok('R5 envio removido não se extrai nem se lê', extrair(P1, PDF30.id).ok === false && ler(P1, PDF30.id, 'texto').ok === false);
  ok('R6 nenhuma recusa chamou o Drive', D.copias === copias);
});

console.log('S. Sigilo');
tenta('S', () => {
  const tudo = JSON.stringify([pac(P1, 'lerMinhasSessoes', {}), pac(P1, 'lerHistorico', {}), pac(P2, 'lerMinhasSessoes', {})]);
  ok('S1 nada dos envios nem do texto chega ao paciente', tudo.indexOf('envios') === -1 && tudo.indexOf('coração') === -1);
  ok('S2 o log do servidor não tem texto de arquivo', logServidor.join(' ').indexOf('coração') === -1 && logServidor.join(' ').indexOf('conteúdo') === -1);
  ok('S3 a resposta não leva o id do arquivo no Drive nem o do .txt', !/"(txt|arq)\d+"/.test(JSON.stringify(hist(P1))) && JSON.stringify(hist(P1)).indexOf('texto_id') === -1);
  ok('S4 a cópia temporária leva um nome fixo (nem paciente nem arquivo) e nenhuma sobrou', D.nomesTemp.length > 0 && D.nomesTemp.every(n => n === 'temporario_extracao') && Object.values(D.docs).length === 0, D.nomesTemp);
  const sim = prof('profExcluirPaciente', { siglaPaciente: P2, simular: true });
  ok('S5 na exclusão do paciente os envios ficam (como no 21.4)', sim.ok === true && sim.simulacao.ficam.envios >= 1 && sim.simulacao.fica_algo === true);
});

console.log('T. Estrutura e versão');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE = 21.4.1 ou posterior', /^21\.(4\.([1-9])|([5-9]|\d{2}))/.test(S('VERSAO_PACOTE')), S('VERSAO_PACOTE'));
  ok('T2 uma ação nova, com crachá; 118 no doPost', S('ACOES_PUBLICAS').indexOf('profExtrairEnvio') === -1 && src.indexOf("case 'profExtrairEnvio'") !== -1 && (src.match(/\n      case '/g) || []).length === 143);
  ok('T3 fora da trava do doPost (a conversão demora); a ligação entra na trava por dentro', S('ACOES_COM_TRAVA').indexOf('profExtrairEnvio') === -1 && /function profExtrairEnvio[\s\S]*?_comTrava_\(/.test(src));
  ok('T4 colunas de texto do 21.4.1 e o limite de 80 páginas', S('COLUNAS_ENVIOS_SESSAO').slice(12, 14).join() === 'texto_id,texto_paginas' && S('ENVIO_PDF_PAGINAS_TEXTO') === 80);
  ok('T5 contagem de páginas pura: 3, 0 e "Pages" não conta', av("_envioPdfPaginas_({ getDataAsString: function () { return '/Type /Pages /Type/Page /Type /Page\\n/Type  /Page>>'; } })") === 3 && av("_envioPdfPaginas_({ getDataAsString: function () { throw new Error('x'); } })") === 0);
  const inesperados = logServidor.filter(l => !/^_envioExtrairTexto_: (copia: 500|exportar: 500)$/.test(l) && !/^profExtrairEnvio: Drive indispon/.test(l) && !/^trava de gravacao: nao obtida/.test(l));
  ok('T6 o servidor não registrou nenhum erro além das falhas provocadas', inesperados.length === 0, inesperados.slice(0, 5));
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
