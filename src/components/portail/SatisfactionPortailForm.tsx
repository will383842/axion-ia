"use client";
// use-client: formulaire interactif de satisfaction (étoiles + commentaire) avec useTransition.
/**
 * SatisfactionPortailForm — Formulaire de satisfaction depuis le portail stagiaire.
 *
 * Affiche une saisie de note /5 (étoiles) + commentaire libre.
 * Submit → `soumettreSatisfactionPortailAction`.
 *
 * Sobre (charte publique — PAS de tokens admin).
 * Français, apostrophes JSX échappées.
 */

import { useState } from "react";

import { BoutsEchelle, SigneNote } from "./EchelleNote";
import {
  CLE_AMENAGEMENTS_UTILES,
  MESSAGE_AMENAGEMENTS_SANS_REPONSE,
  QuestionAmenagementsUtiles,
} from "./QuestionAmenagementsUtiles";
import { useErreurChamp } from "./useErreurChamp";

type ActionResult<T> = { data: T } | { error: string };

interface SatisfactionPortailFormProps {
  questionnaireId: string;
  /** Chantier QNC, L04 — poser « les aménagements vous ont-ils été utiles ? ». */
  questionAmenagements?: boolean;
  soumettreSatisfactionAction: (input: {
    questionnaireId: string;
    reponses: Record<string, unknown>;
    noteGlobale?: number;
  }) => Promise<ActionResult<{ id: string }>>;
}

export function SatisfactionPortailForm({
  questionnaireId,
  questionAmenagements = false,
  soumettreSatisfactionAction,
}: SatisfactionPortailFormProps): React.ReactElement {
  const [note, setNote] = useState<number | null>(null);
  const [amenagementsUtiles, setAmenagementsUtiles] = useState<boolean | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const { enCours: isPending, demarrer, signaler, lier, alerte } = useErreurChamp();
  const [success, setSuccess] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    signaler();
    if (questionAmenagements && amenagementsUtiles === null) {
      signaler(MESSAGE_AMENAGEMENTS_SANS_REPONSE, "amenagements");
      return;
    }

    demarrer(async () => {
      const result = await soumettreSatisfactionAction({
        questionnaireId: questionnaireId,
        reponses: {
          ...(commentaire.trim() ? { commentaire: commentaire.trim() } : {}),
          ...(questionAmenagements && amenagementsUtiles !== null
            ? { [CLE_AMENAGEMENTS_UTILES]: amenagementsUtiles }
            : {}),
        },
        ...(note !== null ? { noteGlobale: note } : {}),
      });

      if ("error" in result) {
        signaler(result.error);
      } else {
        setSuccess(true);
      }
    });
  }

  if (success) {
    return (
      <p className="text-success text-sm">Merci pour votre retour. Il a bien été enregistré.</p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Note /5 */}
      <div>
        <p className="text-fg-soft mb-2 text-sm">Votre satisfaction globale</p>
        <div className="note-r flex gap-1">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setNote(v)}
              disabled={isPending}
              aria-label={`Note ${v} sur 5`}
              aria-pressed={note === v}
              className={
                "h-8 w-8 rounded text-xl transition-colors " +
                (note !== null && v <= note
                  ? "text-terracotta-deep"
                  : "text-border-field hover:text-terracotta-deep [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5]")
              }
            >
              <SigneNote valeur={v} />
            </button>
          ))}
        </div>
        <BoutsEchelle />
      </div>

      {questionAmenagements && (
        <QuestionAmenagementsUtiles
          questionnaireId={questionnaireId}
          valeur={amenagementsUtiles}
          onChange={setAmenagementsUtiles}
          desactive={isPending}
          lien={lier("amenagements")}
        />
      )}

      {/* Commentaire */}
      <div>
        <label
          htmlFor={`commentaire-${questionnaireId}`}
          className="text-fg-soft mb-1 block text-sm"
        >
          Commentaire (facultatif)
        </label>
        <textarea
          id={`commentaire-${questionnaireId}`}
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          disabled={isPending}
          rows={3}
          maxLength={2000}
          className="border-border-field text-fg placeholder-fg-muted focus:border-terracotta focus:ring-terracotta w-full rounded-md border px-3 py-2 text-sm focus:ring-1 focus:outline-none"
          placeholder="Votre avis sur la formation..."
        />
      </div>

      {alerte("text-sm text-error")}

      <button
        type="submit"
        disabled={isPending}
        className="bg-terracotta hover:bg-terracotta-deep rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {isPending ? "Envoi en cours..." : "Envoyer mon évaluation"}
      </button>
    </form>
  );
}
