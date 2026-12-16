/**
 * Garde de tout ce qui touche la fiche Google officielle : interrupteur `equipe.kit_google_fiche_officielle` ALLUMÉ
 * ET lien de la fiche renseigné. Sinon, l'apporteur ne voit rien de Google (carte, visuels, téléchargements).
 */
import { lienAvisOfficiel, lienFicheOfficielle } from "@/content/marque/google";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/** Ce que `kitDe` (pur) reçoit pour montrer la carte Google : les deux liens. `null` = carte masquée. */
export interface GoogleFiche {
  fiche: string;
  avis: string;
}

/** `null` si l'interrupteur est éteint ou le lien de la fiche vide ; sinon les liens (avis possiblement vide). */
export async function googleFiche(): Promise<GoogleFiche | null> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.kitGoogleFicheOfficielle))) return null;
  const fiche = lienFicheOfficielle();
  if (fiche === "") return null;
  return { fiche, avis: lienAvisOfficiel() };
}
