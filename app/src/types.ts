export interface CatalogEntry {
  id: string;
  author: string;
  title: string;
  de: string;
  kind: "prosa" | "vers";
  epoch: string;
  year: string;
  blurb: string;
  words: number;
  units: number;
}

export interface WorkMeta extends Omit<CatalogEntry, "units"> {
  units: { t: string; w: number; p: string }[];
  source: string;
}

/** [Wortlaut, Index in forms (-1 = unbekannt), Index der vorgeschlagenen Analyse] */
export type WordSeg = [string, number, number];
export type Seg = string | WordSeg;

export interface Block {
  t: "p" | "l" | "h";
  n?: string;
  i?: 1; // Einzug (neuer Versabsatz)
  e?: 1; // Strophenende
  s?: Seg[];
  x?: string; // nur Überschriften
}

/** [Lemma-Index, Tag-Index, Form mit Längen] */
export type Analysis = [number, number, string];

export interface Lemma {
  w: string; // Lemma mit Längen
  p: string; // Wortart (Wiktionary-Kürzel)
  de: string[];
  en: string[];
  src: string; // wikt | georges | lector
  gh?: string; // Kopf im Georges-Stil (amo, āvī, ātum, āre)
  eh?: string; // Kopf aus dem engl. Wiktionary
  par?: string; // Grundwort (bei Partizipien, Steigerungsformen …)
  rel?: string; // Beziehung zum Grundwort (PPP von …)
  pde?: string[]; // Bedeutungen des Grundworts
}

export interface Unit {
  title: string;
  blocks: Block[];
  forms: Analysis[][];
  lemmas: Lemma[];
  tags: string[];
}

export interface GeorgesEntry {
  h: string;
  i: string;
  g: string;
  e: string;
  s: [number, string, string][];
}

export interface LibraryItem {
  id: string;
  added: number;
  lastUnit: number;
  lastOpened: number;
  /** Fortschritt je Abschnitt 0..1 */
  progress: Record<number, number>;
}

export interface VocabItem {
  key: string; // Lemma + Wortart
  lemma: string;
  head: string;
  pos: string;
  gloss: string;
  form: string;
  analysis: string;
  context: string;
  workId: string;
  unit: number;
  ref: string;
  added: number;
  count: number;
}
