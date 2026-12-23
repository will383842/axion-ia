/**
 * Balise `<title>` d'une fiche de connaissance : 60 signes au plus, « · Axion-IA.com » compris, la marque toujours
 * présente et une seule fois. La coupe (mot entier, puis « … ») est celle de `titreCourt`.
 */
import { texteAffichable, titreCourt } from "@/lib/knowledge/visuel-fiche";

export const TITRE_PAGE_MAX = 60;
/** Même suffixe que le gabarit de titre de `[locale]/layout.tsx`. */
const SUFFIXE = " · Axion-IA.com";

export function titreDePage(titre: string): string {
  // Le nom de marque est complété AVANT la coupe : il gagne 4 signes.
  const complet = texteAffichable(titre);
  const seul = titreCourt(complet, TITRE_PAGE_MAX);
  // Marque déjà dans le titre (et gardée par la coupe) : pas de suffixe, elle serait écrite deux fois.
  if (seul.includes("Axion-IA.com")) return seul;
  return `${titreCourt(complet, TITRE_PAGE_MAX - SUFFIXE.length)}${SUFFIXE}`;
}
