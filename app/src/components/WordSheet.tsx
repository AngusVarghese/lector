import { useEffect, useMemo, useState } from "react";
import { lookupGeorges } from "../data";
import { parseTags, POS_DE, POS_EN } from "../grammar";
import { saveVocab, useSettings, useStore, vocab } from "../store";
import type { Analysis, GeorgesEntry, Lemma, Unit, WorkMeta } from "../types";
import { IconBookmark, IconClose } from "./Icons";
import { useSwipeDown } from "./useSwipeDown";

export interface Selection {
  bi: number;
  si: number;
}

function headOf(l: Lemma) {
  return l.gh || l.eh || l.w;
}

function sentenceAround(unit: Unit, bi: number, si: number) {
  const segs = unit.blocks[bi].s ?? [];
  let text = "";
  let at = 0;
  segs.forEach((s, i) => {
    if (i === si) at = text.length;
    text += typeof s === "string" ? s : s[0];
  });
  // Bei Versen Nachbarzeilen dazunehmen
  const b = unit.blocks[bi];
  if (b.t === "l") {
    const prev = unit.blocks[bi - 1];
    const next = unit.blocks[bi + 1];
    const str = (x?: typeof b) => (x && x.t === "l" ? (x.s ?? []).map((s) => (typeof s === "string" ? s : s[0])).join("") : "");
    const before = str(prev);
    text = (before ? before + " / " : "") + text + (next ? " / " + str(next) : "");
    at += before ? before.length + 3 : 0;
  }
  const left = Math.max(text.lastIndexOf(".", at - 1), text.lastIndexOf("?", at - 1), text.lastIndexOf("!", at - 1), text.lastIndexOf(";", at - 1));
  const rights = [".", "?", "!", ";"].map((c) => text.indexOf(c, at)).filter((x) => x >= 0);
  const right = rights.length ? Math.min(...rights) + 1 : text.length;
  return text.slice(left + 1, right).trim();
}

function Glosses({ lemma, lang }: { lemma: Lemma; lang: "de" | "en" | "beide" }) {
  const de = lemma.de ?? [];
  const en = lemma.en ?? [];
  const showDe = lang !== "en" && de.length > 0;
  const showEn = lang === "en" || lang === "beide" || (!de.length && !lemma.pde?.length);
  return (
    <div className="glosses">
      {lemma.par && (
        <div className="relation">
          <span className="rel-label">{lemma.rel}</span> <span lang="la" className="rel-word">{lemma.par}</span>
          {lang !== "en" && lemma.pde && lemma.pde.length > 0 && <span className="rel-gloss"> – {lemma.pde.slice(0, 2).join("; ")}</span>}
        </div>
      )}
      {showDe && (
        <ol className="gloss-list">
          {de.map((g, i) => <li key={i}>{g}</li>)}
        </ol>
      )}
      {showEn && en.length > 0 && (
        <ol className={`gloss-list ${showDe ? "secondary" : ""}`} lang="en">
          {en.map((g, i) => <li key={i}>{g}</li>)}
        </ol>
      )}
      {!showDe && !en.length && !lemma.pde?.length && <p className="muted small">Keine Kurzbedeutung – siehe Georges.</p>}
      {showDe && lemma.src === "georges" && <div className="src-note">Kurzbedeutung aus dem Georges</div>}
      {!showDe && showEn && en.length > 0 && lang === "de" && <div className="src-note">Englisch (keine deutsche Kurzbedeutung vorhanden)</div>}
    </div>
  );
}

function GeorgesView({ word }: { word: string }) {
  const [entries, setEntries] = useState<GeorgesEntry[] | null>(null);
  useEffect(() => {
    let live = true;
    lookupGeorges(word).then((e) => live && setEntries(e)).catch(() => live && setEntries([]));
    return () => { live = false; };
  }, [word]);
  if (!entries) return <div className="georges"><div className="spinner small" /></div>;
  if (!entries.length) return <div className="georges muted small">Kein Eintrag im Georges gefunden.</div>;
  return (
    <div className="georges">
      {entries.map((e, k) => (
        <div key={k} className="g-entry">
          <div className="g-head">
            <b lang="la">{e.h}</b>{e.i && <span lang="la">, {e.i}</span>} {e.g && <i>{e.g}</i>}
          </div>
          {e.s.map(([lvl, n, html], i) => (
            <p key={i} className={`g-sense lvl-${Math.min(lvl, 5)}`}>
              {n && <span className="g-n">{n}.</span>} <span dangerouslySetInnerHTML={{ __html: html }} />
            </p>
          ))}
        </div>
      ))}
      <div className="src-note">K. E. Georges, Ausführliches lateinisch-deutsches Handwörterbuch (8. Aufl. 1913)</div>
    </div>
  );
}

export function WordSheet({ unit, sel, workId, unitIdx, meta, onClose }: {
  unit: Unit; sel: Selection; workId: string; unitIdx: number; meta: WorkMeta | null; onClose: () => void;
}) {
  const [settings] = useSettings();
  const saved = useStore(vocab);
  const seg = unit.blocks[sel.bi].s?.[sel.si];
  const [surface, fi, pick] = (Array.isArray(seg) ? seg : ["", -1, -1]) as [string, number, number];
  const analyses: Analysis[] = fi >= 0 ? unit.forms[fi] ?? [] : [];
  const [chosen, setChosen] = useState(pick);
  const [showAll, setShowAll] = useState(false);
  const [georges, setGeorges] = useState(false);
  const swipe = useSwipeDown(onClose);

  useEffect(() => {
    setChosen(pick);
    setShowAll(false);
    setGeorges(false);
  }, [sel.bi, sel.si, pick]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const a = analyses[chosen];
  const lemma = a ? unit.lemmas[a[0]] : undefined;
  const parsed = a ? parseTags(unit.tags[a[1]], lemma?.p, lemma?.w) : null;

  // Alternativen nach Lemma gruppieren
  const groups = useMemo(() => {
    const m = new Map<number, { lemma: Lemma; items: { idx: number; text: string }[] }>();
    analyses.forEach((an, idx) => {
      const l = unit.lemmas[an[0]];
      if (!m.has(an[0])) m.set(an[0], { lemma: l, items: [] });
      const txt = parseTags(unit.tags[an[1]], l.p, l.w).long;
      const g = m.get(an[0])!;
      if (!g.items.some((x) => x.text === txt)) g.items.push({ idx, text: txt });
    });
    // gewählte Gruppe zuerst
    return [...m.entries()].sort(([ka], [kb]) => (a && ka === a[0] ? -1 : a && kb === a[0] ? 1 : 0)).map(([, v]) => v);
  }, [analyses, unit, a]);

  const altCount = analyses.length - 1;
  const vocabKey = lemma ? `${lemma.w}|${lemma.p}` : `?${surface}`;
  const isSaved = saved.some((v) => v.key === vocabKey);
  const posLabel = lemma ? (settings.glossLang === "en" ? POS_EN[lemma.p] : POS_DE[lemma.p]) ?? "" : "";
  const georgesWord = lemma ? (lemma.par && !lemma.de.length ? lemma.par : lemma.w) : surface;

  const save = () => {
    if (!lemma || !parsed) return;
    saveVocab({
      key: vocabKey,
      lemma: lemma.w,
      head: headOf(lemma),
      pos: posLabel,
      gloss: (settings.glossLang === "en" ? lemma.en : lemma.de.length ? lemma.de : lemma.pde?.length ? lemma.pde : lemma.en).slice(0, 2).join("; "),
      form: surface,
      analysis: parsed.long,
      context: sentenceAround(unit, sel.bi, sel.si),
      workId,
      unit: unitIdx,
      ref: `${meta?.author ?? ""}, ${meta?.title ?? ""}, ${unit.title}`,
    });
  };

  return (
    <div className="sheet" role="dialog" aria-label={`Wort: ${surface}`} {...swipe}>
      <div className="sheet-grip" onClick={onClose} />
      <div className="sheet-scroll">
        <div className="sheet-head">
          <div className="sheet-word" lang="la">{surface}</div>
          <div className="sheet-actions">
            {lemma && (
              <button className={`icon-btn ${isSaved ? "on" : ""}`} onClick={save} aria-label={isSaved ? "Gemerkt" : "Merken"}>
                <IconBookmark filled={isSaved} />
              </button>
            )}
            <button className="icon-btn" onClick={onClose} aria-label="Schließen"><IconClose /></button>
          </div>
        </div>

        {lemma && parsed ? (
          <>
            <div className="lemma-line">
              <span className="lemma-head" lang="la">{headOf(lemma)}</span>
              {posLabel && <span className="pos">{posLabel}</span>}
            </div>

            <div className={`analysis-box ${chosen === pick ? "" : "manual"}`}>
              <div className="analysis-label">
                {chosen === pick ? (analyses.length > 1 ? "Vermutlich hier" : "Bestimmung") : "Deine Auswahl"}
              </div>
              <div className="analysis-main">
                {a && a[2] && a[2] !== surface && <span className="analysis-form" lang="la">{a[2]}</span>}
                <span>{parsed.long}</span>
              </div>
            </div>

            <Glosses lemma={lemma} lang={settings.glossLang} />

            {altCount > 0 && (
              <div className="alts">
                <button className="alts-toggle" onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}>
                  {showAll ? "Weniger anzeigen" : `Alle möglichen Bestimmungen (${analyses.length})`}
                </button>
                {showAll && (
                  <div className="alt-groups">
                    {groups.map((g, gi) => (
                      <div key={gi} className="alt-group">
                        <div className="alt-lemma">
                          <span lang="la">{headOf(g.lemma)}</span>
                          <span className="pos">{POS_DE[g.lemma.p] ?? ""}</span>
                          {(g.lemma.de[0] || g.lemma.pde?.[0] || g.lemma.en[0]) && (
                            <span className="alt-gloss">{g.lemma.de[0] ?? g.lemma.pde?.[0] ?? g.lemma.en[0]}</span>
                          )}
                        </div>
                        <ul>
                          {g.items.map((it) => (
                            <li key={it.idx}>
                              <button className={`alt-item ${it.idx === chosen ? "on" : ""}`} onClick={() => setChosen(it.idx)}>
                                <span>{it.text}</span>
                                {it.idx === pick && <span className="tag-suggest">Vorschlag</span>}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="muted">Für diese Form wurde keine Analyse gefunden (oft ein seltener Eigenname).</p>
        )}

        <div className="sheet-links">
          <button className={`btn btn-small ${georges ? "on" : ""}`} onClick={() => setGeorges((g) => !g)}>
            {georges ? "Georges ausblenden" : "Georges öffnen"}
          </button>
          <a className="btn btn-small btn-quiet" target="_blank" rel="noreferrer"
             href={`https://de.wiktionary.org/wiki/${encodeURIComponent((lemma?.w ?? surface).normalize("NFD").replace(/[̀-ͯ]/g, ""))}`}>
            Wiktionary ↗
          </a>
        </div>
        {georges && <GeorgesView word={georgesWord} />}
      </div>
    </div>
  );
}
