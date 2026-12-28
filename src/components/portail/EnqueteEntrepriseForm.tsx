"use client";
// use-client: formulaire à état local (note, champs, soumission) + appel Server Action.

/**
 * Formulaire public de l'enquête ENTREPRISE (page /portail/enquete/[token]).
 *
 * Répondu par le CONTACT CLIENT, pas par le stagiaire. Une note obligatoire,
 * le reste facultatif — deux minutes, c'est la promesse de l'email.
 */

import React, { useState } from "react";
import { soumettreEnqueteEntrepriseAction } from "@/server/actions/qualiopi/enquete-public";
import { useErreurChamp } from "./useErreurChamp";

const NOTES: Array<{ valeur: number; libelle: string }> = [
  { valeur: 1, libelle: "1 : Très insatisfait" },
  { valeur: 2, libelle: "2 : Insatisfait" },
  { valeur: 3, libelle: "3 : Correct" },
  { valeur: 4, libelle: "4 : Satisfait" },
  { valeur: 5, libelle: "5 : Très satisfait" },
];

/** `v2027` : les notes en cinq cases côte à côte (maquette). Mêmes champs, mêmes valeurs envoyées. */
export function EnqueteEntrepriseForm({
  token,
  v2027 = false,
}: {
  token: string;
  v2027?: boolean;
}): React.ReactElement {
  const [note, setNote] = useState<number | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const [repondantNom, setRepondantNom] = useState("");
  const [repondantFonction, setRepondantFonction] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const { enCours: isPending, demarrer, signaler, lier, alerte } = useErreurChamp();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (note === null) {
      signaler("Merci de choisir une note.", "note");
      return;
    }
    signaler();
    demarrer(async () => {
      const result = await soumettreEnqueteEntrepriseAction({
        token,
        noteGlobale: note,
        ...(commentaire.trim() !== "" ? { commentaire: commentaire.trim() } : {}),
        ...(repondantNom.trim() !== "" ? { repondantNom: repondantNom.trim() } : {}),
        ...(repondantFonction.trim() !== "" ? { repondantFonction: repondantFonction.trim() } : {}),
      });
      if ("error" in result) {
        signaler(result.error);
        return;
      }
      setEnvoye(true);
    });
  }

  if (envoye) {
    return (
      <div className="border-border rounded-lg border bg-white p-6">
        <h2 className="text-fg text-lg font-semibold">Merci !</h2>
        <p className="text-fg-soft mt-2 text-sm">
          Votre avis est enregistré. Il alimente directement notre démarche qualité.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <fieldset {...lier("note")}>
        <legend className="text-fg mb-2 text-sm font-medium">
          Globalement, votre entreprise est…&nbsp;<span aria-hidden="true">*</span>
        </legend>
        <div className={v2027 ? "note-r" : "flex flex-col gap-2"}>
          {NOTES.map((n) => (
            <label
              key={n.valeur}
              className={
                v2027
                  ? undefined
                  : `flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
                      note === n.valeur
                        ? "border-mocha bg-sand text-fg font-medium"
                        : "border-border text-fg-soft hover:border-mocha"
                    }`
              }
            >
              <input
                type="radio"
                name="note"
                value={n.valeur}
                checked={note === n.valeur}
                onChange={() => setNote(n.valeur)}
                className={v2027 ? undefined : "h-4 w-4"}
                aria-label={v2027 ? n.libelle : undefined}
              />
              {v2027 ? (
                <span className="note-chiffre" aria-hidden="true">
                  {n.valeur}
                </span>
              ) : (
                n.libelle
              )}
            </label>
          ))}
        </div>
        {/* Écrit ici et non importé d'`EchelleNote` : l'étoile de ce module n'a rien à faire dans cette page. */}
        {v2027 ? (
          <p className="rate-e">
            <span>Pas du tout satisfait</span>
            <span>Très satisfait</span>
          </p>
        ) : null}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-fg font-medium">Commentaire (facultatif)</span>
        <textarea
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="La formation a-t-elle produit les effets attendus dans votre activité ?"
          className="border-border-field text-fg focus:border-terracotta focus:ring-terracotta rounded-lg border px-3 py-2 focus:ring-1 focus:outline-none"
        />
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-fg font-medium">Votre nom (facultatif)</span>
          <input
            type="text"
            value={repondantNom}
            onChange={(e) => setRepondantNom(e.target.value)}
            maxLength={200}
            autoComplete="name"
            className="border-border-field text-fg focus:border-terracotta focus:ring-terracotta rounded-lg border px-3 py-2 focus:ring-1 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-fg font-medium">Votre fonction (facultatif)</span>
          <input
            type="text"
            value={repondantFonction}
            onChange={(e) => setRepondantFonction(e.target.value)}
            maxLength={150}
            autoComplete="organization-title"
            className="border-border-field text-fg focus:border-terracotta focus:ring-terracotta rounded-lg border px-3 py-2 focus:ring-1 focus:outline-none"
          />
        </label>
      </div>

      {alerte("text-sm text-error")}

      <button
        type="submit"
        disabled={isPending || note === null}
        className="bg-terracotta hover:bg-terracotta-deep rounded-lg px-5 py-3 text-sm font-medium text-white disabled:opacity-50"
      >
        {isPending ? "Envoi…" : "Envoyer notre avis"}
      </button>
    </form>
  );
}
