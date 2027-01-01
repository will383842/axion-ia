// Libellés de la fiche : répartition par public et par intention, en français. PUR.

import {
  WIZARD_COMPANY_SIZES,
  WIZARD_ORG_TYPES,
  WIZARD_SEARCH_INTENTS,
} from "@/server/actions/content-gen/campaign-wizard-constants";

/** Clé « TAILLE:ORGANISATION » → « PME · Association ». */
export function libellePublic(cle: string): string {
  if (cle === "default") return "Public par défaut";
  const [taille = cle, org] = cle.split(":");
  const t = WIZARD_COMPANY_SIZES.find((x) => x.value === taille)?.labelFr ?? taille;
  const o = WIZARD_ORG_TYPES.find((x) => x.value === org)?.labelFr;
  return o === undefined ? t : `${t} · ${o}`;
}

export function libelleIntention(cle: string): string {
  return WIZARD_SEARCH_INTENTS.find((x) => x.value === cle)?.labelFr ?? cle.replace(/_/g, " ");
}

/** « 40 % Guide, 60 % Article » ; `null` si rien n'est réparti. */
export function repartition(valeurs: unknown, libelle: (cle: string) => string): string | null {
  if (valeurs === null || typeof valeurs !== "object") return null;
  const entrees = Object.entries(valeurs as Record<string, unknown>).filter(
    (e): e is [string, number] => typeof e[1] === "number",
  );
  if (entrees.length === 0) return null;
  entrees.sort((a, b) => b[1] - a[1]);
  return entrees.map(([cle, part]) => `${libelle(cle)} ${part} %`).join(", ");
}
