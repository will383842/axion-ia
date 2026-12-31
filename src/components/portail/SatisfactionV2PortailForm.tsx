"use client";
// use-client: formulaire interactif (notes, niveaux par objectif) avec useTransition.
/**
 * SatisfactionV2PortailForm — questionnaire à chaud / à froid, version 2 (lot L08).
 *
 * Reprend la note globale et le commentaire de la v1 et y ajoute l'ÉVALUATION DES
 * ACQUIS PAR OBJECTIF, sur l'échelle 1-3 du positionnement et de l'évaluation
 * finale. Les questions sont celles du contenu versionné
 * (`questionnaire-contenu.ts`) : le formulaire n'en invente aucune.
 *
 * Sobre (charte publique — PAS de tokens admin). Français, apostrophes échappées.
 */

import { useState } from "react";

import {
  CONTENUS_QUESTIONNAIRE,
  MISE_EN_PRATIQUE,
} from "@/server/qualiopi/pedagogie/questionnaire-contenu";

import { insecables } from "./insecables";
import { BoutsEchelle, SigneNote } from "./EchelleNote";
import {
  CLE_AMENAGEMENTS_UTILES,
  MESSAGE_AMENAGEMENTS_SANS_REPONSE,
  QuestionAmenagementsUtiles,
} from "./QuestionAmenagementsUtiles";
import { useErreurChamp } from "./useErreurChamp";

type ActionResult<T> = { data: T } | { error: string };

const NIVEAUX = [
  { valeur: 1, label: "Je découvre" },
  { valeur: 2, label: "Quelques notions" },
  { valeur: 3, label: "Je maîtrise" },
] as const;

interface Props {
  questionnaireId: string;
  type: "satisfaction_chaud" | "satisfaction_froid";
  objectifs: string[];
  /**
   * Chantier QNC, L04 — poser « les aménagements vous ont-ils été utiles ? »,
   * comme la v1 : même bloc, même clé. Le contenu versionné ne la déclare pas ;
   * l'action l'ajoute APRÈS `assainirReponses`, qui sinon la retirerait.
   */
  questionAmenagements?: boolean;
  soumettreAction: (input: {
    questionnaireId: string;
    reponses: Record<string, unknown>;
    noteGlobale?: number;
  }) => Promise<ActionResult<{ id: string }>>;
}

function Etoiles({
  valeur,
  onChange,
  desactive,
  libelle,
  lien,
}: {
  valeur: number | null;
  onChange: (v: number) => void;
  desactive: boolean;
  libelle: string;
  /** Attributs d'erreur (`useErreurChamp`), sur le groupe des cinq notes. */
  lien?: object | undefined;
}): React.ReactElement {
  return (
    <>
      <div role="group" aria-label={libelle} className="note-r flex gap-1" {...lien}>
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            disabled={desactive}
            aria-label={`${libelle} : ${v} sur 5`}
            aria-pressed={valeur === v}
            className={
              "h-8 w-8 rounded text-xl transition-colors " +
              (valeur !== null && v <= valeur
                ? "text-terracotta-deep"
                : "text-border-field hover:text-terracotta-deep [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5]")
            }
          >
            <SigneNote valeur={v} />
          </button>
        ))}
      </div>
      <BoutsEchelle />
    </>
  );
}

export function SatisfactionV2PortailForm({
  questionnaireId,
  type,
  objectifs,
  questionAmenagements = false,
  soumettreAction,
}: Props): React.ReactElement {
  const questions = CONTENUS_QUESTIONNAIRE[type][1]!.questions;
  const aQuestion = (id: string) => questions.find((q) => q.id === id);

  const [note, setNote] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<string, number>>({});
  const [niveaux, setNiveaux] = useState<Record<number, number>>({});
  const [choix, setChoix] = useState("");
  const [frein, setFrein] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [amenagementsUtiles, setAmenagementsUtiles] = useState<boolean | null>(null);
  const { enCours: isPending, demarrer, signaler, lier, alerte } = useErreurChamp();
  const [success, setSuccess] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    signaler();
    if (note === null) {
      signaler("Indiquez votre satisfaction globale.", "note");
      return;
    }
    if (questionAmenagements && amenagementsUtiles === null) {
      signaler(MESSAGE_AMENAGEMENTS_SANS_REPONSE, "amenagements");
      return;
    }
    demarrer(async () => {
      const result = await soumettreAction({
        questionnaireId,
        noteGlobale: note,
        reponses: {
          ...notes,
          ...(choix !== "" ? { miseEnPratique: choix } : {}),
          acquisParObjectif: Object.fromEntries(
            objectifs.map((o, i) => [o, niveaux[i] ?? null]).filter(([, v]) => v !== null),
          ),
          ...(frein.trim() ? { frein: frein.trim() } : {}),
          ...(commentaire.trim() ? { commentaire: commentaire.trim() } : {}),
          ...(questionAmenagements && amenagementsUtiles !== null
            ? { [CLE_AMENAGEMENTS_UTILES]: amenagementsUtiles }
            : {}),
        },
      });
      if ("error" in result) signaler(result.error);
      else setSuccess(true);
    });
  }

  if (success) {
    return (
      <p className="text-success text-sm">Merci pour votre retour. Il a bien été enregistré.</p>
    );
  }

  const champ =
    "w-full rounded-md border border-border-field px-3 py-2 text-sm text-fg focus:border-terracotta focus:ring-terracotta focus:ring-1 focus:outline-none";
  const aspects = questions.filter((q) => q.type === "note5");

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <p className="text-fg-soft mb-2 text-sm">
          {insecables(aQuestion("noteGlobale")?.libelle ?? "")}
        </p>
        <Etoiles
          valeur={note}
          onChange={(v) => {
            setNote(v);
            signaler();
          }}
          desactive={isPending}
          libelle="Satisfaction globale"
          lien={lier("note")}
        />
      </div>

      {aspects.map((q) => (
        <div key={q.id}>
          <p className="text-fg-soft mb-2 text-sm">{insecables(q.libelle)}</p>
          <Etoiles
            valeur={notes[q.id] ?? null}
            onChange={(v) => setNotes((n) => ({ ...n, [q.id]: v }))}
            desactive={isPending}
            libelle={q.libelle}
          />
        </div>
      ))}

      {type === "satisfaction_froid" ? (
        <div>
          <label
            htmlFor={`pratique-${questionnaireId}`}
            className="text-fg-soft mb-1 block text-sm"
          >
            {insecables(aQuestion("miseEnPratique")?.libelle ?? "")}
          </label>
          <select
            id={`pratique-${questionnaireId}`}
            value={choix}
            onChange={(e) => setChoix(e.target.value)}
            disabled={isPending}
            className={champ}
          >
            <option value="">Choisir</option>
            {MISE_EN_PRATIQUE.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {objectifs.length > 0 ? (
        <div className="space-y-3">
          <p className="text-fg text-sm font-medium">
            {insecables(aQuestion("acquisParObjectif")?.libelle ?? "")}
          </p>
          {objectifs.map((objectif, i) => (
            <fieldset key={objectif} className="space-y-1">
              <legend className="text-fg-soft text-sm">{objectif}</legend>
              <div className="flex flex-wrap gap-2">
                {NIVEAUX.map((n) => (
                  <label key={n.valeur} className="text-fg-soft cursor-pointer text-sm">
                    <input
                      type="radio"
                      name={`niveau-${i}`}
                      value={n.valeur}
                      checked={niveaux[i] === n.valeur}
                      onChange={() => setNiveaux((c) => ({ ...c, [i]: n.valeur }))}
                      disabled={isPending}
                      className="mr-1"
                    />
                    {n.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      ) : null}

      {type === "satisfaction_froid" ? (
        <div>
          <label htmlFor={`frein-${questionnaireId}`} className="text-fg-soft mb-1 block text-sm">
            {insecables(aQuestion("frein")?.libelle ?? "")} (facultatif)
          </label>
          <textarea
            id={`frein-${questionnaireId}`}
            value={frein}
            onChange={(e) => setFrein(e.target.value)}
            disabled={isPending}
            rows={2}
            maxLength={2000}
            className={champ}
          />
        </div>
      ) : null}

      {questionAmenagements && (
        <QuestionAmenagementsUtiles
          questionnaireId={questionnaireId}
          valeur={amenagementsUtiles}
          onChange={setAmenagementsUtiles}
          desactive={isPending}
          lien={lier("amenagements")}
        />
      )}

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
          className={champ}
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
