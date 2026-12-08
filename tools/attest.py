"""Слова из аттестации по лексике: разбор списка и поиск их в текстах.

Список: src/attest*.docx (таблица «Text N | заголовок (источник) | имя», под ней «N. en — ru»).
Поиск грубый, без словарей: у каждого значимого слова отрезаем окончание и ищем
все слова фразы рядом друг с другом в одном предложении.
"""
import glob, os, re, subprocess

STOP_EN = set('a an the to of in on at for from by with into as and or be is are was were one’s one\'s oneself smb sb smth sth somebody someone something it its'.split())
STOP_RU = set('и в во на по от с со о об за из к ко у до для не что кого чего кому чему кем чем ли же л л.'.split())
WORD = re.compile(r"[A-Za-zА-Яа-яЁё0-9](?:[A-Za-zА-Яа-яЁё0-9’'-]*[A-Za-zА-Яа-яЁё0-9])?")
IRREG = {'made': 'make', 'paid': 'pay', 'held': 'hold', 'kept': 'keep', 'ran': 'run', 'went': 'go', 'gone': 'go', 'took': 'take',
         'taken': 'take', 'gave': 'give', 'given': 'give', 'brought': 'bring', 'sought': 'seek', 'met': 'meet', 'laid': 'lay',
         'led': 'lead', 'drew': 'draw', 'drawn': 'draw', 'fell': 'fall', 'fallen': 'fall', 'rose': 'rise', 'risen': 'rise',
         'struck': 'strike', 'swore': 'swear', 'sworn': 'swear', 'cut': 'cut', 'put': 'put', 'set': 'set', 'won': 'win', 'lost': 'lose',
         'bore': 'bear', 'borne': 'bear', 'built': 'build', 'sold': 'sell', 'told': 'tell', 'stood': 'stand', 'thought': 'think',
         'caught': 'catch', 'dealt': 'deal', 'meant': 'mean', 'spent': 'spend', 'sent': 'send', 'shot': 'shoot', 'hid': 'hide', 'hidden': 'hide'}


def read(path):
    return subprocess.run(['pandoc', path, '-t', 'plain', '--wrap=none'], capture_output=True, text=True, check=True).stdout


def parse(src):
    """[{title, items: [{en, ru}]}] по порядку файла."""
    out, cur = [], None
    for path in sorted(glob.glob(os.path.join(src, 'attest*.docx'))):
        for line in read(path).splitlines():
            m = re.match(r'^\s*(?:Text|Текст)\s+\d+\s{2,}(.+?)\s{2,}\S.*$', line) or re.match(r'^\s*(?:Text|Текст)\s+\d+\s{2,}(.+?)\s*$', line)
            if m:
                title = re.sub(r'\s*\([^()]+\)\s*$', '', m.group(1)).strip()
                cur = {'title': title, 'items': []}; out.append(cur); continue
            if re.match(r'^\s*(EXTRA|ДОПОЛНИТЕЛЬНО)\s*$', line):
                cur = {'title': None, 'items': []}; out.append(cur); continue
            m = re.match(r'^\s*\d+\.\s+(.+?)\s+[—–-]\s+(.+?)\s*$', line)
            if m and cur is not None:
                cur['items'].append({'en': m.group(1).strip(), 'ru': m.group(2).strip()})
    return out


def stem(w, lang):
    w = w.lower().replace('ё', 'е').replace('’', "'")
    if lang == 'ru':
        if len(w) <= 4: return w
        return w[:max(4, len(w) - 3)] if len(w) > 6 else w[:max(4, len(w) - 2)]
    w = re.sub(r"'s?$", '', w)
    w = IRREG.get(w, w)
    if len(w) <= 4: return w
    for suf in ('ies', 'ied', 'ing', 'ed', 'es', 's', 'e', 'y'):
        if w.endswith(suf) and len(w) - len(suf) >= 4: return w[:len(w) - len(suf)]
    return w


def phrase_keys(phrase, lang):
    """Варианты фразы → списки основ значимых слов."""
    p = re.sub(r'\([^)]*\)', ' ', phrase)
    vars_ = [v for v in re.split(r'\s*[/;]\s*', p) if v.strip()]
    # «уходить в отставку, покидать пост»: запятая делит варианты, только если обе части из нескольких слов
    vars_ = [x for v in vars_ for x in (re.split(r'\s*,\s*', v) if all(len(y.split()) >= 2 for y in v.split(',')) else [v])]
    stop = STOP_RU if lang == 'ru' else STOP_EN
    res = []
    for v in vars_:
        ws = [w for w in WORD.findall(v) if re.sub(r"[’']s?$", '', w.lower()) not in stop and not re.search(r'-л\.?$|-либо$', w.lower())]
        if lang == 'ru': ws = [w for w in ws if re.search('[А-Яа-яЁё]', w) or w.isupper()]
        ks = [stem(w, lang) for w in ws]
        if ks: res.append(ks)
    if any(len(r) > 1 for r in res): res = [r for r in res if len(r) > 1]   # «a double-digit growth / a fall»: одно слово «fall» не ищем
    return res


def tokens(s):
    return [(m.start(), m.end(), m.group(0)) for m in WORD.finditer(s)]


def find(sentence, keys, lang, partial=True):
    """Окно, где есть все основы фразы (у фраз от трёх слов достаточно 60 %, но не меньше двух). → (start, end) или None."""
    toks = tokens(sentence)
    st = [stem(t[2], lang) for t in toks]
    n = len(keys)
    need_min = n if n <= 2 or not partial else max(2, -(-n * 3 // 5))
    match = lambda s, k: s.startswith(k) and (len(k) >= 4 or s == k) and len(s) - len(k) <= (2 if n == 1 else 4)
    best = None
    for i, s in enumerate(st):
        if not any(match(s, k) for k in keys): continue
        left = list(keys); used = []
        for j in range(i, min(len(st), i + n + 4)):
            hit = next((k for k in left if match(st[j], k)), None)
            if hit: left.remove(hit); used.append(j)
        while len(used) >= need_min:
            got = len(used); a, b = toks[used[0]][0], toks[used[-1]][1]
            if best is None or got > best[0] or (got == best[0] and b - a < best[2] - best[1]): best = (got, a, b)
            break
    return (best[1], best[2]) if best else None


def mark(sentence, vocab, lang):  # у записи vocab: keys и strict (только полное совпадение)
    """vocab: [{'keys': [...варианты], ...}] → [[start, end, idx], ...] без пересечений, длинные фразы первыми."""
    found = []
    order = sorted(range(len(vocab)), key=lambda i: -max(len(k) for k in vocab[i]['keys']))
    for i in order:
        for ks in vocab[i]['keys']:
            if len(ks) == 1 and len(ks[0]) < 4: continue
            r = find(sentence, ks, lang, not vocab[i].get('strict'))
            if r and not any(r[0] < f[1] and r[1] > f[0] for f in found):
                found.append([r[0], r[1], i]); break
    return sorted(found)


def found_in(text_sentences, keys, lang, partial=True):
    return any(find(s, ks, lang, partial) for s in text_sentences for ks in keys if not (len(ks) == 1 and len(ks[0]) < 4))


def count_in(text_sentences, key, lang):
    return sum(1 for s in text_sentences for t in tokens(s) if stem(t[2], lang).startswith(key) and len(stem(t[2], lang)) - len(key) <= 2)
