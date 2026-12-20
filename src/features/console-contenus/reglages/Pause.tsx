// Carte « Publication automatique » (lot L7). Composant serveur ; seuls les boutons sont clients.
// `etat === null` : lecture impossible (base factice du build, erreur) → on le dit, sans boutons.

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { mettreEnPause, reprendre } from "./actions";

export interface EtatPause {
  readonly active: boolean;
  readonly activatedAt?: string;
  readonly reason?: string;
}

function dateFr(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "long",
    timeStyle: "short",
  });
}

export function Pause({
  etat,
  peutAgir,
  erreur = null,
}: {
  etat: EtatPause | null;
  /** Message de refus renvoyé par l'action (`?erreur=`). */
  erreur?: string | null;
  /** Rôle autorisé à agir (administrateurs) : sinon les boutons sont masqués. */
  peutAgir: boolean;
}) {
  const depuis = dateFr(etat?.activatedAt);
  return (
    <section className="cc-carte cc-reg-pause" aria-labelledby="reg-pause-titre">
      <h2 id="reg-pause-titre">Publication automatique</h2>
      {erreur ? (
        <p role="alert" className="cc-tag cc-framb">
          {erreur}
        </p>
      ) : null}
      {etat === null ? (
        <p>
          <span className="cc-tag cc-sable">État inconnu</span> L’état n’a pas pu être lu. Réessayez
          dans un instant.
        </p>
      ) : etat.active ? (
        <>
          <p>
            <span className="cc-tag cc-framb">⏸ En pause</span>{" "}
            {depuis ? `Depuis le ${depuis}.` : null}
          </p>
          {etat.reason ? <p>Motif : {etat.reason}</p> : null}
          <p>Aucun écrit ne part tant que la pause dure.</p>
        </>
      ) : (
        <p>
          <span className="cc-tag cc-vert">✓ Active</span> Les contenus prévus partent comme au
          calendrier.
        </p>
      )}

      {etat !== null && peutAgir ? (
        etat.active ? (
          <form action={reprendre}>
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Reprise…">
              Reprendre
            </SubmitButton>
          </form>
        ) : (
          <form action={mettreEnPause} className="cc-reg-form">
            <label htmlFor="reg-motif">Motif de la pause (obligatoire)</label>
            <input id="reg-motif" name="motif" type="text" required maxLength={280} />
            <ConfirmSubmitButton
              className="cc-btn cc-btn-s"
              confirmMessage="Mettre toute la publication automatique en pause ? Plus rien ne partira jusqu’à la reprise."
            >
              Tout mettre en pause
            </ConfirmSubmitButton>
          </form>
        )
      ) : null}
      {etat !== null && !peutAgir ? (
        <p className="cc-info">Seuls les administrateurs peuvent mettre en pause ou reprendre.</p>
      ) : null}
    </section>
  );
}
