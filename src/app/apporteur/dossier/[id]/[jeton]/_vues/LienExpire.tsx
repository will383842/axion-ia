"use client"; // use-client: useActionState pour le bouton « Recevoir un nouveau lien »

// Page « lien expiré » du dossier d'apporteur : message neutre, un bouton. Aucun prénom, aucune
// adresse : la personne qui tient l'URL n'apprend rien sur la fiche.

import { useActionState } from "react";

import { demanderNouveauLien, type EtatNouveauLien } from "../actions-lien-expire";

export function LienExpire({ id, jeton }: { id: string; jeton: string }) {
  const [etat, action, enCours] = useActionState<EtatNouveauLien | undefined, FormData>(
    demanderNouveauLien,
    undefined,
  );
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-2xl font-semibold">Ce lien a expiré</h1>
      <p className="mt-4">
        Ce lien a expiré. Pour votre sécurité, un lien n&apos;est valable que 30 jours. Vos
        informations déjà saisies sont conservées.
      </p>
      <form action={action} className="mt-6">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="jeton" value={jeton} />
        <button
          type="submit"
          disabled={enCours || etat?.envoye === true}
          className="rounded-md bg-[var(--color-brand)] px-5 py-3 font-medium text-white disabled:opacity-60"
        >
          Recevoir un nouveau lien
        </button>
      </form>
      {etat ? (
        <p role="status" className="mt-4">
          {etat.message}
        </p>
      ) : null}
    </main>
  );
}
