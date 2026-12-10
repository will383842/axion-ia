import "server-only";

// « Bien démarrer » sur l'Accueil (lot DS-16). Le bloc « Pour démarrer » (DS-26) reste LE bloc de l'Accueil : on
// réemploie ses états au lieu de les doubler. Interrupteur éteint : exactement `lirePourDemarrer(dossier, base)`
// de main, la table n'est pas lue. Allumé : les étapes 2 et 3 du bloc se lisent dans les cases de « Bien démarrer »,
// et la carte à anneau n'apparaît QUE quand ce bloc n'est plus affiché (jamais les deux ensemble).

import type { DossierVue } from "../donnees";
import { lirePourDemarrer, toutEstFait, type EtapeEtat } from "../pour-demarrer/etat";
import type { Parcours } from "./etapes";
import { demarrageActif } from "./interrupteur-demarrage";
import { lireDemarrage } from "./lecture";

/** Les deux signaux du bloc « Pour démarrer » que les cases de « Bien démarrer » rendent fiables. */
export function signauxDepuisParcours(p: Parcours): { carteFaite: boolean; reseauxFaits: boolean } {
  const ligne = (cle: string) => p.lignes.find((l) => l.def.cle === cle);
  const reseaux = p.lignes.filter((l) => l.def.reseau);
  return {
    carteFaite: ligne("carte")?.faite === true,
    // Tous les réseaux tranchés (fait, déjà un, ou pas pour moi) et au moins un réellement en place.
    reseauxFaits: reseaux.every((l) => l.etat !== "pas_encore") && reseaux.some((l) => l.faite),
  };
}

export interface AccueilDemarrage {
  readonly pourDemarrer: readonly EtapeEtat[];
  /** La carte « Bien démarrer » : `null` éteint, rangé, ou tant que « Pour démarrer » est affiché. */
  readonly carte: Parcours | null;
}

export async function lireAccueilDemarrage(
  dossier: DossierVue,
  base: string,
): Promise<AccueilDemarrage> {
  if (!demarrageActif())
    return { pourDemarrer: await lirePourDemarrer(dossier, base), carte: null };
  let parcours: Parcours | null = null;
  try {
    parcours = (await lireDemarrage(dossier)).parcours;
  } catch {
    parcours = null; // une lecture qui échoue ne casse jamais l'Accueil : on retombe sur le bloc de main
  }
  const pourDemarrer = await lirePourDemarrer(
    dossier,
    base,
    parcours ? signauxDepuisParcours(parcours) : undefined,
  );
  const blocAffiche = pourDemarrer.length > 0 && !toutEstFait(pourDemarrer);
  return { pourDemarrer, carte: parcours && !blocAffiche && !parcours.range ? parcours : null };
}
