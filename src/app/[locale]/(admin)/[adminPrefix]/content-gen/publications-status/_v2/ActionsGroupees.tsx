"use client";
// use-client: état d'envoi des deux formulaires (useActionState) et confirmation avant action.

import { useActionState } from "react";
import { messageConfirmationApprobationMasse } from "@/server/content-gen/shared/limite-approbation-masse";
import type { ResultatGroupe } from "@/server/content-gen/shared/lire-score-saisi";

type ActionGroupee = (etat: ResultatGroupe | null, formData: FormData) => Promise<ResultatGroupe>;

interface Props {
  approuver: ActionGroupee;
  rejeter: ActionGroupee;
  limite: number;
}

function Resultat({ etat }: { etat: ResultatGroupe | null }): React.ReactElement | null {
  if (!etat) return null;
  return etat.ok ? (
    <p role="status" className="admin-meta-block">
      {etat.message}
    </p>
  ) : (
    <p role="alert" className="admin-meta-block">
      {etat.message}
    </p>
  );
}

export function ActionsGroupees({ approuver, rejeter, limite }: Props): React.ReactElement {
  const [etatApprouver, actionApprouver, enCoursApprouver] = useActionState(approuver, null);
  const [etatRejeter, actionRejeter, enCoursRejeter] = useActionState(rejeter, null);
  const occupe = enCoursApprouver || enCoursRejeter;

  function confirmer(
    e: React.MouseEvent<HTMLButtonElement>,
    champ: string,
    texte: (s: string) => string,
  ) {
    const saisie =
      (e.currentTarget.form?.elements.namedItem(champ) as HTMLInputElement | null)?.value ?? "";
    if (!window.confirm(texte(saisie.trim()))) e.preventDefault();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-[var(--space-admin-4)]">
        <form action={actionApprouver} className="flex items-center gap-[var(--space-admin-2)]">
          <label htmlFor="bulkMin" className="admin-meta">
            Score min
          </label>
          <input
            id="bulkMin"
            type="number"
            name="minScore"
            defaultValue={75}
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
        <form action={actionRejeter} className="flex items-center gap-[var(--space-admin-2)]">
          <label htmlFor="bulkMax" className="admin-meta">
            Score max
          </label>
          <input
            id="bulkMax"
            type="number"
            name="maxScore"
            defaultValue={50}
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
                  `Rejeter en masse tous les contenus en relecture dont le score est inférieur au maximum saisi (${s}) ? Ces contenus, déjà générés et payés, ne seront pas publiés.`,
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
