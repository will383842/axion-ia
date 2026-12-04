// Durée d'une fiche en jours, pour les titres et descriptions SEO (« 1 jour », « 2 jours »).
// Source : le champ `duree` de chaque fiche ; un test (catalog-v2-seo-v5a.test.ts) vérifie que
// la durée écrite dans la méta est bien celle du champ `duree`.
import type { FormationDuree } from "../pricing";

const JOURS: Record<FormationDuree, number | null> = { "4h": null, "1j": 1, "2j": 2, "3j": 3 };

export function dureeJoursFr(duree: FormationDuree): string {
  const n = JOURS[duree];
  if (n === null) return "½ journée";
  return `${n} jour${n > 1 ? "s" : ""}`;
}
