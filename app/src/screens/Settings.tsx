import { useSettings } from "../store";
import { CaseLegend, ThemePicker, Toggle } from "../components/DisplayPanel";

export function SettingsScreen() {
  const [s, set] = useSettings();
  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Einstellungen</h1>
      </header>

      <section className="card-section">
        <h2 className="section-title">Bedeutungen</h2>
        <div className="seg-row" role="radiogroup" aria-label="Sprache der Bedeutungen">
          {([["de", "Deutsch"], ["en", "Englisch"], ["beide", "Beide"]] as const).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={s.glossLang === k} className={`seg ${s.glossLang === k ? "on" : ""}`}
                    onClick={() => set({ glossLang: k })}>
              {label}
            </button>
          ))}
        </div>
        <p className="muted small">Deutsch: Wiktionary und Georges. Fehlt eine deutsche Kurzbedeutung, wird die englische gezeigt.</p>
      </section>

      <section className="card-section">
        <h2 className="section-title">Lesen</h2>
        <ThemePicker />
        <Toggle label="Kasus markieren" hint="Farbige Unterstreichung nach der vorgeschlagenen Bestimmung"
                checked={s.markCases} onChange={(v) => set({ markCases: v })} />
        <CaseLegend />
        <Toggle label="Verbformen hervorheben" checked={s.markVerbs} onChange={(v) => set({ markVerbs: v })} />
        <Toggle label="Vokallängen anzeigen" checked={s.macrons} onChange={(v) => set({ macrons: v })} />
        <Toggle label="Versnummern" checked={s.verseNumbers} onChange={(v) => set({ verseNumbers: v })} />
      </section>

      <section className="card-section about">
        <h2 className="section-title">Über Lector</h2>
        <p>
          Jedes Wort ist vorab analysiert: alle möglichen Formen stammen aus dem Wiktionary, die im Satz
          wahrscheinlichste Bestimmung schlägt das Sprachmodell <b>LatinCy</b> vor (rund 93 % Trefferquote bei der
          Morphologie). Der Vorschlag kann also falsch sein – deshalb sind alle anderen Möglichkeiten einen Tipp entfernt.
        </p>
        <ul className="credits">
          <li>Texte: Perseus Digital Library, Tufts University – CC BY-SA 4.0</li>
          <li>Wörterbuch: K. E. Georges, Ausführliches lateinisch-deutsches Handwörterbuch, 8. Aufl. 1913 (gemeinfrei; TEI-Fassung des Perseus-Projekts)</li>
          <li>Kurzbedeutungen und Formen: Wiktionary (de/en) über kaikki.org – CC BY-SA</li>
          <li>Formenanalyse: LatinCy, P. J. Burns – MIT-Lizenz</li>
          <li>Häufigkeiten: Collatinus – GPL</li>
        </ul>
      </section>
    </div>
  );
}
