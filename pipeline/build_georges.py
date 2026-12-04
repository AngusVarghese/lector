"""Georges (1913), Perseus-TEI -> Wörterbuch-Shards für die App + Kurzbedeutungen.

Ausgabe:
  app/public/data/dict/georges/<prefix>.json   {normkey: [eintrag, ...]}
  app/public/data/dict/georges/index.json      Liste der Präfixe
  build/georges_short.json                     {normkey: [kurzbedeutung, ...]}
"""
import html
import json
import re
from collections import defaultdict

from common import APP_DATA, BUILD, RAW, norm

SRC = RAW / "georges" / "Georges.xml"
OUT = APP_DATA / "dict" / "georges"
MAX_SHARD = 350_000  # Bytes; größere Shards werden feiner aufgeteilt

ENTRY_RE = re.compile(r"<entryFree n=\"(\d+)\">(.*?)</entryFree>", re.S)
ORTH_RE = re.compile(r'<orth key="([^"]*)">([^<]*)</orth>')
SENSE_RE = re.compile(r'<sense(?: level="(\d+)")?(?: n="([^"]*)")?\s*>(.*?)</sense>', re.S)


def field(tag, s):
    m = re.search(rf"<{tag}>(.*?)</{tag}>", s, re.S)
    return clean_text(m.group(1)) if m else ""


def clean_text(s):
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def sense_html(s):
    """Belegstellen (<bibl>) werden zu <cite>, alles andere wird reiner Text."""
    def plain(x):  # wie clean_text, aber Ränder bleiben (Leerzeichen um Belegstellen)
        return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", x)))

    out = []
    pos = 0
    for m in re.finditer(r"<bibl>(.*?)</bibl>", s, re.S):
        out.append(html.escape(plain(s[pos:m.start()]), quote=False))
        out.append("<cite>" + html.escape(clean_text(m.group(1)), quote=False) + "</cite>")
        pos = m.end()
    out.append(html.escape(plain(s[pos:]), quote=False))
    txt = "".join(out)
    txt = re.sub(r"</cite>(?=[^\s,.;:)\]–-])", "</cite> ", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


AUTHOR_ABBR = re.compile(r"\b[A-Z][a-z]{1,9}\.(?:\s|$|:|,)")
SKIP_WORDS = re.compile(r"^(eig|übh|bes|dah|meton|übtr|trop|poet|insbes|im allg|subst|absol|m\. Acc|m\. Abl|m\. Dat|m\. Genet|intr|tr|refl|act|pass|med)\.?:?\s*", re.I)


def short_gloss(senses):
    """Kurze deutsche Bedeutung aus den ersten Bedeutungsblöcken (Heuristik)."""
    parts = []
    for level, _n, raw in senses:
        txt = clean_text(re.sub(r"<bibl>.*?</bibl>", "", raw, flags=re.S))
        txt = re.sub(r"\([^()]*\)", "", txt)
        txt = re.sub(r"\[[^\]]*\]", "", txt)
        txt = re.sub(r"\s+", " ", txt).strip(" ,;:.–-")
        while True:
            t2 = SKIP_WORDS.sub("", txt)
            if t2 == txt:
                break
            txt = t2.strip(" ,;:.–-")
        if not txt or len(txt) < 3:
            continue
        txt = re.split(r":| – |;", txt)[0]
        segs = []
        for seg in txt.split(","):
            seg = seg.strip()
            if not seg:
                continue
            if AUTHOR_ABBR.search(seg + " ") or len(seg) > 45:
                break
            segs.append(seg)
            if sum(len(x) for x in segs) > 70:
                break
        if segs:
            parts.append(", ".join(segs))
        if len(parts) >= 2 or sum(len(p) for p in parts) > 60:
            break
    g = "; ".join(parts)
    if g.lower().startswith("s. ") or g.startswith("= "):
        return g[:80]
    return g[:110]


def main():
    s = SRC.read_text(encoding="utf-8")
    shards = defaultdict(dict)
    short = defaultdict(list)
    n = 0
    for m in ENTRY_RE.finditer(s):
        body = m.group(2)
        om = ORTH_RE.search(body)
        if not om:
            continue
        head = om.group(2).strip()
        key = norm(head)
        if not key:
            continue
        senses = [(int(l) if l else 0, nn or "", raw) for l, nn, raw in SENSE_RE.findall(body)]
        entry = {
            "h": head,
            "i": field("itype", body),
            "g": field("gen", body),
            "e": field("etym", body),
            "s": [[lvl, nn, sense_html(raw)] for lvl, nn, raw in senses],
        }
        shards[key[:2]].setdefault(key, []).append(entry)
        sg = short_gloss(senses)
        short[key].append({"h": head, "i": entry["i"], "g": entry["g"], "d": sg})
        n += 1

    # Shards schreiben, zu große feiner aufteilen
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    prefixes = []

    def write(prefix, data):
        txt = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        if len(txt.encode()) > MAX_SHARD and len(prefix) < 4:
            sub = defaultdict(dict)
            for k, v in data.items():
                sub[k[: len(prefix) + 1]][k] = v
            for p2, d2 in sub.items():
                write(p2, d2)
            return
        (OUT / f"g-{prefix}.json").write_text(txt, encoding="utf-8")  # Präfix: Windows reserviert CON, AUX, NUL, PRN
        prefixes.append(prefix)

    for p, d in sorted(shards.items()):
        write(p, d)
    (OUT / "index.json").write_text(json.dumps(sorted(prefixes)), encoding="utf-8")
    BUILD.mkdir(exist_ok=True)
    (BUILD / "georges_short.json").write_text(json.dumps(short, ensure_ascii=False), encoding="utf-8")
    print(f"{n} Einträge, {len(prefixes)} Shards")


if __name__ == "__main__":
    main()
