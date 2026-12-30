// Lecture de « Mon compte bancaire » pour la vue V10 : même lecture et même forme que l'Accueil
// (`VueAccueil`, non touchée). Une erreur de lecture ne casse pas l'écran, et n'affirme jamais « aucun compte ».
import { dateReponseAuPlusTot } from "@/features/apporteurs-reseau/changement-iban-espace";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { lireSectionCompte } from "@/features/apporteurs-reseau/changement-iban-espace-lecture";

import type { VueCompte } from "../../MonCompteBancaire";

const jourParis = (d: Date): string =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

/** Lecture filtrée par l'identifiant du dossier résolu par le jeton, jamais par un autre. */
export async function lireCompteV10(apporteurId: string): Promise<VueCompte | "panne" | null> {
  try {
    const s = await lireSectionCompte(apporteurId, false);
    const base = { fin4: s.fin4, demandeId: s.demandeId };
    switch (s.etat.etat) {
      case "absente":
        return null;
      case "confirmee":
        return {
          ...base,
          etat: "confirmee",
          demandee: jourParis(s.demandeeAt ?? new Date()),
          reponse: jourParis(dateReponseAuPlusTot(s.confirmeeAt ?? new Date())),
        };
      case "refusee":
        return { ...base, etat: "refusee", motif: s.etat.motif };
      default:
        return { ...base, etat: s.etat.etat };
    }
  } catch (e) {
    signalerErreurReseau("mon compte : lecture du compte bancaire impossible", e);
    return "panne";
  }
}
