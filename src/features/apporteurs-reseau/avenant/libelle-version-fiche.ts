/**
 * Le libellé de la version du contrat sur la fiche console (« Contrat 2.6 → 2.8 (avenant du …) »).
 *
 * Module PUR : la page lit les lignes et les dates d'effet, ce module écrit la phrase.
 *
 *   · `precedent` absent (contrat 2.11 éteint, ou aucun avenant déjà enregistré avant la ligne la plus récente) :
 *     le libellé d'avant, mot pour mot ;
 *   · `precedent` présent (contrat 2.11 allumé, un n° 1 enregistré puis un n° 2 en cours) : la version EN VIGUEUR
 *     réelle (celle du dernier avenant enregistré), suivie de la proposition en cours.
 */

export interface LigneLibelle {
  statut: string;
  versionCible: string;
}

export interface EnregistreLibelle {
  versionCible: string;
}

export function libelleVersionFiche(e: {
  versionSignee: string | null;
  /** La ligne la plus récente (tout statut), ou `null`. */
  ligne: LigneLibelle | null;
  /** Date d'effet de la ligne la plus récente si elle est enregistrée. */
  effetLigne: Date | null;
  /** Le dernier avenant ENREGISTRÉ antérieur à `ligne` (contrat 2.11 allumé seulement), ou `null`. */
  precedent?: (EnregistreLibelle & { effet: Date | null }) | null;
  /** Jour en français d'une date. */
  jour: (d: Date) => string;
  /** Version de l'avenant n° 1 quand aucune ligne n'existe. */
  cibleParDefaut: string;
}): string | null {
  const { versionSignee, ligne, effetLigne, precedent, jour, cibleParDefaut } = e;
  if (versionSignee === null) return null;
  const statut = ligne?.statut ?? null;
  const cible = ligne?.versionCible ?? cibleParDefaut;

  if (precedent) {
    const enVigueur = precedent.effet
      ? `Contrat ${versionSignee} → ${precedent.versionCible} (avenant du ${jour(precedent.effet)})`
      : `Contrat ${versionSignee} → ${precedent.versionCible}`;
    if (statut === "propose") return `${enVigueur} — avenant ${cible} proposé, en cours`;
    if (statut === "accepte") return `${enVigueur} — avenant ${cible} accepté, à enregistrer`;
    return enVigueur;
  }

  if (statut === "enregistre" && effetLigne)
    return `Contrat ${versionSignee} → ${cible} (avenant du ${jour(effetLigne)})`;
  if (statut === "accepte")
    return `Contrat ${versionSignee} (avenant ${cible} accepté, à enregistrer)`;
  return `Contrat ${versionSignee}`;
}
