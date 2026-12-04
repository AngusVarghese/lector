# Lector – Latein lesen

Mobile Lese-App (PWA) für lateinische Texte, angelehnt an Readibu: Text lesen, Wort antippen,
Grundform + Bestimmung + deutsche Bedeutung sehen.

* **Vorschlag im Kontext:** LatinCy (spaCy-Modell, MIT) bestimmt jedes Wort im Satz.
* **Alle Möglichkeiten:** Formenindex aus dem englischen Wiktionary (≈ 1,75 Mio. Formen).
* **Deutsch:** Kurzbedeutungen aus dem deutschen Wiktionary, sonst aus dem Georges;
  der vollständige Georges (1913, 54 539 Einträge) ist im Wortblatt aufklappbar.
* **Englisch:** schon in den Daten enthalten – in den Einstellungen umschaltbar.

Alles läuft vorab auf dem Rechner; die App selbst ist rein statisch und braucht keinen Server.

## App starten

```powershell
cd app
npm install
npm run dev        # http://localhost:5173, im WLAN auch vom Handy erreichbar (--host)
npm run build      # statische Dateien in app/dist
```

## Daten neu erzeugen (Pipeline)

Rohdaten liegen in `pipeline/raw/` (nicht versioniert):

| Ordner | Quelle |
|---|---|
| `georges/Georges.xml` | github.com/PonteIneptique/K-E-Georges-1913-TEI (Perseus-TEI) |
| `dewikt/latein.jsonl` | kaikki.org/dewiktionary/Latein |
| `enwikt/latin.jsonl` | kaikki.org/dictionary/Latin (≈ 1,3 GB) |
| `collatinus/` | github.com/biblissima/collatinus (nur Häufigkeiten) |
| `perseus/` | github.com/PerseusDL/canonical-latinLit (sparse checkout) |

```powershell
cd pipeline
python -m venv .venv
.venv\Scripts\python -m pip install "spacy>=3.8,<3.9" pillow https://huggingface.co/latincy/la_core_web_lg/resolve/main/la_core_web_lg-3.9.8-py3-none-any.whl
python build_georges.py      # Georges -> app/public/data/dict/georges + Kurzbedeutungen
python build_dewikt.py       # deutsches Wiktionary -> Kurzbedeutungen
python build_lexicon.py      # englisches Wiktionary -> build/lexicon.sqlite (Formenindex)
.venv\Scripts\python build_texts.py            # alle Werke aus catalog.py
.venv\Scripts\python build_texts.py ovid-met   # nur einzelne Werke
```

Neue Werke: Eintrag in `pipeline/catalog.py` ergänzen (Perseus-Datei, Gliederungsebene) und
`build_texts.py <id>` ausführen.

## Lizenzen der Daten

Texte: Perseus Digital Library (CC BY-SA 4.0) · Georges (gemeinfrei) · Wiktionary (CC BY-SA) ·
LatinCy (MIT) · Collatinus (GPL, nur Häufigkeitswerte).
