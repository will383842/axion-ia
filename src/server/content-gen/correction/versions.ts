/**
 * F135 — Versions précédentes d'un article, gardées dans `ContentGenJob.outputJsonRaw`
 * (clé `versionsPrecedentes`) : une demande de modifications n'efface plus jamais le texte d'avant.
 *
 * Module PUR : ni Prisma, ni BullMQ, ni horloge implicite.
 */

/** Choix de conception, pas une mesure : au-delà, la plus ancienne est retirée. */
export const VERSIONS_MAX = 5;

/** Colonnes de `ContentGenJob` qui décrivent le texte : elles suivent leur version. */
export interface ColonnesVersion {
  readonly qualityScore: number | null;
  readonly seoScore: number | null;
  readonly readabilityScore: number | null;
  readonly plagiarismScore: number | null;
  readonly doctrineCheckPassed: boolean | null;
  readonly factCheckScore: number | null;
  readonly editorialScore: number | null;
}

export interface VersionPrecedente extends ColonnesVersion {
  /** Date ISO. */
  readonly enregistreeLe: string;
  readonly motif: "demande_modifications" | "restauration";
  /** Ancien `outputJsonRaw` complet, sans `versionsPrecedentes` ni `judgeIssues`. */
  readonly sortie: Record<string, unknown>;
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Versions gardées dans une sortie, la plus récente en premier. Entrées illisibles écartées. */
export function lireVersions(sortie: unknown): VersionPrecedente[] {
  if (!estObjet(sortie) || !Array.isArray(sortie.versionsPrecedentes)) return [];
  return sortie.versionsPrecedentes.filter(
    (v): v is VersionPrecedente =>
      estObjet(v) && typeof v.enregistreeLe === "string" && estObjet(v.sortie),
  );
}

/** Index de version venu d'un champ de formulaire : entier de 1 à 3 chiffres, sinon `null` (jamais 0 par défaut). */
export function lireIndexVersion(brut: unknown): number | null {
  return typeof brut === "string" && /^\d{1,3}$/.test(brut) ? Number(brut) : null;
}

/** Photographie d'une sortie, sans imbrication de versions ni retour du juge. */
export function creerVersion(
  sortie: Record<string, unknown>,
  colonnes: ColonnesVersion,
  motif: VersionPrecedente["motif"],
  maintenant: Date,
): VersionPrecedente {
  const copie = { ...sortie };
  delete copie.versionsPrecedentes;
  delete copie.judgeIssues;
  return { enregistreeLe: maintenant.toISOString(), motif, sortie: copie, ...colonnes };
}

/** Ajoute une version en tête et borne la liste à `VERSIONS_MAX`. */
export function ajouterVersion(
  versions: ReadonlyArray<VersionPrecedente>,
  nouvelle: VersionPrecedente,
): VersionPrecedente[] {
  return [nouvelle, ...versions].slice(0, VERSIONS_MAX);
}
