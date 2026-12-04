import { useEffect, useState } from "react";
import { loadCatalog } from "../data";
import { href } from "../router";
import { library, useLoaded, useStore } from "../store";
import type { CatalogEntry, LibraryItem } from "../types";
import { Cover } from "../components/Cover";

export function overallProgress(item: LibraryItem | undefined, units: number) {
  if (!item || !units) return 0;
  const sum = Object.values(item.progress).reduce((a, b) => a + b, 0);
  return Math.min(1, sum / units);
}

export function Library() {
  const lib = useStore(library);
  const loaded = useLoaded(library);
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(() => setCatalog([]));
  }, []);

  const items = Object.values(lib).sort((a, b) => (b.lastOpened || b.added) - (a.lastOpened || a.added));
  const byId = new Map(catalog?.map((c) => [c.id, c]) ?? []);
  const current = items.find((i) => i.lastOpened && byId.has(i.id));
  const currentWork = current && byId.get(current.id);

  return (
    <div className="screen">
      <header className="screen-head">
        <div className="brand">
          <span className="brand-mark">L</span>
          <span className="brand-name">Lector</span>
        </div>
        <h1>Bibliothek</h1>
      </header>

      {currentWork && current && (
        <a className="continue-card" href={href({ name: "read", id: current.id, unit: current.lastUnit })}>
          <Cover author={currentWork.author} title={currentWork.title} size="sm" />
          <div className="continue-body">
            <div className="eyebrow">Weiterlesen</div>
            <div className="continue-title">{currentWork.title}</div>
            <div className="muted">{currentWork.author} · Abschnitt {current.lastUnit + 1} von {currentWork.units}</div>
          </div>
        </a>
      )}

      {loaded && catalog && items.length === 0 && (
        <div className="empty">
          <div className="empty-title">Noch keine Bücher</div>
          <p>Füge klassische Texte aus dem Katalog hinzu – alle sind gemeinfrei und vollständig analysiert.</p>
          <a className="btn btn-primary" href={href({ name: "discover" })}>Texte entdecken</a>
        </div>
      )}

      <ul className="book-grid">
        {items.map((item) => {
          const w = byId.get(item.id);
          if (!w) return null;
          const p = overallProgress(item, w.units);
          return (
            <li key={item.id}>
              <a className="book-tile" href={href({ name: "work", id: item.id })}>
                <Cover author={w.author} title={w.title} />
                <div className="book-title">{w.title}</div>
                <div className="book-author">{w.author}</div>
                <div className="progress" aria-label={`${Math.round(p * 100)} % gelesen`}>
                  <span style={{ width: `${Math.max(p * 100, p > 0 ? 3 : 0)}%` }} />
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
