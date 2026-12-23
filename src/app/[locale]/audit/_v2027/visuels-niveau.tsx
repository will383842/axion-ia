/**
 * Visuels de héros des deux niveaux d'audit v2027 (serveur seulement, SVG en ligne, décoratifs).
 * Un dessin par niveau, tiré de son sujet : un service à la loupe (ciblé), un classement commun et sa feuille de route
 * (stratégique). Lieux et objets d'entreprise seulement.
 * Couleurs : jetons de la charte uniquement (`var(--color-…)`), aucun code en dur. Aucun chiffre de gain.
 */
import type { CleNiveau } from "./contenu-2027";

const T = {
  encre: "var(--color-ink)",
  mocha: "var(--color-mocha)",
  papier: "var(--color-paper)",
  sable: "var(--color-sand)",
  brique: "var(--color-terracotta)",
  briqueDouce: "var(--color-terracotta-soft)",
  peche: "var(--color-pep-peche)",
  safran: "var(--color-pep-safran)",
  mandarine: "var(--color-pep-mandarine)",
} as const;

/** Un service parmi six, passé à la loupe ; le plan chiffré glisse par-dessus. */
function VisuelCible() {
  const cases = [
    [24, 40],
    [172, 40],
    [320, 40],
    [24, 152],
    [172, 152],
    [320, 152],
  ] as const;
  return (
    <svg viewBox="0 0 480 360" role="presentation" focusable="false">
      <rect x="8" y="20" width="464" height="260" rx="28" fill={T.peche} />
      {cases.map(([x, y], i) => (
        <g key={`${x}-${y}`} className={i === 4 ? "an-case an-case--vue" : "an-case"}>
          <rect
            x={x}
            y={y}
            width="136"
            height="100"
            rx="16"
            fill={i === 4 ? T.papier : T.briqueDouce}
            stroke={i === 4 ? T.brique : "none"}
            strokeWidth="3"
          />
          <rect
            x={x + 16}
            y={y + 18}
            width="34"
            height="34"
            rx="10"
            fill={i === 4 ? T.safran : T.papier}
          />
          <rect
            x={x + 16}
            y={y + 64}
            width="92"
            height="8"
            rx="4"
            fill={i === 4 ? T.encre : T.papier}
          />
          <rect
            x={x + 16}
            y={y + 80}
            width="60"
            height="8"
            rx="4"
            fill={i === 4 ? T.brique : T.papier}
          />
        </g>
      ))}
      {/* La loupe, posée sur le service retenu */}
      <g className="an-loupe">
        <circle cx="262" cy="196" r="70" fill="none" stroke={T.encre} strokeWidth="12" />
        <circle cx="262" cy="196" r="70" fill={T.papier} fillOpacity=".28" />
        <path d="M312 248l52 54" stroke={T.encre} strokeWidth="18" strokeLinecap="round" />
        <path
          d="M218 172a50 50 0 0 1 34-24"
          fill="none"
          stroke={T.papier}
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      {/* Le plan chiffré : lignes et barres, sans montant */}
      <g className="an-plan" transform="rotate(-5 110 290)">
        <rect x="20" y="232" width="188" height="116" rx="16" fill={T.encre} />
        <rect x="38" y="250" width="70" height="8" rx="4" fill={T.safran} />
        <rect x="38" y="274" width="150" height="10" rx="5" fill={T.mocha} />
        <rect x="38" y="274" width="118" height="10" rx="5" fill={T.mandarine} />
        <rect x="38" y="296" width="150" height="10" rx="5" fill={T.mocha} />
        <rect x="38" y="296" width="82" height="10" rx="5" fill={T.papier} />
        <rect x="38" y="318" width="150" height="10" rx="5" fill={T.mocha} />
        <rect x="38" y="318" width="52" height="10" rx="5" fill={T.safran} />
      </g>
    </svg>
  );
}

/** Les services comparés sur la même grille, classés, puis la route tracée pour la direction. */
function VisuelStrategique() {
  const rangs = [
    { y: 62, l: 214, c: T.brique },
    { y: 104, l: 168, c: T.mandarine },
    { y: 146, l: 124, c: T.safran },
    { y: 188, l: 86, c: T.sable },
  ];
  return (
    <svg viewBox="0 0 480 360" role="presentation" focusable="false">
      <rect x="60" y="14" width="412" height="270" rx="28" fill={T.peche} />
      <g className="an-tableau" transform="rotate(-3 200 150)">
        <rect
          x="16"
          y="28"
          width="330"
          height="212"
          rx="20"
          fill={T.papier}
          stroke={T.encre}
          strokeWidth="3"
        />
        {rangs.map((r, i) => (
          <g key={r.y}>
            <circle cx="46" cy={r.y + 12} r="13" fill={i === 0 ? T.encre : T.briqueDouce} />
            <text
              x="46"
              y={r.y + 17}
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              fill={i === 0 ? T.papier : T.encre}
            >
              {i + 1}
            </text>
            <rect x="72" y={r.y} width="250" height="24" rx="12" fill={T.briqueDouce} />
            <rect className="an-barre" x="72" y={r.y} width={r.l} height="24" rx="12" fill={r.c} />
          </g>
        ))}
      </g>
      {/* La feuille de route : trois jalons sur un chemin */}
      <path
        className="an-route"
        d="M150 318c60-52 96 22 150-18s70-96 150-104"
        fill="none"
        stroke={T.encre}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="2 14"
      />
      {[
        [150, 318],
        [300, 300],
        [450, 196],
      ].map(([x, y], i) => (
        <g key={`${x}`}>
          <circle cx={x} cy={y} r={i === 2 ? 22 : 16} fill={i === 2 ? T.brique : T.encre} />
          <circle cx={x} cy={y} r={i === 2 ? 8 : 6} fill={i === 2 ? T.safran : T.papier} />
        </g>
      ))}
    </svg>
  );
}

export function VisuelNiveau({ cle }: { cle: CleNiveau }) {
  if (cle === "cible") return <VisuelCible />;
  return <VisuelStrategique />;
}
