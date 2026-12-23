import type { ReactNode } from "react";

/**
 * Scènes des facettes d'avis v2027 : une par genre de facette (ville, département, secteur, prestation). SVG en ligne,
 * décoratifs (`aria-hidden`), dimensions fixées par le `viewBox` (CLS 0). Chaque forme prend un jeton par sa classe
 * (`avis-facette.css`) : aucune couleur écrite ici. Lieux de travail seulement : bureaux, atelier, boutique, dossier.
 */
export type GenreFacette = "ville" | "departement" | "secteur" | "service";

const Cadre = ({ children }: { children: ReactNode }) => (
  <svg
    className="avq-svg"
    viewBox="0 0 480 300"
    width="480"
    height="300"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** Ville : une rue d'entreprises (bureaux, atelier, boutique) sous un repère de carte. */
const Ville = () => (
  <Cadre>
    <circle className="avq-f-safran" cx="118" cy="52" r="30" />
    {/* bureaux */}
    <rect className="avq-f-mocha" x="36" y="96" width="112" height="176" rx="10" />
    {[0, 1, 2, 3].map((l) =>
      [0, 1, 2].map((c) => (
        <rect
          key={`${l}-${c}`}
          className={(l + c) % 3 === 0 ? "avq-f-safran" : "avq-f-blanc"}
          x={52 + c * 30}
          y={114 + l * 36}
          width="20"
          height="22"
          rx="4"
        />
      )),
    )}
    {/* atelier, toit en dents de scie */}
    <path className="avq-f-brique" d="M168 272V168l46-30v30l46-30v30l46-30v134z" />
    <rect className="avq-f-blanc" x="196" y="204" width="62" height="68" rx="6" />
    <path className="avq-t-brique" d="M196 222h62M196 240h62M196 258h62" />
    {/* boutique avec enseigne et store */}
    <rect className="avq-f-blanc" x="322" y="170" width="124" height="102" rx="10" />
    <path className="avq-f-brique" d="M314 170h140l-12 34H326z" />
    <path className="avq-t-blanc" d="M349 172l-4 30M384 172v30M419 172l4 30" />
    <rect className="avq-f-peche-vif" x="338" y="216" width="46" height="42" rx="6" />
    <rect className="avq-f-mocha" x="398" y="216" width="34" height="56" rx="6" />
    <path className="avq-t-sol" d="M16 274h448" />
    {/* repère de carte */}
    <path
      className="avq-f-brique"
      d="M240 22c-26 0-46 20-46 45 0 34 46 78 46 78s46-44 46-78c0-25-20-45-46-45z"
    />
    <circle className="avq-f-blanc" cx="240" cy="66" r="17" />
  </Cadre>
);

/** Département : un fond de plan (routes, repères) derrière la plaque du numéro, posée en HTML. */
const Departement = () => (
  <Cadre>
    <rect className="avq-f-blanc" x="28" y="26" width="424" height="248" rx="28" />
    <path
      className="avq-t-route"
      d="M28 196c70-30 96 22 162-8s92-96 262-70M150 26c-10 70 44 96 30 170s20 60 16 78M320 26c22 60-30 110 6 168s60 50 54 80"
    />
    <circle className="avq-f-safran" cx="96" cy="88" r="20" />
    {[
      [118, 206],
      [356, 96],
      [392, 222],
    ].map(([x, y]) => (
      <g key={`${x}-${y}`}>
        <path
          className="avq-f-brique"
          d={`M${x} ${y! - 34}c-10 0-18 8-18 18 0 13 18 30 18 30s18-17 18-30c0-10-8-18-18-18z`}
        />
        <circle className="avq-f-blanc" cx={x} cy={y! - 16} r="6" />
      </g>
    ))}
  </Cadre>
);

/** Secteur : la devanture d'un atelier, son enseigne en potence (le nom du secteur y est posé en HTML). */
const Secteur = () => (
  <Cadre>
    <circle className="avq-f-safran" cx="78" cy="70" r="30" />
    <rect className="avq-f-mocha" x="210" y="70" width="238" height="204" rx="12" />
    <path className="avq-f-brique" d="M198 70h262v30H198z" />
    <rect className="avq-f-blanc" x="234" y="124" width="88" height="70" rx="8" />
    <path className="avq-t-brique" d="M278 124v70M234 159h88" />
    <rect className="avq-f-peche-vif" x="346" y="124" width="78" height="150" rx="8" />
    <circle className="avq-f-mocha" cx="362" cy="204" r="5" />
    <path className="avq-t-mocha" d="M210 46H96v32" />
    <path className="avq-t-mocha" d="M70 78v-8M170 78v-8" />
    <path className="avq-t-sol" d="M16 274h448" />
  </Cadre>
);

/** Prestation : le dossier de la prestation, ses étapes cochées et les étoiles encore VIDES (un dessin n'est jamais une note). */
const Service = () => (
  <Cadre>
    <circle className="avq-f-safran" cx="392" cy="70" r="34" />
    <rect className="avq-f-mocha" x="150" y="36" width="230" height="246" rx="20" />
    <rect className="avq-f-blanc" x="166" y="62" width="198" height="204" rx="10" />
    <rect className="avq-f-brique" x="222" y="24" width="86" height="34" rx="12" />
    {[0, 1, 2].map((i) => (
      <g key={i}>
        <circle className="avq-f-vert" cx="196" cy={104 + i * 44} r="13" />
        <path className="avq-t-coche" d={`M189 ${104 + i * 44}l5 5 9-10`} />
        <rect className="avq-f-trait" x="222" y={96 + i * 44} width="118" height="8" rx="4" />
        <rect className="avq-f-trait" x="222" y={110 + i * 44} width="74" height="8" rx="4" />
      </g>
    ))}
    {[0, 1, 2, 3, 4].map((i) => (
      <path
        key={i}
        className="avq-etoile"
        transform={`translate(${186 + i * 34} 222) scale(1.15)`}
        d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"
      />
    ))}
    <rect className="avq-f-peche-vif" x="60" y="150" width="70" height="92" rx="12" />
    <rect className="avq-f-blanc" x="72" y="166" width="46" height="8" rx="4" />
    <rect className="avq-f-blanc" x="72" y="184" width="30" height="8" rx="4" />
  </Cadre>
);

export const SCENES_FACETTE: Record<GenreFacette, ReactNode> = {
  ville: <Ville />,
  departement: <Departement />,
  secteur: <Secteur />,
  service: <Service />,
};
