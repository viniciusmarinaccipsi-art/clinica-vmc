/* Pacote 14.42 — textos: "reagendar" no lugar de "remarcar". Prova o assunto do e-mail de reagendamento.
   Uso: node scripts/testes/backend_14_42.js */
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
let falhas = 0, passo = 0;
const ok = (nome, cond, extra) => { passo++; if (cond) console.log('  ok    ' + nome); else { falhas++; console.log('  FALHA ' + nome + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
// a função _msgLer_ isolada, com o que ela usa
const pega = nome => { const a = src.indexOf('\nfunction ' + nome + '('); const b = src.indexOf('\n}', a); if (a === -1 || b === -1) throw new Error('não achei ' + nome); return src.slice(a, b + 2); };
const linha = nome => { const m = src.match(new RegExp('\\nvar ' + nome + ' = [^\\n]*')); if (!m) throw new Error('não achei ' + nome); return m[0]; };
const iniPadrao = src.indexOf('\nvar MSG_PADRAO = {'), fimPadrao = src.indexOf('\n};', iniPadrao);
let salvas = [];
const mundo = new Function('salvasDe', linha('MSG_ASSUNTO_ANTIGO') + linha('MSG_ORDEM') + linha('MSG_HORAS') + linha('MSG_AVISAR_DIAS') + src.slice(iniPadrao, fimPadrao + 3) +
  "\nvar ABA_MENSAGENS = 'Mensagens', COLUNAS_MENSAGENS = [];\nfunction _ageAba_() { return {}; }\nfunction _ageLer_() { return salvasDe(); }\n" + pega('_msgLer_') + '\nreturn { ler: _msgLer_, padrao: MSG_PADRAO };')(() => salvas);
const ler = () => mundo.ler({}).remarcacao;
ok('A1 o assunto padrão do e-mail de reagendamento diz "reagendada"', mundo.padrao.remarcacao.assunto === 'Sessão reagendada — COGNIATIVO', mundo.padrao.remarcacao.assunto);
ok('A2 sem nada salvo: o padrão novo', ler().assunto === 'Sessão reagendada — COGNIATIVO', ler().assunto);
salvas = [{ id: 'remarcacao', ligado: 'sim', assunto: 'Sessão remarcada — COGNIATIVO', titulo: '', texto: 'Texto meu.' }];
ok('A3 quem salvou o e-mail sem mexer no assunto (ficou o antigo gravado) passa a enviar o novo, e o texto dele fica', ler().assunto === 'Sessão reagendada — COGNIATIVO' && ler().texto === 'Texto meu.', ler());
salvas = [{ id: 'remarcacao', ligado: 'sim', assunto: 'Mudamos o seu horário', titulo: '', texto: '' }];
ok('A4 quem escreveu o próprio assunto continua com ele', ler().assunto === 'Mudamos o seu horário', ler().assunto);
ok('A5 nenhum texto de tela ou e-mail no servidor diz "remarcada", "remarcação" ou "Remarque" fora de comentário e do assunto antigo guardado', src.split('\n').filter(l => /Remarque|[Ss]essão remarcada|pediu remarcação/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l) && l.indexOf('MSG_ASSUNTO_ANTIGO') === -1).length === 0);
console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
