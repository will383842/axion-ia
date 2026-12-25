"use client";
// use-client: useActionState affiche le résultat (refus hors bornes en role="alert") sans rechargement.

import { useActionState } from "react";

import {
  changerChaineAction,
  changerInterrupteurPlan2027Action,
  changerPlafondsPlan2027Action,
  genererArticleTest2027Action,
} from "@/server/actions/content-gen/plan-2027-console";
import { suspendreJobsEnFilePlan365Action } from "@/server/content-gen/plan-365/plan-365-suspension";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type {
  ResultatReglage,
  SaisieRenvoyee,
} from "@/server/content-gen/plan-365/reglages-console-io";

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

/** Saisie renvoyée par un refus, sinon valeur enregistrée : le formulaire ne perd pas la saisie. */
function saisieOu(
  r: ResultatReglage | null,
  champ: keyof SaisieRenvoyee,
  enregistree: number,
): string {
  return r && !r.ok ? (r.saisie?.[champ] ?? String(enregistree)) : String(enregistree);
}
/** Clé liée au résultat : un nouveau refus remonte le champ avec la saisie renvoyée. */
function cleResultat(r: ResultatReglage | null): string {
  return r
    ? `${r.ok ? "ok" : "refus"}:${r.message}:${r.ok ? "" : JSON.stringify(r.saisie ?? {})}`
    : "initial";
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

export function ChaineConsole({
  actif,
  contenusApiParJour,
  bornes,
  peutEcrire,
}: {
  actif: boolean;
  contenusApiParJour: number;
  bornes: { readonly min: number; readonly max: number; readonly defaut: number };
  peutEcrire: boolean;
}): React.ReactElement {
  const [r, action, enCours] = useActionState(changerChaineAction, null);
  const [rApi, actionApi, enCoursApi] = useActionState(changerChaineAction, null);
  return (
    <>
      <form action={action}>
        <input type="hidden" name="actif" value={actif ? "false" : "true"} />
        <button type="submit" className="admin-button" disabled={!peutEcrire || enCours}>
          {actif ? "Éteindre la chaîne" : "Allumer la chaîne"}
        </button>
        <Retour r={r} />
      </form>
      <form action={actionApi}>
        <p>
          <label>
            Contenus par jour par la voie API ({bornes.min} à {bornes.max}, défaut {bornes.defaut}){" "}
            <input
              type="number"
              name="contenusApiParJour"
              required
              min={bornes.min}
              max={bornes.max}
              step={1}
              key={cleResultat(rApi)}
              defaultValue={saisieOu(rApi, "contenusApiParJour", contenusApiParJour)}
              disabled={!peutEcrire}
            />
          </label>
        </p>
        <button type="submit" className="admin-button" disabled={!peutEcrire || enCoursApi}>
          Enregistrer la voie API
        </button>
        <Retour r={rApi} />
      </form>
    </>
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
      {/* Valeurs d'origine : un champ laissé tel quel n'est pas réécrit en base. */}
      <input type="hidden" name="origineParJour" value={parJour} />
      <input type="hidden" name="origineGeneration" value={generation} />
      <input type="hidden" name="origineBudgetUsd" value={budgetUsd} />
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
            key={cleResultat(r)}
            defaultValue={saisieOu(r, "parJour", parJour)}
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
            key={cleResultat(r)}
            defaultValue={saisieOu(r, "generation", generation)}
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
            key={cleResultat(r)}
            defaultValue={saisieOu(r, "budgetUsd", budgetUsd)}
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

/** Retour arrière : suspendre les jobs en file du plan. Confirmation navigateur, super_admin seul. */
export function BoutonSuspensionPlan({ peutEcrire }: { peutEcrire: boolean }): React.ReactElement {
  const [r, action] = useActionState(suspendreJobsEnFilePlan365Action, null);
  return (
    <form action={action}>
      <input type="hidden" name="confirme" value="oui" />
      {peutEcrire ? (
        <ConfirmSubmitButton
          className="admin-button"
          confirmMessage="Suspendre tous les jobs du plan 2027 encore en file ? Ceux déjà en cours ne sont pas touchés ; « Remettre en jeu » les reprend. Cela n'éteint pas le plan : éteignez aussi le plan."
        >
          Suspendre les jobs en file du plan
        </ConfirmSubmitButton>
      ) : (
        <p className="admin-meta-block">Réservé au super administrateur.</p>
      )}
      <Retour r={r} />
    </form>
  );
}
