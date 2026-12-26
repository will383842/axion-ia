/** Ce que l'action du texte de base rend au formulaire (un module "use server" n'exporte que des fonctions). */
export type RetourTexteDeBase =
  | { ok: true; message: string }
  | { ok: false; message: string; saisie: { objet: string; corps: string } };
