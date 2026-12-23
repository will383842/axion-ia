import { Picto } from "../../metiers/_v2027/Pictos";
import { CONFIG_SECTEURS } from "./contenu-2027";

/**
 * Visuel du premier écran de /fr/formations/secteurs (passe qualité du 22/12/2026) : la MOSAÏQUE DES SECTEURS.
 * Une tuile par formation de secteur (nom et pictogramme lus de la configuration, jamais écrits en dur).
 * Décor : les liens sont dans la liste qui suit ; la mosaïque est donc masquée aux lecteurs d'écran.
 */
export function MosaiqueSecteurs() {
  return (
    <ul className="fs-mosaique" aria-hidden="true">
      {Object.entries(CONFIG_SECTEURS.cartes).map(([slug, c]) => (
        <li key={slug}>
          <Picto nom={c.icone} />
          <b>{c.nom}</b>
        </li>
      ))}
    </ul>
  );
}
