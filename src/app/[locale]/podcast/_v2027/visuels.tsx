/**
 * Dessins de « Podcast dirigeants » v2027 : « le plateau dans vos locaux ». Un bureau d'entreprise, un micro sur
 * son bras, une caméra, le voyant d'enregistrement et l'onde de la voix. SVG serveur, aucun JavaScript ; couleurs
 * par classes `pc-s-*` (jetons, `public/refonte/pages/podcast.css`). Dimensions fixées : CLS 0.
 */
const ONDE = [18, 34, 52, 30, 64, 44, 78, 40, 58, 26, 46, 70, 36, 54, 22, 40, 60, 32, 48, 20];

export function Plateau({ alt }: { alt: string }) {
  return (
    <svg
      className="pc-ill"
      viewBox="0 0 560 440"
      width="560"
      height="440"
      role="img"
      aria-label={alt}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Le bureau : mur, fenêtre sur la ville, étagère de classeurs */}
      <rect className="pc-s-peche" x="20" y="20" width="520" height="400" rx="40" />
      <rect className="pc-s-ivoire" x="56" y="56" width="150" height="130" rx="10" />
      <g className="pc-s-ville">
        <rect x="72" y="118" width="26" height="68" />
        <rect x="104" y="92" width="34" height="94" />
        <rect x="144" y="130" width="24" height="56" />
        <rect x="172" y="106" width="22" height="80" />
      </g>
      <path className="pc-s-cadre" d="M56 56h150v130H56zM131 56v130" />
      <g>
        <rect className="pc-s-mocha" x="398" y="150" width="112" height="10" rx="5" />
        <rect className="pc-s-brique" x="408" y="108" width="18" height="42" rx="3" />
        <rect className="pc-s-safran" x="430" y="98" width="18" height="52" rx="3" />
        <rect className="pc-s-vert" x="452" y="112" width="18" height="38" rx="3" />
        <rect className="pc-s-ivoire" x="474" y="104" width="18" height="46" rx="3" />
      </g>

      {/* Le voyant */}
      <g transform="rotate(4 440 60)">
        <rect className="pc-s-mocha" x="372" y="36" width="150" height="46" rx="23" />
        <circle className="pc-s-voyant" cx="398" cy="59" r="9" />
        <text className="pc-s-mot" x="416" y="66">
          Ça tourne
        </text>
      </g>

      {/* La table et le dirigeant */}
      <circle className="pc-s-peau" cx="198" cy="238" r="36" />
      <path className="pc-s-mocha" d="M126 372q0-98 72-98t72 98z" />
      <rect className="pc-s-table" x="20" y="352" width="520" height="68" />
      <path className="pc-s-table" d="M20 380h520v0a40 40 0 0 1-40 40H60a40 40 0 0 1-40-40z" />

      {/* Le micro sur son bras */}
      <path className="pc-s-bras" d="M398 352V250l-70-46" />
      <g transform="rotate(-32 312 196)">
        <rect className="pc-s-brique" x="262" y="170" width="92" height="52" rx="26" />
        <path className="pc-s-grille" d="M286 176v40M300 172v48M314 172v48M328 176v40" />
        <rect className="pc-s-mocha" x="350" y="184" width="22" height="24" rx="4" />
      </g>

      {/* La caméra sur pied */}
      <g>
        <path className="pc-s-pied" d="M470 352l14-70 14 70M484 282v-22" />
        <rect className="pc-s-mocha" x="446" y="214" width="78" height="50" rx="10" />
        <circle className="pc-s-ivoire" cx="470" cy="239" r="15" />
        <circle className="pc-s-brique" cx="470" cy="239" r="7" />
        <rect className="pc-s-safran" x="500" y="222" width="14" height="8" rx="3" />
      </g>

      {/* L'onde de la voix */}
      <g className="pc-s-onde" transform="translate(238 268)">
        {ONDE.slice(0, 7).map((h, i) => (
          <rect key={i} x={i * 13} y={-h / 2} width="7" height={h} rx="3.5" />
        ))}
      </g>
    </svg>
  );
}

/** L'onde, en ruban, entre deux bandes (décor). */
export function Onde({ classe }: { classe?: string }) {
  return (
    <svg
      className={classe ? `pc-onde ${classe}` : "pc-onde"}
      viewBox="0 0 400 80"
      width="400"
      height="80"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {ONDE.map((h, i) => (
        <rect key={i} x={i * 20 + 6} y={40 - h / 2} width="8" height={h} rx="4" />
      ))}
    </svg>
  );
}

const TRACES = {
  lieu: "M4 21V8l8-5 8 5v13M9 21v-6h6v6M8 11h2M14 11h2",
  montage: "M4 6h16v12H4zM4 10h16M8 6v4M14 6v4M9 13.500l4 2-4 2z",
  fichiers: "M6 3h8l4 4v14H6zM14 3v4h4M9.500 13.500l2 2 3.500-4",
  site: "M3 5h18v14H3zM3 9h18M6 7h1M9 7h1",
  reseaux:
    "M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6M17 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6M17 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6M9.500 7.500l5 9M14 6H10",
  recrutement: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6",
  commerce: "M3 12l4-4 4 3 4-5 6 6M3 20h18M7 16v4M12 14v6M17 15v5",
} as const;

export type NomPicto = keyof typeof TRACES;

export function Picto({ nom }: { nom: NomPicto }) {
  return (
    <svg className="pc-picto" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TRACES[nom].replace(/(\d)\.500/g, "$1.5")} />
    </svg>
  );
}
