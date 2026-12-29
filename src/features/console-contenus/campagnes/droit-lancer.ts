// Lancer dépense de l'argent : plus étroit que `peutEcrire`, comme `requireAdmin`. PUR.
export const peutLancerCampagne = (role: string | null | undefined): boolean =>
  role === "super_admin" || role === "admin" || role === "editor";
