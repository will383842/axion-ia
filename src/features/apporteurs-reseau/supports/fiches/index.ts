import type { FicheTextes } from "../types";
import { ficheJourneeIa } from "./journee-ia";
import { ficheMiseEnPlace } from "./mise-en-place";
import { ficheProchaineEtape } from "./prochaine-etape";
import { ficheServices } from "./services";

/** « 09/12/2026 », à l'heure de Paris : la date imprimée sous la Journée IA (le tarif est celui du jour). */
export function dateDeLaFiche(maintenant: Date = new Date()): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(maintenant);
}

/** Les textes d'une fiche du catalogue ; clé inconnue : `null`. */
export function textesDeLaFiche(cle: string, maintenant: Date = new Date()): FicheTextes | null {
  if (cle === "journee-ia") return ficheJourneeIa(dateDeLaFiche(maintenant));
  if (cle === "services") return ficheServices();
  if (cle === "mise-en-place") return ficheMiseEnPlace();
  if (cle === "prochaine-etape") return ficheProchaineEtape();
  return null;
}
