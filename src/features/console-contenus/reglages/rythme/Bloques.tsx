// Sujets du plan qui ne repartent pas seuls.

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { LigneJobVue } from "@/server/content-gen/plan-365/vue-console";
import { remettreEnJeu } from "./actions";

export const CONFIRMATION_REMISE =
  "Remettre ce sujet en jeu ? Il sera réécrit automatiquement : c’est une nouvelle dépense.";

export function Bloques({
  lignes,
  peutRemettre,
}: {
  lignes: ReadonlyArray<LigneJobVue>;
  peutRemettre: boolean;
}) {
  if (lignes.length === 0) {
    return (
      <div className="cc-vide-carte">
        <span className="cc-vide-ico" aria-hidden="true">
          ✓
        </span>
        <span className="cc-vide-txt">Aucun sujet bloqué.</span>
      </div>
    );
  }
  return (
    <ul className="cc-liste cc-ryt-liste">
      {lignes.map((l) => (
        <li key={l.jobId} className="cc-carte">
          <h3>{l.question}</h3>
          <div className="cc-info">
            Sujet {l.id}, prévu le {l.jourCible.split("-").reverse().join("/")}
          </div>
          <div className="cc-info">{l.raison}</div>
          {peutRemettre && l.categorie !== "abandon_chaine" ? (
            <form action={remettreEnJeu}>
              <input type="hidden" name="id" value={l.jobId} />
              <ConfirmSubmitButton
                className="cc-btn cc-btn-s cc-sm"
                confirmMessage={CONFIRMATION_REMISE}
                ariaLabel={`Remettre en jeu : ${l.question}`}
              >
                Remettre en jeu
              </ConfirmSubmitButton>
            </form>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
