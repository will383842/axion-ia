function PictoLoupe() {
  return (
    <svg
      className="bl-ico"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}

/**
 * Recherche posée au-dessus des articles d'une rubrique (maquette). Serveur seulement, sans JavaScript client : le
 * formulaire envoie le mot à la page de recherche de TOUT le site, et le libellé le dit ; la grille des articles reste entière dans la page.
 */
export function FiltreRubrique() {
  return (
    <div className="bl-top">
      <form className="bl-rech bl-rech--filtre" role="search" action="/fr/recherche" method="get">
        <label className="bl-sr" htmlFor="bl-filtre">
          Rechercher sur le site
        </label>
        <PictoLoupe />
        <input
          id="bl-filtre"
          name="q"
          type="search"
          placeholder="Rechercher sur le site"
          autoComplete="off"
        />
      </form>
    </div>
  );
}
