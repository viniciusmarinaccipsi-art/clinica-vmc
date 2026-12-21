/* Pacote 21.7 (Onda 2B) — Quadros e Materiais Terapêuticos Colaborativos.
   Prova integral das 7 travas técnicas e clínicas:
   - A: Estrutura (VERSAO_PACOTE 21.7, 143 ações, 12 abas em _loteProntuario_, 20 modelos + quadro_livre,
        aba leve Quadros_Clinicos sem JSON bruto em célula + arquivo JSON privado no Drive, idempotência e revisao_base);
   - B: IA (Gerar agora e Batch -50% `quadro_ia`) nascendo em 'privado' + 'pendente' ("A revisar"), bloqueio de liberação
        antes da revisão, exclusão estrita de blocos `Privada` das Notas e fronteira ética CFP (sem CID/DSM nem medicação);
   - C: Blindagem de autoria no servidor (`salvarMeuQuadro` preserva 100% da estrutura/textos/arestas/células do profissional,
        força `autoria: 'paciente'`, captura `snapshot_antes_paciente` antes da 1ª resposta, e suporta linhas tabulares + réguas 0-10 e 0-100);
   - D: Múltiplos quadros por sessão/paciente, Duplicar, Arquivar/Excluir bloqueando envios do paciente,
        integração com Plano de lembretes (`?ir=quadros` cumprido ao enviar e encerrado ao fechar quadros),
        isolamento multi-tenant e retenção legal CFP em `_excluirPlano_` (`ficam.quadros_clinicos` -> `fica_algo`). */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 17, 15, 0, 0).getTime(); // 17/12/2026 15:00 BRT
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
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 460) : ''));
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
const h = S('({ post, cracha, novoPaciente, celula, linhaDe, abaPac, cab, ctrl, sProf, hashProf, FILES })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
S("PROPS.GEMINI_API_KEY = 'AIza-chave-teste-quadros-217';");

let chamadasGemini = [];
let proximaRespostaGemini = () => ({
  status: 200,
  body: {
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            titulo: 'Ciclo de manutenção do adiamento em entregas',
            foco_terapeutico: 'Mapeamento colaborativo do ciclo entre autocrítica, adiamento e alívio momentâneo.',
            orientacao_paciente: 'Observe os cinco passos conversados hoje e registre exemplos da sua semana.',
            blocos: [
              { id: 'b1', categoria: 'gatilho', titulo: 'Prazo próximo de entrega', conteudo: 'Receber demanda complexa sem etapas divididas.' },
              { id: 'b2', categoria: 'pensamento', titulo: 'Receio de não estar à altura', conteudo: 'Expectativa de que qualquer falha invalida todo o esforço.' },
              { id: 'b3', categoria: 'emocao', titulo: 'Tensão e aperto no peito', conteudo: 'Desconforto físico e ansiedade elevada.' },
              { id: 'b4', categoria: 'comportamento', titulo: 'Trocar para tarefas secundárias', conteudo: 'Adiamento temporário da tarefa principal.' },
              { id: 'b5', categoria: 'consequencia', titulo: 'Alívio curto e acúmulo', conteudo: 'Redução momentânea da tensão seguida de maior urgência.' }
            ],
            arestas: [
              { de: 'b1', para: 'b2', rotulo: 'Ativa' },
              { de: 'b2', para: 'b3', rotulo: 'Intensifica' },
              { de: 'b3', para: 'b4', rotulo: 'Leva a' },
              { de: 'b4', para: 'b5', rotulo: 'Gera' },
              { de: 'b5', para: 'b1', rotulo: 'Realimenta' }
            ]
          })
        }]
      }
    }]
  }
});

let estadoBatchSimulado = 'JOB_STATE_RUNNING';
global.UrlFetchApp = {
  fetch: (url, opts) => {
    const u = String(url);
    chamadasGemini.push({ url: u, method: (opts && opts.method) || 'get', headers: (opts && opts.headers) || {}, body: (opts && opts.payload) || '' });
    if (u.indexOf(':batchGenerateContent') !== -1) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: 'batches/batch_qdr_217_abc', metadata: { state: 'JOB_STATE_PENDING' } }), getHeaders: () => ({}) };
    }
    if (u.indexOf('/batches/batch_qdr_217_abc') !== -1) {
      if ((opts && opts.method) === 'delete') return { getResponseCode: () => 200, getContentText: () => '{}', getHeaders: () => ({}) };
      if (estadoBatchSimulado !== 'JOB_STATE_SUCCEEDED') {
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: 'batches/batch_qdr_217_abc', metadata: { state: estadoBatchSimulado } }), getHeaders: () => ({}) };
      }
      const rOk = proximaRespostaGemini();
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({ name: 'batches/batch_qdr_217_abc', done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' }, response: { inlinedResponses: [{ response: rOk.body }] } }),
        getHeaders: () => ({})
      };
    }
    const r = proximaRespostaGemini();
    return { getResponseCode: () => r.status, getContentText: () => JSON.stringify(r.body), getHeaders: () => ({}) };
  }
};

const tokProf = h.cracha('profissional', 'NP', h.sProf.profissional_id, h.hashProf);
const P1 = h.novoPaciente('Helena Quadros Teste', 'helena.qdr@exemplo.test');
const tokPac1 = h.cracha('paciente', P1, h.sProf.profissional_id, h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', P1), 'senha_hash'));
const P2 = h.novoPaciente('Bruno Isolado Teste', 'bruno.qdr@exemplo.test');
const tokPac2 = h.cracha('paciente', P2, h.sProf.profissional_id, h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', P2), 'senha_hash'));

const uid = p => (p || 'env') + '-' + crypto.randomUUID().slice(0, 12);

// Cria uma sessão realizada para P1
const sesRes = h.post({
  acao: 'profSalvarSessao', token: tokProf,
  dados: { id: 'ses-qdr-01', sigla: P1, data: '2026-12-16', hora: '14:00', duracao_min: 50, modalidade: 'online' }
});
h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-qdr-01', situacao: 'realizada' });

console.log('\nA. Estrutura, 20 modelos + quadro_livre, JSON no Drive, idempotência e revisao_base (Travas 3 e 5)');
let quadroTabularId = '';
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const novas = ['profLerQuadro', 'profSalvarQuadro', 'profGerarQuadroIa', 'lerMeusQuadros', 'lerMeuQuadro', 'salvarMeuQuadro'];
  const cat = S('QDR_CATALOGO_MODELOS');
  const chavesCat = Object.keys(cat);
  const estruturados = chavesCat.filter(k => k !== 'quadro_livre');

  ok('A1 VERSAO_PACOTE >= 21.7, 143 ações no doPost, 12 abas em _loteProntuario_ e zero ação pública nova',
    /^21\.(7(\.\d+)?|[89]|\d{2})/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 146 &&
    S('_loteProntuario_()').length === 12 &&
    S('_loteProntuario_()').indexOf('Quadros_Clinicos') !== -1 &&
    novas.every(a => S('ACOES_PUBLICAS').indexOf(a) === -1 && src.indexOf("case '" + a + "'") !== -1));

  ok('A2 catálogo possui os 21 modelos estruturados com referência primária (incluindo grade_semanal) + quadro_livre (22 chaves)',
    estruturados.length === 21 &&
    ['analise_funcional_multi', 'insonia_3p', 'como_ansiedade_funciona', 'rede_apoio', 'rpd', 'escada_exposicao', 'balanca_decisao', 'ativacao_comportamental', 'resolucao_problemas', 'grade_semanal'].every(k => !!cat[k] && !!cat[k].ref) &&
    !!cat.quadro_livre, estruturados.length);

  const idEnvCriar = uid('criar');
  const docEscada = {
    titulo: '=1+1 Escada SUDS Apresentações',
    foco_terapeutico: 'Exposição gradual a falas em reunião sem comportamentos de segurança.',
    orientacao_paciente: 'Anote o SUDS máximo e final após cada prática.',
    blocos: [
      { id: 'b1', categoria: 'estrategia', titulo: 'Objetivo combinado', instrucao: 'Testar previsões temidas.', texto_prof: 'Texto original do psicólogo intocável.', tem_regua: true, regua_rotulo: 'Confiança inicial', regua_max: 10, regua_prof: 6, cor: 'indigo', forma: 'card', x: 40, y: 40, w: 300, h: 140 },
      { id: 'b2', categoria: 'necessidade', titulo: 'Sem atalhos de fuga', instrucao: 'Manter contato visual.', texto_prof: 'Evitar ler slides palavra por palavra.', cor: 'green', forma: 'card', x: 380, y: 40, w: 300, h: 140 }
    ],
    arestas: [{ id: 'a1', de: 'b1', para: 'b2', rotulo: 'Prática segura' }],
    colunas_tabela: [
      { id: 'degrau', titulo: 'Degrau', tipo: 'texto', quem: 'profissional' },
      { id: 'suds_prev', titulo: 'SUDS previsto (0-100)', tipo: 'regua_100', quem: 'ambos' },
      { id: 'suds_pico', titulo: 'SUDS pico (0-100)', tipo: 'regua_100', quem: 'paciente' },
      { id: 'suds_fim', titulo: 'SUDS final (0-100)', tipo: 'regua_100', quem: 'paciente' },
      { id: 'aprendizado', titulo: 'Aprendizado', tipo: 'texto', quem: 'paciente' }
    ],
    linhas: [
      { id: 'l1', autoria: 'profissional', celulas_prof: { degrau: 'Fazer 1 pergunta na reunião semanal', suds_prev: 65 }, celulas_pac: {} }
    ],
    reguas: [
      { id: 'rg1', rotulo: 'Disposição para praticar (0-10)', min: 0, max: 10, valor_prof: 7, valor_pac: null }
    ]
  };

  const rCriar = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'criar', id_envio: idEnvCriar, escopo: 'sessao', sessao_id: 'ses-qdr-01', modelo: 'escada_exposicao', titulo: docEscada.titulo, doc: docEscada }
  });
  quadroTabularId = rCriar.quadro && rCriar.quadro.id;
  const abaQ = h.ctrl.getSheetByName('Quadros_Clinicos');
  const arqIdDrive = abaQ ? h.celula(abaQ, 2, 'arquivo_json_id') : '';

  ok('A3 criação grava 19 colunas leves em texto literal na Controle, guarda JSON completo no Drive e não expõe arquivo_json_id ao cliente',
    sesRes.ok && rCriar.ok && !!quadroTabularId &&
    h.cab(abaQ).length === 19 &&
    typeof h.celula(abaQ, 2, 'titulo') === 'string' && h.celula(abaQ, 2, 'titulo') === '=1+1 Escada SUDS Apresentações' &&
    !!arqIdDrive && !!h.FILES[arqIdDrive] &&
    !('arquivo_json_id' in rCriar.quadro) &&
    rCriar.quadro.revisao === 1 && rCriar.quadro.acesso_paciente === 'privado');

  const rDup = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'criar', id_envio: idEnvCriar, escopo: 'sessao', sessao_id: 'ses-qdr-01', modelo: 'escada_exposicao', titulo: docEscada.titulo, doc: docEscada }
  });
  ok('A4 idempotência por id_envio: repetição devolve duplicado: true sem criar segunda linha',
    rDup.ok && rDup.duplicado === true && abaQ.getLastRow() === 2);

  const rSalvar2 = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'salvar', id: quadroTabularId, id_envio: uid('sv'), revisao_base: 1, doc: rCriar.doc }
  });
  const rConflito = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'salvar', id: quadroTabularId, id_envio: uid('sv-velho'), revisao_base: 1, titulo: 'Tentativa atrasada', doc: rCriar.doc }
  });
  ok('A5 controle otimista revisao_base: salvar incrementa revisão para 2 e base velha (1) é recusada com codigo: conflito',
    rSalvar2.ok && rSalvar2.quadro.revisao === 2 &&
    rConflito.ok === false && rConflito.codigo === 'conflito');
});

console.log('\nB. Trava "A revisar" na IA, sigilo de Notas Privada, fronteira ética CFP e Batch -50% (Trava 2 e Trava 4)');
let quadroIaId = '';
tenta('B', () => {
  // Salva notas com 1 bloco público e 1 bloco Privada na sessão ses-qdr-01
  const rNotas = h.post({
    acao: 'profSalvarNotas', token: tokProf, siglaPaciente: P1,
    dados: {
      sessao_id: 'ses-qdr-01', base: '', id_envio: uid('nt'), modelo: 'TCC',
      blocos: [
        { k: 'summary', t: 'Síntese', h: '<p>Relatou adiamento diante de relatórios complexos.</p>', p: false },
        { k: 'hipoteses_priv', t: 'Hipótese interna', h: '<p>SEGREDO_PRIVADO_BLOCO_998877 jamais enviar ao Gemini.</p>', p: true }
      ]
    }
  });

  chamadasGemini = [];
  const rIa = h.post({
    acao: 'profGerarQuadroIa', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: uid('ia1'), sessao_id: 'ses-qdr-01', modelo: 'ciclo_manutencao', modo: 'agora' }
  });
  quadroIaId = rIa.quadro && rIa.quadro.id;
  const corpoEnviado = chamadasGemini[0] ? String(chamadasGemini[0].body) : '';

  ok('B1 profGerarQuadroIa filtra blocos Privada das Notas, envia chave só no header x-goog-api-key e inclui travas éticas CFP (sem CID/DSM nem medicação)',
    rNotas.ok && rIa.ok && !!quadroIaId &&
    chamadasGemini.length === 1 &&
    chamadasGemini[0].url.indexOf('key=') === -1 &&
    chamadasGemini[0].headers['x-goog-api-key'] === 'AIza-chave-teste-quadros-217' &&
    corpoEnviado.indexOf('SEGREDO_PRIVADO_BLOCO_998877') === -1 &&
    corpoEnviado.indexOf('Relatou adiamento') !== -1 &&
    corpoEnviado.indexOf('CID-10') !== -1 &&
    corpoEnviado.indexOf('medicação psiquiátrica') !== -1);

  ok('B2 quadro gerado com IA nasce como novo quadro da sessão (sem sobrescrever o anterior), em acesso_paciente=privado e revisao_ia=pendente',
    quadroIaId !== quadroTabularId &&
    rIa.quadro.acesso_paciente === 'privado' &&
    rIa.quadro.revisao_ia === 'pendente' &&
    rIa.quadros_clinicos.length === 2);

  const rTentarLiberarSemRevisao = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'acesso', id: quadroIaId, id_envio: uid('ac-bloq'), revisao_base: 1, acesso_paciente: 'consultar' }
  });
  const lPacAntes = h.post({ acao: 'lerMeusQuadros', token: tokPac1 });
  ok('B3 servidor bloqueia disponibilização ao paciente antes da revisão (codigo: revisao_pendente) e paciente vê 0 quadros',
    rTentarLiberarSemRevisao.ok === false && rTentarLiberarSemRevisao.codigo === 'revisao_pendente' &&
    lPacAntes.ok && lPacAntes.quadros.length === 0);

  const rRevisarELiberar = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'revisar', id: quadroIaId, id_envio: uid('rev-ok'), revisao_base: 1, acesso_paciente: 'consultar' }
  });
  const lPacDepois = h.post({ acao: 'lerMeusQuadros', token: tokPac1 });
  ok('B4 após confirmar revisão profissional, quadro passa a revisao_ia=revisado e fica visível para consulta do paciente',
    rRevisarELiberar.ok && rRevisarELiberar.quadro.revisao_ia === 'revisado' &&
    rRevisarELiberar.quadro.acesso_paciente === 'consultar' &&
    lPacDepois.ok && lPacDepois.quadros.length === 1 && lPacDepois.quadros[0].id === quadroIaId);

  // Batch -50%
  estadoBatchSimulado = 'JOB_STATE_RUNNING';
  const rBatchSub = h.post({
    acao: 'profGerarQuadroIa', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: uid('iabatch'), sessao_id: 'ses-qdr-01', modelo: 'cinco_ps', modo: 'segundo_plano' }
  });
  estadoBatchSimulado = 'JOB_STATE_SUCCEEDED';
  const rBatchCol = h.post({
    acao: 'profConsultarBatchIA', token: tokProf, siglaPaciente: P1,
    dados: { sessao_id: 'ses-qdr-01', alvo: 'quadro_ia', job_id: rBatchSub.job_id, consumir: true }
  });
  ok('B5 modo segundo_plano (Batch -50% `quadro_ia`) registra na Fila_IA e ao concluir persiste 3º quadro privado + pendente na sessão',
    rBatchSub.ok && rBatchSub.estado === 'processando' &&
    rBatchCol.ok && rBatchCol.estado === 'pronto' &&
    rBatchCol.quadro.acesso_paciente === 'privado' &&
    rBatchCol.quadro.revisao_ia === 'pendente' &&
    rBatchCol.quadros_clinicos.length === 3);
});

console.log('\nC. Blindagem de autoria no servidor, snapshot antes da 1ª resposta, tabelas e réguas 0-10 / 0-100 (Trava 1 e Trava 3)');
tenta('C', () => {
  // Tentar salvar no quadro que está apenas em 'consultar' deve recusar
  const rSalvarSoConsulta = h.post({
    acao: 'salvarMeuQuadro', token: tokPac1,
    dados: { id: quadroIaId, id_envio: uid('pac-bloq'), revisao_base: 1, doc: { respostas_blocos: [{ id: 'b1', resposta_pac: 'Teste' }] } }
  });
  ok('C1 quadro em modo consultar recusa gravação do paciente com codigo: quadro_fechado',
    rSalvarSoConsulta.ok === false && rSalvarSoConsulta.codigo === 'quadro_fechado');

  // Libera quadroTabularId para 'preencher' e cria um lembrete ?ir=quadros
  const rLibPreencher = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'acesso', id: quadroTabularId, id_envio: uid('lib-pre'), revisao_base: 2, acesso_paciente: 'preencher' }
  });
  const rLem = h.post({
    acao: 'profSalvarLembrete', token: tokProf, siglaPaciente: P1,
    dados: { id: uid('lemqdr12'), tipo: 'quadros', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-17', hora: '09:00' }
  });

  // Paciente envia payload malicioso tentando adulterar texto_prof, título, apagar b2, falsificar autoria='profissional' e estourar réguas
  const rEnvPac1 = h.post({
    acao: 'salvarMeuQuadro', token: tokPac1,
    dados: {
      id: quadroTabularId,
      id_envio: uid('pac-env1'),
      revisao_base: 2,
      doc: {
        titulo: 'TÍTULO ADULTERADO PELO CLIENTE',
        blocos: [
          {
            id: 'b1',
            titulo: 'TÍTULO HACKEADO',
            texto_prof: 'TEXTO PROFISSIONAL APAGADO',
            autoria: 'profissional',
            resposta_pac: 'Consegui fazer a pergunta na reunião e percebi que ninguém riu.',
            regua_pac: 15 // acima de 10 -> deve fazer clamp para 10
          },
          {
            id: 'novo_bloco_pac',
            titulo: 'Minha observação extra',
            texto: 'Notei que respirar antes de falar ajudou muito.',
            autoria: 'profissional' // tentativa de falsificar autoria profissional!
          }
        ],
        arestas: [], // tentativa de apagar arestas do profissional!
        linhas: [
          {
            id: 'l1',
            autoria: 'profissional',
            celulas_prof: { degrau: 'TENTATIVA DE APAGAR DEGRAU', suds_prev: 0 },
            celulas_pac: { degrau: 'Tentativa em coluna só prof', suds_prev: 70, suds_pico: 145, suds_fim: 30, aprendizado: 'A ansiedade caiu pela metade em 4 minutos.' }
          },
          {
            id: 'linha_nova_pac',
            autoria: 'profissional', // tentativa de spoof!
            celulas_pac: { suds_prev: 50, suds_pico: 55, suds_fim: 20, aprendizado: 'Segunda prática espontânea à tarde.' }
          }
        ],
        reguas: [
          { id: 'rg1', rotulo: 'ADULTERADO', valor_prof: 0, valor_pac: 9 }
        ]
      }
    }
  });

  const lidoProf = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: quadroTabularId });
  const lidoPac = h.post({ acao: 'lerMeuQuadro', token: tokPac1, id: quadroTabularId });
  const docSalvo = lidoProf.doc;
  const b1 = docSalvo.blocos.find(b => b.id === 'b1');
  const b2 = docSalvo.blocos.find(b => b.id === 'b2');
  const bExtra = docSalvo.blocos.find(b => b.id === 'novo_bloco_pac');
  const l1 = docSalvo.linhas.find(l => l.id === 'l1');
  const lExtra = docSalvo.linhas.find(l => l.id === 'linha_nova_pac');

  ok('C2 blindagem absoluta de autoria: textos, títulos, bloco b2, arestas, coluna só-profissional e valores do psicólogo permanecem 100% intactos',
    rLibPreencher.ok && rLem.ok && rEnvPac1.ok && lidoProf.ok &&
    docSalvo.titulo === '=1+1 Escada SUDS Apresentações' &&
    b1.titulo === 'Objetivo combinado' &&
    b1.texto_prof === 'Texto original do psicólogo intocável.' &&
    b1.regua_prof === 6 &&
    !!b2 && b2.texto_prof === 'Evitar ler slides palavra por palavra.' &&
    docSalvo.arestas.length === 1 && docSalvo.arestas[0].rotulo === 'Prática segura' &&
    l1.celulas_prof.degrau === 'Fazer 1 pergunta na reunião semanal' &&
    l1.celulas_prof.suds_prev === 65 &&
    !('degrau' in (l1.celulas_pac || {})) &&
    docSalvo.reguas[0].valor_prof === 7);

  ok('C3 respostas do paciente gravadas com autoria="paciente" forçada pelo servidor e réguas 0-10 / 0-100 limitadas ao intervalo válido',
    b1.resposta_pac.indexOf('Consegui fazer a pergunta') !== -1 &&
    b1.regua_pac === 10 &&
    !!bExtra && bExtra.autoria === 'paciente' && bExtra.texto_prof === '' &&
    l1.celulas_pac.suds_pico === 100 && l1.celulas_pac.suds_fim === 30 &&
    !!lExtra && lExtra.autoria === 'paciente' && Object.keys(lExtra.celulas_prof).length === 0 &&
    docSalvo.reguas[0].valor_pac === 9);

  ok('C4 snapshot_antes_paciente é capturado antes da 1ª resposta do paciente no Drive e nunca é exposto na leitura do paciente',
    !!docSalvo.snapshot_antes_paciente &&
    docSalvo.snapshot_antes_paciente.revisao_antes_paciente === 2 &&
    docSalvo.snapshot_antes_paciente.blocos[0].resposta_pac === '' &&
    lidoPac.ok && !('snapshot_antes_paciente' in lidoPac.doc));

  // 2ª resposta do paciente não sobrescreve o snapshot original anterior à 1ª resposta!
  const rEnvPac2 = h.post({
    acao: 'salvarMeuQuadro', token: tokPac1,
    dados: {
      id: quadroTabularId, id_envio: uid('pac-env2'), revisao_base: 3,
      doc: { respostas_blocos: [{ id: 'b1', resposta_pac: 'Atualização após segunda reunião.', regua_pac: 8 }], linhas: docSalvo.linhas, reguas: [{ id: 'rg1', valor_pac: 10 }] }
    }
  });
  const lidoProf2 = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: quadroTabularId });
  const abaLem = h.ctrl.getSheetByName('Lembretes');
  ok('C5 2ª resposta preserva intacto o snapshot original anterior à 1ª resposta e cumpre automaticamente o lembrete ?ir=quadros',
    rEnvPac2.ok && lidoProf2.doc.snapshot_antes_paciente.revisao_antes_paciente === 2 &&
    lidoProf2.doc.snapshot_antes_paciente.blocos[0].resposta_pac === '' &&
    h.celula(abaLem, 2, 'ultimo_cumprido_em') === '2026-12-17');
});

console.log('\nD. Duplicar, Arquivar/Voltar para Só profissional encerrando lembretes, Multi-Tenant e Retenção CFP (Trava 4)');
tenta('D', () => {
  const rDuplicar = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'duplicar', origem_id: quadroTabularId, id_envio: uid('dup-qdr') }
  });
  ok('D1 duplicar cria novo quadro independente em Só profissional, versão 1 e limpo das respostas do paciente',
    rDuplicar.ok && rDuplicar.quadro.id !== quadroTabularId &&
    rDuplicar.quadro.acesso_paciente === 'privado' &&
    rDuplicar.quadro.revisao === 1 &&
    rDuplicar.doc.blocos[0].resposta_pac === '' &&
    rDuplicar.doc.snapshot_antes_paciente === null);

  // Arquivar o único quadro que estava em 'preencher' -> bloqueia paciente e encerra lembrete 'quadros'!
  const rArq = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: { operacao: 'status', id: quadroTabularId, id_envio: uid('arq-qdr'), revisao_base: 4, status: 'arquivado' }
  });
  const rTentativaPosArq = h.post({
    acao: 'salvarMeuQuadro', token: tokPac1,
    dados: { id: quadroTabularId, id_envio: uid('pac-pos-arq'), revisao_base: 4, doc: { respostas_blocos: [] } }
  });
  const abaLem = h.ctrl.getSheetByName('Lembretes');
  ok('D2 arquivar quadro bloqueia imediatamente envios do paciente (quadro_fechado) e encerra lembretes quadros ativos',
    rArq.ok && rArq.quadro.status === 'arquivado' &&
    rTentativaPosArq.ok === false && rTentativaPosArq.codigo === 'quadro_fechado' &&
    h.celula(abaLem, 2, 'ativo') === 'Nao' && !!h.celula(abaLem, 2, 'encerrado_em'));

  // Isolamento multi-tenant: P2 não lê nem grava quadro de P1
  const rVazamento = h.post({ acao: 'lerMeuQuadro', token: tokPac2, id: quadroIaId });
  ok('D3 isolamento multi-tenant: outro paciente não acessa quadro liberado de P1',
    rVazamento.ok === false && rVazamento.codigo === 'quadro_fechado');

  // Retenção CFP em _excluirPlano_: cria 1 quadro para P2 e simula exclusão de P2
  const rQdrP2 = h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P2,
    dados: { operacao: 'criar', id_envio: uid('p2-qdr'), escopo: 'paciente', modelo: 'cinco_ps', doc: { blocos: [{ id: 'b1', titulo: 'Problema', texto_prof: 'Registro' }] } }
  });
  const simExcP2 = h.post({ acao: 'profExcluirPaciente', token: tokProf, siglaPaciente: P2, simular: true });
  const excP2 = h.post({ acao: 'profExcluirPaciente', token: tokProf, siglaPaciente: P2, confirmacaoSigla: true, simular: false });
  ok('D4 retenção CFP: paciente com quadro clínico marca ficam.quadros_clinicos = 1, fica_algo = true e preserva sigla em Excluidos',
    rQdrP2.ok && simExcP2.ok &&
    simExcP2.simulacao.ficam.quadros_clinicos === 1 &&
    simExcP2.simulacao.fica_algo === true &&
    excP2.ok && excP2.ficou === true);

  ok('D5 zero erro inesperado no log do servidor', logServidor.length === 0, logServidor);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
