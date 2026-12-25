/**
 * Dessins de « Le Mémo de l'Isère » v2027 : « la coupure de presse ». Une page de journal, l'annonce entourée au
 * stylo, les ciseaux en pointillé. SVG serveur, aucun JavaScript ; couleurs par classes `mi-s-*` (jetons,
 * `public/refonte/pages/memo-isere.css`). Dimensions fixées : CLS 0.
 */
export function CoupureDePresse({
  alt,
  titre,
  mention,
  accroche,
  appui,
  bouton,
}: {
  alt: string;
  titre: string;
  mention: string;
  accroche: string;
  appui: string;
  bouton: string;
}) {
  return (
    <svg
      className="mi-ill"
      viewBox="0 0 520 440"
      width="520"
      height="440"
      role="img"
      aria-label={alt}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle className="mi-s-safran" cx="442" cy="70" r="48" />
      {/* La page du journal, penchée */}
      <g transform="rotate(-5 250 230)">
        <rect className="mi-s-ombre" x="62" y="38" width="400" height="384" rx="10" />
        <rect className="mi-s-papier" x="50" y="26" width="400" height="384" rx="10" />
        <text className="mi-s-titre" x="70" y="70">
          {titre}
        </text>
        <path className="mi-s-filet" d="M70 86h360" />
        <path className="mi-s-filet mi-s-filet--fin" d="M70 93h360" />
        {/* Colonnes de texte */}
        <g className="mi-s-col">
          <path d="M70 116h100M70 132h100M70 148h84M70 164h100M70 180h64" />
          <path d="M330 116h100M330 132h92M330 148h100M330 164h70M330 180h100M330 196h84M330 212h100" />
          <path d="M70 350h100M70 366h80M70 382h100M330 350h100M330 366h100M330 382h60" />
        </g>
        <rect className="mi-s-photo" x="190" y="110" width="124" height="78" rx="4" />
        <path className="mi-s-photo-trait" d="M190 170l34-30 26 20 30-34 34 36" />
        {/* L'annonce, découpée en pointillé */}
        <rect className="mi-s-annonce" x="70" y="208" width="244" height="124" rx="6" />
        <rect className="mi-s-decoupe" x="62" y="200" width="260" height="140" rx="10" />
        <text className="mi-s-mention" x="84" y="232">
          {mention}
        </text>
        <text className="mi-s-accroche" x="84" y="262">
          {accroche}
        </text>
        <text className="mi-s-appui" x="84" y="286">
          {appui}
        </text>
        <rect className="mi-s-brique" x="84" y="298" width="170" height="24" rx="12" />
        <text className="mi-s-bouton" x="169" y="315" textAnchor="middle">
          {bouton}
        </text>
      </g>
      {/* Entourée au stylo, deux tours de main */}
      <path
        className="mi-s-stylo"
        d="M40 284c-8-60 70-104 170-112 96-8 162 22 168 74 6 56-70 104-176 112-92 8-156-22-162-74z"
      />
      <path
        className="mi-s-stylo mi-s-stylo--2"
        d="M50 262c14-52 90-86 176-84 84 2 136 34 132 80"
      />
      {/* Flèche et mot écrits à la main */}
      <path
        className="mi-s-stylo mi-s-stylo--fleche"
        d="M452 216c-10 34-34 56-70 64M396 262l-16 20 26 6"
      />
      <g transform="rotate(8 444 190)">
        <text className="mi-s-main" x="444" y="196" textAnchor="middle">
          c’est ici
        </text>
      </g>
    </svg>
  );
}

/** Bord dentelé, comme un papier déchiré : rempli de la couleur de la bande du DESSUS. */
export function Dechirure({ classe }: { classe: string }) {
  return (
    <svg
      className={`mi-dechirure ${classe}`}
      viewBox="0 0 1440 28"
      width="1440"
      height="28"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0h1440v10l-40 12-50-10-60 14-70-12-50 8-80-12-60 14-70-10-50 10-80-14-60 12-70-10-60 12-70-14-50 10-80-10-60 12-70-12-60 14-70-12-60 8-50-10-70 10z" />
    </svg>
  );
}
