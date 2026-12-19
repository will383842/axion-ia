/**
 * Champ « Chercher une question » du hub du centre d'aide (maquette 38-legal-aide). Serveur seulement, sans
 * JavaScript client : le formulaire envoie la recherche à la page de recherche du site.
 */
import { PicAide } from "./icones-aide";

export function RechercheAide() {
  return (
    <form className="ai-rech" role="search" action="/fr/recherche" method="get">
      <label className="ai-sr" htmlFor="a-q">
        Chercher une question
      </label>
      <PicAide nom="loupe" className="ai-rech-i" />
      <input
        id="a-q"
        name="q"
        type="search"
        placeholder="Chercher une question"
        autoComplete="off"
        enterKeyHint="search"
      />
    </form>
  );
}
