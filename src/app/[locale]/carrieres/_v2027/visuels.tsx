/**
 * Illustrations de la page « Carrières » v2027 : le badge d'équipe au cordon, à remplir par le candidat.
 * SVG serveur, aucune couleur écrite ici : chaque forme porte une classe `car-s-*` (jetons, `carrieres.css`).
 */
export function BadgeEquipe({ libelle }: { libelle: string }) {
  return (
    <svg
      className="car-badge"
      viewBox="0 0 400 440"
      width="400"
      height="440"
      role="img"
      aria-label={`Illustration : un badge d’équipe Axion-IA.com encore vide, marqué « ${libelle} »`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="250" cy="250" r="150" className="car-s-safran" />
      <circle cx="78" cy="330" r="34" className="car-s-peche" />
      <path d="M318 78l10 24 24 10-24 10-10 24-10-24-24-10 24-10z" className="car-s-brique" />
      {/* Cordon */}
      <path d="M150 -10 L196 118" className="car-s-cordon" />
      <path d="M262 -10 L208 118" className="car-s-cordon car-s-cordon--2" />
      <g className="car-badge-carte">
        <rect x="186" y="104" width="32" height="30" rx="8" className="car-s-mocha" />
        <rect x="88" y="126" width="228" height="286" rx="28" className="car-s-lisere" />
        <rect x="94" y="132" width="216" height="274" rx="24" className="car-s-blanc" />
        <path d="M94 156a24 24 0 0 1 24-24h168a24 24 0 0 1 24 24v36H94z" className="car-s-brique" />
        <text x="202" y="172" textAnchor="middle" className="car-s-marque">
          Axion-IA.com
        </text>
        <circle cx="202" cy="262" r="50" className="car-s-pointille" />
        <circle cx="202" cy="248" r="17" className="car-s-peau" />
        <path d="M170 300q0-30 32-30 32 0 32 30z" className="car-s-peau" />
        <rect x="134" y="330" width="136" height="40" rx="20" className="car-s-pilule" />
        <text x="202" y="357" textAnchor="middle" className="car-s-mot">
          {libelle}
        </text>
        <rect x="158" y="382" width="88" height="8" rx="4" className="car-s-trait" />
      </g>
    </svg>
  );
}

/** Aperçu dessiné du bloc d'offres dans une page hôte (promo du widget). Décor. */
export function ApercuWidget() {
  return (
    <svg
      className="car-apercu"
      viewBox="0 0 360 260"
      width="360"
      height="260"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="8" y="8" width="344" height="244" rx="22" className="car-s-mocha" />
      <circle cx="34" cy="32" r="6" className="car-s-brique" />
      <circle cx="54" cy="32" r="6" className="car-s-safran" />
      <circle cx="74" cy="32" r="6" className="car-s-peche" />
      <rect x="24" y="52" width="312" height="184" rx="14" className="car-s-blanc" />
      <rect x="40" y="68" width="92" height="12" rx="6" className="car-s-brique" />
      <rect x="264" y="64" width="56" height="20" rx="10" className="car-s-safran" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x="40" y={96 + i * 44} width="280" height="34" rx="10" className="car-s-sable" />
          <rect x="50" y={104 + i * 44} width="18" height="18" rx="5" className="car-s-peche" />
          <rect
            x="78"
            y={106 + i * 44}
            width={[130, 104, 150][i]}
            height="6"
            rx="3"
            className="car-s-encre"
          />
          <rect
            x="78"
            y={117 + i * 44}
            width={[84, 110, 70][i]}
            height="5"
            rx="2.5"
            className="car-s-trait"
          />
        </g>
      ))}
    </svg>
  );
}
