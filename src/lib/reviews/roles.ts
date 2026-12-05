// Rôles d'un auteur d'avis collaborateur (`collaborator_reviews.role`).
// Identique au CHECK SQL `collaborator_reviews_role_check` ; extensible par migration.
// Texte public : on dit « collaborateur », jamais « apporteur d'affaires ».
// Fichier PUR.

export const ROLES_COLLABORATEUR = ["apporteur", "formateur"] as const;
export type RoleCollaborateur = (typeof ROLES_COLLABORATEUR)[number];

const LIBELLES: Readonly<Record<RoleCollaborateur, string>> = {
  apporteur: "Collaborateur",
  formateur: "Formateur",
};

export function estRoleCollaborateur(v: unknown): v is RoleCollaborateur {
  return typeof v === "string" && (ROLES_COLLABORATEUR as readonly string[]).includes(v);
}

export function libelleRole(r: RoleCollaborateur): string {
  return LIBELLES[r];
}
