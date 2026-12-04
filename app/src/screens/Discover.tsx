import { useEffect, useMemo, useState } from "react";
import { loadCatalog, prefetchWork } from "../data";
import { href } from "../router";
import { addToLibrary, library, useStore } from "../store";
import type { CatalogEntry } from "../types";
import { Cover } from "../components/Cover";
import { IconCheck, IconPlus, IconSearch } from "../components/Icons";

const FILTERS = [
  { key: "alle", label: "Alle" },
  { key: "prosa", label: "Prosa" },
  { key: "vers", label: "Dichtung" },
] as const;

export function formatWords(n: number) {
  return n >= 1000 ? `${(n / 1000).toLocaleString("de-DE", { maximumFractionDigits: 0 })} Tsd. Wörter` : `${n} Wörter`;
}

export function Discover() {
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("alle");
  const lib = useStore(library);

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(() => setError(true));
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (catalog ?? []).filter(
      (c) =>
        (filter === "alle" || c.kind === filter) &&
        (!needle || [c.author, c.title, c.de, c.blurb].some((s) => s.toLowerCase().includes(needle))),
    );
  }, [catalog, q, filter]);

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Entdecken</h1>
        <p className="lede">Klassische lateinische Texte – gemeinfrei, mit Formenanalyse für jedes Wort.</p>
      </header>

      <label className="search">
        <IconSearch />
        <input type="search" placeholder="Autor oder Titel suchen" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      <div className="chips" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.key} role="tab" aria-selected={filter === f.key} className={`chip ${filter === f.key ? "on" : ""}`}
                  onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <p className="muted">Der Katalog konnte nicht geladen werden.</p>}
      {!catalog && !error && <div className="skeleton-list">{[0, 1, 2].map((i) => <div key={i} className="skeleton-card" />)}</div>}

      <ul className="catalog">
        {shown.map((c) => {
          const inLib = Boolean(lib[c.id]);
          return (
            <li key={c.id} className="catalog-card">
              <a className="catalog-link" href={href({ name: "work", id: c.id })}>
                <Cover author={c.author} title={c.title} size="sm" />
                <div className="catalog-body">
                  <div className="catalog-kicker">
                    <span className={`badge badge-${c.kind}`}>{c.kind === "vers" ? "Dichtung" : "Prosa"}</span>
                    <span className="muted">{c.year}</span>
                  </div>
                  <div className="catalog-title">{c.title}</div>
                  <div className="catalog-author">{c.author} · {c.de}</div>
                  <p className="catalog-blurb">{c.blurb}</p>
                  <div className="muted small">{formatWords(c.words)} · {c.units} {c.units === 1 ? "Abschnitt" : "Abschnitte"}</div>
                </div>
              </a>
              <button
                className={`add-btn ${inLib ? "added" : ""}`}
                aria-label={inLib ? "In der Bibliothek" : "Zur Bibliothek hinzufügen"}
                onClick={() => {
                  if (!inLib) {
                    addToLibrary(c.id);
                    void prefetchWork(c.id);
                  }
                }}
              >
                {inLib ? <IconCheck /> : <IconPlus />}
              </button>
            </li>
          );
        })}
      </ul>

      <p className="footnote">
        Texte: Perseus Digital Library (CC BY-SA 4.0). Wörterbuch: K. E. Georges, Ausführliches lateinisch-deutsches
        Handwörterbuch (1913), Wiktionary (CC BY-SA). Formenanalyse: LatinCy (MIT).
      </p>
    </div>
  );
}
