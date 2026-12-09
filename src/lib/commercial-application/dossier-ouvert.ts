// Un dossier est « ouvert » quand la personne est (ou a été) engagée avec le réseau :
// dossier ouvert, contrat envoyé / signé / contresigné, dossier refusé ou terminé, ou
// tout apporteur réseau lié. Décision de Will (2026-12-07) : une telle personne se fait
// ARCHIVER seulement, jamais mettre à la corbeille ni supprimer.
//
// Module PUR. Il ne remplace pas la garde SERVEUR (`garde-suppression-candidat.ts`,
// PR 3266) : il ne sert qu'à ne pas PROPOSER le geste dans le menu.

import type {
  DossierApporteurResume,
  EtapeSuivi,
} from "@/lib/commercial-application/etape-suivi-apporteur";

/** Les étapes qui ne naissent que d'un dossier du réseau (cf. `etapeDuSuivi`). */
const ETAPES_AVEC_DOSSIER: ReadonlySet<EtapeSuivi["type"]> = new Set([
  "retenu",
  // Décision « retenu » sans dossier encore : même règle que `decider` côté serveur
  // (REFUS_RETENU) — on archive, on ne supprime pas.
  "retenu-sans-contrat",
  "contrat-envoye",
  "dossier-a-completer",
  "dossier-signe",
  "contrat-contresigne",
  "dossier-refuse",
  "dossier-classe",
  "contrat-termine",
]);

export function dossierOuvert(etape: EtapeSuivi, dossier: DossierApporteurResume | null): boolean {
  return dossier !== null || ETAPES_AVEC_DOSSIER.has(etape.type);
}
