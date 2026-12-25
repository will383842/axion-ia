/**
 * Champ « Rechercher un mot » du héros du glossaire (maquette 29), sans JavaScript : le formulaire envoie la recherche
 * à la page de recherche du site. La famille visée par une ancre s'ouvre en CSS (`:has(:target)`).
 */
import { Picto2027 } from "./Pictos";

export function RechercheMots() {
  return (
    <form className="gr-rech" role="search" action="/fr/recherche" method="get">
      <label className="gr-sr" htmlFor="gr-q">
        Rechercher un mot
      </label>
      <Picto2027 nom="recherche" />
      <input id="gr-q" name="q" type="search" placeholder="Rechercher un mot" autoComplete="off" />
    </form>
  );
}
