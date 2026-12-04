/** Generiertes Buchcover im Stil einer Inschrift. */
const PALETTES = [
  ["#7a2e1f", "#f4d9a6"], // pompejanisch rot
  ["#262289", "#ffe3a3"], // indigo
  ["#1f4d45", "#f1e3c2"], // patina
  ["#6b3a6b", "#f6dcc0"], // purpur
  ["#8a5a12", "#fff1cf"], // ocker
  ["#2d3a55", "#f5d7a1"], // nachtblau
  ["#5a2a12", "#ffd9a8"], // terrakotta
];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function Cover({ author, title, size = "md" }: { author: string; title: string; size?: "sm" | "md" | "lg" }) {
  const [bg, fg] = PALETTES[hash(author) % PALETTES.length];
  const short = author.replace(/^(P\.|C\.|Q\.|L\.|M\.)\s*/, "").split(" ")[0];
  return (
    <div className={`cover cover-${size}`} style={{ background: bg, color: fg }} aria-hidden>
      <div className="cover-frame" style={{ borderColor: fg }}>
        <div className="cover-author">{short.toUpperCase()}</div>
        <div className="cover-rule" style={{ background: fg }} />
        <div className="cover-title">{title}</div>
      </div>
    </div>
  );
}
