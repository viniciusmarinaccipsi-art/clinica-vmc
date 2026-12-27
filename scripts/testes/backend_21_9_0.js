/* Pacote 21.9.0 (OS-5) — Mapas Terapêuticos:
   Prova determinística de backend:
   - A: Baseline (VERSAO_PACOTE === '21.9.0', 146 ações no doPost, 12 abas em _loteProntuario_,
        QDR_CATALOGO_MODELOS.cinco_ps.nome === 'Formulação dos 5 Ps', quadro_livre === 'Mapa Livre Colaborativo');
   - B: As 5 topologias distintas (_qdrCalcularLayoutDeterministico_):
        1) mapa_clinico (hub elipse central + satélites radiais em 1 e 2 anéis),
        2) temas_sessao (colunas alinhadas + síntese centralizada),
        3) ciclo_manutencao (anel circular fechado para 2, 4, 6, 8 e 12 blocos, sem OBS-20 / "Onde quebrar o ciclo"),
        4) cinco_ps (Problema no centro geométrico cercado pelos 4 quadrantes fixos),
        5) abc (fluxo horizontal A -> B -> C com y(A) === y(B) === y(C) e x crescente + Função abaixo);
   - C: Anti-sobreposição universal (_qdrResolverColisoesBlocos_): zero colisão (gap >= 28px >= 24px) e
        zero coordenada cortada (x >= 28, y >= 28) de 1 até 15 blocos em TODOS os 15 modelos diagrama/hibrido/quadro_livre
        (225 combinações) + teste adversarial com 15 blocos empilhados em (-50, -50) com ancoraId;
   - D: profGerarQuadroIa (Apontamento #1: ciclo_manutencao sem automonitoramento e sem "Onde quebrar o ciclo",
        fechamento circular de arestas, exclusão 100% de blocos Privada, zero nome próprio LGPD), trava revisao_pendente
        e 3 estados D1 (privado, consultar, preencher) com blindagem KEEP-03 em salvarMeuQuadro.
   Uso: node scripts/testes/backend_21_9_0.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-24T10:00:00-03:00').getTime();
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
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 500) : ''));
  }
}
function tenta(bloco, fn) {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
const logServidor = [];
console.error = (...a) => logServidor.push(a.join(' '));
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, celula, linhaDe, abaPac, cab, ctrl, sProf, hashProf, planilhaDe, FILES })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
S("PROPS.GEMINI_API_KEY = 'AIza-chave-teste-mapas-2190';");

const chamadasIa = [];
let mockSaidaIa = null;
global.UrlFetchApp = {
  fetch: (url, opts) => {
    const corpo = opts && opts.payload ? JSON.parse(opts.payload) : {};
    const inst = (corpo.systemInstruction && corpo.systemInstruction.parts && corpo.systemInstruction.parts[0] && corpo.systemInstruction.parts[0].text) || '';
    const usrTxt = (corpo.contents && corpo.contents[0] && corpo.contents[0].parts && corpo.contents[0].parts[0] && corpo.contents[0].parts[0].text) || '{}';
    let usr = {};
    try { usr = JSON.parse(usrTxt); } catch (e) {}
    chamadasIa.push({ url: String(url), inst, usr, headers: (opts && opts.headers) || {} });
    const respObj = typeof mockSaidaIa === 'function' ? mockSaidaIa(usr) : (mockSaidaIa || {
      titulo: 'Ciclo mantenedor da sessão',
      foco_terapeutico: 'Mapeamento circular dos elos mantenedores.',
      orientacao_paciente: 'Revise os elos observados em sessão.',
      blocos: [
        { id: 'b1', categoria: 'gatilho', titulo: 'Demanda urgente', conteudo: 'Pedido inesperado no fim do expediente.' },
        { id: 'b2', categoria: 'pensamento', titulo: 'Vou decepcionar se recusar', conteudo: 'Receio de avaliação negativa.' },
        { id: 'b3', categoria: 'emocao', titulo: 'Aperto no peito e ansiedade', conteudo: 'Tensão muscular elevada.' },
        { id: 'b4', categoria: 'comportamento', titulo: 'Assumir tarefa extra à noite', conteudo: 'Adiamento do descanso.' },
        { id: 'b5', categoria: 'consequencia', titulo: 'Alívio curto e exaustão', conteudo: 'Cansaço maior no dia seguinte.' },
        { id: 'b6', categoria: 'estrategia', titulo: 'Onde quebrar o ciclo', conteudo: 'Bloco indevido que deve ser filtrado.' }
      ],
      arestas: [
        { de: 'b1', para: 'b2', rotulo: 'Ativa' },
        { de: 'b2', para: 'b3', rotulo: 'Intensifica' },
        { de: 'b3', para: 'b4', rotulo: 'Leva a' },
        { de: 'b4', para: 'b5', rotulo: 'Gera' }
      ]
    });
    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(respObj) }] } }] }),
      getHeaders: () => ({})
    };
  }
};

function gapEntreBlocos(a, b) {
  const gapX = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const gapY = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  if (gapX === 0 && gapY === 0) {
    const ovX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const ovY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return -Math.min(ovX, ovY);
  }
  return Math.max(gapX, gapY);
}

function inspecionarGeometria(blocos) {
  let minGap = Infinity;
  let minX = Infinity, minY = Infinity;
  let parPior = null;
  for (let i = 0; i < blocos.length; i++) {
    const bi = blocos[i];
    if (bi.x < minX) minX = bi.x;
    if (bi.y < minY) minY = bi.y;
    for (let j = i + 1; j < blocos.length; j++) {
      const g = gapEntreBlocos(bi, blocos[j]);
      if (g < minGap) { minGap = g; parPior = [bi.id, blocos[j].id, g]; }
    }
  }
  return { minGap: blocos.length <= 1 ? 999 : minGap, minX, minY, parPior };
}

console.log('\nA. Baseline Pacote 21.9.0 (OS-5)');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const cat = S('QDR_CATALOGO_MODELOS');
  ok('A1 VERSAO_PACOTE >= 21.9.0, 146 ações no doPost e 12 abas em _loteProntuario_() preservadas',
    /^(21\.(9\.\d+|\d{2}\.\d+)|2[2-9]\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 146 &&
    S('_loteProntuario_()').length === 12);
  ok('A2 Formulação dos 5 Ps e Mapa Livre Colaborativo nomeados com precisão no catálogo',
    cat.cinco_ps.nome === 'Formulação dos 5 Ps' &&
    cat.quadro_livre.nome === 'Mapa Livre Colaborativo' &&
    Object.keys(cat).filter(k => k !== 'quadro_livre').length === 21);
});

console.log('\nB. Prova Geométrica das 5 Topologias Distintas');
tenta('B', () => {
  // 1) mapa_clinico: hub central elipse + satélites radiais (5 blocos e 12 blocos em 2 anéis)
  const blMapa5 = [
    { id: 'h1', categoria: 'narrativa', titulo: 'Eixo central' },
    { id: 's1', categoria: 'crenca', titulo: 'Crença 1' },
    { id: 's2', categoria: 'estrategia', titulo: 'Estratégia 1' },
    { id: 's3', categoria: 'necessidade', titulo: 'Limite 1' },
    { id: 's4', categoria: 'valor', titulo: 'Valor 1' }
  ];
  S('_qdrCalcularLayoutDeterministico_')('mapa_clinico', blMapa5, []);
  const hub5 = blMapa5[0];
  const sats5 = blMapa5.slice(1);
  const cxHub5 = hub5.x + hub5.w / 2, cyHub5 = hub5.y + hub5.h / 2;
  const medCxSats5 = sats5.reduce((ac, b) => ac + (b.x + b.w / 2), 0) / sats5.length;
  const medCySats5 = sats5.reduce((ac, b) => ac + (b.y + b.h / 2), 0) / sats5.length;
  const geoM5 = inspecionarGeometria(blMapa5);
  ok('B1 mapa_clinico (5 blocos): hub elipse centralizado no baricentro dos satélites radiais sem colisão',
    hub5.forma === 'elipse' &&
    Math.abs(cxHub5 - medCxSats5) <= 2 &&
    Math.abs(cyHub5 - medCySats5) <= 2 &&
    geoM5.minGap >= 28 && geoM5.minX >= 28 && geoM5.minY >= 28,
    { cxHub5, medCxSats5, cyHub5, medCySats5, geoM5 });

  const blMapa12 = Array.from({ length: 12 }, (_, i) => ({
    id: 'm' + (i + 1), categoria: i === 0 ? 'narrativa' : 'estrategia', titulo: 'Nó ' + (i + 1)
  }));
  S('_qdrCalcularLayoutDeterministico_')('mapa_clinico', blMapa12, []);
  const geoM12 = inspecionarGeometria(blMapa12);
  const dists12 = blMapa12.slice(1).map(s => Math.hypot((s.x + s.w / 2) - (blMapa12[0].x + blMapa12[0].w / 2), (s.y + s.h / 2) - (blMapa12[0].y + blMapa12[0].h / 2)));
  ok('B2 mapa_clinico (12 blocos): 2 anéis concêntricos defasados ao redor do hub com zero colisão',
    Math.max(...dists12) - Math.min(...dists12) > 180 &&
    geoM12.minGap >= 28 && geoM12.minX >= 28 && geoM12.minY >= 28, geoM12);

  // 2) temas_sessao: 3 blocos padrão (2 colunas no topo + Próximos passos centralizado abaixo) e 4 blocos
  const blTemas3 = [
    { id: 't1', categoria: 'narrativa', titulo: 'Tema 1 da sessão' },
    { id: 't2', categoria: 'narrativa', titulo: 'Tema 2 da sessão' },
    { id: 't3', categoria: 'valor', titulo: 'Próximos passos combinados' }
  ];
  S('_qdrCalcularLayoutDeterministico_')('temas_sessao', blTemas3, []);
  const geoT3 = inspecionarGeometria(blTemas3);
  ok('B3a temas_sessao (3 blocos padrão ACHADO-02): b1.y === b2.y no topo e b3 (Próximos passos) centralizado na linha inferior sem cruzamento',
    blTemas3[0].y === blTemas3[1].y &&
    blTemas3[0].x < blTemas3[1].x &&
    blTemas3[2].y > blTemas3[0].y + blTemas3[0].h &&
    Math.abs((blTemas3[2].x + blTemas3[2].w / 2) - ((blTemas3[0].x + blTemas3[1].x + blTemas3[1].w) / 2)) <= 2 &&
    geoT3.minGap >= 28, { blTemas3, geoT3 });

  const blTemas4 = [
    { id: 't1', categoria: 'narrativa', titulo: 'Tema 1' },
    { id: 't2', categoria: 'narrativa', titulo: 'Tema 2' },
    { id: 't3', categoria: 'narrativa', titulo: 'Tema 3' },
    { id: 't4', categoria: 'valor', titulo: 'Próximos passos combinados' }
  ];
  S('_qdrCalcularLayoutDeterministico_')('temas_sessao', blTemas4, []);
  const geoT4 = inspecionarGeometria(blTemas4);
  ok('B3b temas_sessao (4 blocos): 3 colunas alinhadas no topo (mesmo y, x crescente) e bloco Próximos passos centralizado abaixo',
    blTemas4[0].y === blTemas4[1].y && blTemas4[1].y === blTemas4[2].y &&
    blTemas4[0].x < blTemas4[1].x && blTemas4[1].x < blTemas4[2].x &&
    blTemas4[3].y > blTemas4[0].y + blTemas4[0].h &&
    Math.abs((blTemas4[3].x + blTemas4[3].w / 2) - (blTemas4[1].x + blTemas4[1].w / 2)) <= 2 &&
    geoT4.minGap >= 28, { blTemas4, geoT4 });

  // 3) ciclo_manutencao: anel circular fechado para 4, 6, 8 e 12 blocos
  const tamanhosCiclo = [2, 4, 6, 8, 12];
  let todosCiclosOk = true;
  let detCiclo = null;
  tamanhosCiclo.forEach(n => {
    const blC = Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), categoria: 'etapa', titulo: 'Elo ' + (i + 1) }));
    S('_qdrCalcularLayoutDeterministico_')('ciclo_manutencao', blC, []);
    const g = inspecionarGeometria(blC);
    const cx = blC.reduce((a, b) => a + b.x + b.w / 2, 0) / n;
    const cy = blC.reduce((a, b) => a + b.y + b.h / 2, 0) / n;
    // Verifica que o elo 0 fica no topo (menor y) e todos estão na borda do anel (longe do centro)
    const minR = Math.min(...blC.map(b => Math.hypot((b.x + b.w / 2) - cx, (b.y + b.h / 2) - cy)));
    const topoMenorY = blC[0].y <= Math.min(...blC.map(b => b.y)) + 2;
    if (g.minGap < 28 || g.minX < 28 || g.minY < 28 || minR < 140 || !topoMenorY) {
      todosCiclosOk = false;
      detCiclo = { n, g, minR, topoMenorY };
    }
  });
  ok('B4 ciclo_manutencao (KEEP-04): topologia circular fechada limpa para 2, 4, 6, 8 e 12 elos sem sobreposição',
    todosCiclosOk, detCiclo);

  // 4) cinco_ps: Problema central cercado pelos 4 quadrantes
  const bl5Ps = [
    { id: 'p1', categoria: 'predisponente', titulo: 'Fatores predisponentes' },
    { id: 'p2', categoria: 'problema', titulo: 'Problema atual' },
    { id: 'p3', categoria: 'protetor', titulo: 'Fatores protetores e forças' },
    { id: 'p4', categoria: 'precipitante', titulo: 'Fatores precipitantes' },
    { id: 'p5', categoria: 'perpetuador', titulo: 'Fatores perpetuadores' }
  ];
  S('_qdrCalcularLayoutDeterministico_')('cinco_ps', bl5Ps, []);
  const m5 = {};
  bl5Ps.forEach(b => { m5[b.categoria] = b; });
  const g5 = inspecionarGeometria(bl5Ps);
  const cxProb = m5.problema.x + m5.problema.w / 2, cyProb = m5.problema.y + m5.problema.h / 2;
  ok('B5 cinco_ps: Problema atual no centro geométrico exato cercado por SE=predisponente, SD=precipitante, IE=perpetuador e ID=protetor',
    m5.predisponente.x + m5.predisponente.w < m5.problema.x &&
    m5.precipitante.x > m5.problema.x + m5.problema.w &&
    m5.predisponente.y < m5.problema.y && m5.precipitante.y === m5.predisponente.y &&
    m5.perpetuador.y > m5.problema.y && m5.protetor.y === m5.perpetuador.y &&
    m5.perpetuador.x === m5.predisponente.x && m5.protetor.x === m5.precipitante.x &&
    Math.abs(cxProb - ((m5.predisponente.x + m5.predisponente.w / 2 + m5.precipitante.x + m5.precipitante.w / 2) / 2)) <= 2 &&
    Math.abs(cyProb - ((m5.predisponente.y + m5.predisponente.h / 2 + m5.perpetuador.y + m5.perpetuador.h / 2) / 2)) <= 2 &&
    g5.minGap >= 28, { m5, g5 });

  // 5) abc: y(A) === y(B) === y(C) crescentes em x e Função abaixo
  const blAbc = [
    { id: 'a1', categoria: 'antecedente', titulo: 'A — Antecedentes e contexto' },
    { id: 'a2', categoria: 'comportamento', titulo: 'B — Comportamento observado' },
    { id: 'a3', categoria: 'consequencia', titulo: 'C — Consequências' },
    { id: 'a4', categoria: 'estrategia', titulo: 'Função e alternativa funcional' }
  ];
  S('_qdrCalcularLayoutDeterministico_')('abc', blAbc, []);
  const gAbc = inspecionarGeometria(blAbc);
  ok('B6 abc (KEEP-05): y(A) === y(B) === y(C) com x(A) < x(B) < x(C) e Função centralizada abaixo',
    blAbc[0].y === blAbc[1].y && blAbc[1].y === blAbc[2].y &&
    blAbc[0].x < blAbc[1].x && blAbc[1].x < blAbc[2].x &&
    blAbc[3].y >= blAbc[0].y + blAbc[0].h + 28 &&
    Math.abs((blAbc[3].x + blAbc[3].w / 2) - (blAbc[1].x + blAbc[1].w / 2)) <= 2 &&
    gAbc.minGap >= 28, { blAbc, gAbc });
});

console.log('\nC. Anti-Sobreposição Exaustiva (1..15 blocos × 15 modelos diagrama/híbrido/livre = 225 cenários)');
tenta('C', () => {
  const cat = S('QDR_CATALOGO_MODELOS');
  const modelosCanvas = Object.keys(cat).filter(k => cat[k].tipo === 'diagrama' || cat[k].tipo === 'hibrido');
  let falhouAlgum = null;
  let totalCombinacoes = 0;
  modelosCanvas.forEach(mod => {
    for (let qtd = 1; qtd <= 15; qtd++) {
      totalCombinacoes++;
      const lista = Array.from({ length: qtd }, (_, i) => ({
        id: 'n' + (i + 1),
        categoria: i === 0 ? 'narrativa' : 'etapa',
        titulo: 'Ponto ' + (i + 1)
      }));
      S('_qdrCalcularLayoutDeterministico_')(mod, lista, []);
      const g = inspecionarGeometria(lista);
      if (g.minGap < 24 || g.minX < 24 || g.minY < 24) {
        falhouAlgum = { mod, qtd, g };
      }
    }
  });
  ok('C1 225/225 combinações (15 modelos × 1..15 blocos) com gap >= 24px e coordenadas >= 24px',
    totalCombinacoes === 225 && falhouAlgum === null, falhouAlgum);

  // Adversarial: 15 blocos todos empilhados em (-40, -40) com âncora b7
  const empilhados = Array.from({ length: 15 }, (_, i) => ({
    id: 'emp' + (i + 1), x: -40, y: -40, w: 260, h: 150
  }));
  S('_qdrResolverColisoesBlocos_')(empilhados, { gap: 28, ancoraId: 'emp7' });
  const gEmp = inspecionarGeometria(empilhados);
  ok('C2 _qdrResolverColisoesBlocos_ separa 15 blocos colapsados em (-40, -40) garantindo gap >= 28px e x,y >= 28px',
    gEmp.minGap >= 28 && gEmp.minX >= 28 && gEmp.minY >= 28, gEmp);

  // ACHADO-03: 5 e 10 blocos empilhados no teto (3600, 3600) + caso extremo (28,28)+(3600,3600) + paridade 1:1 com index-dev.html
  const htmlIdx = fs.readFileSync(path.join(__dirname, '..', '..', 'index-dev.html'), 'utf8').replace(/\r\n/g, '\n');
  const iniFnCli = htmlIdx.indexOf('function qdrResolverColisoesBlocos_(');
  const fimFnCli = htmlIdx.indexOf('\nfunction qdrRascChave_(', iniFnCli);
  const cliMotor = new Function(htmlIdx.slice(iniFnCli, fimFnCli) + '\nreturn { resolver: qdrResolverColisoesBlocos_, layout: qdrCalcularLayoutDeterministico_ };')();

  const teto5Srv = Array.from({ length: 5 }, (_, i) => ({ id: 'z' + (i + 1), x: 3600, y: 3600, w: 260, h: 150 }));
  const teto5Cli = JSON.parse(JSON.stringify(teto5Srv));
  S('_qdrResolverColisoesBlocos_')(teto5Srv, { gap: 28 });
  cliMotor.resolver(teto5Cli, { gap: 28 });
  const gTeto5 = inspecionarGeometria(teto5Srv);
  const max5 = Math.max(...teto5Srv.map(b => Math.max(b.x, b.y)));

  const teto10Srv = Array.from({ length: 10 }, (_, i) => ({ id: 't' + (i + 1), x: 3600, y: 3600, w: 260, h: 150 }));
  const teto10Cli = JSON.parse(JSON.stringify(teto10Srv));
  S('_qdrResolverColisoesBlocos_')(teto10Srv, { gap: 28, ancoraId: 't3' });
  cliMotor.resolver(teto10Cli, { gap: 28, ancoraId: 't3' });
  const gTeto10 = inspecionarGeometria(teto10Srv);
  const max10 = Math.max(...teto10Srv.map(b => Math.max(b.x, b.y)));

  const tetoExtSrv = [{ id: 'e0', x: 28, y: 28, w: 260, h: 150 }].concat(
    Array.from({ length: 5 }, (_, i) => ({ id: 'e' + (i + 1), x: 3600, y: 3600, w: 260, h: 150 }))
  );
  const tetoExtCli = JSON.parse(JSON.stringify(tetoExtSrv));
  S('_qdrResolverColisoesBlocos_')(tetoExtSrv, { gap: 28 });
  cliMotor.resolver(tetoExtCli, { gap: 28 });
  const gTetoExt = inspecionarGeometria(tetoExtSrv);
  const maxExt = Math.max(...tetoExtSrv.map(b => Math.max(b.x, b.y)));

  ok('C3 ACHADO-03: 5 e 10 blocos empilhados em (3600, 3600) (e span extremo 28..3600) mantêm minGap >= 28px e 28 <= x,y <= 3600',
    gTeto5.minGap >= 28 && gTeto5.minX >= 28 && gTeto5.minY >= 28 && max5 <= 3600 &&
    gTeto10.minGap >= 28 && gTeto10.minX >= 28 && gTeto10.minY >= 28 && max10 <= 3600 &&
    gTetoExt.minGap >= 28 && gTetoExt.minX >= 28 && gTetoExt.minY >= 28 && maxExt <= 3600,
    { gTeto5, max5, gTeto10, max10, gTetoExt, maxExt });

  let paridade1a1 = JSON.stringify(teto5Srv) === JSON.stringify(teto5Cli) &&
    JSON.stringify(teto10Srv) === JSON.stringify(teto10Cli) &&
    JSON.stringify(tetoExtSrv) === JSON.stringify(tetoExtCli);
  ['mapa_clinico', 'temas_sessao', 'ciclo_manutencao', 'cinco_ps', 'abc', 'como_ansiedade_funciona'].forEach(mod => {
    for (const qtd of [3, 4, 6]) {
      const a = Array.from({ length: qtd }, (_, i) => ({
        id: 'p' + (i + 1),
        categoria: i === qtd - 1 && mod === 'temas_sessao' ? 'valor' : (i === 0 ? 'narrativa' : 'etapa'),
        titulo: i === qtd - 1 && mod === 'temas_sessao' ? 'Próximos passos combinados' : ('Ponto ' + (i + 1))
      }));
      const b = JSON.parse(JSON.stringify(a));
      S('_qdrCalcularLayoutDeterministico_')(mod, a, []);
      cliMotor.layout(mod, b, []);
      if (JSON.stringify(a) !== JSON.stringify(b)) paridade1a1 = false;
    }
  });
  ok('C4 Paridade geométrica 1:1 literal entre Código.js e index-dev.html em solver e 5+ topologias', paridade1a1 === true);
});

console.log('\nD. profGerarQuadroIa (Apontamento #1: ciclo_manutencao sem OBS-20), Privada e 3 Estados D1');
tenta('D', () => {
  const tokProf = h.cracha('profissional', 'NP', h.sProf.profissional_id, h.hashProf);
  const P1 = h.novoPaciente('Camila Mapas Teste', 'camila.mapas@exemplo.test');
  const tokPac1 = h.cracha('paciente', P1, h.sProf.profissional_id, h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', P1), 'senha_hash'));
  const uid = p => (p || 'id') + '-' + crypto.randomUUID().slice(0, 12);

  h.post({
    acao: 'profSalvarSessao', token: tokProf,
    dados: { id: 'ses-2190-01', sigla: P1, data: '2026-12-23', hora: '15:00', duracao_min: 50, modalidade: 'online' }
  });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-2190-01', situacao: 'realizada' });

  // Insere 1 registro de Automonitoramento na janela para provar que ciclo_manutencao NÃO o puxa
  S(`(function () {
    var pl = planilhaDe('${P1}');
    var abaA = pl.getSheetByName(ABA_AUTOMONITORAMENTO);
    var cabA = abaA.getRange(1, 1, 1, abaA.getLastColumn()).getValues()[0];
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-23T14:00:00Z', data_registro: '2026-12-23', hora_registro: '11:00',
      humor_nivel: '2', neg_preenchido: 'sim', pos_preenchido: 'nao',
      neg_sit_o_que: 'REGISTRO_AUTO_EXTERNO_NAO_PUXAR_NO_CICLO'
    });
  })()`);

  h.post({
    acao: 'profSalvarNotas', token: tokProf, siglaPaciente: P1,
    dados: {
      sessao_id: 'ses-2190-01', base: '', id_envio: uid('nt'), modelo: 'TCC',
      blocos: [
        { k: 'summary', t: 'Síntese', h: '<p>Trabalhamos o ciclo entre assumir tarefas extras e exaustão.</p>', p: false },
        { k: 'priv', t: 'Nota interna', h: '<p>SEGREDO_PRIVADO_2190_JAMAIS_VAZAR</p>', p: true }
      ]
    }
  });

  chamadasIa.length = 0;
  const rIaCiclo = h.post({
    acao: 'profGerarQuadroIa', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: uid('iaciclo'), sessao_id: 'ses-2190-01', modelo: 'ciclo_manutencao', modo: 'agora' }
  });
  const callCiclo = chamadasIa[0];
  const rawCallCiclo = JSON.stringify(callCiclo.usr);
  const gCicloIa = inspecionarGeometria(rIaCiclo.doc.blocos);
  const temFechoAnel = rIaCiclo.doc.arestas.some(a => a.de === 'b5' && a.para === 'b1');

  ok('D1 Apontamento #1: profGerarQuadroIa(ciclo_manutencao) NÃO puxa automonitoramento, remove "Onde quebrar o ciclo", fecha anel b5->b1 e exclui Privada + nome civil',
    rIaCiclo.ok === true &&
    !('automonitoramento' in callCiclo.usr) &&
    rawCallCiclo.indexOf('REGISTRO_AUTO_EXTERNO_NAO_PUXAR_NO_CICLO') === -1 &&
    rawCallCiclo.indexOf('SEGREDO_PRIVADO_2190_JAMAIS_VAZAR') === -1 &&
    rawCallCiclo.indexOf('Camila Mapas Teste') === -1 &&
    rIaCiclo.doc.blocos.length === 5 &&
    rIaCiclo.doc.blocos.every(b => !/onde quebrar o ciclo/i.test(b.titulo)) &&
    temFechoAnel &&
    gCicloIa.minGap >= 28 &&
    rIaCiclo.quadro.acesso_paciente === 'privado' &&
    rIaCiclo.quadro.revisao_ia === 'pendente',
    { usr: callCiclo.usr, blocos: rIaCiclo.doc.blocos, arestas: rIaCiclo.doc.arestas });

  const qid = rIaCiclo.quadro.id;
  const blqSemRev = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'acesso', id: qid, id_envio: uid('blq'), revisao_base: 1, acesso_paciente: 'preencher' }
  });
  ok('D2 D1 estado Privado + A revisar bloqueia liberação ao paciente até confirmação de revisão',
    blqSemRev.ok === false && blqSemRev.codigo === 'revisao_pendente');

  // Confirma revisão e coloca em Leitura ('consultar')
  const rLeitura = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'revisar', id: qid, id_envio: uid('rev'), revisao_base: 1, acesso_paciente: 'consultar' }
  });
  const pacListaLeitura = h.post({ acao: 'lerMeusQuadros', token: tokPac1 });
  const pacTentativaGravar = h.post({
    acao: 'salvarMeuQuadro', token: tokPac1,
    dados: { id: qid, id_envio: uid('tent'), revisao_base: 1, doc: { respostas_blocos: [{ id: 'b1', resposta_pac: 'Tentativa' }] } }
  });
  ok('D3 D1 estado Leitura (consultar): paciente lê o mapa mas qualquer tentativa de escrita é recusada',
    rLeitura.ok && pacListaLeitura.quadros.length === 1 &&
    pacTentativaGravar.ok === false && pacTentativaGravar.codigo === 'quadro_fechado');

  // Muda para Colaborativo ('preencher') e paciente envia contribuição tentando adulterar texto_prof
  const rColab = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'acesso', id: qid, id_envio: uid('colab'), revisao_base: rLeitura.quadro.revisao, acesso_paciente: 'preencher' }
  });
  const rEnvPac = h.post({
    acao: 'salvarMeuQuadro', token: tokPac1,
    dados: {
      id: qid, id_envio: uid('envp'), revisao_base: rColab.quadro.revisao,
      doc: {
        blocos: [{ id: 'b1', titulo: 'TENTATIVA_HACK', texto_prof: 'APAGAR_TERAPEUTA', resposta_pac: 'Notei esse gatilho na terça-feira.' }],
        arestas: []
      }
    }
  });
  const posColab = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: qid });
  ok('D4 D1 estado Colaborativo (preencher): contribuição do paciente salva sem alterar textos, títulos nem arestas do terapeuta (KEEP-03)',
    rColab.ok && rEnvPac.ok &&
    posColab.doc.blocos[0].titulo === 'Demanda urgente' &&
    posColab.doc.blocos[0].texto_prof === 'Pedido inesperado no fim do expediente.' &&
    posColab.doc.blocos[0].resposta_pac === 'Notei esse gatilho na terça-feira.' &&
    posColab.doc.arestas.length === 5 &&
    !!posColab.doc.snapshot_antes_paciente);

  ok('D5 zero erro inesperado no console.error', logServidor.length === 0, logServidor);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
