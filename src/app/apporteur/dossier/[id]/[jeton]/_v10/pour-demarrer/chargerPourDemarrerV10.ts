// Chargeur de « Pour démarrer » pour la vue V10 : UNE SEULE lecture serveur (`lireEtatPageWeb`, la fonction de la
// PR 3540). L'étape « Ma page web » se coche seulement si l'état est « en_ligne ». Une erreur de lecture ne casse
// jamais l'écran : l'état retombe sur « a_remplir ». Lecture seule.
import { calculerEtapes, type EtapeEtat } from "@/features/apporteurs-reseau/pour-demarrer/etat";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { lireEtatPageWeb, type EtatPageWeb } from "@/server/equipe/chef/etat-page-web";

export interface PourDemarrerV10 {
  readonly etatPage: EtatPageWeb;
  readonly etapes: readonly EtapeEtat[];
}

export async function chargerPourDemarrerV10(
  dossierId: string,
  base: string,
): Promise<PourDemarrerV10> {
  let etatPage: EtatPageWeb = "a_remplir";
  try {
    etatPage = await lireEtatPageWeb(dossierId);
  } catch {
    etatPage = "a_remplir";
  }
  const etapes = calculerEtapes(
    { pageEnLigne: etatPage === "en_ligne", carteFaite: false, reseauxFaits: false },
    base,
    kitReseauxActif(),
  );
  return { etatPage, etapes };
}
