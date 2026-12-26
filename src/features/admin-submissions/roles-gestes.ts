// Qui peut classer un message ou y répondre : la garde de `reply-actions.ts` et l'affichage des
// boutons de la fiche lisent la même liste. Un module `"use server"` n'exporte que des actions :
// elle vit donc ici.
//
// Plus étroite que `ROLES_ECRITURE` : `secretaire` et `responsable_qualite` n'y sont pas, et leur
// montrer des boutons que le serveur refuse serait un piège.

import type { RoleAdmin } from "@/server/auth/habilitations";

export const ROLES_GESTES_MESSAGE: ReadonlyArray<RoleAdmin> = ["super_admin", "admin", "editor"];

export function peutClasserMessage(role: string | null | undefined): role is RoleAdmin {
  return ROLES_GESTES_MESSAGE.includes(role as RoleAdmin);
}
