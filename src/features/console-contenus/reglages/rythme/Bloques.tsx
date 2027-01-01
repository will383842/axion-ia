// Sujets du plan qui ne repartent pas seuls (bloqués, titres périmés), et compte de ceux qui
// repartiront sans vous (reportés, en reprise).

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { VuePlan365 } from "@/server/content-gen/plan-365/vue-console";
import { remettreEnJeu } from "./actions";

export const CONFIRMATION_REMISE =
  "Remettre ce sujet en jeu ? Il sera réécrit automatiquement : c’est une nouvelle dépense.";

const jourFr = (j: string) => j.split("-").reverse().join("/");

function Remise({ type, id, question }: { type: "job" | "perime"; id: string; question: string }) {
  return (
    <form action={remettreEnJeu}>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="id" value={id} />
      <ConfirmSubmitButton
        className="cc-btn cc-btn-s cc-sm"
        confirmMessage={CONFIRMATION_REMISE}
        ariaLabel={`Remettre en jeu : ${question}`}
      >
        Remettre en jeu
      </ConfirmSubmitButton>
    </form>
  );
}

const pluriel = (n: number) => (n > 1 ? "s" : "");

export function Bloques({ vue, peutRemettre }: { vue: VuePlan365; peutRemettre: boolean }) {
  const bloques = vue.bloques ?? [];
  const perimes = vue.perimes ?? [];
  const reportes = (vue.reportes?.length ?? 0) + (vue.reportesVoieApi?.length ?? 0);
  const enReprise = vue.enReprise?.length ?? 0;
  if (bloques.length + perimes.length + reportes + enReprise === 0) {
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
    <>
      {reportes > 0 ? (
        <p className="cc-info">
          {reportes} sujet{pluriel(reportes)} reporté{pluriel(reportes)} : à écrire plus tard, sans
          rien faire.
        </p>
      ) : null}
      {enReprise > 0 ? (
        <p className="cc-info">
          {enReprise} sujet{pluriel(enReprise)} en reprise automatique.
        </p>
      ) : null}
      {bloques.length + perimes.length > 0 ? (
        <ul className="cc-liste cc-ryt-liste">
          {bloques.map((l) => (
            <li key={l.jobId} className="cc-carte">
              <h3>{l.question}</h3>
              <div className="cc-info">
                Sujet {l.id}, prévu le {jourFr(l.jourCible)}
              </div>
              <div className="cc-info">{l.raison}</div>
              {peutRemettre && l.categorie !== "abandon_chaine" ? (
                <Remise type="job" id={l.jobId} question={l.question} />
              ) : null}
            </li>
          ))}
          {perimes.map((l) => (
            <li key={l.id} className="cc-carte">
              <h3>{l.question}</h3>
              <div className="cc-info">
                Sujet {l.id}, prévu le {jourFr(l.jourCible)}
              </div>
              <div className="cc-info">Titre daté dépassé : il ne partira pas seul.</div>
              {peutRemettre ? <Remise type="perime" id={l.id} question={l.question} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
