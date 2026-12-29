// Virements gelés (changement de compte) : de quoi les deux espaces décident quoi dire. Module PUR.
import type { CommissionVue, EspaceCommissionsVue } from "./espace-commissions-assemblage";

const SANS_VERSEMENT: ReadonlySet<CommissionVue["etat"]> = new Set([
  "versee",
  "annulee",
  "retenue",
  "sans_commission",
]);

/** De l'argent attend-il un virement ? (dit s'il faut parler du gel). */
export function argentEnAttente(vue: EspaceCommissionsVue): boolean {
  return (
    vue.virements.length > 0 ||
    [...vue.entreprises.flatMap((e) => e.commissions), ...vue.horsEntreprise].some(
      (c) => !SANS_VERSEMENT.has(c.etat) && !(c.etat === "reprise_deduite" && c.verseeLe),
    )
  );
}

/** Lecture en panne : aucun virement, ni le total du mois (l'accueil l'annoncerait sinon tout seul). */
export function sansVirements(vue: EspaceCommissionsVue): EspaceCommissionsVue {
  const mois = vue.versementMensuel;
  return {
    ...vue,
    ...(mois ? { versementMensuel: { auDix: mois.auDix, resume: [], prochain: null } } : {}),
    virements: [],
    virementsIndisponibles: true,
  };
}
