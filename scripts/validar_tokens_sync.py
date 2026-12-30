#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/validar_tokens_sync.py — validador determinístico de paridade de tokens,
contenção de modo escuro (VAC-029), zero hex/rgba fora de :root e zero emojis Unicode
entre `index-dev.html`, `docs/design/tokens.css` e `admin.html` (Pacote 21.19.0 · OS-UX-11).

Uso (a partir de repo-github/ ou qualquer diretório):
  python scripts/validar_tokens_sync.py
  python scripts/validar_tokens_sync.py --json saida.json
"""
import json
import os
import re
import sys

RE_EMOJI = re.compile('[\U0001F300-\U0001FAFF\u2600-\u27BF\U0001F000-\U0001F2FF]')
RE_HEX = re.compile(r'(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])')
RE_RGB = re.compile(r'\brgba?\(')
RE_VAR_DECL = re.compile(r'(--[\w-]+)\s*:\s*([^;]+);')
RE_BG_ACTION = re.compile(r'background(?:-color)?\s*:\s*var\(\s*--c-action(?:-(?:hover|press|ring|ink))?\s*\)', re.I)

TOKENS_ESSENCIAIS_ADMIN = [
    '--c-bg', '--c-bg-deep', '--c-surface', '--c-surface-sub',
    '--c-ink', '--c-ink-2', '--c-ink-3', '--c-ink-inv',
    '--c-line-soft', '--c-line-inner', '--c-line', '--c-line-strong',
    '--c-line-alpha', '--c-scrim', '--c-loading-bg',
    '--c-action', '--c-action-hover', '--c-action-press', '--c-action-ring',
    '--c-action-tint', '--c-action-ink',
    '--c-btn-pri-bg', '--c-btn-pri-hover', '--c-btn-pri-press', '--c-btn-pri-ink',
    '--c-scroll-thumb', '--c-scroll-track',
    '--c-pos', '--c-pos-ink', '--c-pos-tint',
    '--c-warn', '--c-warn-ink', '--c-warn-tint', '--c-warn-line',
    '--c-risk', '--c-risk-ink', '--c-risk-tint', '--c-risk-line',
    '--c-disabled-bg', '--c-disabled-ink',
]


def raiz_repo():
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def ler_utf8(caminho):
    with open(caminho, 'rb') as f:
        return f.read().decode('utf-8')


def spans_de(texto, padrao):
    return [(m.start(), m.end()) for m in re.finditer(padrao, texto, re.S | re.I)]


def apagar_spans(texto, spans):
    partes = []
    ultimo = 0
    for a, b in sorted(spans):
        if a < ultimo:
            continue
        partes.append(texto[ultimo:a])
        partes.append(re.sub(r'[^\n]', ' ', texto[a:b]))
        ultimo = b
    partes.append(texto[ultimo:])
    return ''.join(partes)


def sem_comentarios(texto):
    spans = spans_de(texto, r'<!--.*?-->') + spans_de(texto, r'/\*.*?\*/')
    t = apagar_spans(texto, spans)
    linhas = []
    for l in t.split('\n'):
        m = re.search(r'(^|[\s;{}])//(.*)$', l)
        if m and not any(q in m.group(2) for q in ("'", '"', '`')):
            i = m.start() + len(m.group(1))
            l = l[:i] + ' ' * (len(l) - i)
        linhas.append(l)
    return '\n'.join(linhas)


def extrair_blocos_root(css_limpo):
    """Retorna (dict_light, dict_dark, lista_spans_root)."""
    light = {}
    dark = {}
    spans = []
    for m in re.finditer(r':root(\[data-tema="escuro"\])?\s*\{([^}]*)\}', css_limpo, re.S):
        eh_escuro = bool(m.group(1))
        corpo = m.group(2)
        spans.append((m.start(), m.end()))
        alvo = dark if eh_escuro else light
        for k, v in RE_VAR_DECL.findall(corpo):
            alvo[k.strip()] = re.sub(r'\s+', ' ', v.strip())
    return light, dark, spans


def auditar_html(texto_bruto, nome_arq):
    limpo = sem_comentarios(texto_bruto)
    estilos = spans_de(limpo, r'<style\b[^>]*>.*?</style>')
    css_total = '\n'.join(limpo[a:b] for a, b in estilos)
    light, dark, _ = extrair_blocos_root(css_total)

    # Apagar blocos :root dentro do documento limpo + meta theme-color
    spans_ignorar = []
    for a_st, b_st in estilos:
        trecho = limpo[a_st:b_st]
        for mr in re.finditer(r':root(?:\[data-tema="escuro"\])?\s*\{[^}]*\}', trecho, re.S):
            spans_ignorar.append((a_st + mr.start(), a_st + mr.end()))
    for mm in re.finditer(r'<meta\b[^>]*name=["\']theme-color["\'][^>]*>', limpo, re.I):
        spans_ignorar.append((mm.start(), mm.end()))
    # Ignorar âncoras href="#id" e <use href="#icone"> que não são cores hex
    for mh in re.finditer(r'\b(?:xlink:)?href\s*=\s*(?:["\']#[^"\']*["\']|#[\w-]+)', limpo, re.I):
        spans_ignorar.append((mh.start(), mh.end()))

    sem_root = apagar_spans(limpo, spans_ignorar)

    hex_fora = []
    for m in RE_HEX.finditer(sem_root):
        ln = sem_root.count('\n', 0, m.start()) + 1
        hex_fora.append({'linha': ln, 'valor': m.group(0)})

    rgba_fora = []
    # Apenas em <style> e atributos style="..." para rgba/rgb CSS
    sem_root_css = '\n'.join(sem_root[a:b] for a, b in estilos)
    for m in RE_RGB.finditer(sem_root_css):
        ln = sem_root_css.count('\n', 0, m.start()) + 1
        rgba_fora.append({'linha': ln, 'valor': m.group(0)})
    for ms in re.finditer(r'\bstyle\s*=\s*["\']([^"\']*)["\']', sem_root, re.I):
        if RE_RGB.search(ms.group(1)):
            ln = sem_root.count('\n', 0, ms.start()) + 1
            rgba_fora.append({'linha': ln, 'valor': ms.group(1)})

    emojis = []
    for m in RE_EMOJI.finditer(texto_bruto):
        ln = texto_bruto.count('\n', 0, m.start()) + 1
        emojis.append({'linha': ln, 'char': m.group(0), 'cp': f'U+{ord(m.group(0)):04X}'})

    bg_action = []
    for m in RE_BG_ACTION.finditer(css_total):
        bg_action.append(m.group(0))

    return {
        'arquivo': nome_arq,
        'light': light,
        'dark': dark,
        'hex_fora_root': hex_fora,
        'rgba_fora_root': rgba_fora,
        'emojis': emojis,
        'bg_action_vac029': bg_action,
    }


def main():
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

    json_out = None
    argv = sys.argv[1:]
    i = 0
    while i < len(argv):
        if argv[i] == '--json' and i + 1 < len(argv):
            json_out = argv[i + 1]
            i += 2
        else:
            raise SystemExit('Argumento desconhecido: ' + argv[i])

    raiz = raiz_repo()
    idx_txt = ler_utf8(os.path.join(raiz, 'index-dev.html'))
    adm_txt = ler_utf8(os.path.join(raiz, 'admin.html'))
    tok_txt = ler_utf8(os.path.join(raiz, 'docs', 'design', 'tokens.css'))

    aud_idx = auditar_html(idx_txt, 'index-dev.html')
    aud_adm = auditar_html(adm_txt, 'admin.html')
    tok_light, tok_dark, _ = extrair_blocos_root(sem_comentarios(tok_txt))

    falhas = []

    # 1. Paridade 100% index-dev.html <-> docs/design/tokens.css
    so_idx_l = sorted(set(aud_idx['light']) - set(tok_light))
    so_tok_l = sorted(set(tok_light) - set(aud_idx['light']))
    diff_val_l = sorted([
        k for k in set(aud_idx['light']) & set(tok_light)
        if aud_idx['light'][k] != tok_light[k]
    ])
    so_idx_d = sorted(set(aud_idx['dark']) - set(tok_dark))
    so_tok_d = sorted(set(tok_dark) - set(aud_idx['dark']))
    diff_val_d = sorted([
        k for k in set(aud_idx['dark']) & set(tok_dark)
        if aud_idx['dark'][k] != tok_dark[k]
    ])

    if so_idx_l or so_tok_l or diff_val_l:
        falhas.append(f'Desalinhamento :root (claro) index-dev.html <-> tokens.css: so_index={so_idx_l}, so_tokens={so_tok_l}, diffs={diff_val_l}')
    if so_idx_d or so_tok_d or diff_val_d:
        falhas.append(f'Desalinhamento :root[data-tema="escuro"] index-dev.html <-> tokens.css: so_index={so_idx_d}, so_tokens={so_tok_d}, diffs={diff_val_d}')

    # 2. Tokens essenciais compartilhados em admin.html (claro e escuro)
    faltam_adm_l = [k for k in TOKENS_ESSENCIAIS_ADMIN if k not in aud_adm['light']]
    div_adm_l = [k for k in TOKENS_ESSENCIAIS_ADMIN if k in aud_adm['light'] and k in tok_light and aud_adm['light'][k] != tok_light[k]]
    faltam_adm_d = [k for k in TOKENS_ESSENCIAIS_ADMIN if k in tok_dark and k not in aud_adm['dark']]
    div_adm_d = [k for k in TOKENS_ESSENCIAIS_ADMIN if k in aud_adm['dark'] and k in tok_dark and aud_adm['dark'][k] != tok_dark[k]]

    if faltam_adm_l or div_adm_l:
        falhas.append(f'admin.html :root (claro) divergente: faltam={faltam_adm_l}, valores_diferentes={div_adm_l}')
    if faltam_adm_d or div_adm_d:
        falhas.append(f'admin.html :root[data-tema="escuro"] divergente: faltam={faltam_adm_d}, valores_diferentes={div_adm_d}')

    # 3. Zero hex/rgba fora de :root, zero emoji Unicode e zero background: var(--c-action*) (VAC-029)
    for aud in (aud_idx, aud_adm):
        nm = aud['arquivo']
        if aud['hex_fora_root']:
            falhas.append(f'{nm}: {len(aud["hex_fora_root"])} hex fora de :root ({aud["hex_fora_root"][:5]})')
        if aud['rgba_fora_root']:
            falhas.append(f'{nm}: {len(aud["rgba_fora_root"])} rgba/rgb fora de :root ({aud["rgba_fora_root"][:5]})')
        if aud['emojis']:
            falhas.append(f'{nm}: {len(aud["emojis"])} emoji(s) Unicode ({aud["emojis"][:5]})')
        if aud['bg_action_vac029']:
            falhas.append(f'{nm}: violação VAC-029 background var(--c-action*) ({aud["bg_action_vac029"][:5]})')

    resumo = {
        'ok': len(falhas) == 0,
        'tokens_claro_total': len(tok_light),
        'tokens_escuro_total': len(tok_dark),
        'admin_tokens_claro': len(aud_adm['light']),
        'admin_tokens_escuro': len(aud_adm['dark']),
        'index_hex_fora_root': len(aud_idx['hex_fora_root']),
        'index_rgba_fora_root': len(aud_idx['rgba_fora_root']),
        'index_emojis': len(aud_idx['emojis']),
        'admin_hex_fora_root': len(aud_adm['hex_fora_root']),
        'admin_rgba_fora_root': len(aud_adm['rgba_fora_root']),
        'admin_emojis': len(aud_adm['emojis']),
        'falhas': falhas,
    }

    print(f'Paridade index-dev.html <-> tokens.css: {len(tok_light)} tokens (claro) · {len(tok_dark)} tokens (escuro)')
    print(f'admin.html tokens compartilhados: {len(aud_adm["light"])} (claro) · {len(aud_adm["dark"])} (escuro)')
    print(f'index-dev.html -> hex_fora_root: {resumo["index_hex_fora_root"]} · rgba_fora_root: {resumo["index_rgba_fora_root"]} · emojis: {resumo["index_emojis"]}')
    print(f'admin.html     -> hex_fora_root: {resumo["admin_hex_fora_root"]} · rgba_fora_root: {resumo["admin_rgba_fora_root"]} · emojis: {resumo["admin_emojis"]}')

    if falhas:
        for f in falhas:
            print('FALHA: ' + f)
        print(f'RESULTADO: {len(falhas)} FALHA(S)')
    else:
        print('RESULTADO: OK — paridade 100% verificada (exit 0)')

    if json_out:
        with open(json_out, 'w', encoding='utf-8') as f:
            json.dump(resumo, f, ensure_ascii=False, indent=2)

    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    main()
