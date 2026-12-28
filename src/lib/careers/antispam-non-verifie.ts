// Candidature reçue sans vérification anti-spam aboutie. Elle est enregistrée comme les autres ;
// la marque vit au journal du dossier (`JobApplicationEvent.meta`), écrite avec la candidature.
//
// Module sans `server-only` : le worker le lit aussi.

import type { Prisma } from "../../../prisma/generated/client";

export const MARQUE_ANTISPAM = { antispam: "non-verifie" } as const;

export const LIBELLE_ANTISPAM_NON_VERIFIE = "Anti-spam non vérifié";

/** Le résumé lu dans l'historique de la fiche. */
export const RESUME_ANTISPAM_NON_VERIFIE =
  "Anti-spam non vérifié : aucun e-mail automatique ne part vers cette adresse tant que personne n'a agi sur le dossier.";

/** L'événement qui porte la marque. */
export const EVENEMENT_MARQUE = {
  authorId: null,
  meta: { path: ["antispam"], equals: MARQUE_ANTISPAM.antispam },
} satisfies Prisma.JobApplicationEventWhereInput;

/**
 * Les dossiers auxquels un envoi AUTOMATIQUE est permis : jamais marqués, ou sur lesquels un membre
 * de l'équipe a déjà agi (note, statut, réponse). À placer dans un `AND`.
 */
export function envoiAutomatiquePermis(): Prisma.JobApplicationWhereInput {
  return {
    OR: [{ events: { none: EVENEMENT_MARQUE } }, { events: { some: { authorId: { not: null } } } }],
  };
}

/** Les événements à lire pour `resteNonVerifiee`. */
export const EVENEMENTS_VERIFICATION = {
  where: { OR: [EVENEMENT_MARQUE, { authorId: { not: null } }] },
  select: { authorId: true },
} satisfies Prisma.JobApplication$eventsArgs;

/** Même règle qu'`envoiAutomatiquePermis`, sur les événements lus par `EVENEMENTS_VERIFICATION`. */
export function resteNonVerifiee(evenements: ReadonlyArray<{ authorId: string | null }>): boolean {
  return evenements.length > 0 && evenements.every((e) => e.authorId === null);
}
