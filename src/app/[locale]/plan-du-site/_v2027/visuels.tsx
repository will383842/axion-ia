/**
 * Pictogrammes et visuel de tête du Plan du site (repris de la maquette, décor seulement). SVG en ligne, composants
 * serveur ; couleurs par classes CSS (jetons), aucune valeur en dur. Dimensions réservées : CLS 0.
 */
import type { NomIcone } from "./contenu-2027";

const TRACES: Readonly<Record<NomIcone | "build" | "map" | "list" | "search" | "ext", string>> = {
  tag: "M3 12V4h8l10 10-8 8z M6.3 8.5a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0",
  users:
    "M5.5 8a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5 M16 5a3.3 3.3 0 0 1 0 6.2 M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z M4 20.5A2.5 2.5 0 0 0 6.5 23H20",
  compass: "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M15.5 8.5l-2 5-5 2 2-5z",
  lock: "M7.5 10.5h9a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18v-5a2.5 2.5 0 0 1 2.5-2.5z M8 10.5V8a4 4 0 0 1 8 0v2.5",
  mail: "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5z M4 7l8 6 8-6",
  scale: "M12 3v18 M6 21h12 M5 7h14 M5 7l-3 7a3 3 0 0 0 6 0z M19 7l-3 7a3 3 0 0 0 6 0z",
  build: "M4 21V5l8-2v18 M12 9h8v12 M7.5 8h1 M7.5 12h1 M7.5 16h1 M15.5 13h1 M15.5 17h1",
  map: "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z M9.5 9.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  list: "M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01",
  search: "M4.5 11a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0 M16 16l4.5 4.5",
  ext: "M7 17 17 7 M9 7h8v8",
};

export function Pic({ nom, classe }: { nom: keyof typeof TRACES; classe?: string }) {
  return (
    <svg
      className={classe}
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

/** Visuel de tête : un plan en arbre, l'accueil en haut, sept rubriques en dessous. viewBox fixe, jamais déformé. */
const TUILES: ReadonlyArray<{ x: number; y: number; nom: NomIcone; c: string }> = [
  { x: 22, y: 170, nom: "tag", c: "pd-t0" },
  { x: 150, y: 170, nom: "users", c: "pd-t1" },
  { x: 278, y: 170, nom: "book", c: "pd-t2" },
  { x: 406, y: 170, nom: "compass", c: "pd-t3" },
  { x: 86, y: 290, nom: "lock", c: "pd-t4" },
  { x: 214, y: 290, nom: "mail", c: "pd-t5" },
  { x: 342, y: 290, nom: "scale", c: "pd-t6" },
];

export function VisuelArbre() {
  return (
    <svg
      className="pd-arbre"
      viewBox="0 0 540 400"
      role="img"
      aria-label="Un plan en arbre : la page d’accueil en haut, sept rubriques en dessous, chacune avec son pictogramme."
      focusable="false"
    >
      <rect className="pd-fond" x="2" y="2" width="536" height="396" rx="44" />
      <path
        className="pd-trait"
        d="M270 112V140M78 140H462M78 140V170M206 140V170M334 140V170M462 140V170M142 260V274H270M270 274V290M398 260V274H270"
      />
      {TUILES.map((t) => (
        <g key={t.nom} className={t.c}>
          <rect x={t.x} y={t.y} width="112" height="90" rx="22" />
          <svg x={t.x + 28} y={t.y + 17} width="56" height="56" viewBox="0 0 24 24">
            <path d={TRACES[t.nom]} />
          </svg>
        </g>
      ))}
      <rect className="pd-accueil" x="186" y="34" width="168" height="78" rx="22" />
      <path className="pd-toit" d="M232 90v-24l38-20 38 20v24z" />
      <rect className="pd-porte" x="258" y="72" width="24" height="18" rx="3" />
    </svg>
  );
}
