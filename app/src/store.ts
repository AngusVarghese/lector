import { useEffect, useState, useSyncExternalStore } from "react";
import { createStore, get, set } from "idb-keyval";
import type { LibraryItem, VocabItem } from "./types";

// ---------------------------------------------------------------- Einstellungen

export interface Settings {
  theme: "hell" | "sepia" | "dunkel";
  fontSize: number; // px
  lineHeight: number;
  markCases: boolean;
  markVerbs: boolean;
  macrons: boolean;
  glossLang: "de" | "en" | "beide";
  verseNumbers: boolean;
}

const DEFAULTS: Settings = {
  theme: "hell",
  fontSize: 20,
  lineHeight: 1.75,
  markCases: false,
  markVerbs: false,
  macrons: false,
  glossLang: "de",
  verseNumbers: true,
};

let settings: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem("lector.settings") || "{}") };
const settingsSubs = new Set<() => void>();

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const s = useSyncExternalStore(
    (cb) => (settingsSubs.add(cb), () => settingsSubs.delete(cb)),
    () => settings,
  );
  return [s, updateSettings];
}

export function updateSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  localStorage.setItem("lector.settings", JSON.stringify(settings));
  settingsSubs.forEach((f) => f());
}

// ---------------------------------------------------------------- IndexedDB-Speicher

const db = createStore("lector", "kv");

function makeStore<T>(key: string, initial: T) {
  let value = initial;
  let loaded = false;
  const subs = new Set<() => void>();
  const ready = get<T>(key, db).then((v) => {
    if (v !== undefined) value = v;
    loaded = true;
    subs.forEach((f) => f());
  });
  return {
    ready,
    get: () => value,
    isLoaded: () => loaded,
    set(next: T) {
      value = next;
      subs.forEach((f) => f());
      void set(key, next, db);
    },
    subscribe(cb: () => void) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
}

export const library = makeStore<Record<string, LibraryItem>>("library", {});
export const vocab = makeStore<VocabItem[]>("vocab", []);

export function useStore<T>(store: ReturnType<typeof makeStore<T>>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}

export function useLoaded(store: { isLoaded: () => boolean; ready: Promise<void> }) {
  const [ok, setOk] = useState(store.isLoaded());
  useEffect(() => {
    store.ready.then(() => setOk(true));
  }, [store]);
  return ok;
}

export function addToLibrary(id: string) {
  const lib = library.get();
  if (lib[id]) return;
  library.set({ ...lib, [id]: { id, added: Date.now(), lastUnit: 0, lastOpened: 0, progress: {} } });
}

export function removeFromLibrary(id: string) {
  const lib = { ...library.get() };
  delete lib[id];
  library.set(lib);
}

export function recordProgress(id: string, unit: number, frac: number) {
  const lib = library.get();
  const item = lib[id] ?? { id, added: Date.now(), lastUnit: 0, lastOpened: 0, progress: {} };
  const prev = item.progress[unit] ?? 0;
  library.set({
    ...lib,
    [id]: {
      ...item,
      lastUnit: unit,
      lastOpened: Date.now(),
      progress: { ...item.progress, [unit]: Math.max(prev, Math.min(1, frac)) },
    },
  });
}

export function saveVocab(item: Omit<VocabItem, "added" | "count">) {
  const list = vocab.get();
  const i = list.findIndex((v) => v.key === item.key);
  if (i >= 0) {
    const next = [...list];
    next[i] = { ...list[i], count: list[i].count + 1 };
    vocab.set(next);
  } else {
    vocab.set([{ ...item, added: Date.now(), count: 1 }, ...list]);
  }
}

export function removeVocab(key: string) {
  vocab.set(vocab.get().filter((v) => v.key !== key));
}
