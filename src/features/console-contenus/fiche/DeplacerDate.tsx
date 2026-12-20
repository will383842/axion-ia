// « Changer la date » d'un sujet prévu, pas encore écrit (lot L8 de F156).
// Server Component : un formulaire vers l'action serveur, aucun état client (seul le bouton
// d'envoi avec état est client). Affiché pour un administrateur et un sujet sans job seulement ;
// l'action refait tous les contrôles (rôle, date, sujet déjà écrit).
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { deplacerSujetPlan365Action } from "@/server/actions/content-gen/plan-365";
import {
  HORIZON_DEPLACEMENT_JOURS,
  plusJours,
} from "@/server/content-gen/plan-365/jours-calendrier";

export function DeplacerDate({
  idSujet,
  jourActuel,
  retour,
  aujourdhui,
  estAdmin,
  dejaEnfile,
  deplaceMaintenant,
  chargeDuJour,
  parJour,
}: {
  readonly idSujet: string;
  /** Date effective actuelle (`AAAA-MM-JJ`). */
  readonly jourActuel: string;
  /** Chemin de la fiche, où revenir après l'envoi. */
  readonly retour: string;
  /** Jour de Paris, `AAAA-MM-JJ`. */
  readonly aujourdhui: string;
  readonly estAdmin: boolean;
  readonly dejaEnfile: boolean;
  /** La date vient d'être changée : on annonce la charge du jour si elle dépasse la cadence. */
  readonly deplaceMaintenant?: boolean;
  readonly chargeDuJour?: number;
  readonly parJour?: number;
}) {
  if (!estAdmin || dejaEnfile) return null;
  const min = plusJours(aujourdhui, 1);
  const max = plusJours(aujourdhui, HORIZON_DEPLACEMENT_JOURS);
  const charge =
    deplaceMaintenant === true &&
    chargeDuJour !== undefined &&
    parJour !== undefined &&
    chargeDuJour >= parJour;
  return (
    <section className="cc-fiche-actions" aria-labelledby="deplacer-titre">
      <h2 id="deplacer-titre">Changer la date</h2>
      <form action={deplacerSujetPlan365Action}>
        <input type="hidden" name="id" value={idSujet} />
        <input type="hidden" name="retour" value={retour} />
        <label htmlFor="deplacer-jour">Nouvelle date (à partir de demain)</label>
        <input
          id="deplacer-jour"
          type="date"
          name="jour"
          required
          min={min}
          max={max}
          defaultValue={jourActuel >= min && jourActuel <= max ? jourActuel : undefined}
        />
        <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Envoi…">
          Changer la date
        </SubmitButton>
      </form>
      <p className="cc-meta">
        Le sujet sera écrit à partir de ce jour-là ; il est publié après votre approbation.
      </p>
      {charge ? (
        <p className="cc-meta" role="status">
          Ce jour compte déjà {chargeDuJour} sujets ; au-delà de {parJour} par jour, les suivants
          partent le lendemain.
        </p>
      ) : null}
    </section>
  );
}
