"use client";
// use-client: useActionState affiche le résultat renvoyé par l'action et garde la saisie après un refus.

import { useActionState, useEffect, useState } from "react";

import type { EtatExamen } from "@/server/actions/equipe/examen-appel";
import { FAITS_MAX, FAITS_MIN } from "@/server/equipe/demandes/courrier-examen-defavorable-pur";
import {
  delaiDepasse,
  MOTIF_EXAMEN_MAX,
  MOTIF_EXAMEN_MIN,
  TEXTE_DELAI_DEPASSE,
  texteDelaiExamen,
} from "@/server/equipe/demandes/examen-appel-delai";

type Action = (etat: EtatExamen, fd: FormData) => Promise<EtatExamen>;
interface Props {
  readonly demandeId: string;
  readonly ligneId: string;
  /** Dernière ligne du journal vue à l'ouverture de l'écran ; vide s'il n'y en avait aucune. */
  readonly derniereLigneId: string;
  /** Date d'ouverture (ISO) quand l'examen est ouvert ; absente sinon. */
  readonly ouvertAt: string | null;
  readonly ouvrir: Action;
  readonly clore: Action;
}

const CHAMP =
  "block w-full min-h-11 rounded border border-current/30 bg-[var(--color-bg)] px-3 py-2";
const BORD = "min-h-11 rounded border border-current px-4 py-2 font-semibold";

export function FormulaireExamen({
  demandeId,
  ligneId,
  derniereLigneId,
  ouvertAt,
  ouvrir,
  clore,
}: Props) {
  const ouvert = ouvertAt !== null;
  const [etat, envoyer, enCours] = useActionState(ouvert ? clore : ouvrir, null);
  const [motif, setMotif] = useState("");
  const [faits, setFaits] = useState("");
  const [derniere, setDerniere] = useState(derniereLigneId);
  const [vu, setVu] = useState<unknown>(null);
  // Succès : saisie vidée. Refus : saisie gardée ; sur un conflit, la vraie dernière ligne.
  if (etat && etat !== vu) {
    setVu(etat);
    if (etat.ok) {
      setMotif("");
      setFaits("");
    } else if (etat.derniereLigneId !== undefined) setDerniere(etat.derniereLigneId ?? "");
  }
  const code = etat && !etat.ok ? etat.code : "";
  const surMotif = code === "motif_court";
  const surFaits = code === "faits_manquants";
  useEffect(() => {
    if (code)
      document
        .getElementById(surMotif ? "examen-motif" : surFaits ? "examen-faits" : "examen-erreur")
        ?.focus();
  }, [etat, code, surMotif, surFaits]);
  const date = ouvertAt ? new Date(ouvertAt) : null;

  return (
    <form action={envoyer} aria-busy={enCours} className="max-w-xl space-y-4">
      <input type="hidden" name="demandeId" value={demandeId} />
      <input type="hidden" name="ligneId" value={ligneId} />
      <input type="hidden" name="derniereLigneId" value={derniere} />
      <p>Ne demandez jamais au client de confirmer l&apos;appel.</p>
      {date && (
        <p>
          {texteDelaiExamen(date)}
          {delaiDepasse(date, new Date()) && <strong> {TEXTE_DELAI_DEPASSE}</strong>}
        </p>
      )}
      {ouvert && (
        <p id="examen-effet-non-retenu">
          « Ne pas retenir » met fin à la présentation liée à cet appel, et à sa commission si elle
          n&apos;est pas encore versée. Une commission déjà versée n&apos;est pas modifiée.
        </p>
      )}
      <label className="block">
        Motif ({MOTIF_EXAMEN_MIN} caractères au moins)
        <textarea
          id="examen-motif"
          name="motif"
          rows={3}
          maxLength={MOTIF_EXAMEN_MAX}
          minLength={MOTIF_EXAMEN_MIN}
          required
          aria-required="true"
          aria-invalid={surMotif}
          aria-describedby={surMotif ? "examen-erreur" : undefined}
          className={CHAMP}
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
        />
      </label>
      {ouvert && (
        <div className="space-y-2">
          <label className="block">
            Faits communiqués à l&apos;apporteur ({FAITS_MIN} caractères au moins, obligatoires pour
            « Ne pas retenir »)
            <textarea
              id="examen-faits"
              name="faits"
              rows={4}
              maxLength={FAITS_MAX}
              aria-invalid={surFaits}
              aria-describedby={surFaits ? "examen-erreur examen-faits-aide" : "examen-faits-aide"}
              className={CHAMP}
              value={faits}
              onChange={(e) => setFaits(e.target.value)}
            />
          </label>
          <p id="examen-faits-aide" className="text-sm">
            Ce texte part tel quel par e-mail à l&apos;apporteur, avec son droit de contester par
            écrit et notre réponse sous trente jours. Il ne part jamais à l&apos;entreprise. Le
            motif ci-dessus reste interne : il n&apos;est jamais envoyé.
          </p>
          {faits.trim() !== "" && (
            <div className="rounded border border-current/30 px-3 py-2" aria-live="polite">
              <p className="text-sm font-semibold">Ce que l&apos;apporteur lira :</p>
              <p className="whitespace-pre-line">{faits.trim()}</p>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {ouvert ? (
          <>
            <button
              type="submit"
              name="decision"
              value="maintenir"
              disabled={enCours}
              className="min-h-11 rounded bg-[var(--color-terracotta)] px-4 py-2 font-semibold text-white"
            >
              Maintenir
            </button>
            <button
              type="submit"
              name="decision"
              value="ne_pas_retenir"
              disabled={enCours}
              aria-describedby="examen-effet-non-retenu"
              className={BORD}
            >
              Ne pas retenir
            </button>
          </>
        ) : (
          <button
            type="submit"
            disabled={enCours}
            className="min-h-11 rounded bg-[var(--color-terracotta)] px-4 py-2 font-semibold text-white"
          >
            {enCours ? "Un instant…" : "Ouvrir un examen"}
          </button>
        )}
      </div>
      <div role="alert" className="min-h-6">
        {etat && !etat.ok && (
          <p id="examen-erreur" tabIndex={-1}>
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
