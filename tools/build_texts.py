#!/usr/bin/env python3
"""
Собирает data/texts.js из .docx (запускать один раз, когда добавились материалы).

  python3 tools/build_texts.py

Берёт:
  src/*Texts*.docx      подборки оригиналов («Texts_ Fall 2026 Weeks 1-9», «Weeks 10-15»)
  src/razbory/*.docx    разборы «textes_N-M» (оригинал + перевод по абзацам, перевод заголовка, Vocabulary)

Нужен pandoc. Печатает отчёт и пишет его же в tools/report.txt.
"""
import glob, json, os, re, subprocess, sys
from difflib import SequenceMatcher
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import attest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(ROOT, 'data', 'texts.js')
REPORT = os.path.join(ROOT, 'tools', 'report.txt')

TARGET, LO, HI = 95, 80, 115


# ---------------- чтение и очистка ----------------
def md(path):
    return subprocess.run(['pandoc', path, '-t', 'markdown-smart', '--wrap=none'], capture_output=True, text=True, check=True).stdout


INVIS = re.compile('[​‌‍⁠﻿­]')


def clean(s):
    s = INVIS.sub('', s)
    s = re.sub(r'!\[[^\]]*\]\([^)]*\)(\{[^}]*\})?', '', s)          # картинки
    s = re.sub(r'\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?', r'\1', s)      # ссылки → текст
    s = re.sub(r'\[([^\]]*)\]\{[^}]*\}', r'\1', s)                   # [текст]{.underline}
    s = re.sub(r'\\(.)', r'\1', s)                                   # экранирование
    s = s.replace('**', '').replace('__', '')
    s = re.sub(r'(?<![\w*])\*(?!\s)([^*]+?)(?<!\s)\*(?![\w*])', r'\1', s)
    s = s.replace('*', '')
    s = re.sub(r'\s*---\s*', ' — ', s)
    s = re.sub(r'(?<=\d)--(?=\d)', '–', s)
    s = re.sub(r'\s--\s', ' – ', s)
    s = re.sub(r'^\s*[-+]\s{2,}', '• ', s)
    s = s.replace(' ', ' ')
    s = re.sub(r'[ \t]+', ' ', s).strip()
    s = re.sub(r'^—\s', '— ', s)
    return s


def is_bold_block(raw):
    r = INVIS.sub('', raw).strip()
    return r.startswith('**') and r.endswith('**') and r.count('**') == 2


def cyr_share(s):
    c = len(re.findall('[А-Яа-яЁё]', s)); l = len(re.findall('[A-Za-z]', s))
    return c / (c + l) if c + l else 0


def words(s):
    return len(re.findall(r"[\wА-Яа-яЁё’'-]+", s))


# ---------------- предложения ----------------
ABBR = set('mr mrs ms dr st jr sr gen sen rep gov lt col capt sgt prof no vs etc e.g i.e jan feb mar apr jun jul aug sep sept oct nov dec inc corp co ltd u.s u.k u.n e.u a.m p.m approx est fig dept univ'.split())
ABBR_RU = set('т.е т.д т.п т.к т.н г гг ул им руб млн млрд тыс др пр см стр н.э напр проф акад ген'.split())
SPLIT = re.compile(r'(?<=[.!?…])(["»”’)\]]*)\s+(?=["«“(\[—–-]?\s?[A-ZА-ЯЁ0-9«"“])')


def split_sentences(p):
    out, start = [], 0
    for m in SPLIT.finditer(p):
        end = m.end(1)
        before = p[start:m.start()].rstrip()
        tok = re.findall(r'([\w.]+)\.$', before)
        t = tok[0].lower() if tok else ''
        if t and (t in ABBR or t in ABBR_RU or re.fullmatch(r'[A-ZА-ЯЁ]', tok[0]) or re.fullmatch(r'(\w\.)+\w', t)):
            continue
        nxt = p[m.end():m.end() + 2]
        if nxt[:1] in '—–-' and p[m.start() - 1:m.start()] in '»”"':  # «...», — сказал он
            continue
        s = p[start:end].strip()
        if s: out.append(s)
        start = m.end()
    s = p[start:].strip()
    if s: out.append(s)
    return out


# ---------------- подборки ----------------
TEXT_RE = re.compile(r'^\*\*(?:Text|Текст)\s+(\d+)\.\s*(.+?)\*\*\s*$')
DATE_RE = re.compile(r'(?i)^(updated\s+)?(\d{1,2}\s+[а-яё]+\s*(\d{4})?|[A-Z][a-z]{2,8}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Z][a-z]+\s+\d{4})(,?\s*\d{1,2}:\d{2}(\s*[AP]M)?)?(\s*(GMT|ET|BST)[+\-\d]*)?$')


def split_source(title):
    m = re.match(r'^(.*?)\s*\(([^()]+)\)\s*$', title)
    if m and len(m.group(2)) < 40:
        return m.group(1).strip(), m.group(2).strip()
    return title.strip(), ''


def parse_collection(path, coll):
    lines = md(path).split('\n')
    texts, cur = [], None
    for raw in lines:
        if not raw.strip():
            continue
        m = TEXT_RE.match(INVIS.sub('', raw.strip()))
        if m:
            title, source = split_source(clean(m.group(2)))
            cur = {'num': int(m.group(1)), 'collection': coll, 'title': title, 'source': source, 'date': '', 'paras': []}
            texts.append(cur)
            continue
        if cur is None:
            continue
        s = clean(raw)
        if not s or re.fullmatch(r'[\W_]+', s):
            continue
        if not cur['paras'] and not cur['date'] and DATE_RE.match(s):
            cur['date'] = re.sub(r'(?i)^updated\s+', '', s); continue
        head = is_bold_block(raw) and words(s) <= 16 and not s.endswith('.')
        caps = s.isupper() and words(s) <= 12 and re.search('[A-ZА-Я]', s)
        cur['paras'].append({'o': s, 'r': None, 'h': bool(head or caps)})
    for t in texts:
        if not t['source']:
            m = re.search(r'\((Reuters|AP|AFP)\)', ' '.join(p['o'] for p in t['paras'][:2]))
            if m: t['source'] = m.group(1)
        for p in t['paras'][:3]:
            if t['date']: break
            m = re.match(r'^[A-ZА-ЯЁ][A-ZА-ЯЁ .\-]+,\s*(\d{1,2}\s+[а-яё]{3,8}\.?|[A-Z][a-z]{2,8}\.?\s+\d{1,2})\b', p['o'])
            if m: t['date'] = m.group(1).strip()
        body = ' '.join(p['o'] for p in t['paras'])
        t['exam'] = 'ru-en' if cyr_share(t['title'] + ' ' + body) > .5 else 'en-ru'
    return texts


# ---------------- разборы (textes_N-M) ----------------
def parse_razbory():
    """Разбор: заголовок, перевод заголовка, абзацы оригинала и перевода по очереди, блок Vocabulary.
    Формат угадывается по языку абзацев; если разборы оформлены иначе, функцию надо подправить."""
    items = []
    for path in sorted(glob.glob(os.path.join(SRC, 'razbory', '*.docx'))):
        lines = [l for l in md(path).split('\n') if l.strip()]
        cur, in_vocab = None, False
        for raw in lines:
            s = clean(raw)
            if not s: continue
            m = TEXT_RE.match(INVIS.sub('', raw.strip())) or re.match(r'^(?:Text|Текст)\s+(\d+)\.\s*(.+)$', s)
            if m:
                title, source = split_source(clean(m.group(2)))
                cur = {'file': os.path.basename(path), 'title': title, 'source': source, 'titleTranslation': None, 'pairs': [], 'vocab': [], 'lang': None}
                items.append(cur); in_vocab = False; continue
            if cur is None: continue
            if re.match(r'(?i)^(vocabulary|лексика|словарь)\b', s):
                in_vocab = True; continue
            if in_vocab:
                parts = [x.strip() for x in re.split(r'\s+[–—-]\s+|\t|\s*\|\s*', s) if x.strip()]
                if len(parts) >= 2:
                    cur['vocab'].append({'term': parts[0], 'translation': parts[1], 'note': ' – '.join(parts[2:])})
                continue
            lang = 'ru' if cyr_share(s) > .5 else 'en'
            if cur['lang'] is None: cur['lang'] = 'ru' if cyr_share(cur['title']) > .5 else 'en'
            if lang != cur['lang']:
                if not cur['pairs'] and cur['titleTranslation'] is None: cur['titleTranslation'] = s
                elif cur['pairs'] and cur['pairs'][-1]['r'] is None: cur['pairs'][-1]['r'] = s
                elif cur['pairs']: cur['pairs'][-1]['r'] += '\n' + s
            else:
                cur['pairs'].append({'o': s, 'r': None})
    return items


def norm_title(s):
    return re.sub(r'[^a-zа-яё0-9 ]', '', s.lower().replace('ё', 'е')).strip()


def same_title(a, b):
    a, b = norm_title(a), norm_title(b)
    return a == b or SequenceMatcher(None, a, b).ratio() > .82 or (len(a) > 20 and (a in b or b in a))


# ---------------- нарезка на отрывки ----------------
def units_of(paras):
    """Список единиц (предложение или пара предложений), с отметкой начала абзаца."""
    units = []
    for pi, p in enumerate(paras):
        so = split_sentences(p['o'])
        sr = split_sentences(p['r']) if p['r'] else None
        if sr is not None and len(sr) != len(so):   # не совпало число предложений: абзац целиком
            pairs = [(p['o'], p['r'])]
        else:
            pairs = [(o, sr[i] if sr else None) for i, o in enumerate(so)]
        for k, (o, r) in enumerate(pairs):
            units.append({'o': o, 'r': r, 'p': pi, 'h': p['h'], 'pstart': k == 0, 'w': words(o)})
    # подзаголовок не отрываем от следующего абзаца
    for i, u in enumerate(units):
        u['cut_ok'] = u['pstart'] and not (i > 0 and units[i - 1]['h'])
    return units


def chunk(units):
    n = len(units)
    if not n: return []
    pre = [0]
    for u in units: pre.append(pre[-1] + u['w'])
    total = pre[-1]
    if total <= HI: return [units]

    INF = float('inf')

    def cost(i, j):  # отрывок units[i:j]
        w = pre[j] - pre[i]
        if 90 <= w <= 100: c = 0
        elif LO <= w <= HI: c = abs(w - TARGET) * .6
        else: c = 40 + abs(w - TARGET) * 3
        if j < n and units[j - 1]['h']:
            return INF                              # подзаголовок не оставляем в конце отрывка
        if j < n and not units[j]['cut_ok']:
            c += 25 if units[j]['pstart'] else 6   # резать посреди абзаца можно, но хуже
        return c

    best = [INF] * (n + 1); prev = [0] * (n + 1); best[0] = 0
    for j in range(1, n + 1):
        for i in range(max(0, j - 40), j):
            if best[i] == INF: continue
            c = best[i] + cost(i, j)
            if c < best[j]: best[j], prev[j] = c, i
    cuts, j = [], n
    while j > 0: cuts.append((prev[j], j)); j = prev[j]
    return [units[i:j] for i, j in reversed(cuts)]


# ---------------- сборка ----------------
def main():
    colls = sorted(glob.glob(os.path.join(SRC, '*Texts*.docx')) + glob.glob(os.path.join(SRC, 'w*.docx')))
    colls = sorted(set(colls))
    if not colls: sys.exit('Нет подборок в src/')
    texts = []
    for path in colls:
        name = os.path.basename(path)
        coll = 'Weeks 10-15' if '10' in name else 'Weeks 1-9'
        texts += parse_collection(path, coll)

    report = []
    # дубли внутри подборок (по заголовку)
    merged = []
    uniq = []
    for t in texts:
        d = next((u for u in uniq if same_title(u['title'], t['title'])), None)
        if d:
            keep, drop = (d, t) if words(' '.join(p['o'] for p in d['paras'])) >= words(' '.join(p['o'] for p in t['paras'])) else (t, d)
            if keep is t: uniq[uniq.index(d)] = t
            merged.append(f"«{keep['title']}»: {d['collection']} №{d['num']} и {t['collection']} №{t['num']}")
        else:
            uniq.append(t)
    texts = uniq

    # разборы
    raz = parse_razbory()
    raz_used = []
    for r in raz:
        t = next((t for t in texts if same_title(t['title'], r['title'])), None)
        if not t:
            report.append(f"Разбор без пары в подборках: {r['file']}: «{r['title']}»"); continue
        prev = t.get('raz')
        score = sum(1 for p in r['pairs'] if p['r']) + len(r['vocab'])
        if prev:
            merged.append(f"разбор «{t['title']}»: {prev['file']} и {r['file']}")
            if score <= sum(1 for p in prev['pairs'] if p['r']) + len(prev['vocab']): continue
        t['raz'] = r
    for t in texts:
        r = t.get('raz')
        t['titleTranslation'] = r['titleTranslation'] if r else None
        t['vocabulary'] = []
        t['hasReference'] = bool(r and any(p['r'] for p in r['pairs']))
        if t['hasReference']:
            # берём абзацы разбора (у них есть перевод); подзаголовки по подборке
            heads = {norm_title(p['o']) for p in t['paras'] if p['h']}
            t['paras'] = [{'o': p['o'], 'r': p['r'], 'h': norm_title(p['o']) in heads} for p in r['pairs']]

    # слова из аттестации
    att_rep = []
    for t in texts: t['vocabulary'] = []
    # каждое слово кладём в тот текст, где оно нашлось; заголовок в списке подсказывает, но в списке бывают ошибки
    lang_of = lambda t: 'en' if t['exam'] == 'en-ru' else 'ru'
    sents = {id(t): [t['title']] + [s for p in t['paras'] for s in split_sentences(p['o'])] for t in texts}
    def add(t, it, keys=None, strict=False):
        lang = lang_of(t)
        term, tr = (it['en'], it['ru']) if lang == 'en' else (it['ru'], it['en'])
        if any(x['term'] == term for x in t['vocabulary']): return
        t['vocabulary'].append({'term': term, 'translation': tr, 'keys': keys or attest.phrase_keys(term, lang), 'strict': strict})
    def single(t, it):
        # в своём тексте фраза не нашлась целиком: подсвечиваем самое длинное её слово, если оно там есть
        lang = lang_of(t)
        ks = sorted({k for v in attest.phrase_keys(it['en'] if lang == 'en' else it['ru'], lang) for k in v if len(k) >= 5}, key=len, reverse=True)
        return next(([[k]] for k in ks if 1 <= attest.count_in(sents[id(t)], k, lang) <= 2), None)
    lost, partial, moved, att_total = [], [], 0, 0
    for g in attest.parse(SRC):
        named = next((t for t in texts if g['title'] and same_title(t['title'], g['title'])), None)
        if g['title'] and not named: att_rep.append(f"  в списке есть «{g['title']}», в подборках такого текста нет")
        for it in g['items']:
            att_total += 1
            keys = lambda t: attest.phrase_keys(it['en'] if lang_of(t) == 'en' else it['ru'], lang_of(t))
            hits = [t for t in texts if attest.found_in(sents[id(t)], keys(t), lang_of(t), False)]
            if named and attest.found_in(sents[id(named)], keys(named), lang_of(named)): add(named, it)
            elif hits:
                for t in hits[:3]: add(t, it, strict=True)
                if named: moved += 1
            elif named and single(named, it):
                add(named, it, single(named, it)); partial.append(it['en'])
            else: lost.append(it['en'] + (f" ({named['title'][:40]})" if named else ''))
    att_rep.insert(0, f"  всего слов в списке {att_total}; не нашлось ни в одном тексте {len(lost)}; лежали не под тем заголовком {moved}")
    att_rep.append(f'  подсвечено одним словом ({len(partial)}): ' + ' | '.join(partial))
    att_rep.append('  не нашлись: ' + ' | '.join(lost))

    # отрывки
    out_texts, excerpts = [], []
    for k, t in enumerate(texts):
        tid = f"{'e' if t['exam'] == 'en-ru' else 'r'}{k + 1:02d}"
        t['id'] = tid
        voc = t['vocabulary']
        def sp_of(u):
            d = {'o': u['o'], 'r': u['r'], 'p': u['p'], 'h': u['h']}
            if voc:
                v = attest.mark(u['o'], voc, 'en' if t['exam'] == 'en-ru' else 'ru')
                for x in v: hit.add(x[2])
                if v: d['v'] = v
            return d
        hit = set()
        # заголовок идёт первым абзацем первого отрывка (p = -1)
        head = {'o': t['title'], 'r': t['titleTranslation'], 'h': True}
        exs = []
        for i, ch in enumerate(chunk(units_of([head] + t['paras']))):
            exs.append({'id': f'{tid}-{i + 1}', 'textId': tid, 'exam': t['exam'], 'order': i + 1,
                        'sentencePairs': [{**sp_of(u), 'p': u['p'] - 1} for u in ch],
                        'wordCount': sum(u['w'] for u in ch)})
        for x in voc: x.pop('keys', None); x.pop('strict', None)
        excerpts += exs
        out_texts.append({'id': tid, 'title': t['title'], 'titleTranslation': t['titleTranslation'], 'source': t['source'], 'date': t['date'],
                          'exam': t['exam'], 'collection': t['collection'], 'num': t['num'], 'hasReference': t['hasReference'],
                          'vocabulary': t['vocabulary'], 'excerpts': [e['id'] for e in exs]})

    # на сайте остаётся только RU→EN (экзамен EN→RU прошёл 15 декабря)
    out_texts = [t for t in out_texts if t['exam'] == 'ru-en']
    excerpts = [e for e in excerpts if e['exam'] == 'ru-en']
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// Сгенерировано tools/build_texts.py. Не править руками: правки пропадут при пересборке.\n')
        f.write('// Отрывок: id, textId, exam, order, sentencePairs [{o: оригинал, r: эталон или null, p: абзац, h: подзаголовок}], wordCount.\n')
        f.write('// original, reference и абзацы текста (paragraphs) собираются из sentencePairs при загрузке сайта: так файл вдвое меньше.\n')
        f.write('window.TEXTS = ' + json.dumps(out_texts, ensure_ascii=False, separators=(',', ':')) + ';\n')
        f.write('window.EXCERPTS = ' + json.dumps(excerpts, ensure_ascii=False, separators=(',', ':')) + ';\n')

    # отчёт
    for ex in ('en-ru', 'ru-en'):
        ts = [t for t in out_texts if t['exam'] == ex]
        es = [e for e in excerpts if e['exam'] == ex]
        body = es
        out_of = [e for e in body if not LO <= e['wordCount'] <= HI]
        report.insert(0, f"{'EN → RU' if ex == 'en-ru' else 'RU → EN'}: текстов {len(ts)} (с эталоном {sum(t['hasReference'] for t in ts)}, без {sum(not t['hasReference'] for t in ts)}), "
                         f"отрывков {len(es)} слов {sum(e['wordCount'] for e in body)}; "
                         f"отрывков вне 80–115 слов: {len(out_of)}" + (f" ({', '.join(str(e['wordCount']) for e in out_of)})" if out_of else ''))
    report.append('Слова аттестации:'); report += att_rep
    report.append('Объединены дубли: ' + ('; '.join(merged) if merged else 'нет'))
    report.append(f'Файлов разборов: {len(glob.glob(os.path.join(SRC, "razbory", "*.docx")))}')
    no_ref = [t for t in out_texts if not t['hasReference']]
    report.append(f'Без эталона ({len(no_ref)}):')
    report += [f"  {t['id']} [{t['collection']} №{t['num']}] {t['title']} ({t['source']})" for t in no_ref]
    txt = '\n'.join(report)
    print(txt)
    with open(REPORT, 'w', encoding='utf-8') as f: f.write(txt + '\n')


if __name__ == '__main__':
    main()
