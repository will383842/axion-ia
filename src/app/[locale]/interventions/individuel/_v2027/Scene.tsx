/**
 * Visuel du premier écran de /fr/interventions/individuel v2027 : une table de travail vue de dessus, deux personnes,
 * un écran et un livrable. Dessin en ligne (aucune requête), décoratif : le sens est porté par le titre et les
 * deux étiquettes voisines. Chaque forme prend un jeton par sa classe (`interventions-individuel.css`).
 */
export function SceneTable() {
  return (
    <svg
      className="in-scene"
      viewBox="0 0 520 440"
      width={520}
      height={440}
      aria-hidden="true"
      focusable="false"
    >
      <g transform="rotate(-6 260 220)">
        {/* Sol du bureau : dalles */}
        <rect className="in-s-sol" x="40" y="30" width="440" height="380" rx="36" />
        <path className="in-s-dalle" d="M150 30v380M260 30v380M370 30v380M40 157h440M40 284h440" />

        {/* Les deux sièges et les deux personnes, de dessus */}
        <rect className="in-s-siege" x="205" y="52" width="110" height="70" rx="22" />
        <ellipse className="in-s-expert" cx="260" cy="108" rx="52" ry="26" />
        <circle className="in-s-peau2" cx="260" cy="100" r="20" />
        <path className="in-s-cheveux" d="M240 98a20 20 0 0 1 40 0c-8-10-32-10-40 0z" />

        <rect className="in-s-siege" x="205" y="318" width="110" height="70" rx="22" />
        <ellipse className="in-s-vous" cx="260" cy="332" rx="52" ry="26" />
        <circle className="in-s-peau1" cx="260" cy="340" r="20" />
        <path className="in-s-cheveux" d="M240 342a20 20 0 0 0 40 0c-8 12-32 12-40 0z" />

        {/* La table */}
        <rect className="in-s-ombre" x="98" y="132" width="340" height="190" rx="26" />
        <rect className="in-s-table" x="90" y="124" width="340" height="190" rx="26" />

        {/* L'écran partagé : un tableau de bord */}
        <rect className="in-s-ecran" x="196" y="180" width="128" height="86" rx="10" />
        <rect className="in-s-page" x="204" y="188" width="112" height="70" rx="5" />
        <rect className="in-s-barre1" x="214" y="228" width="14" height="22" rx="2" />
        <rect className="in-s-barre1" x="234" y="216" width="14" height="34" rx="2" />
        <rect className="in-s-barre2" x="254" y="204" width="14" height="46" rx="2" />
        <rect className="in-s-barre2" x="274" y="196" width="14" height="54" rx="2" />
        <path className="in-s-trait" d="M212 198h44" />

        {/* Le livrable écrit, les dossiers, les deux tasses */}
        <g transform="rotate(8 375 230)">
          <rect className="in-s-feuille" x="346" y="184" width="64" height="84" rx="5" />
          <path className="in-s-ligne" d="M356 200h36M356 214h44M356 228h44M356 242h28" />
          <circle className="in-s-coche" cx="398" cy="254" r="9" />
        </g>
        <g transform="rotate(-10 150 224)">
          <rect className="in-s-dossier2" x="112" y="188" width="70" height="78" rx="6" />
          <rect className="in-s-dossier" x="118" y="180" width="70" height="78" rx="6" />
          <path className="in-s-ligne" d="M130 198h34" />
        </g>
        <circle className="in-s-tasse" cx="330" cy="156" r="14" />
        <circle className="in-s-cafe" cx="330" cy="156" r="8" />
        <circle className="in-s-tasse" cx="190" cy="290" r="14" />
        <circle className="in-s-cafe" cx="190" cy="290" r="8" />
      </g>
    </svg>
  );
}
