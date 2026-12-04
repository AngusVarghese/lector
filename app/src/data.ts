import type { CatalogEntry, GeorgesEntry, Unit, WorkMeta } from "./types";

const BASE = import.meta.env.BASE_URL + "data/";
const memo = new Map<string, Promise<unknown>>();

function getJSON<T>(path: string): Promise<T> {
  if (!memo.has(path)) {
    const p = fetch(BASE + path).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${path}`);
      return r.json();
    });
    p.catch(() => memo.delete(path));
    memo.set(path, p);
  }
  return memo.get(path) as Promise<T>;
}

export const loadCatalog = () => getJSON<CatalogEntry[]>("catalog.json");
export const loadWork = (id: string) => getJSON<WorkMeta>(`works/${id}/meta.json`);
export const loadUnit = (id: string, n: number) => getJSON<Unit>(`works/${id}/${n}.json`);

/** Lädt alle Abschnitte eines Werks, damit es offline verfügbar ist (Service-Worker-Cache). */
export async function prefetchWork(id: string, onProgress?: (done: number, total: number) => void) {
  const meta = await loadWork(id);
  let done = 0;
  const total = meta.units.length;
  const queue = meta.units.map((_, i) => i);
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift()!;
      try {
        await fetch(BASE + `works/${id}/${i}.json`);
      } catch {
        /* offline – später erneut */
      }
      done++;
      onProgress?.(done, total);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

// ---------------------------------------------------------------- Georges

let georgesIndex: Promise<string[]> | null = null;

export function normKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/j/g, "i")
    .replace(/v/g, "u")
    .replace(/[^a-z]/g, "");
}

export async function lookupGeorges(word: string): Promise<GeorgesEntry[]> {
  const key = normKey(word);
  if (!key) return [];
  georgesIndex ??= getJSON<string[]>("dict/georges/index.json");
  const prefixes = await georgesIndex;
  let best = "";
  for (const p of prefixes) if (key.startsWith(p) && p.length > best.length) best = p;
  if (!best) return [];
  const shard = await getJSON<Record<string, GeorgesEntry[]>>(`dict/georges/g-${best}.json`);
  return shard[key] ?? [];
}
