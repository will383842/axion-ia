"use client";
// use-client: état local de la confirmation en deux temps avant d'écrire.

import { useState, useTransition } from "react";

import {
  MESSAGE_RISQUE,
  type EtatBasculeInterrupteur,
  type NatureRisque,
} from "@/features/apporteurs-reseau/console/interrupteurs-registre";

interface Props {
  cle: string;
  libelle: string;
  actif: boolean;
  risque: NatureRisque | null;
  desactive: boolean;
  action: (input: {
    cle: string;
    actif: boolean;
    confirmer?: boolean;
    accuseRisque?: boolean;
  }) => Promise<EtatBasculeInterrupteur>;
}

export function BasculeInterrupteurEquipe({
  cle,
  libelle,
  actif,
  risque,
  desactive,
  action,
}: Props) {
  const [courant, setCourant] = useState(actif);
  const [aConfirmer, setAConfirmer] = useState(false);
  const [accuse, setAccuse] = useState(false);
  const [retour, setRetour] = useState<EtatBasculeInterrupteur | null>(null);
  const [enCours, demarrer] = useTransition();
  const cible = !courant;

  function envoyer() {
    demarrer(async () => {
      const r = await action({ cle, actif: cible, confirmer: true, accuseRisque: accuse });
      setRetour(r);
      setAConfirmer(false);
      setAccuse(false);
      if (r.ok) setCourant(r.actif);
    });
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      {!aConfirmer ? (
        <button
          type="button"
          className="admin-button-ghost"
          disabled={desactive || enCours}
          aria-label={`${cible ? "Allumer" : "Éteindre"} « ${libelle} »`}
          onClick={() => {
            setRetour(null);
            setAConfirmer(true);
          }}
        >
          {cible ? "Allumer…" : "Éteindre…"}
        </button>
      ) : (
        <div role="alertdialog" aria-label={`Confirmer : ${libelle}`}>
          <p>
            Confirmer : {cible ? "allumer" : "éteindre"} « {libelle} » ? Le changement est inscrit
            au journal avec votre nom.
          </p>
          {risque ? (
            <>
              <p role="alert">
                <strong>{MESSAGE_RISQUE[risque]}</strong>
              </p>
              <label className="flex items-center gap-[var(--space-admin-2)]">
                <input
                  type="checkbox"
                  checked={accuse}
                  onChange={(e) => setAccuse(e.target.checked)}
                />
                J&apos;ai lu l&apos;avertissement
              </label>
            </>
          ) : null}
          <div className="flex gap-[var(--space-admin-2)]">
            <button
              type="button"
              className="admin-button"
              disabled={enCours || (risque !== null && !accuse)}
              onClick={envoyer}
            >
              Oui, {cible ? "allumer" : "éteindre"}
            </button>
            <button
              type="button"
              className="admin-button-ghost"
              disabled={enCours}
              onClick={() => {
                setAConfirmer(false);
                setAccuse(false);
              }}
            >
              Annuler
            </button>
          </div>
        </div>
      )}
      {retour && !retour.ok ? (
        <p role="alert" className="text-[color:var(--color-admin-destructive-fg)]">
          {retour.error}
        </p>
      ) : retour?.ok ? (
        <p role="status">{retour.message}</p>
      ) : null}
    </div>
  );
}
