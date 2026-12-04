"""Englisches Wiktionary (kaikki.org, Latein) -> SQLite-Formenindex + Lemmata.

Tabellen:
  lemma(id, word, key, pos, head, gloss_en, parent)   parent = Lemma-Wort bei Partizipien u. ä.
  form(norm, form, lemma_id, tags)                     alle flektierten Formen
"""
import json
import re
import sqlite3
import sys

from common import BUILD, RAW, norm

SRC = RAW / "enwikt" / "latin.jsonl"
DB = BUILD / "lexicon.sqlite"

SKIP_FORM_TAGS = {"table-tags", "inflection-template", "class", "romanization"}
DROP_TAGS = {"form-of", "canonical", "declension-1", "declension-2", "declension-3", "declension-4",
             "declension-5", "conjugation-1", "conjugation-2", "conjugation-3", "conjugation-4",
             "irregular", "alt-of", "alternative", "Classical-Latin", "Late-Latin", "Medieval-Latin",
             "Ecclesiastical-Latin", "Old-Latin", "poetic", "archaic", "obsolete", "rare", "error-unknown-tag"}
POS_KEEP = {"noun", "verb", "adj", "adv", "pron", "det", "num", "prep", "conj", "intj", "name",
            "particle", "postp", "participle", "phrase", "suffix", "prefix", "abbrev", "contraction"}


def canonical_word(d):
    for f in d.get("forms", []):
        if "canonical" in f.get("tags", []) and f.get("form") and " " not in f["form"]:
            return f["form"]
    return d["word"]


def clean_gloss(g):
    g = re.sub(r"\s+", " ", g).strip()
    return g


def main():
    BUILD.mkdir(exist_ok=True)
    if DB.exists():
        DB.unlink()
    con = sqlite3.connect(DB)
    con.executescript(
        """
        PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
        CREATE TABLE lemma(id INTEGER PRIMARY KEY, word TEXT, key TEXT, pos TEXT, head TEXT,
                           gloss_en TEXT, parent TEXT, is_formof INTEGER);
        CREATE TABLE form(norm TEXT, form TEXT, lemma_id INTEGER, tags TEXT);
        CREATE TABLE formof(norm TEXT, form TEXT, target TEXT, pos TEXT, tags TEXT);
        """
    )
    lid = 0
    n = 0
    lem_rows, form_rows, formof_rows = [], [], []
    with open(SRC, encoding="utf-8") as fh:
        for line in fh:
            n += 1
            d = json.loads(line)
            if d.get("lang_code") != "la":
                continue
            pos = d.get("pos")
            if pos not in POS_KEEP:
                continue
            senses = d.get("senses", [])
            word = canonical_word(d)
            table = [f for f in d.get("forms", []) if f.get("source") in ("declension", "conjugation", "inflection")]
            formof_senses = [s for s in senses if s.get("form_of")]
            real_senses = [s for s in senses if not s.get("form_of") and s.get("glosses")
                           and "no-gloss" not in s.get("tags", [])]

            if formof_senses and not real_senses and not table:
                # reine Formeinträge: rosā -> rosa (abl. sg.)
                for s in formof_senses:
                    tags = [t for t in s.get("tags", []) if t not in DROP_TAGS]
                    tgt = s["form_of"][0].get("word", "")
                    formof_rows.append((norm(word), word, tgt, pos, " ".join(sorted(tags))))
                continue

            lid += 1
            glosses = []
            for s in real_senses:
                g = "; ".join(clean_gloss(x) for x in s["glosses"])
                if g and g not in glosses:
                    glosses.append(g)
            parent = ""
            if formof_senses:
                parent = formof_senses[0]["form_of"][0].get("word", "")
                if not glosses:
                    glosses = [clean_gloss(formof_senses[0]["glosses"][0])] if formof_senses[0].get("glosses") else []
            head = ""
            if d.get("head_templates"):
                head = d["head_templates"][0].get("expansion", "")
            lem_rows.append((lid, word, norm(word), pos, head, json.dumps(glosses[:6], ensure_ascii=False),
                             parent, 1 if (formof_senses and not real_senses) else 0))
            seen = set()
            for f in table:
                tags = f.get("tags", [])
                form = f.get("form", "")
                if not form or " " in form or set(tags) & SKIP_FORM_TAGS or form in ("-", "—"):
                    continue
                for alt in re.split(r"[,/]", form):
                    alt = alt.strip()
                    if not alt:
                        continue
                    t = " ".join(sorted(x for x in tags if x not in DROP_TAGS))
                    k = (norm(alt), t)
                    if k in seen:
                        continue
                    seen.add(k)
                    form_rows.append((k[0], alt, lid, t))
            # Grundform selbst immer auffindbar machen
            if norm(word) not in {k[0] for k in seen}:
                form_rows.append((norm(word), word, lid, "lemma"))
            if len(form_rows) > 200_000:
                con.executemany("INSERT INTO lemma VALUES (?,?,?,?,?,?,?,?)", lem_rows)
                con.executemany("INSERT INTO form VALUES (?,?,?,?)", form_rows)
                con.executemany("INSERT INTO formof VALUES (?,?,?,?,?)", formof_rows)
                lem_rows, form_rows, formof_rows = [], [], []
                print(f"\r{n} Zeilen, {lid} Lemmata", end="", file=sys.stderr)
    con.executemany("INSERT INTO lemma VALUES (?,?,?,?,?,?,?,?)", lem_rows)
    con.executemany("INSERT INTO form VALUES (?,?,?,?)", form_rows)
    con.executemany("INSERT INTO formof VALUES (?,?,?,?,?)", formof_rows)
    con.executescript(
        """
        CREATE INDEX form_norm ON form(norm);
        CREATE INDEX formof_norm ON formof(norm);
        CREATE INDEX lemma_key ON lemma(key);
        CREATE INDEX lemma_word ON lemma(word);
        """
    )
    con.commit()
    c = con.execute("SELECT (SELECT count(*) FROM lemma),(SELECT count(*) FROM form),(SELECT count(*) FROM formof)").fetchone()
    print(f"\nLemmata {c[0]}, Formen {c[1]}, Formeinträge {c[2]}")


if __name__ == "__main__":
    main()
