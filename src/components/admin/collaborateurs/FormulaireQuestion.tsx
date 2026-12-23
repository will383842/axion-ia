"use client";
// use-client: useActionState affiche le résultat renvoyé par l'action et garde la saisie après un refus.

import { useActionState, useEffect, useState } from "react";

import { QUESTION_MAX, QUESTION_MIN } from "@/server/equipe/demandes/examen-appel-delai";
import type { ResultatQuestion } from "@/server/equipe/demandes/question-appel";

type Etat = ResultatQuestion | null;
interface Props {
  readonly demandeId: string;
  readonly ligneId: string;
  /** Dernière ligne du journal vue à l'ouverture de l'écran ; vide s'il n'y en avait aucune. */
  readonly derniereLigneId: string;
  readonly action: (etat: Etat, fd: FormData) => Promise<Etat>;
}

const CHAMP =
  "block w-full min-h-11 rounded border border-current/30 bg-[var(--color-bg)] px-3 py-2";
const BORD =
  "min-h-11 rounded border border-current px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60";

/** Une question à l'apporteur sur un appel qu'il a noté : une seule par appel, envoyée par e-mail. */
export function FormulaireQuestion({ demandeId, ligneId, derniereLigneId, action }: Props) {
  const [etat, envoyer, enCours] = useActionState(action, null);
  const [question, setQuestion] = useState("");
  const [derniere, setDerniere] = useState(derniereLigneId);
  const [vu, setVu] = useState<Etat>(null);
  // Succès : saisie vidée. Refus : saisie gardée ; sur un conflit, la vraie dernière ligne.
  if (etat && etat !== vu) {
    setVu(etat);
    if (etat.ok) setQuestion("");
    else if (etat.derniereLigneId !== undefined) setDerniere(etat.derniereLigneId ?? "");
  }
  const code = etat && !etat.ok ? etat.code : "";
  const surQuestion = code === "question_courte";
  const posee = etat?.ok === true || code === "deja_posee";
  // Plusieurs appels peuvent être affichés : chaque formulaire a ses propres identifiants.
  const idChamp = `question-${ligneId}`;
  const idAide = `question-aide-${ligneId}`;
  const idErreur = `question-erreur-${ligneId}`;
  useEffect(() => {
    if (code) document.getElementById(surQuestion ? idChamp : idErreur)?.focus();
  }, [etat, code, surQuestion, idChamp, idErreur]);

  return (
    <form action={envoyer} aria-busy={enCours} className="mt-4 max-w-xl space-y-4">
      <input type="hidden" name="demandeId" value={demandeId} />
      <input type="hidden" name="ligneId" value={ligneId} />
      <input type="hidden" name="derniereLigneId" value={derniere} />
      <label className="block">
        Question à l&apos;apporteur ({QUESTION_MIN} caractères au moins)
        <textarea
          id={idChamp}
          name="question"
          rows={3}
          minLength={QUESTION_MIN}
          maxLength={QUESTION_MAX}
          required
          aria-required="true"
          aria-invalid={surQuestion}
          aria-describedby={surQuestion ? `${idErreur} ${idAide}` : idAide}
          className={CHAMP}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
      </label>
      <p id={idAide} className="text-sm">
        Ce texte part tel quel par e-mail à l&apos;apporteur, une seule fois par appel. Il ne part
        jamais à l&apos;entreprise : n&apos;y écrivez aucune coordonnée du client.
      </p>
      <button type="submit" disabled={enCours || posee} className={BORD}>
        {enCours ? "Un instant…" : "Envoyer la question"}
      </button>
      <div role="alert" className="min-h-6">
        {etat && !etat.ok && (
          <p id={idErreur} tabIndex={-1}>
            {etat.message}
          </p>
        )}
      </div>
      <div role="status" aria-live="polite" className="min-h-6">
        {etat?.ok && <p>{etat.message}</p>}
      </div>
    </form>
  );
}
