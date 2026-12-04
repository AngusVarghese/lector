import { useEffect, useState } from "react";
import { loadWork, prefetchWork } from "../data";
import { go, href } from "../router";
import { addToLibrary, library, removeFromLibrary, useStore } from "../store";
import type { WorkMeta } from "../types";
import { Cover } from "../components/Cover";
import { IconBack, IconCheck, IconChevron, IconTrash } from "../components/Icons";
import { formatWords } from "./Discover";
import { overallProgress } from "./Library";

export function Work({ id }: { id: string }) {
  const [meta, setMeta] = useState<WorkMeta | null>(null);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState<string>("");
  const lib = useStore(library);
  const item = lib[id];

  useEffect(() => {
    loadWork(id).then(setMeta).catch(() => setError(true));
  }, [id]);

  if (error) return <div className="screen"><p className="muted">Dieses Werk wurde nicht gefunden.</p></div>;
  if (!meta) return <div className="screen"><div className="skeleton-card tall" /></div>;

  const p = overallProgress(item, meta.units.length);
  const add = () => {
    addToLibrary(id);
    setOffline("Wird für offline geladen …");
    prefetchWork(id, (d, t) => setOffline(d === t ? "Offline verfügbar" : `Wird für offline geladen … ${d}/${t}`));
  };

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" aria-label="Zurück" onClick={() => go(item ? { name: "library" } : { name: "discover" })}>
          <IconBack />
        </button>
      </div>

      <section className="work-hero">
        <Cover author={meta.author} title={meta.title} size="lg" />
        <div>
          <div className="eyebrow">{meta.author}</div>
          <h1 className="work-title">{meta.title}</h1>
          <div className="muted">{meta.de} · {meta.year}</div>
        </div>
      </section>

      <p className="work-blurb">{meta.blurb}</p>
      <div className="muted small">{formatWords(meta.words)} · {meta.units.length} Abschnitte · {meta.source}</div>

      <div className="work-actions">
        <a className="btn btn-primary" href={href({ name: "read", id, unit: item?.lastUnit ?? 0 })}
           onClick={() => addToLibrary(id)}>
          {item?.lastOpened ? `Weiterlesen (${meta.units[item.lastUnit]?.t ?? ""})` : "Lesen"}
        </a>
        {!item ? (
          <button className="btn" onClick={add}>Zur Bibliothek</button>
        ) : (
          <button className="btn btn-quiet" aria-label="Aus der Bibliothek entfernen"
                  onClick={() => { removeFromLibrary(id); setOffline(""); }}>
            <IconTrash /> Entfernen
          </button>
        )}
      </div>
      {item && (
        <div className="lib-status">
          <IconCheck /> In deiner Bibliothek{offline ? ` · ${offline}` : ""}
          {p > 0 && <span> · {Math.round(p * 100)} % gelesen</span>}
        </div>
      )}

      <h2 className="section-title">Inhalt</h2>
      <ol className="unit-list">
        {meta.units.map((u, i) => {
          const up = item?.progress[i] ?? 0;
          return (
            <li key={i}>
              <a href={href({ name: "read", id, unit: i })} onClick={() => addToLibrary(id)}
                 className={item?.lastUnit === i && item.lastOpened ? "current" : ""}>
                <div className="unit-main">
                  <div className="unit-title">{u.t}</div>
                  <div className="unit-preview">{u.p}</div>
                </div>
                <div className="unit-side">
                  {up >= 0.95 ? <span className="done-dot" aria-label="gelesen"><IconCheck /></span> :
                    up > 0 ? <span className="ring" style={{ ["--p" as string]: up }} aria-label={`${Math.round(up * 100)} %`} /> :
                    <span className="muted small">{u.w} W.</span>}
                  <IconChevron className="chev" />
                </div>
              </a>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
