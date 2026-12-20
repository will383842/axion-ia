/**
 * Champ « Rechercher une question » du hub FAQ (maquette 24-faq). Serveur seulement, sans JavaScript client :
 * le formulaire envoie la recherche à la page de recherche du site ; l'index complet reste lisible en dessous.
 */
import { Pic } from "./icones";

export function RechercheFaq() {
  return (
    <form className="fq-rech" role="search" action="/fr/recherche" method="get">
      <label className="fq-rech-l" htmlFor="f-q">
        Rechercher une question
      </label>
      <Pic nom="search" className="fq-rech-i" />
      <input
        id="f-q"
        name="q"
        type="search"
        placeholder="Rechercher une question"
        autoComplete="off"
      />
    </form>
  );
}
