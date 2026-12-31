/** Alertes du gardien des aperçus (R4) : UNE par gabarit en défaut. Module PUR. */
import type { Alerte } from "../alertes/detecteurs";

import type { MotifApercu } from "./analyse";
import type { InstantaneApercus, ReleveApercu } from "./tache";

/** Le relevé est hebdomadaire : au-delà, on se tait. */
export const FRAICHEUR_APERCUS_JOURS = 10;
/** Sans elle, le passage quotidien des alertes répéterait chaque jour un relevé hebdomadaire. */
const REPETITION_APERCUS_S = 7 * 24 * 3600;

const LIBELLES: Readonly<Record<MotifApercu, string>> = {
  balise_absente: "balise de partage absente",
  titre_sans_marque: "ni le titre ni le nom du site ne portent « Axion-IA.com »",
  url_non_canonique: "og:url différente de l'adresse canonique",
  image_tierce: "image hébergée hors de chez nous",
  image_format: "image ni JPEG ni PNG",
  image_injoignable: "image injoignable ou redirigée",
  image_trop_petite: "image sous 1200 × 627",
  image_trop_lourde: "image de 600 Ko ou plus",
  dimensions_absentes: "largeur ou hauteur non déclarée",
  dimensions_fausses: "dimensions déclarées fausses",
  type_non_article: "article sans og:type=article",
  date_absente: "article sans date de publication",
  date_differente: "date de modification différente de celle des données structurées",
};

export function alertesApercus(valeur: unknown, maintenant: Date): Alerte[] {
  const v = valeur as Partial<InstantaneApercus> | null | undefined;
  const t = Date.parse(v?.calculeLe ?? "");
  if (!Number.isFinite(t) || !Array.isArray(v?.releves)) return [];
  if (maintenant.getTime() - t > FRAICHEUR_APERCUS_JOURS * 86_400_000) return [];
  return (v.releves as ReleveApercu[]).flatMap((r) => {
    const motifs = (r?.motifs ?? []).filter((m) => m in LIBELLES);
    if (motifs.length === 0) return [];
    return [
      {
        cle: `apercus:${r.gabarit}:${motifs.join("+")}`,
        titre: `Aperçu de partage en défaut : ${r.gabarit}`,
        quoi: `${r.chemin} : ${motifs.map((m) => LIBELLES[m]).join(", ")}.`,
        action: "Corriger les balises du gabarit, puis vérifier l'aperçu d'un lien partagé.",
        repetitionS: REPETITION_APERCUS_S,
      },
    ];
  });
}
