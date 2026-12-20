import { Picto2027 } from "./Pictos";

/**
 * Champ « Rechercher un mot » du héros du glossaire (maquette 29). Serveur seulement, sans JavaScript client :
 * le formulaire envoie la recherche à la page de recherche ; le lien mène à la liste complète des mots.
 */
export function RechercheMots() {
  return (
    <>
      <form className="gr-rech" role="search" action="/fr/recherche" method="get">
        <label className="gr-sr" htmlFor="gr-q">
          Rechercher un mot
        </label>
        <Picto2027 nom="recherche" />
        <input
          id="gr-q"
          name="q"
          type="search"
          placeholder="Rechercher un mot"
          autoComplete="off"
        />
      </form>
      <p className="gr-act">
        <a className="p27-btn gr-btn-clair" href="#mots">
          Voir les mots
        </a>
      </p>
    </>
  );
}
