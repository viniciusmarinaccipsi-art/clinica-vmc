"""Portão de tamanho do CLAUDE.md (Frente 1, 08/12/2026).

Reprova quando o CLAUDE.md do repositório passa de 50.000 bytes ou quando um
item da seção "Princípios não-negociáveis" passa de 2.500 bytes. Conta os bytes
com quebras de linha LF (a versão do Git), também quando roda no Windows.
Subir um limite só com a palavra do usuário."""
import re
import sys

LIMITE_ARQUIVO = 50000
LIMITE_ITEM = 2500
MSG = 'CLAUDE.md acima do limite: mover a regra de módulo para docs/arquitetura.md, seção Regras vigentes'


def main(caminho='CLAUDE.md'):
    texto = open(caminho, 'rb').read().decode('utf-8').replace('\r\n', '\n')
    total = len(texto.encode('utf-8'))
    falhas = []
    print(f'{caminho}: {total} bytes (limite {LIMITE_ARQUIVO})')
    if total > LIMITE_ARQUIVO:
        falhas.append(f'arquivo com {total} bytes')
    sec = re.search(r'(?ms)^## Princípios não-negociáveis\n.*?(?=^## |\Z)', texto)
    if not sec:
        falhas.append('seção "Princípios não-negociáveis" não encontrada')
    else:
        itens = re.split(r'(?m)^(?=- \*\*)', sec.group(0))[1:]
        for it in itens:
            nome = re.match(r'- \*\*([^*]{0,60})', it).group(1).rstrip(':')
            b = len(it.rstrip('\n').encode('utf-8'))
            marca = 'FALHA' if b > LIMITE_ITEM else 'ok   '
            print(f'  {marca} {b:>6}  {nome}')
            if b > LIMITE_ITEM:
                falhas.append(f'item "{nome}" com {b} bytes (limite {LIMITE_ITEM})')
    for f in falhas:
        print(f'::error file={caminho}::{MSG} ({f})')
    print('RESULTADO:', 'FALHA' if falhas else 'OK')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    main(*sys.argv[1:2])
