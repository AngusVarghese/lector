import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadUnit, loadWork, normKey } from "../data";
import { parseTags } from "../grammar";
import { go, href } from "../router";
import { addToLibrary, recordProgress, useSettings, type Settings } from "../store";
import type { Block, Unit, WorkMeta, WordSeg } from "../types";
import { IconBack, IconChevron, IconText } from "../components/Icons";
import { WordSheet, type Selection } from "../components/WordSheet";
import { DisplayPanel } from "../components/DisplayPanel";

/** Groß-/Kleinschreibung des Originals auf die Form mit Längen übertragen. */
function withMacrons(surface: string, form: string) {
  if (normKey(surface) !== normKey(form)) return surface;
  // Form in Grundbuchstabe + Diakritika zerlegen; Buchstaben (u/v, i/j, Großschreibung) bleiben wie im Original
  const groups: string[] = [];
  for (const ch of form.normalize("NFD")) {
    if (/[̀-ͯ]/.test(ch) && groups.length) groups[groups.length - 1] += ch;
    else groups.push("");
  }
  if (groups.length !== surface.length) return surface;
  return groups.map((marks, i) => surface[i] + marks.replace(/[^̄]/g, "")).join("").normalize("NFC");
}

interface WordProps {
  seg: WordSeg;
  unit: Unit;
  bi: number;
  si: number;
  selected: boolean;
  settings: Settings;
}

const Word = memo(function Word({ seg, unit, bi, si, selected, settings }: WordProps) {
  const [surface, fi, pick] = seg;
  let cls = "w";
  let text = surface;
  if (fi < 0) cls += " w-unknown";
  else {
    const a = unit.forms[fi]?.[pick];
    if (a) {
      const lem = unit.lemmas[a[0]];
      const parsed = parseTags(unit.tags[a[1]], lem?.p);
      if (settings.markCases && parsed.caseKey) cls += ` c-${parsed.caseKey}`;
      if (settings.markVerbs && parsed.kind === "finite") cls += " v-fin";
      if (settings.markVerbs && parsed.kind === "infinite") cls += " v-inf";
      if (settings.macrons) text = withMacrons(surface, a[2]);
    }
  }
  if (selected) cls += " sel";
  return (
    <span className={cls} data-b={bi} data-s={si}>
      {text}
    </span>
  );
});

function BlockView({ block, bi, unit, sel, settings, kind }: {
  block: Block; bi: number; unit: Unit; sel: Selection | null; settings: Settings; kind: string;
}) {
  if (block.t === "h") return <h2 className="r-heading">{block.x}</h2>;
  const content = block.s?.map((s, si) =>
    typeof s === "string" ? (
      s
    ) : (
      <Word key={si} seg={s} unit={unit} bi={bi} si={si} settings={settings}
            selected={sel?.bi === bi && sel?.si === si} />
    ),
  );
  if (block.t === "l") {
    const n = Number(block.n);
    const showNum = settings.verseNumbers && Number.isFinite(n) && n % 5 === 0;
    return (
      <div className={`r-line ${block.i ? "indent" : ""} ${block.e ? "stanza-end" : ""}`}>
        <span className="r-text">{content}</span>
        {showNum && <span className="r-num" aria-hidden>{n}</span>}
      </div>
    );
  }
  return (
    <p className={`r-para ${kind}`}>
      {block.n && <span className="r-sec" aria-hidden>{block.n}</span>}
      {content}
    </p>
  );
}

export function Reader({ id, unit: unitIdx }: { id: string; unit: number }) {
  const [settings] = useSettings();
  const [meta, setMeta] = useState<WorkMeta | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [error, setError] = useState(false);
  const [sel, setSel] = useState<Selection | null>(null);
  const [panel, setPanel] = useState(false);
  const [barHidden, setBarHidden] = useState(false);
  const [frac, setFrac] = useState(0);
  const textRef = useRef<HTMLDivElement>(null);
  const posKey = `lector.pos.${id}.${unitIdx}`;

  useEffect(() => {
    addToLibrary(id);
    loadWork(id).then(setMeta).catch(() => setError(true));
    loadUnit(id, unitIdx).then(setUnit).catch(() => setError(true));
  }, [id, unitIdx]);

  // Leseposition wiederherstellen
  useEffect(() => {
    if (!unit) return;
    const saved = Number(localStorage.getItem(posKey) || 0);
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - innerHeight;
      window.scrollTo(0, saved > 0.01 ? saved * max : 0);
    });
  }, [unit, posKey]);

  // Fortschritt + Kopfzeile ein-/ausblenden
  useEffect(() => {
    let last = scrollY;
    let t = 0;
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const f = max > 0 ? scrollY / max : 1;
      setFrac(f);
      if (Math.abs(scrollY - last) > 12) {
        setBarHidden(scrollY > last && scrollY > 80);
        last = scrollY;
      }
      clearTimeout(t);
      t = window.setTimeout(() => {
        localStorage.setItem(posKey, String(f));
        recordProgress(id, unitIdx, f);
      }, 400);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      clearTimeout(t);
    };
  }, [id, unitIdx, posKey]);

  const onTap = useCallback((e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-b]");
    if (!el) {
      setSel(null);
      return;
    }
    const bi = Number(el.dataset.b);
    const si = Number(el.dataset.s);
    setSel((cur) => (cur && cur.bi === bi && cur.si === si ? null : { bi, si }));
    // Wort sichtbar halten, wenn das Blatt es verdecken würde
    requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const limit = innerHeight * 0.42;
      if (r.bottom > limit) window.scrollBy({ top: r.bottom - limit + 24, behavior: "smooth" });
    });
  }, []);

  const blocks = useMemo(() => unit?.blocks ?? [], [unit]);
  const total = meta?.units.length ?? 0;
  const hasNext = unitIdx + 1 < total;

  const style = {
    "--r-size": `${settings.fontSize}px`,
    "--r-lh": settings.lineHeight,
  } as React.CSSProperties;

  return (
    <div className={`reader ${settings.markCases ? "marks" : ""} ${sel || panel ? "sheet-open" : ""}`} style={style}>
      <header className={`r-bar ${barHidden && !sel && !panel ? "hidden" : ""}`}>
        <button className="icon-btn" aria-label="Zurück zum Werk" onClick={() => go({ name: "work", id })}>
          <IconBack />
        </button>
        <div className="r-bar-title">
          <div className="r-bar-work">{meta?.title ?? ""}</div>
          <div className="r-bar-unit">{unit?.title ?? ""}</div>
        </div>
        <button className={`icon-btn ${panel ? "on" : ""}`} aria-label="Darstellung" onClick={() => { setPanel((p) => !p); setSel(null); }}>
          <IconText />
        </button>
        <div className="r-progress" style={{ transform: `scaleX(${frac})` }} />
      </header>

      {error && <p className="r-error">Dieser Abschnitt konnte nicht geladen werden. Bist du offline?</p>}
      {!unit && !error && <div className="r-loading"><div className="spinner" /></div>}

      {unit && (
        <article className={`r-text-wrap ${meta?.kind ?? ""}`} ref={textRef} onClick={onTap} lang="la">
          <div className="r-unit-head">
            <div className="eyebrow">{meta?.author}</div>
            <h1>{unit.title}</h1>
          </div>
          {blocks.map((b, bi) => (
            <BlockView key={bi} block={b} bi={bi} unit={unit} sel={sel} settings={settings} kind={meta?.kind ?? ""} />
          ))}
          <footer className="r-end">
            {hasNext ? (
              <a className="next-card" href={href({ name: "read", id, unit: unitIdx + 1 })}
                 onClick={() => { recordProgress(id, unitIdx, 1); localStorage.removeItem(`lector.pos.${id}.${unitIdx + 1}`); }}>
                <div>
                  <div className="eyebrow">Weiter</div>
                  <div className="next-title">{meta?.units[unitIdx + 1]?.t}</div>
                  <div className="muted small">{meta?.units[unitIdx + 1]?.p}</div>
                </div>
                <IconChevron />
              </a>
            ) : (
              <div className="the-end">
                <div className="finis">FINIS</div>
                <a className="btn" href={href({ name: "work", id })} onClick={() => recordProgress(id, unitIdx, 1)}>Zur Übersicht</a>
              </div>
            )}
          </footer>
        </article>
      )}

      {unit && sel && (
        <WordSheet unit={unit} sel={sel} workId={id} unitIdx={unitIdx} meta={meta} onClose={() => setSel(null)} />
      )}
      {panel && <DisplayPanel onClose={() => setPanel(false)} />}
    </div>
  );
}
