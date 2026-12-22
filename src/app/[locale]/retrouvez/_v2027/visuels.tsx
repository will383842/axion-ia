/**
 * Pictogrammes et visuel de tête de « Retrouvez Axion-IA.com » (repris de la maquette, décor seulement). SVG en ligne,
 * composants serveur ; couleurs par classes CSS (jetons). viewBox fixe : CLS 0.
 */
const TRACES = {
  build: "M4 21V5l8-2v18 M12 9h8v12 M7.5 8h1 M7.5 12h1 M7.5 16h1 M15.5 13h1 M15.5 17h1",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M7.5 9h6 M7.5 12.5h6 M7.5 16h3",
  globe:
    "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M3 12h18 M12 3c3 3.5 3 14.5 0 18 M12 3c-3 3.5-3 14.5 0 18",
  ext: "M7 17 17 7 M9 7h8v8",
} as const;

export function Pic({ nom }: { nom: keyof typeof TRACES }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}

const SATELLITES: ReadonlyArray<{ x: number; y: number; c: string; d: string }> = [
  {
    x: 90,
    y: 90,
    c: "rt-s1",
    d: "M90 70 98 85 114 87 102 98 105 114 90 106 75 114 78 98 66 87 82 85z",
  },
  {
    x: 390,
    y: 90,
    c: "rt-s2",
    d: "M372 76h36a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6h-18l-12 10v-10h-6a6 6 0 0 1-6-6V82a6 6 0 0 1 6-6z",
  },
  { x: 70, y: 250, c: "rt-s2", d: "M52 238h36v26H52zM62 238v-6h16v6M52 250h36" },
  {
    x: 410,
    y: 250,
    c: "rt-s1",
    d: "M392 252a18 18 0 0 1 22-14M428 248a18 18 0 0 1-22 14M400 250h20",
  },
  {
    x: 150,
    y: 345,
    c: "rt-s1",
    d: "M150 322a16 16 0 0 1 16 16c0 14-16 28-16 28s-16-14-16-28a16 16 0 0 1 16-16zM150 338h0",
  },
  { x: 330, y: 345, c: "rt-s2", d: "M312 352l14-14 8 8 14-18M312 366h36" },
];

/** Un cercle central orange relié à six pastilles : les fiches et réseaux où retrouver Axion-IA.com. */
export function VisuelReseau({ etiquettes = [] }: { etiquettes?: ReadonlyArray<string> }) {
  const places = [
    { x: 12, y: 30, a: -8 },
    { x: 360, y: 22, a: 6 },
    { x: 8, y: 318, a: 5 },
    { x: 352, y: 392, a: -6 },
  ];
  return (
    <svg
      className="rt-svg"
      viewBox="0 -10 480 430"
      role="img"
      aria-label="Un cercle central orange entouré de pastilles reliées : les fiches et réseaux où retrouver Axion-IA.com"
      width="480"
      height="430"
      focusable="false"
    >
      <circle className="rt-orbite" cx="240" cy="200" r="168" />
      <path
        className="rt-lien-trait"
        d="M240 200 90 90M240 200 390 90M240 200 70 250M240 200 410 250M240 200 150 345M240 200 330 345"
      />
      <circle className="rt-centre" cx="240" cy="200" r="78" />
      <circle className="rt-halo" cx="240" cy="200" r="104" />
      <path className="rt-a" d="M205 232 240 160l35 72M222 212h36" />
      {SATELLITES.map((s, i) => (
        <g key={s.d} className={`rt-sat rt-sat--${i + 1}`}>
          <circle className={s.c} cx={s.x} cy={s.y} r="38" />
          <path className="rt-pic" d={s.d} />
        </g>
      ))}
      {etiquettes.slice(0, places.length).map((t, i) => {
        const p = places[i];
        if (!p) return null;
        const l = t.length * 9.5 + 28;
        return (
          <g key={t} transform={`rotate(${p.a} ${p.x + l / 2} ${p.y})`} aria-hidden="true">
            <rect
              className={`rt-etiq rt-etiq--${i + 1}`}
              x={p.x}
              y={p.y - 17}
              width={l}
              height="34"
              rx="17"
            />
            <text
              className={`rt-etiq-t rt-etiq-t--${i + 1}`}
              x={p.x + l / 2}
              y={p.y + 6}
              textAnchor="middle"
            >
              {t}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
