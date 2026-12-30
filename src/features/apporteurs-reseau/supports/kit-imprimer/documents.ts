/**
 * Les documents du kit à imprimer : une seule liste, lue par la page (`KitImprimer`) et par le dossier compressé
 * (`supports/kit/zip`). PUR : ni base, ni fichier. Le dépliant tient la place de « Toutes nos offres », qui reste
 * dans les fiches. Les noms de fichiers ne portent AUCUNE donnée personnelle.
 */
export const CLES_KIT = [
  "carte",
  "depliant",
  "journee-ia",
  "formations",
  "automatisations",
] as const;

export type CleKit = (typeof CLES_KIT)[number];
/** La carte de visite a sa propre route ; les autres sont des documents 2027 (même clé). */
export type CleFlyerKit = Exclude<CleKit, "carte">;

export const DOCUMENTS_KIT: Readonly<Record<CleKit, { nom: string; fichier: string }>> = {
  carte: { nom: "Ma carte de visite", fichier: "1-carte-de-visite" },
  depliant: { nom: "Le dépliant", fichier: "2-depliant" },
  "journee-ia": { nom: "La Journée IA", fichier: "3-journee-ia" },
  formations: { nom: "Les formations", fichier: "4-formations" },
  automatisations: { nom: "Les automatisations", fichier: "5-automatisations" },
};

export const FLYERS_DU_KIT: readonly CleFlyerKit[] = CLES_KIT.filter(
  (c): c is CleFlyerKit => c !== "carte",
);

export const NOM_DOSSIER_ZIP = "axion-ia-mon-kit";
