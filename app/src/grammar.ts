/** Übersetzt Wiktionary-Tags in deutsche Schulgrammatik. */

export const POS_DE: Record<string, string> = {
  noun: "Substantiv",
  verb: "Verb",
  adj: "Adjektiv",
  adv: "Adverb",
  pron: "Pronomen",
  det: "Pronomen",
  num: "Numerale",
  prep: "Präposition",
  postp: "Postposition",
  conj: "Konjunktion",
  intj: "Interjektion",
  name: "Eigenname",
  particle: "Partikel",
  participle: "Partizip",
  enclitic: "Enklitikon",
  contraction: "Kontraktion",
  abbrev: "Abkürzung",
};

export const POS_EN: Record<string, string> = {
  noun: "noun", verb: "verb", adj: "adjective", adv: "adverb", pron: "pronoun", det: "determiner",
  num: "numeral", prep: "preposition", postp: "postposition", conj: "conjunction", intj: "interjection",
  name: "proper noun", particle: "particle", participle: "participle", enclitic: "enclitic",
};

const CASES: [string, string, string][] = [
  ["nominative", "Nominativ", "Nom."],
  ["genitive", "Genitiv", "Gen."],
  ["dative", "Dativ", "Dat."],
  ["accusative", "Akkusativ", "Akk."],
  ["ablative", "Ablativ", "Abl."],
  ["vocative", "Vokativ", "Vok."],
  ["locative", "Lokativ", "Lok."],
];

export type CaseKey = "nom" | "gen" | "dat" | "acc" | "abl" | "voc" | "loc";
const CASE_KEYS: Record<string, CaseKey> = {
  nominative: "nom", genitive: "gen", dative: "dat", accusative: "acc", ablative: "abl", vocative: "voc", locative: "loc",
};

export interface Parsed {
  long: string; // "Ablativ Singular feminin"
  short: string; // "Abl. Sg. f."
  kind: "nominal" | "finite" | "infinite" | "invariable" | "other";
  caseKey?: CaseKey;
}

const has = (t: Set<string>, ...k: string[]) => k.every((x) => t.has(x));

/** Deponens: Lemma auf -or/-rī (abūtor, loquor) – Formen passiv, Bedeutung aktiv. */
export function isDeponent(lemmaWord?: string, pos?: string) {
  if (!lemmaWord || pos !== "verb") return false;
  const w = lemmaWord.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return /or$/.test(w) && !/(amor|furor|honor|labor|color|odor|timor|terror|error|dolor|soror|uxor|arbor)$/.test(w);
}

export function parseTags(tagStr: string, pos?: string, lemmaWord?: string): Parsed {
  const t = new Set(tagStr.split(" ").filter(Boolean));
  if (isDeponent(lemmaWord, pos) && t.has("active") && !t.has("participle") && !t.has("gerund") && !t.has("supine")) {
    t.delete("active");
    t.add("deponent");
  }
  const long: string[] = [];
  const short: string[] = [];

  if (t.has("enclitic")) return { long: "angehängtes Wort (Enklitikon)", short: "Enkl.", kind: "invariable" };
  if (pos === "adv" && (t.has("comparative") || t.has("superlative")))
    return t.has("comparative")
      ? { long: "Adverb im Komparativ", short: "Adv. Komp.", kind: "invariable" }
      : { long: "Adverb im Superlativ", short: "Adv. Sup.", kind: "invariable" };
  if (t.size === 0 || (t.size === 1 && t.has("lemma"))) {
    const p = pos ? POS_DE[pos] : "";
    return { long: p ? `${p} (unveränderlich)` : "Grundform", short: p || "–", kind: "invariable" };
  }

  // Verbformen
  const person = t.has("first-person") ? "1." : t.has("second-person") ? "2." : t.has("third-person") ? "3." : "";
  const num = t.has("singular") ? ["Singular", "Sg."] : t.has("plural") ? ["Plural", "Pl."] : null;
  let tense: [string, string] | null = null;
  if (has(t, "future", "perfect")) tense = ["Futur II", "Fut. II"];
  else if (t.has("pluperfect")) tense = ["Plusquamperfekt", "Plqpf."];
  else if (t.has("perfect")) tense = ["Perfekt", "Perf."];
  else if (t.has("imperfect")) tense = ["Imperfekt", "Impf."];
  else if (t.has("future")) tense = ["Futur I", "Fut. I"];
  else if (t.has("present")) tense = ["Präsens", "Präs."];
  const mood = t.has("indicative") ? ["Indikativ", "Ind."] : t.has("subjunctive") ? ["Konjunktiv", "Konj."] : t.has("imperative") ? ["Imperativ", "Imp."] : null;
  const voice = t.has("active") ? ["Aktiv", "Akt."] : t.has("passive") ? ["Passiv", "Pass."]
    : t.has("deponent") ? ["(Deponens)", "Dep."] : null;

  const cse = CASES.find(([k]) => t.has(k));
  const gender: string[] = [];
  if (t.has("masculine")) gender.push("m");
  if (t.has("feminine")) gender.push("f");
  if (t.has("neuter")) gender.push("n");
  const genderLong: Record<string, string> = { m: "maskulin", f: "feminin", n: "neutrum" };

  const nominal = () => {
    if (cse) {
      long.push(cse[1]);
      short.push(cse[2]);
    }
    if (num) {
      long.push(num[0]);
      short.push(num[1]);
    }
    if (gender.length) {
      long.push(gender.map((g) => genderLong[g]).join("/"));
      short.push(gender.map((g) => g + ".").join("/"));
    }
  };

  if (t.has("participle")) {
    let label = ["Partizip", "Part."];
    if (has(t, "perfect", "passive")) label = ["Partizip Perfekt Passiv (PPP)", "PPP"];
    else if (has(t, "present", "active")) label = ["Partizip Präsens Aktiv (PPA)", "PPA"];
    else if (has(t, "future", "active")) label = ["Partizip Futur Aktiv (PFA)", "PFA"];
    else if (has(t, "future", "passive")) label = ["Gerundivum", "Gerundiv"];
    else if (t.has("perfect")) label = ["Partizip Perfekt", "Part. Perf."];
    long.push(label[0]);
    short.push(label[1]);
    if (cse || num) {
      nominal();
    }
    return { long: long.join(" "), short: short.join(" "), kind: cse ? "nominal" : "infinite", caseKey: cse ? CASE_KEYS[cse[0]] : undefined };
  }
  if (t.has("infinitive")) {
    long.push("Infinitiv");
    short.push("Inf.");
    if (tense) { long.push(tense[0]); short.push(tense[1]); }
    if (voice) { long.push(voice[0]); short.push(voice[1]); }
    return { long: long.join(" "), short: short.join(" "), kind: "infinite" };
  }
  if (t.has("gerund")) {
    long.push("Gerundium");
    short.push("Gerund.");
    if (cse) { long.push(cse[1]); short.push(cse[2]); }
    return { long: long.join(" "), short: short.join(" "), kind: "infinite", caseKey: cse ? CASE_KEYS[cse[0]] : undefined };
  }
  if (t.has("supine")) {
    long.push("Supinum");
    short.push("Sup.");
    if (cse) { long.push(cse[1]); short.push(cse[2]); }
    return { long: long.join(" "), short: short.join(" "), kind: "infinite" };
  }
  if (person || mood) {
    if (person && num) {
      long.push(`${person} Person ${num[0]}`);
      short.push(`${person} ${num[1]}`);
    } else if (num) {
      long.push(num[0]);
      short.push(num[1]);
    }
    if (tense) { long.push(tense[0]); short.push(tense[1]); }
    if (mood) { long.push(mood[0]); short.push(mood[1]); }
    if (voice) { long.push(voice[0]); short.push(voice[1]); }
    return { long: long.join(" "), short: short.join(" "), kind: "finite" };
  }
  // Nomen, Adjektiv, Pronomen
  nominal();
  if (t.has("comparative")) { long.push("Komparativ"); short.push("Komp."); }
  if (t.has("superlative")) { long.push("Superlativ"); short.push("Sup."); }
  if (!long.length) return { long: tagStr, short: tagStr, kind: "other" };
  return { long: long.join(" "), short: short.join(" "), kind: "nominal", caseKey: cse ? CASE_KEYS[cse[0]] : undefined };
}

export const CASE_INFO: { key: CaseKey; label: string }[] = [
  { key: "nom", label: "Nominativ" },
  { key: "gen", label: "Genitiv" },
  { key: "dat", label: "Dativ" },
  { key: "acc", label: "Akkusativ" },
  { key: "abl", label: "Ablativ" },
  { key: "voc", label: "Vokativ" },
];
