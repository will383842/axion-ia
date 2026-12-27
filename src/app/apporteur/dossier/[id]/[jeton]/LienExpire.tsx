"use client"; // use-client: useActionState pour le bouton « Recevoir un nouveau lien »

// Page « lien expiré » du dossier d'apporteur : message neutre, un bouton. Aucun prénom, aucune
// adresse : la personne qui tient l'URL n'apprend rien sur la fiche.

import { useActionState } from "react";

import { demanderNouveauLien, type EtatNouveauLien } from "./actions-lien-expire";

export function LienExpire({
  id,
  jeton,
  integre = false,
  astuce,
}: {
  id: string;
  jeton: string;
  /** Nouveau design : la page (titre, phrase) est posée autour ; ne rend que le bouton et la réponse. */
  integre?: boolean;
  /** Nouveau design : conseil montré seulement une fois le nouveau lien envoyé. */
  astuce?: string;
}) {
  const [etat, action, enCours] = useActionState<EtatNouveauLien | undefined, FormData>(
    demanderNouveauLien,
    undefined,
  );
  if (integre) {
    return (
      <>
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <button
            type="submit"
            disabled={enCours || etat?.envoye === true}
            className="bg-terracotta hover:bg-terracotta-deep min-h-[56px] w-full rounded-xl px-6 text-[17px] font-bold text-white disabled:opacity-60"
          >
            Recevoir le lien de mon espace
          </button>
        </form>
        {etat ? (
          <p role="status" className="text-fg text-[18px]">
            {etat.message}
          </p>
        ) : null}
        {etat?.envoye && astuce ? (
          <p className="text-fg-soft text-[18px] leading-relaxed">{astuce}</p>
        ) : null}
      </>
    );
  }
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-2xl font-semibold">Ce lien a expiré</h1>
      <p className="mt-4">
        Pour votre sécurité, le lien de votre dossier n&apos;est valable que 30 jours. Vos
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
