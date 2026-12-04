import { CASE_INFO } from "../grammar";
import { useSettings, type Settings } from "../store";
import { IconClose } from "./Icons";
import { useSwipeDown } from "./useSwipeDown";

export function Toggle({ label, hint, checked, onChange }: {
  label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint && <span className="toggle-hint">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden />
    </label>
  );
}

export function ThemePicker() {
  const [s, set] = useSettings();
  const themes: { key: Settings["theme"]; label: string }[] = [
    { key: "hell", label: "Hell" },
    { key: "sepia", label: "Sepia" },
    { key: "dunkel", label: "Dunkel" },
  ];
  return (
    <div className="theme-picker" role="radiogroup" aria-label="Farbschema">
      {themes.map((t) => (
        <button key={t.key} role="radio" aria-checked={s.theme === t.key}
                className={`theme-swatch th-${t.key} ${s.theme === t.key ? "on" : ""}`} onClick={() => set({ theme: t.key })}>
          <span className="swatch-aa">Aa</span>
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

export function CaseLegend() {
  return (
    <div className="legend">
      {CASE_INFO.map((c) => (
        <span key={c.key} className={`legend-item w c-${c.key}`}>{c.label}</span>
      ))}
    </div>
  );
}

export function DisplayPanel({ onClose }: { onClose: () => void }) {
  const [s, set] = useSettings();
  const swipe = useSwipeDown(onClose);
  return (
    <div className="sheet panel" role="dialog" aria-label="Darstellung" {...swipe}>
      <div className="sheet-grip" onClick={onClose} />
      <div className="sheet-scroll">
        <div className="sheet-head">
          <div className="panel-title">Darstellung</div>
          <button className="icon-btn" onClick={onClose} aria-label="Schließen"><IconClose /></button>
        </div>

        <div className="size-row">
          <button className="size-btn small" onClick={() => set({ fontSize: Math.max(14, s.fontSize - 1) })} aria-label="Schrift kleiner">A</button>
          <input type="range" min={14} max={30} value={s.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) })}
                 aria-label="Schriftgröße" />
          <button className="size-btn large" onClick={() => set({ fontSize: Math.min(30, s.fontSize + 1) })} aria-label="Schrift größer">A</button>
        </div>
        <div className="seg-row" role="radiogroup" aria-label="Zeilenabstand">
          {[1.5, 1.75, 2.05].map((lh, i) => (
            <button key={lh} role="radio" aria-checked={s.lineHeight === lh} className={`seg ${s.lineHeight === lh ? "on" : ""}`}
                    onClick={() => set({ lineHeight: lh })}>
              {["Eng", "Normal", "Weit"][i]}
            </button>
          ))}
        </div>
        <ThemePicker />

        <div className="panel-group">
          <Toggle label="Kasus markieren" hint="Farbige Unterstreichung nach der vorgeschlagenen Bestimmung"
                  checked={s.markCases} onChange={(v) => set({ markCases: v })} />
          {s.markCases && <CaseLegend />}
          <Toggle label="Verbformen hervorheben" hint="Finite Verben fett, Infinitive und Partizipien gestrichelt"
                  checked={s.markVerbs} onChange={(v) => set({ markVerbs: v })} />
          <Toggle label="Vokallängen anzeigen" hint="Makrons aus der vorgeschlagenen Form, z. B. patientiā"
                  checked={s.macrons} onChange={(v) => set({ macrons: v })} />
          <Toggle label="Versnummern" checked={s.verseNumbers} onChange={(v) => set({ verseNumbers: v })} />
        </div>
      </div>
    </div>
  );
}
