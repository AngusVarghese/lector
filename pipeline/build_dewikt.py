"""Deutsches Wiktionary (kaikki.org, Latein) -> kurze deutsche Bedeutungen.

Ausgabe build/de_glosses.json: {normkey: [{"p": pos, "w": wort, "g": [bedeutungen]}]}
Verben stehen im de. Wiktionary unter dem Infinitiv (amare); sie werden zusätzlich
unter der 1. Sg. Präs. (amo) abgelegt, weil die Lemmata sonst so heißen.
"""
import json
import re
from collections import defaultdict

from common import BUILD, RAW, norm

SRC = RAW / "dewikt" / "latein.jsonl"
FORM_OF = re.compile(
    r"^(\d\. Person|Nominativ|Genitiv|Dativ|Akkusativ|Ablativ|Vokativ|Lokativ|Infinitiv|Partizip|Gerundi|Supinum|"
    r"Positiv|Komparativ|Superlativ|Imperativ|Singular|Plural|Nebenform|Variante|alternative Schreibweise|"
    r"(maskuline|feminine|neutrale|Maskulinum|Femininum|Neutrum)).*\b(des|der|von)\b.*\b(Verbs?|Substantivs?|Adjektivs?|"
    r"Pronomens?|Partizips?|Numerales?|Adverbs?|Lemmas?|Wortes)\b", re.I)

FORM_OF_START = re.compile(r"^(\d\. Person|Nominativ|Genitiv|Dativ|Akkusativ|Ablativ|Vokativ|Lokativ|Infinitiv|"
                           r"Partizip|Gerundi|Supinum|Komparativ|Superlativ|Imperativ)")


def main():
    out = defaultdict(list)
    n_lem = 0
    for line in open(SRC, encoding="utf-8"):
        d = json.loads(line)
        word = d.get("word", "")
        pos = d.get("pos", "")
        glosses = []
        for s in d.get("senses", []):
            for g in s.get("glosses", []) or []:
                g = re.sub(r"\s+", " ", g).strip()
                if FORM_OF.match(g) or (FORM_OF_START.match(g) and re.search(r" (des|der|von) ", g)):
                    continue
                if g and g not in glosses:
                    glosses.append(g)
        if not glosses:
            continue
        n_lem += 1
        rec = {"p": pos, "w": word, "g": glosses[:6]}
        keys = {norm(word)}
        if pos == "verb":
            forms = [f for f in d.get("forms", []) if f.get("form") and " " not in f["form"]]
            first = [f["form"] for f in forms if {"first-person", "singular", "present", "indicative", "active"} <= set(f.get("tags", []))]
            if not first:
                first = [f["form"] for f in forms if {"first-person", "singular", "present", "indicative"} <= set(f.get("tags", []))]
            if not first:
                # kaikki liefert bei manchen Verben nur die Tabelle ohne Tags: 1. Eintrag nach der Kopfzeile
                cands = [f["form"] for f in forms if not f["form"].endswith("Person Singular")]
                if cands and norm(cands[0]).endswith("o") or (cands and norm(cands[0]).endswith(("or", "m"))):
                    first = [cands[0]]
            keys.update(norm(x) for x in first[:1])
        for k in keys:
            if k:
                out[k].append(rec)
    BUILD.mkdir(exist_ok=True)
    (BUILD / "de_glosses.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"{n_lem} Einträge mit Bedeutung, {len(out)} Schlüssel")


if __name__ == "__main__":
    main()
