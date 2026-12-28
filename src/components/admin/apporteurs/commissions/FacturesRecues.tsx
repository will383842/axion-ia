"use client";
// use-client: copie du texte, saisie et contrôle d'une facture reçue, avec retour sans recharger.

import { startTransition, useActionState, useState, type FormEvent } from "react";

import {
  declarerConformeAction,
  detailEnvoyeAction,
  enregistrerFactureAction,
  refuserFactureAction,
  type EtatActionFacture,
} from "@/features/apporteurs-reseau/actions-facture-recue";

const INITIAL: EtatActionFacture = { etat: "initial" };
const PETIT = "text-[length:var(--text-admin-sm)]";

function Retour({ etat }: { etat: EtatActionFacture }) {
  if (etat.etat === "initial") return null;
  return (
    <p
      role={etat.etat === "ok" ? "status" : "alert"}
      className={PETIT}
      style={{
        color: etat.etat === "ok" ? "var(--color-admin-success)" : "var(--color-admin-destructive)",
      }}
    >
      {etat.message}
    </p>
  );
}

/** Envoi sans `action=` : React viderait le formulaire après un refus, et tout serait à ressaisir. */
const sansVider = (action: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  startTransition(() => action(fd));
};

function Champ({
  libelle,
  name,
  type = "text",
  requis = true,
}: {
  libelle: string;
  name: string;
  type?: string;
  requis?: boolean;
}) {
  return (
    <label className={`flex flex-col gap-[var(--space-admin-1)] ${PETIT}`}>
      {libelle}
      <input name={name} type={type} required={requis} className="admin-input" />
    </label>
  );
}

export function DetailAEnvoyer({
  commissionId,
  texte,
  dejaEnvoye,
}: {
  commissionId: string;
  texte: string;
  dejaEnvoye: boolean;
}) {
  const [etat, action, enCours] = useActionState(detailEnvoyeAction, INITIAL);
  const [copie, setCopie] = useState(false);
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      <details className={PETIT}>
        <summary>Voir le texte à envoyer</summary>
        <pre className="break-words whitespace-pre-wrap">{texte}</pre>
      </details>
      <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
        <button
          type="button"
          className="admin-button-secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(texte).then(() => setCopie(true));
          }}
        >
          {copie ? "Texte copié" : "Copier le texte"}
        </button>
        {dejaEnvoye || etat.etat === "ok" ? (
          <span className={PETIT}>Détail noté comme envoyé.</span>
        ) : (
          <form action={action}>
            <input type="hidden" name="commissionId" value={commissionId} />
            <input type="hidden" name="confirmer" value="oui" />
            <button type="submit" className="admin-button-secondary" disabled={enCours}>
              J&apos;ai envoyé le détail
            </button>
          </form>
        )}
      </div>
      <Retour etat={etat} />
    </div>
  );
}

export function EnregistrerFacture({
  apporteurId,
  primes,
}: {
  apporteurId: string;
  primes: ReadonlyArray<{ commissionId: string; libelle: string }>;
}) {
  const [etat, action, enCours] = useActionState(enregistrerFactureAction, INITIAL);
  return (
    <details>
      <summary className="font-medium">Enregistrer la facture reçue</summary>
      <form onSubmit={sansVider(action)} className="flex flex-col gap-[var(--space-admin-2)]">
        <input type="hidden" name="apporteurId" value={apporteurId} />
        <input type="hidden" name="confirmer" value="oui" />
        <fieldset className={PETIT}>
          <legend>Primes couvertes par la facture</legend>
          {primes.map((p) => (
            <label key={p.commissionId} className="flex items-center gap-[var(--space-admin-2)]">
              <input type="checkbox" name="commissionId" value={p.commissionId} />
              {p.libelle}
            </label>
          ))}
        </fieldset>
        <Champ libelle="Numéro de la facture" name="numero" />
        <Champ libelle="Date de la facture" name="dateFacture" type="date" />
        <Champ libelle="Date de réception" name="recueLe" type="date" />
        <Champ libelle="Montant hors taxes (€)" name="ht" />
        <Champ libelle="TVA (€, 0 en franchise)" name="tva" />
        <Champ libelle="Total TTC (€)" name="ttc" />
        <Champ libelle="N° de TVA de la personne" name="numeroTva" requis={false} />
        <label className={`flex flex-col gap-[var(--space-admin-1)] ${PETIT}`}>
          Facture en PDF (10 Mo au plus)
          <input name="fichier" type="file" accept="application/pdf" required />
        </label>
        <button type="submit" className="admin-button" disabled={enCours}>
          Enregistrer
        </button>
        <Retour etat={etat} />
      </form>
    </details>
  );
}

export function ControlerFacture({
  id,
  fichierPresent,
  cases,
  motifs,
}: {
  id: string;
  fichierPresent: boolean;
  cases: ReadonlyArray<readonly [string, string]>;
  motifs: ReadonlyArray<readonly [string, string]>;
}) {
  const [etat, action, enCours] = useActionState(declarerConformeAction, INITIAL);
  const [refus, refuser, refusEnCours] = useActionState(refuserFactureAction, INITIAL);
  if (etat.etat === "ok") return <Retour etat={etat} />;
  if (refus.etat === "ok") return <Retour etat={refus} />;
  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <details hidden={!fichierPresent}>
        <summary className="font-medium">Contrôler</summary>
        <form onSubmit={sansVider(action)} className="flex flex-col gap-[var(--space-admin-2)]">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="confirmer" value="oui" />
          <fieldset className={PETIT}>
            <legend>La facture porte bien :</legend>
            {cases.map(([cle, libelle]) => (
              <label key={cle} className="flex items-start gap-[var(--space-admin-2)]">
                <input type="checkbox" name="controle" value={cle} required />
                {libelle}
              </label>
            ))}
          </fieldset>
          <button type="submit" className="admin-button" disabled={enCours}>
            Facture conforme
          </button>
          <Retour etat={etat} />
        </form>
      </details>
      <details>
        <summary className="font-medium">Facture à refaire</summary>
        <form onSubmit={sansVider(refuser)} className="flex flex-col gap-[var(--space-admin-2)]">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="confirmer" value="oui" />
          <label className={`flex flex-col gap-[var(--space-admin-1)] ${PETIT}`}>
            Motif
            <select name="motifCode" required defaultValue="" className="admin-input">
              <option value="" disabled>
                Choisir…
              </option>
              {motifs.map(([cle, libelle]) => (
                <option key={cle} value={cle}>
                  {libelle}
                </option>
              ))}
            </select>
          </label>
          <Champ libelle="Précision. N'écrivez aucun nom." name="motif" requis={false} />
          <button type="submit" className="admin-button-secondary" disabled={refusEnCours}>
            Facture à refaire
          </button>
          <Retour etat={refus} />
        </form>
      </details>
    </div>
  );
}
