// Assistants de dates en heure de Paris. PURS (aucune base). Jours « AAAA-MM-JJ ».
// Calcul sur dates civiles (UTC) : le fuseau n'intervient qu'à l'entrée, par `dayKeyInParis`.

import { dayKeyInParis } from "@/lib/calendar-grid";

const DEUX = (n: number): string => String(n).padStart(2, "0");

/** Le jour de Paris de l'instant `maintenant` (à figer UNE fois par requête). */
export function aujourdhuiParis(maintenant: Date): string {
  return dayKeyInParis(maintenant);
}

/** Premier et dernier jour du mois (`mois` de 1 à 12), « AAAA-MM-JJ ». */
export function bornesMois(annee: number, mois: number): { debut: string; fin: string } {
  const dernier = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  const base = `${String(annee).padStart(4, "0")}-${DEUX(mois)}`;
  return { debut: `${base}-01`, fin: `${base}-${DEUX(dernier)}` };
}

/** Le lundi de la semaine du `jour` donné (« AAAA-MM-JJ »). Entrée invalide : renvoyée telle quelle. */
export function debutSemaineLundi(jour: string): string {
  const d = new Date(`${jour}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return jour;
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - decalage);
  return d.toISOString().slice(0, 10);
}
