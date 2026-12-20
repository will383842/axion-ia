// Lecture de ce que le visiteur a écrit dans le formulaire de rendez-vous (entreprise, « un mot », porte).
// Read-only, appelée depuis la fiche d'un appel — l'appelant a déjà passé `gardeLectureAppels`.
//
// Les deux textes sont CHIFFRÉS en base (`encryptPii`) : ils sont déchiffrés ici, et nulle part ailleurs
// côté console. Une valeur illisible (clé absente, texte altéré) rend `null` pour ce champ : la fiche ne
// tombe jamais pour si peu. Table pas encore migrée (fenêtre app/worker) ou base indisponible : `null`.
// Build-safety (ADR 0026) : au build, `prisma` est un Proxy stub qui renvoie null.

import { prisma } from "@/lib/prisma";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";

export const LIBELLE_PORTE: Readonly<Record<string, string>> = {
  rendez_vous: "Prendre rendez-vous",
  "rendez-vous": "Prendre rendez-vous",
  "demande-diagnostic": "Demander un diagnostic",
};

export interface DemandeRendezVous {
  readonly entreprise: string | null;
  readonly unMot: string | null;
  /** Libellé lisible de la porte, `null` si le formulaire d'avant les deux portes. */
  readonly porte: string | null;
}

function dechiffrer(v: string | null): string | null {
  if (!v) return null;
  try {
    const clair = decryptPii(v);
    return clair === PII_DECRYPT_PLACEHOLDER || clair === "" ? null : clair;
  } catch {
    return null;
  }
}

export async function lireDemandeRendezVous(
  eventUri: string | null,
): Promise<DemandeRendezVous | null> {
  if (!eventUri) return null;
  try {
    const ligne = await prisma.rendezVousDemande.findUnique({
      where: { eventUri },
      select: { entrepriseChiffree: true, unMotChiffre: true, porte: true },
    });
    if (!ligne) return null;
    const demande: DemandeRendezVous = {
      entreprise: dechiffrer(ligne.entrepriseChiffree),
      unMot: dechiffrer(ligne.unMotChiffre),
      porte: ligne.porte ? (LIBELLE_PORTE[ligne.porte] ?? null) : null,
    };
    return demande.entreprise || demande.unMot || demande.porte ? demande : null;
  } catch {
    return null;
  }
}
