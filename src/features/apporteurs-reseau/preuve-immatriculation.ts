/**
 * Preuve d'immatriculation RÉCENTE (décision de Will, 04/12/2026) — fonctions PURES.
 *
 * Quand le registre public n'est pas encore à jour (réimmatriculation de la veille, SIREN encore
 * « cessé »), un justificatif d'immatriculation (Kbis, extrait RNE ou avis INSEE) jugé « Conforme »
 * par un humain il y a 90 jours au plus permet la contresignature. Seul `jugerPiece` écrit
 * `verifieeAt` sur une pièce d'apporteur : cette date est celle du jugement humain.
 */

/** Ancienneté maximale du jugement « Conforme » pour que le justificatif tienne lieu de registre. */
export const JUSTIFICATIF_RECENT_JOURS = 90;

export interface PreuveImmatriculation {
  pieceId: string;
  valideeLe: Date;
}

export interface PieceCandidate {
  id: string;
  type: string;
  statut: string;
  verifieeAt: Date | null;
  remplaceeAt?: Date | null;
  purgeeAt?: Date | null;
}

const JOUR_MS = 24 * 60 * 60 * 1000;

/** La plus récente pièce d'immatriculation Conforme, jugée il y a ≤ 90 jours ; sinon `null`. */
export function preuveRecenteDe(
  pieces: readonly PieceCandidate[],
  maintenant: Date,
): PreuveImmatriculation | null {
  let meilleure: PreuveImmatriculation | null = null;
  for (const p of pieces) {
    if (p.type !== "immatriculation" || p.statut !== "conforme") continue;
    if (!p.verifieeAt || p.remplaceeAt || p.purgeeAt) continue;
    const age = maintenant.getTime() - p.verifieeAt.getTime();
    if (age < 0 || age > JUSTIFICATIF_RECENT_JOURS * JOUR_MS) continue;
    if (!meilleure || p.verifieeAt > meilleure.valideeLe)
      meilleure = { pieceId: p.id, valideeLe: p.verifieeAt };
  }
  return meilleure;
}

/** Complément du message « introuvable / cessé » quand aucune preuve n'existe. */
export const CONSEIL_JUSTIFICATIF =
  " Si l'apporteur vient de s'immatriculer, jugez « Conforme » son justificatif d'immatriculation (Kbis, extrait RNE ou avis INSEE) : la contresignature sera alors possible.";

/** Case du nom exigée : sans registre, aucune comparaison automatique n'est possible. */
export const NOM_A_CONFIRMER_SANS_REGISTRE =
  "Le registre public n'est pas à jour : le nom du contrat ne peut pas être comparé. Cochez « J'ai vérifié : cette personne a bien le droit d'engager cette entreprise » avant de contresigner.";

/** Ligne de l'écran de contresignature. */
export function libelleRegistrePasAJour(valideeLe: Date): string {
  const jour = valideeLe.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
  return `Registre public pas encore à jour : contresignature sur le justificatif d'immatriculation jugé Conforme le ${jour}.`;
}
