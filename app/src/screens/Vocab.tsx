import { useState } from "react";
import { href } from "../router";
import { removeVocab, useStore, vocab } from "../store";
import { IconDownload, IconTrash } from "../components/Icons";
import type { VocabItem } from "../types";

function toCsv(items: VocabItem[]) {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [["Latein", "Deutsch", "Form im Text", "Bestimmung", "Kontext", "Quelle"]];
  for (const v of items) rows.push([v.head, v.gloss, v.form, v.analysis, v.context, v.ref]);
  return rows.map((r) => r.map(esc).join(";")).join("\n");
}

function download(name: string, text: string) {
  const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function Vocab() {
  const items = useStore(vocab);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="screen">
      <header className="screen-head row">
        <div>
          <h1>Vokabeln</h1>
          <p className="lede">{items.length ? `${items.length} ${items.length === 1 ? "gemerktes Wort" : "gemerkte Wörter"}` :"Gemerkte Wörter erscheinen hier."}</p>
        </div>
        {items.length > 0 && (
          <button className="btn btn-small" onClick={() => download("lector-vokabeln.csv", toCsv(items))}>
            <IconDownload /> CSV (Anki)
          </button>
        )}
      </header>

      {!items.length && (
        <div className="empty">
          <p>Tippe beim Lesen auf ein Wort und dann auf das Lesezeichen, um es dir zu merken – samt Form, Bestimmung und Satz.</p>
          <a className="btn" href={href({ name: "library" })}>Zur Bibliothek</a>
        </div>
      )}

      <ul className="vocab-list">
        {items.map((v) => (
          <li key={v.key} className={`vocab-item ${open === v.key ? "open" : ""}`}>
            <button className="vocab-main" onClick={() => setOpen((o) => (o === v.key ? null : v.key))} aria-expanded={open === v.key}>
              <span className="vocab-head" lang="la">{v.head}</span>
              <span className="vocab-gloss">{v.gloss}</span>
            </button>
            {open === v.key && (
              <div className="vocab-detail">
                <div><span className="muted">Im Text:</span> <i lang="la">{v.form}</i> – {v.analysis}</div>
                {v.context && <blockquote lang="la">{v.context}</blockquote>}
                <div className="vocab-foot">
                  <a href={href({ name: "read", id: v.workId, unit: v.unit })} className="muted small">{v.ref}</a>
                  <button className="icon-btn" aria-label="Löschen" onClick={() => removeVocab(v.key)}><IconTrash /></button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
