"use client";
// use-client: useActionState (garde les valeurs saisies quand l'action refuse, sans JavaScript côté espace apporteur).

// Formulaire d'un BROUILLON de challenge (création ou modification). Les valeurs saisies sont
// renvoyées par l'action en cas d'erreur : un règlement long ne se perd jamais. Rien n'est publié
// ici ; la publication a son propre écran.

import { useActionState } from "react";

import { AdminFormField } from "@/components/admin/ui/AdminFormField";
import {
  CARTES_SAISISSABLES,
  LIBELLES_CARTES,
  REPERES_VIREMENT,
} from "@/features/apporteurs-reseau/challenge-affiche-cartes";
import {
  enregistrerBrouillonAction,
  modifierChallengePublieAction,
  type EtatFormulaireChallenge,
} from "@/features/apporteurs-reseau/actions-challenges-console";

import { ConfirmationModification } from "./ConfirmationModification";

export interface ValeursChallenge {
  id?: string;
  titre: string;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string;
  produit: string;
  critere: string;
  seuil: string;
  primeHt: string;
  reglement: string;
  /** Cartes cochées de l'affiche : `carte_<clé>` = « oui », `virementJours`, `virementRepere`. */
  [carte: `carte_${string}`]: string | undefined;
  virementJours?: string;
  virementRepere?: string;
}

/** Modifier un challenge que personne n'a vu (brouillon ou publié non annoncé). */
export interface Modification {
  version: string;
  publie: boolean;
  cartes: boolean;
}

async function modifier(
  _prev: EtatFormulaireChallenge,
  fd: FormData,
): Promise<EtatFormulaireChallenge> {
  const r = await modifierChallengePublieAction({ etat: "initial" }, fd);
  if (r.etat !== "erreur") return { etat: "initial" };
  const valeurs = Object.fromEntries([...fd.entries()].map(([k, x]) => [k, String(x)]));
  return { etat: "erreur", message: r.message, valeurs };
}

export function FormulaireChallenge({
  initial,
  modification,
}: {
  initial: ValeursChallenge;
  modification?: Modification;
}) {
  const [etat, action, enCours] = useActionState<EtatFormulaireChallenge, FormData>(
    modification ? modifier : enregistrerBrouillonAction,
    { etat: "initial" },
  );
  const v = (k: string): string =>
    etat.etat === "erreur"
      ? (etat.valeurs[k] ?? "")
      : ((initial as unknown as Record<string, string | undefined>)[k] ?? "");
  return (
    <form action={action} className="flex flex-col gap-[var(--space-admin-4)]">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {modification ? <input type="hidden" name="version" value={modification.version} /> : null}
      {etat.etat === "erreur" ? (
        <p role="alert" className="text-[color:var(--color-admin-danger)]">
          {etat.message}
        </p>
      ) : null}
      <AdminFormField
        label="Titre"
        name="titre"
        type="text"
        required
        defaultValue={v("titre")}
        hint="Le nom que l'apporteur lira. Il ne contient ni compte à rebours ni formule de pression."
      />
      <div className="grid grid-cols-1 gap-[var(--space-admin-4)] md:grid-cols-3 [&>*]:min-w-0">
        <AdminFormField
          label="Premier jour (heure de Paris)"
          name="debutLe"
          type="date"
          required
          defaultValue={v("debutLe")}
        />
        <AdminFormField
          label="Dernier jour (heure de Paris)"
          name="finLe"
          type="date"
          required
          defaultValue={v("finLe")}
        />
        <AdminFormField
          label="Dernier jour de paiement client"
          name="paiementJusquAu"
          type="date"
          defaultValue={v("paiementJusquAu")}
          hint="Obligatoire pour publier. Fixe jusqu'à quand le paiement du client compte pour la prime."
        />
      </div>
      <div className="grid grid-cols-1 gap-[var(--space-admin-4)] md:grid-cols-4 [&>*]:min-w-0">
        <AdminFormField
          label="Produit"
          name="produit"
          type="select"
          required
          defaultValue={v("produit") || "journee-ia"}
          options={[{ value: "journee-ia", label: "Journée IA" }]}
        />
        <AdminFormField
          label="Condition"
          name="critere"
          type="select"
          required
          defaultValue={v("critere") || "facturees_dans_la_periode"}
          options={[{ value: "facturees_dans_la_periode", label: "Facturées dans la période" }]}
        />
        <AdminFormField
          label="Seuil (nombre)"
          name="seuil"
          type="number"
          required
          defaultValue={v("seuil")}
        />
        <AdminFormField
          label="Prime HT (€)"
          name="primeHt"
          type="text"
          required
          defaultValue={v("primeHt")}
        />
      </div>
      <AdminFormField
        label="Règlement"
        name="reglement"
        type="textarea"
        rows={14}
        required
        defaultValue={v("reglement")}
        hint="Texte publié tel quel. Il dit que rien n'est attendu de l'apporteur. Figé à la publication."
      />
      <fieldset className="flex min-w-0 flex-col gap-[var(--space-admin-2)] rounded-lg border p-3">
        <legend className="px-1 font-semibold">Cartes de l&apos;affiche (facultatif)</legend>
        <p className="text-[length:var(--text-admin-sm)]">
          Cochez ce qui est écrit dans le règlement. Chaque carte doit retrouver son article : sinon
          la publication est refusée. Quatre cartes au plus.
        </p>
        {CARTES_SAISISSABLES.map((cle) => (
          <div key={cle} className="flex flex-wrap items-center gap-2">
            <label
              className={
                modification ? "flex min-h-[44px] items-center gap-3" : "flex items-center gap-2"
              }
            >
              <input
                type="checkbox"
                name={`carte_${cle}`}
                value="oui"
                defaultChecked={v(`carte_${cle}`) === "oui"}
              />
              <span>{LIBELLES_CARTES[cle]}</span>
            </label>
            {cle === "virement" ? (
              <>
                <input
                  type="number"
                  name="virementJours"
                  min={1}
                  max={180}
                  aria-label="Délai de virement en jours"
                  className="w-20 rounded border px-2 py-1"
                  defaultValue={v("virementJours")}
                />
                <span>jours après</span>
                <select
                  name="virementRepere"
                  aria-label="Point de départ du délai"
                  className="max-w-full min-w-0 rounded border px-2 py-1"
                  defaultValue={v("virementRepere") || "autofacture"}
                >
                  {Object.entries(REPERES_VIREMENT).map(([val, lib]) => (
                    <option key={val} value={val}>
                      {lib}
                    </option>
                  ))}
                </select>
              </>
            ) : null}
          </div>
        ))}
      </fieldset>
      {modification ? (
        <ConfirmationModification publie={modification.publie} cartes={modification.cartes} />
      ) : null}
      <div>
        <button type="submit" disabled={enCours} className="admin-button min-h-[44px]">
          {enCours
            ? "Enregistrement…"
            : modification
              ? "Enregistrer les modifications"
              : "Enregistrer le brouillon"}
        </button>
      </div>
    </form>
  );
}
