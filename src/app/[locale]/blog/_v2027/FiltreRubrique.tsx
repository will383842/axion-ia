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
 * « Filtrer par mot » d'une rubrique (maquette). Serveur seulement, sans JavaScript client : le formulaire envoie
 * le mot à la page de recherche du site ; la grille des articles reste entière dans la page.
 */
export function FiltreRubrique(_props: { grilleId: string }) {
  return (
    <div className="bl-top">
      <form className="bl-rech bl-rech--filtre" role="search" action="/fr/recherche" method="get">
        <label className="bl-sr" htmlFor="bl-filtre">
          Filtrer les articles de la rubrique
        </label>
        <PictoLoupe />
        <input
          id="bl-filtre"
          name="q"
          type="search"
          placeholder="Filtrer par mot"
          autoComplete="off"
        />
      </form>
    </div>
  );
}
