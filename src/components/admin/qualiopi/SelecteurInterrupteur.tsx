"use client";
// use-client: état local du sélecteur, confirmation en deux temps.

import { useState, useTransition } from "react";

/** Ce que rend une bascule : l'état enregistré, ou la raison du refus. */
export type RetourInterrupteur<E extends string> =
  { ok: true; message: string; etat: E } | { ok: false; error: string };

interface Props<E extends string> {
  libelle: string;
  etat: E;
  /** Les états, dans l'ordre d'affichage. */
  libelles: Readonly<Record<E, string>>;
  /** L'état qui demande une confirmation avant l'envoi, et ce qu'elle dit. */
  confirmation: { etat: E; titre: string; question: string; oui: string };
  envoyer: (cible: E, confirme: boolean) => Promise<RetourInterrupteur<E>>;
  desactive: boolean;
}

/** Le sélecteur commun des interrupteurs de la console. Le serveur revérifie droit et confirmation. */
export function SelecteurInterrupteur<E extends string>({
  libelle,
  etat,
  libelles,
  confirmation,
  envoyer: basculer,
  desactive,
}: Props<E>) {
  const [courant, setCourant] = useState<E>(etat);
  const [choix, setChoix] = useState<E>(etat);
  const [aConfirmer, setAConfirmer] = useState(false);
  const [retour, setRetour] = useState<RetourInterrupteur<E> | null>(null);
  const [enCours, demarrer] = useTransition();

  // La page peut se rafraîchir avec un autre état (autre administrateur, lecture rétablie) : on suit.
  const [recu, setRecu] = useState<E>(etat);
  if (etat !== recu) {
    setRecu(etat);
    setCourant(etat);
    setChoix(etat);
    setAConfirmer(false);
  }

  function envoyer(cible: E, confirme: boolean) {
    demarrer(async () => {
      const r = await basculer(cible, confirme);
      setRetour(r);
      setAConfirmer(false);
      if (r.ok) {
        setCourant(r.etat);
        setChoix(r.etat);
      } else {
        setChoix(courant);
      }
    });
  }

  function appliquer() {
    if (choix === courant) return;
    if (choix === confirmation.etat) {
      setAConfirmer(true);
      return;
    }
    envoyer(choix, false);
  }

  const inactif = desactive || enCours;

  return (
    <div className="flex flex-col items-end gap-[var(--space-admin-2)]">
      <div className="flex items-center gap-[var(--space-admin-2)]">
        <select
          className="admin-input admin-input-w-md"
          aria-label={`État de l'interrupteur « ${libelle} »`}
          value={choix}
          disabled={inactif || aConfirmer}
          onChange={(e) => {
            setChoix(e.target.value as E);
            setRetour(null);
          }}
        >
          {(Object.keys(libelles) as E[]).map((e) => (
            <option key={e} value={e}>
              {libelles[e]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="admin-button-ghost"
          disabled={inactif || aConfirmer || choix === courant}
          onClick={appliquer}
        >
          Appliquer
        </button>
      </div>
      {aConfirmer ? (
        <div role="alertdialog" aria-label={confirmation.titre} className="text-right">
          <p className="admin-meta-small">{confirmation.question}</p>
          <div className="flex justify-end gap-[var(--space-admin-2)]">
            <button
              type="button"
              className="admin-button"
              disabled={enCours}
              onClick={() => envoyer(confirmation.etat, true)}
            >
              {confirmation.oui}
            </button>
            <button
              type="button"
              className="admin-button-ghost"
              disabled={enCours}
              onClick={() => {
                setAConfirmer(false);
                setChoix(courant);
              }}
            >
              Annuler
            </button>
          </div>
        </div>
      ) : null}
      {retour && !retour.ok ? (
        <p role="alert" className="admin-meta-small text-[color:var(--color-admin-destructive-fg)]">
          {retour.error}
        </p>
      ) : retour?.ok ? (
        <p role="status" className="admin-meta-small">
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}
