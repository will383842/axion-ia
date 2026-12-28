// « Pièces à juger » : UNE définition, lue par « À traiter », la liste des apporteurs et son export.
// Attestations et justificatifs déposés par les apporteurs sous contrat : l'identité et le RIB se
// jugent en contresignant le dossier, et les pièces d'un contrat terminé ne se jugent plus.
// Les retraits du réseau se filtrent à côté (`idsRetires`), sur `apporteurId`.
import "server-only";

export const WHERE_PIECE_A_JUGER = {
  type: { in: ["vigilance", "immatriculation"] as ("vigilance" | "immatriculation")[] },
  statut: "deposee" as const,
  remplaceeAt: null,
  purgeeAt: null,
  apporteur: { effaceLe: null, statut: "signe" as const },
};
