"use client";
// use-client: état d'envoi des deux formulaires (useActionState) et confirmation avant action.

import { useActionState, useState } from "react";
import { messageConfirmationApprobationMasse } from "@/server/content-gen/shared/limite-approbation-masse";
import type { ResultatGroupe } from "@/server/content-gen/shared/lire-score-saisi";

type ActionGroupee = (etat: ResultatGroupe | null, formData: FormData) => Promise<ResultatGroupe>;

interface Props {
  approuver: ActionGroupee;
  rejeter: ActionGroupee;
  limite: number;
}

/** Zone toujours présente (sinon un lecteur d'écran n'annonce pas ce qui apparaît après coup). */
function Resultat({ etat }: { etat: ResultatGroupe | null }): React.ReactElement {
  return (
    <div data-testid="resultat-groupe" aria-live="polite" className="admin-meta-block">
      {etat ? <p role={etat.ok ? "status" : "alert"}>{etat.message}</p> : null}
    </div>
  );
}

export function ActionsGroupees({ approuver, rejeter, limite }: Props): React.ReactElement {
  const [etatApprouver, actionApprouver, enCoursApprouver] = useActionState(approuver, null);
  const [etatRejeter, actionRejeter, enCoursRejeter] = useActionState(rejeter, null);
  const occupe = enCoursApprouver || enCoursRejeter;
  // Champs contrôlés : React 19 remet un champ non contrôlé à sa valeur initiale après l'envoi.
  const [min, setMin] = useState("75");
  const [max, setMax] = useState("50");

  function confirmer(
    e: React.MouseEvent<HTMLButtonElement>,
    champ: string,
    texte: (s: string) => string,
  ) {
    const saisie =
      (e.currentTarget.form?.elements.namedItem(champ) as HTMLInputElement | null)?.value ?? "";
    // Champ vide ou hors bornes : on laisse le navigateur le signaler, sans confirmation.
    if (e.currentTarget.form && !e.currentTarget.form.checkValidity()) {
      e.preventDefault();
      e.currentTarget.form.reportValidity();
      return;
    }
    if (!window.confirm(texte(saisie.trim()))) e.preventDefault();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-[var(--space-admin-4)]">
        <form
          action={actionApprouver}
          className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
        >
          <label htmlFor="bulkMin" className="admin-meta">
            Score min
          </label>
          <input
            id="bulkMin"
            type="number"
            name="minScore"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            min={0}
            max={100}
            step={1}
            required
            disabled={occupe}
            className="admin-input"
            style={{ width: 60 }}
          />
          <button
            type="submit"
            className="admin-button"
            disabled={occupe}
            onClick={(e) =>
              confirmer(
                e,
                "minScore",
                (s) => `Score minimum saisi : ${s}. ${messageConfirmationApprobationMasse()}`,
              )
            }
          >
            {enCoursApprouver
              ? "Approbation en cours…"
              : `Approuver ${limite} fiches au plus (score ≥ min)`}
          </button>
        </form>
        <form
          action={actionRejeter}
          className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
        >
          <label htmlFor="bulkMax" className="admin-meta">
            Score max
          </label>
          <input
            id="bulkMax"
            type="number"
            name="maxScore"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            min={0}
            max={100}
            step={1}
            required
            disabled={occupe}
            className="admin-input"
            style={{ width: 60 }}
          />
          <button
            type="submit"
            className="admin-button-ghost"
            disabled={occupe}
            onClick={(e) =>
              confirmer(
                e,
                "maxScore",
                (s) =>
                  `Rejeter en masse tous les contenus en relecture dont le score est inférieur ou égal au maximum saisi (${s}) ? Ces contenus, déjà générés et payés, ne seront pas publiés.`,
              )
            }
          >
            {enCoursRejeter ? "Rejet en cours…" : "Rejeter en masse (score ≤ max)"}
          </button>
        </form>
      </div>
      <Resultat etat={etatApprouver} />
      <Resultat etat={etatRejeter} />
    </>
  );
}
