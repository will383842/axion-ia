/** Affichage console (onglet Requêtes) de l'étalonnage de la part marque. Module PUR, sans dépendance serveur. */
export const CLE_ETALONNAGE_MARQUE_LECTURE = "gsc:marque:etalonnage";
export const TEXTE_CLASSEMENT_INDISPONIBLE = "classement officiel indisponible";

const nombreOuNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const pct = (v: number | null): string => (v === null ? "—" : `${(v * 100).toFixed(1)} %`);

/** Une phrase pour l'écran : « part marque officielle X % / heuristique Y % », ou l'indisponibilité. */
export function libelleMarque(valeur: unknown): string {
  if (typeof valeur !== "object" || valeur === null) return TEXTE_CLASSEMENT_INDISPONIBLE;
  const v = valeur as Record<string, unknown>;
  if (v["etat"] !== "ok") return TEXTE_CLASSEMENT_INDISPONIBLE;
  const off = (v["officielle"] ?? {}) as Record<string, unknown>;
  const heu = (v["heuristique"] ?? {}) as Record<string, unknown>;
  const o = nombreOuNull(off["impressions"]);
  if (o === null) return TEXTE_CLASSEMENT_INDISPONIBLE;
  return `Part marque officielle ${pct(o)} / heuristique ${pct(nombreOuNull(heu["impressions"]))}`;
}
