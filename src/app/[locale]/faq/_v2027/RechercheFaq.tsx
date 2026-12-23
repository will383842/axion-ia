/**
 * Champ « Rechercher une question » du hub FAQ (maquette 24-faq), sans JavaScript : le formulaire envoie la recherche à
 * la page de recherche du site. L'index des questions reste lisible en entier dans la page.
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
