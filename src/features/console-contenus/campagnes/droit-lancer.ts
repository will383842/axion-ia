// Lancer dépense de l'argent : plus étroit que `peutEcrire`, comme `requireAdmin`. PUR.
// Sert aussi aux boutons de relecture : leurs actions passent par `requireAdmin`.
export const peutLancerCampagne = (role: string | null | undefined): boolean =>
  role === "super_admin" || role === "admin" || role === "editor";
