"""Perseus-TEI -> analysierte Leseabschnitte für die App.

Für jedes Wort:
  * alle möglichen Analysen aus dem Wiktionary-Formenindex
  * die im Kontext wahrscheinlichste Analyse (LatinCy) als Vorschlag

Ausgabe (app/public/data/):
  catalog.json                    Liste der Werke
  works/<id>/meta.json            Gliederung eines Werks
  works/<id>/<n>.json             ein Leseabschnitt inkl. Formen + Lemmata
"""
import json
import re
import sqlite3
import sys
import time
import xml.etree.ElementTree as ET
from collections import defaultdict
from functools import lru_cache

from catalog import PERSEUS, WORKS
from common import APP_DATA, BUILD, RAW, norm, strip_diacritics

sys.stdout.reconfigure(encoding="utf-8")

TEI = "{http://www.tei-c.org/ns/1.0}"
WORD_RE = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿĀ-ſ]+$")
ENCLITICS = {"que": "-que", "ne": "-ne", "ue": "-ve", "ve": "-ve", "cum": "cum"}

# ---------------------------------------------------------------- Lexikon laden

con = sqlite3.connect(BUILD / "lexicon.sqlite")
con.row_factory = sqlite3.Row
DE = json.loads((BUILD / "de_glosses.json").read_text(encoding="utf-8"))
GEORGES = json.loads((BUILD / "georges_short.json").read_text(encoding="utf-8"))
print("Formen-Schlüssel laden …", file=sys.stderr)
LATIN_NORMS = {r[0] for r in con.execute("SELECT DISTINCT norm FROM form")}


def load_freq():
    freq = defaultdict(int)
    for line in open(RAW / "collatinus" / "bin" / "data" / "lemmes.la", encoding="utf-8"):
        if line.startswith("!") or "|" not in line:
            continue
        parts = line.rstrip("\n").split("|")
        key = re.sub(r"\d+$", "", parts[0].split("=")[0])
        try:
            f = int(parts[-1])
        except ValueError:
            continue
        k = norm(key)
        freq[k] = max(freq[k], f)
    return freq


FREQ = load_freq()

# ---------------------------------------------------------------- Tags

UD2EN = {
    "Case": {"Nom": "nominative", "Gen": "genitive", "Dat": "dative", "Acc": "accusative", "Abl": "ablative",
             "Voc": "vocative", "Loc": "locative"},
    "Number": {"Sing": "singular", "Plur": "plural"},
    "Gender": {"Masc": "masculine", "Fem": "feminine", "Neut": "neuter"},
    "Person": {"1": "first-person", "2": "second-person", "3": "third-person"},
    "Mood": {"Ind": "indicative", "Sub": "subjunctive", "Imp": "imperative"},
    "Voice": {"Act": "active", "Pass": "passive"},
    "VerbForm": {"Inf": "infinitive", "Part": "participle", "Ger": "gerund", "Gdv": "participle", "Sup": "supine"},
    "Degree": {"Cmp": "comparative", "Sup": "superlative", "Abs": "superlative"},
}


def ud_to_tags(morph: dict) -> set:
    tags = set()
    for k, v in morph.items():
        if k in UD2EN and v in UD2EN[k]:
            tags.add(UD2EN[k][v])
    tense, aspect = morph.get("Tense"), morph.get("Aspect")
    if tense == "Pres":
        tags.add("present")
    elif tense == "Pqp":
        tags.add("pluperfect")
    elif tense == "Fut":
        tags.add("future")
        if aspect == "Perf":
            tags.add("perfect")
    elif tense == "Past":
        tags.add("perfect" if aspect == "Perf" else "imperfect")
    if morph.get("VerbForm") == "Gdv":
        tags.update({"future", "passive"})
    return tags


UPOS2POS = {"NOUN": {"noun"}, "PROPN": {"name", "noun"}, "VERB": {"verb"}, "AUX": {"verb"},
            "ADJ": {"adj", "verb"}, "DET": {"det", "pron", "adj"}, "PRON": {"pron", "det"},
            "ADV": {"adv"}, "ADP": {"prep", "postp"}, "CCONJ": {"conj"}, "SCONJ": {"conj"},
            "NUM": {"num", "adj"}, "INTJ": {"intj"}, "PART": {"particle", "adv"}}

# ---------------------------------------------------------------- Lemmata

REL_PATTERNS = [
    (r"perfect passive participle of", "PPP von"),
    (r"perfect active participle of", "Partizip Perfekt von"),
    (r"present active participle of", "PPA von"),
    (r"future active participle of", "PFA von"),
    (r"future passive participle of", "Gerundivum von"),
    (r"gerundive of", "Gerundivum von"),
    (r"superlative degree of", "Superlativ von"),
    (r"comparative degree of", "Komparativ von"),
    (r"gerund of", "Gerundium von"),
    (r"supine of", "Supinum von"),
    (r"(alternative|archaic|syncopated|contracted|obsolete) (form|spelling) of", "Nebenform von"),
]

GERMAN_STOP = set("der die das den dem des und ein eine einen einem einer sich zu von mit auf aus od u "
                  "jmd jmdm jmdn jmds etw nicht sein werden machen haben als im am vom zum zur bei "
                  "über unter durch für gegen ohne um wie so auch noch".split())


def is_latin_segment(seg: str) -> bool:
    words = re.findall(r"[^\W\d_]+", seg)
    if not words:
        return False
    if any(w.lower() in GERMAN_STOP for w in words):
        return False
    if re.search(r"[äöüßÄÖÜ]", seg):
        return False
    return all(norm(w) in LATIN_NORMS for w in words)


def clean_georges_gloss(g: str) -> str:
    out = []
    for part in g.split(";"):
        segs = []
        for seg in part.split(","):
            s = seg.strip()
            if not s:
                continue
            if is_latin_segment(s):
                break
            segs.append(s)
        if segs:
            out.append(", ".join(segs))
    return "; ".join(out)


def german_glosses(word: str, pos: str):
    k = norm(word)
    cands = DE.get(k, [])
    if cands:
        same = [c for c in cands if c["p"] == pos or (pos in ("det", "pron") and c["p"] in ("det", "pron"))
                or (pos == "num" and c["p"] in ("num", "adj"))]
        pick = same or ([] if pos == "name" else cands)
        if pick:
            gl = []
            for c in pick[:2]:
                for g in c["g"]:
                    if g not in gl:
                        gl.append(g)
            return gl[:5], "wikt"
    gs = GEORGES.get(k, [])
    gl = []
    for e in gs:
        d = clean_georges_gloss(e["d"])
        if d and not d.lower().startswith("s. ") and d not in gl:
            gl.append(d)
    if gl:
        return gl[:3], "georges"
    return [], ""


MACRON = {"A": "ā", "E": "ē", "I": "ī", "O": "ō", "U": "ū"}


def fix_itype(s: str) -> str:
    """Im Perseus-Georges sind lange Vokale am Wortanfang als Großbuchstaben kodiert (Avī -> āvī)."""
    s = re.sub(r"\b([AEIOU])(?=[a-zāēīōūăĕĭŏŭ])", lambda m: MACRON[m.group(1)], s)
    s = re.sub(r",\s*sum\b", " sum", s)
    keep = []
    for part in s.split(","):
        p = part.strip()
        if not p or len(p) > 14 or not re.match(r"^[-a-zāēīōūăĕĭŏŭȳ. ()]+$", p):
            break
        if " " in p and any(len(x) > 5 for x in p.split()) or "d.i" in p or len(p.replace(" ", "")) > 9:
            break
        keep.append(p)
    return ", ".join(keep)


def georges_pick(word: str, pos: str):
    """Passenden Georges-Eintrag zu Wort + Wortart wählen (Homographen wie furor/fūror)."""
    gs = GEORGES.get(norm(word), [])
    if not gs:
        return None

    def fits(e):
        it, g = (e.get("i") or ""), (e.get("g") or "")
        if pos in ("noun", "name"):
            return bool(re.search(r"\b[mfn]\.", g))
        if pos == "verb":
            return bool(re.search(r"(re|rī|ī)\s*$", it) or re.search(r"(āre|ēre|ere|īre|ārī|ērī|ī)\b", it))
        if pos == "adj":
            return bool(re.search(r"\b(a, um|e|adi)", it + " " + g, re.I)) or not g
        if pos == "adv":
            return "Adv" in g
        if pos == "prep":
            return "Praep" in g
        if pos == "conj":
            return "Coni" in g
        return True

    plain = strip_diacritics(word)
    exact = [e for e in gs if e["h"] == word or strip_diacritics(e["h"]).lower() == plain.lower() and e["h"] == word]
    for pool in (exact, gs):
        for e in pool:
            if fits(e):
                return e
    return gs[0]


def georges_header(word: str, pos: str = ""):
    e = georges_pick(word, pos)
    if not e:
        return ""
    head = word
    it = fix_itype(e.get("i") or "")
    if it:
        head += ", " + it
    g = e.get("g") or ""
    if g and len(g) <= 12 and "d.i" not in g:
        head += " " + g
    return head


@lru_cache(maxsize=None)
def lemma_info(lid: int):
    r = con.execute("SELECT * FROM lemma WHERE id=?", (lid,)).fetchone()
    word, pos = r["word"], r["pos"]
    en = [g if len(g) <= 110 else g[:107] + "…" for g in json.loads(r["gloss_en"])]
    info = {"w": word, "p": pos, "en": en[:2]}
    de, src = german_glosses(word, pos)
    rel = ""
    parent = r["parent"] or ""
    if parent and en:
        for pat, de_rel in REL_PATTERNS:
            if re.search(pat, en[0], re.I):
                rel = de_rel
                break
    if parent:
        info["par"] = parent
        info["rel"] = rel or "Form von"
        pde, psrc = german_glosses(parent, "verb" if pos in ("verb", "participle") else pos)
        if not pde:
            pr = con.execute("SELECT word,pos FROM lemma WHERE word=? LIMIT 1", (parent,)).fetchone()
            if pr:
                pde, psrc = german_glosses(pr["word"], pr["pos"])
        info["pde"] = pde
        if not de:
            de, src = [], ""
    info["de"] = [g if len(g) <= 140 else g[:137] + "…" for g in de[:3]]
    if "pde" in info:
        info["pde"] = [g if len(g) <= 140 else g[:137] + "…" for g in info["pde"][:3]]
    info["src"] = src
    hd = georges_header(word, pos)
    if hd:
        info["gh"] = hd
    elif r["head"]:
        info["eh"] = r["head"]
    return info


def find_lemma_ids(lemma_text: str):
    k = norm(lemma_text)
    return [r[0] for r in con.execute("SELECT id FROM lemma WHERE key=? AND is_formof=0", (k,))]


GRAMMAR_GLOSS = re.compile(
    r'^\["(first|second|third)-person|^\["(nominative|genitive|dative|accusative|ablative|vocative)\b'
    r'|^\["(present|perfect|future|imperfect|pluperfect)( (active|passive))?( (infinitive|participle))? of'
    r'|\bdepn of\b|^\["inflection of', re.I)


@lru_cache(maxsize=None)
def candidates(n: str):
    """Alle (lemma_id, tags, form) für einen normalisierten Wortlaut."""
    rows = con.execute(
        "SELECT f.form, f.lemma_id, f.tags, l.word, l.pos, l.is_formof, l.gloss_en FROM form f JOIN lemma l ON l.id=f.lemma_id "
        "WHERE f.norm=?", (n,)).fetchall()
    out = []
    seen = set()
    for r in rows:
        if r["word"].startswith("-") or r["word"].endswith("-") or r["pos"] in ("suffix", "prefix", "phrase"):
            continue
        if r["tags"] == "lemma" and r["is_formof"]:
            continue
        if r["tags"] == "lemma" and GRAMMAR_GLOSS.search(r["gloss_en"] or ""):
            continue  # Pseudo-Lemma, das nur eine Flexionsform beschreibt (abūtere -> abūtor)
        key = (r["lemma_id"], r["tags"])
        if key in seen:
            continue
        seen.add(key)
        out.append((r["lemma_id"], r["tags"], r["form"], r["pos"], r["word"]))
    # reine Formeinträge (unregelmäßige Formen, Steigerung von Adverbien: longissimē -> longē)
    for r in con.execute("SELECT form,target,pos,tags FROM formof WHERE norm=?", (n,)):
        exact = [x[0] for x in con.execute("SELECT id FROM lemma WHERE word=? AND pos=? AND is_formof=0",
                                           (r["target"], r["pos"]))]
        for lid in (exact or find_lemma_ids(r["target"]))[:1]:
            if any(o[0] == lid for o in out) and r["pos"] != "adv":
                continue  # Form ist schon über die Flexionstabelle bekannt
            key = (lid, r["tags"])
            if key not in seen:
                seen.add(key)
                out.append((lid, r["tags"], r["form"], r["pos"], r["target"]))
    return out


def lemma_rank(lid, word):
    return FREQ.get(norm(word), 0)


def score(c, tok_lemma, tok_tags, tok_pos):
    lid, tags, form, pos, word = c
    s = 0.0
    tl = norm(tok_lemma)
    if tl and (norm(word) == tl):
        s += 10
    else:
        par = lemma_info(lid).get("par")
        if par and norm(par) == tl:
            s += 9
    if tok_pos and pos in UPOS2POS.get(tok_pos, set()):
        s += 2
    ctags = set(tags.split())
    s += len(ctags & tok_tags) * 1.0
    s -= len((ctags - {"lemma"}) - tok_tags) * 0.6
    s += min(lemma_rank(lid, word), 5000) / 100000
    return s


# ---------------------------------------------------------------- TEI

def local(tag):
    return tag.split("}")[-1] if isinstance(tag, str) else ""


SKIP = {"note", "bibl", "head", "del", "figure", "ref", "label", "argument"}


def text_of(el, first=True):
    parts = []
    if el.text:
        parts.append(el.text)
    for ch in el:
        t = local(ch.tag)
        if t in SKIP:
            pass
        elif t == "lb":
            parts.append(" ")
        elif t == "reg":
            s = text_of(ch, False)
            parts.append(s[:1].upper() + s[1:])
        elif t == "gap":
            parts.append(" … ")
        elif t == "choice":
            kids = {local(k.tag): k for k in ch}
            pick = kids.get("expan") or kids.get("reg") or kids.get("corr") or (list(ch)[0] if len(ch) else None)
            if pick is not None:
                parts.append(text_of(pick, False))
        else:
            parts.append(text_of(ch, False))
        if ch.tail:
            parts.append(ch.tail)
    s = "".join(parts)
    if first:
        s = re.sub(r"\s+", " ", s).strip()
        s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    return s


def parent_map(root):
    return {c: p for p in root.iter() for c in p}


NO_BOOK_PREFIX = {}


def unit_title(div, pm, label):
    n = div.get("n", "")
    book = ""
    p = pm.get(div)
    while p is not None:
        if local(p.tag) == "div" and p.get("subtype") == "book" and re.match(r"^\d+$", p.get("n", "")):
            book = p.get("n")
            break
        p = pm.get(p)
    if book and div.get("subtype") != "book" and not NO_BOOK_PREFIX.get("on"):
        return f"{label} {book},{n}".strip()
    return f"{label} {n}".strip()


def blocks_of(unit, w):
    blocks = []
    for h in unit.findall(f"{TEI}head"):
        t = text_of(h)
        if t:
            blocks.append({"t": "h", "x": t})
    if w["kind"] == "vers":
        for el in unit.iter():
            tag = local(el.tag)
            if tag == "head" and el is not unit and el not in unit.findall(f"{TEI}head"):
                t = text_of(el)
                if t:
                    blocks.append({"t": "h", "x": t})
            elif tag == "l":
                t = text_of(el)
                if not t:
                    continue
                b = {"t": "l", "x": t, "n": el.get("n", "")}
                if "indent" in (el.get("rend") or ""):
                    b["i"] = 1
                blocks.append(b)
            elif tag == "lg" and blocks and blocks[-1]["t"] == "l":
                blocks[-1]["e"] = 1  # Strophenende vor neuer Gruppe
            elif tag == "p" and not list(el.iter(f"{TEI}l")):
                t = text_of(el)
                if t:
                    blocks.append({"t": "p", "x": t})
        return blocks
    para = w.get("para")
    divs = [d for d in unit.iter(f"{TEI}div") if d.get("subtype") == para] if para else []
    if divs:
        for d in divs:
            ps = [text_of(p) for p in d.iter(f"{TEI}p")]
            if not ps:
                ps = [text_of(d)]
            t = " ".join(x for x in ps if x)
            if t:
                blocks.append({"t": "p", "x": t, "n": d.get("n", "")})
    else:
        for p in unit.iter(f"{TEI}p"):
            t = text_of(p)
            if t:
                blocks.append({"t": "p", "x": t})
    return blocks


def extract_units(w):
    units = []
    for f in w["files"]:
        root = ET.parse(RAW / PERSEUS / f).getroot()
        body = root.find(f".//{TEI}body")
        edition = body.find(f"{TEI}div") if body is not None else None
        pm = parent_map(root)
        NO_BOOK_PREFIX["on"] = w.get("book_prefix") is False
        if w["unit"] == "file":
            title = root.find(f".//{TEI}titleStmt/{TEI}title")
            units.append((text_of(title) if title is not None else f, edition))
        elif w["unit"] is None:
            units.append((w["de"], edition))
        else:
            for d in edition.iter(f"{TEI}div"):
                if d.get("subtype") == w["unit"] and d.get("type") != "edition":
                    units.append((unit_title(d, pm, w["unit_label"]), d))
    out = []
    for title, el in units:
        bl = blocks_of(el, w)
        if bl:
            out.append((title, bl))
    return out


# ---------------------------------------------------------------- Analyse

def analyze_unit(doc, blocks, offsets):
    """Ordnet spaCy-Tokens den Blöcken zu und erzeugt Segmente + Formen/Lemmata."""
    forms_idx, forms = {}, []
    lem_idx, lemmas = {}, []
    tag_idx, tags = {}, []

    def tag_ref(t):
        if t not in tag_idx:
            tag_idx[t] = len(tags)
            tags.append(t)
        return tag_idx[t]

    def lemma_ref(lid):
        if lid not in lem_idx:
            lem_idx[lid] = len(lemmas)
            lemmas.append(lemma_info(lid))
        return lem_idx[lid]

    def form_ref(n, cands):
        if n not in forms_idx:
            forms_idx[n] = len(forms)
            forms.append([[lemma_ref(c[0]), tag_ref(c[1]), c[2]] for c in cands])
        return forms_idx[n]

    def enclitic_seg(surface, n):
        key = "@" + n
        if key not in forms_idx:
            forms_idx[key] = len(forms)
            lemmas.append({"w": ENCLITICS[n], "p": "enclitic",
                           "de": {"que": ["und"], "ne": ["Fragepartikel (…?)"], "ue": ["oder"], "ve": ["oder"],
                                  "cum": ["mit (nachgestellt: mecum = mit mir)"]}[n],
                           "en": [], "src": "lector"})
            forms.append([[len(lemmas) - 1, tag_ref("enclitic"), ENCLITICS[n]]])
        return [surface, forms_idx[key], 0]

    toks_by_block = defaultdict(list)
    bi = 0
    for t in doc:
        while bi + 1 < len(offsets) and t.idx >= offsets[bi + 1]:
            bi += 1
        toks_by_block[bi].append(t)

    stats = {"words": 0, "nocand": 0}
    for bi, b in enumerate(blocks):
        if b["t"] == "h":
            continue
        x = b["x"]
        base = offsets[bi]
        segs = []
        pos = 0
        for t in toks_by_block[bi]:
            st = t.idx - base
            en = st + len(t)
            if st < pos or en > len(x):
                continue
            surface = x[st:en]
            if not WORD_RE.match(surface):
                continue
            if st > pos:
                segs.append(x[pos:st])
            n = norm(surface)
            stats["words"] += 1
            tok_tags = ud_to_tags(t.morph.to_dict())
            cands = candidates(n)
            enclitic = False
            if not cands and n in ENCLITICS and st > 0 and x[st - 1].isalpha():
                enclitic = True
            if enclitic:
                segs.append(enclitic_seg(surface, n))
                pos = en
                continue
            if not cands:
                # Enklitikon, das LatinCy nicht abgetrennt hat (nihilne, virumque …)
                for enc in ("que", "ne", "ue"):
                    stem_n = n[: -len(enc)]
                    if n.endswith(enc) and len(stem_n) >= 2 and candidates(stem_n):
                        sc = candidates(stem_n)
                        cut = len(surface) - len(enc)
                        best = max(range(len(sc)), key=lambda i: score(sc[i], t.lemma_, tok_tags, t.pos_))
                        segs.append([surface[:cut], form_ref(stem_n, sc), best])
                        segs.append(enclitic_seg(surface[cut:], enc))
                        break
                else:
                    enc = None
                if enc:
                    pos = en
                    continue
            if not cands:
                # Modell-Lemma als Notlösung
                lids = find_lemma_ids(t.lemma_)
                if lids:
                    cands = [(lids[0], " ".join(sorted(tok_tags)), surface, "", t.lemma_)]
            if not cands:
                # Georges als letzte Quelle (v. a. Eigennamen)
                for cand_word in (t.lemma_, surface):
                    e = georges_pick(cand_word, "name" if surface[:1].isupper() else "")
                    if e:
                        key = "#" + n
                        if key not in forms_idx:
                            head = e["h"]
                            it = fix_itype(e.get("i") or "")
                            gl = clean_georges_gloss(next((x["d"] for x in GEORGES[norm(e["h"])] if x["h"] == e["h"]), ""))
                            lemmas.append({"w": head, "p": "name" if head[:1].isupper() else "", "de": [gl] if gl else [],
                                           "en": [], "src": "georges",
                                           "gh": head + (", " + it if it else "") + (" " + e["g"] if e.get("g") else "")})
                            forms_idx[key] = len(forms)
                            forms.append([[len(lemmas) - 1, tag_ref(" ".join(sorted(tok_tags)) or "lemma"), surface]])
                        segs.append([surface, forms_idx[key], 0])
                        break
                else:
                    e = None
                if e:
                    pos = en
                    continue
            if not cands:
                stats["nocand"] += 1
                segs.append([surface, -1, -1])
                pos = en
                continue
            scored = sorted(range(len(cands)), key=lambda i: -score(cands[i], t.lemma_, tok_tags, t.pos_))
            best = scored[0]
            # stabile Reihenfolge je Form: nach Lemma-Häufigkeit, damit die Liste ruhig wirkt
            fi = form_ref(n, cands)
            segs.append([surface, fi, best])
            pos = en
        if pos < len(x):
            segs.append(x[pos:])
        b["s"] = segs
        del b["x"]
    return forms, lemmas, tags, stats


def main(only=None):
    import spacy

    print("LatinCy laden …", file=sys.stderr)
    nlp = spacy.load("la_core_web_lg", exclude=["ner"])
    nlp.max_length = 2_000_000
    works_dir = APP_DATA / "works"
    works_dir.mkdir(parents=True, exist_ok=True)
    catalog = []
    cat_path = APP_DATA / "catalog.json"
    old = {w["id"]: w for w in json.loads(cat_path.read_text(encoding="utf-8"))} if cat_path.exists() else {}
    for w in WORKS:
        if only and w["id"] not in only:
            if w["id"] in old:
                catalog.append(old[w["id"]])
            continue
        t0 = time.time()
        units = extract_units(w)
        wd = works_dir / w["id"]
        wd.mkdir(exist_ok=True)
        for f in wd.glob("*.json"):
            f.unlink()
        texts, offs = [], []
        for _title, blocks in units:
            offsets, parts, cur = [], [], 0
            for b in blocks:
                offsets.append(cur)
                parts.append(b["x"])
                cur += len(b["x"]) + 1
            texts.append("\n".join(parts))
            offs.append(offsets)
        meta_units = []
        total = {"words": 0, "nocand": 0}
        for i, doc in enumerate(nlp.pipe(texts, batch_size=4)):
            title, blocks = units[i]
            forms, lemmas, tags, st = analyze_unit(doc, blocks, offs[i])
            for k in total:
                total[k] += st[k]
            data = {"title": title, "blocks": blocks, "forms": forms, "lemmas": lemmas, "tags": tags}
            (wd / f"{i}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            first = next((b for b in blocks if b["t"] != "h"), None)
            preview = ""
            if first:
                preview = "".join(s if isinstance(s, str) else s[0] for s in first["s"])[:90]
            meta_units.append({"t": title, "w": st["words"], "p": preview})
        meta = {k: w[k] for k in ("id", "author", "title", "de", "kind", "epoch", "year", "blurb")}
        meta["units"] = meta_units
        meta["words"] = total["words"]
        meta["source"] = "Perseus Digital Library (CC BY-SA 4.0)"
        (wd / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        catalog.append({k: meta[k] for k in ("id", "author", "title", "de", "kind", "epoch", "year", "blurb", "words")}
                       | {"units": len(meta_units)})
        print(f"{w['id']}: {len(units)} Abschnitte, {total['words']} Wörter, ohne Analyse {total['nocand']} "
              f"({100 * total['nocand'] / max(1, total['words']):.1f} %), {time.time() - t0:.0f} s", file=sys.stderr)
        cat_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=1), encoding="utf-8")
    cat_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main(set(sys.argv[1:]) or None)
