"use client";
// use-client: useActionState affiche le résultat (refus hors bornes en role="alert") sans rechargement.

import { useActionState } from "react";

import {
  changerInterrupteurPlan2027Action,
  changerPlafondsPlan2027Action,
  genererArticleTest2027Action,
  type ResultatReglage,
} from "@/server/actions/content-gen/plan-2027-console";

/** Bornes passées par la page serveur (une seule source : `reglages-console`), jamais recopiées ici. */
export interface BornesPlafonds {
  readonly parJour: { readonly min: number; readonly max: number; readonly defaut: number };
  readonly generation: { readonly min: number; readonly max: number };
  readonly budgetUsd: { readonly min: number; readonly max: number };
}

function Retour({ r }: { r: ResultatReglage | null }): React.ReactElement | null {
  if (!r) return null;
  return r.ok ? (
    <p role="status">{r.message}</p>
  ) : (
    <p role="alert" className="text-[color:var(--color-admin-destructive)]">
      {r.message}
    </p>
  );
}

export function InterrupteurPlan({
  allume,
  peutEcrire,
}: {
  allume: boolean;
  peutEcrire: boolean;
}): React.ReactElement {
  const [r, action, enCours] = useActionState(changerInterrupteurPlan2027Action, null);
  return (
    <form action={action}>
      <input type="hidden" name="allume" value={allume ? "false" : "true"} />
      <button type="submit" className="admin-button" disabled={!peutEcrire || enCours}>
        {allume ? "Éteindre le plan" : "Allumer le plan"}
      </button>
      {!peutEcrire ? <p className="admin-meta-block">Réservé au super administrateur.</p> : null}
      <Retour r={r} />
    </form>
  );
}

export function PlafondsPlan({
  parJour,
  generation,
  budgetUsd,
  bornes,
  peutEcrire,
}: {
  bornes: BornesPlafonds;
  parJour: number;
  generation: number;
  budgetUsd: number;
  peutEcrire: boolean;
}): React.ReactElement {
  const [r, action, enCours] = useActionState(changerPlafondsPlan2027Action, null);
  return (
    <form action={action}>
      <p>
        <label>
          Sujets du plan par jour ({bornes.parJour.min} à {bornes.parJour.max}, défaut{" "}
          {bornes.parJour.defaut}){" "}
          <input
            type="number"
            name="parJour"
            required
            min={bornes.parJour.min}
            max={bornes.parJour.max}
            step={1}
            defaultValue={parJour}
            disabled={!peutEcrire}
          />
        </label>
      </p>
      <p>
        <label>
          Plafond général de génération par jour ({bornes.generation.min} à {bornes.generation.max}){" "}
          <input
            type="number"
            name="generation"
            required
            min={bornes.generation.min}
            max={bornes.generation.max}
            step={1}
            defaultValue={generation}
            disabled={!peutEcrire}
          />
        </label>
      </p>
      <p>
        <label>
          Budget par jour en $ ({bornes.budgetUsd.min} à {bornes.budgetUsd.max}){" "}
          <input
            type="number"
            name="budgetUsd"
            required
            min={bornes.budgetUsd.min}
            max={bornes.budgetUsd.max}
            step={0.01}
            defaultValue={budgetUsd}
            disabled={!peutEcrire}
          />
        </label>
      </p>
      <button type="submit" className="admin-button" disabled={!peutEcrire || enCours}>
        Enregistrer les trois plafonds
      </button>
      <Retour r={r} />
    </form>
  );
}

export function BoutonArticleTest({
  peutEcrire,
  enCours: testEnCours,
}: {
  peutEcrire: boolean;
  enCours: boolean;
}): React.ReactElement {
  const [r, action, enCours] = useActionState(genererArticleTest2027Action, null);
  return (
    <form action={action}>
      <button
        type="submit"
        className="admin-button"
        disabled={!peutEcrire || enCours || testEnCours}
      >
        Générer l&apos;article test
      </button>
      <Retour r={r} />
    </form>
  );
}
