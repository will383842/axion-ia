import type { FicheTextes } from "../types";
import { ficheAudit } from "./audit";
import { ficheFormation } from "./formation";
import { ficheAideMemoire } from "./aide-memoire";
import { ficheDirigeants } from "./dirigeants";
import { ficheJourneeIa } from "./journee-ia";
import { ficheMiseEnPlace } from "./mise-en-place";
import { ficheProchaineEtape } from "./prochaine-etape";
import { ficheLoiIa } from "./loi-ia";
import { fichePaiement } from "./paiement";
import { ficheServices } from "./services";
import { ficheSitesWeb } from "./sites-web";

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
  if (cle === "formation") return ficheFormation();
  if (cle === "audit") return ficheAudit();
  if (cle === "dirigeants") return ficheDirigeants();
  if (cle === "sites-web") return ficheSitesWeb();
  if (cle === "mise-en-place") return ficheMiseEnPlace();
  if (cle === "prochaine-etape") return ficheProchaineEtape();
  if (cle === "loi-ia") return ficheLoiIa();
  if (cle === "paiement") return fichePaiement();
  return null;
}

/** S11 : l'aide-mémoire de l'apporteur (bureau seul, aucune donnée de personne). */
export function textesAideMemoire(maintenant: Date = new Date()) {
  return ficheAideMemoire(dateDeLaFiche(maintenant));
}
