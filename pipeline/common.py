"""Gemeinsame Hilfsfunktionen der Datenpipeline."""
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
BUILD = ROOT / "build"
APP_DATA = ROOT.parent / "app" / "public" / "data"


def strip_diacritics(s: str) -> str:
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return unicodedata.normalize("NFC", s)


def norm(s: str) -> str:
    """Schlüssel für den Abgleich: klein, ohne Längen/Kürzen, j->i, v->u."""
    s = strip_diacritics(s).lower()
    s = s.replace("ў", "y").replace("æ", "ae").replace("œ", "oe")
    s = s.replace("j", "i").replace("v", "u")
    return re.sub(r"[^a-z]", "", s)


def shard_of(key: str) -> str:
    """Zwei-Buchstaben-Shard für Wörterbuchdateien (z. B. 'am')."""
    k = norm(key)
    if not k:
        return "_"
    return (k + "_")[:2]
