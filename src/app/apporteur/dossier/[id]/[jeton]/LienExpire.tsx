"use client"; // use-client: useActionState pour le bouton « Recevoir un nouveau lien »

// Page « lien expiré » du dossier d'apporteur : message neutre, un bouton. Aucun prénom, aucune
// adresse : la personne qui tient l'URL n'apprend rien sur la fiche.

import { useActionState } from "react";

import { demanderNouveauLien, type EtatNouveauLien } from "./actions-lien-expire";

export function LienExpire({
  id,
  jeton,
  integre = false,
}: {
  id: string;
  jeton: string;
  /** Nouveau design : la page (titre, phrase) est posée autour ; ne rend que le bouton et la réponse. */
  integre?: boolean;
}) {
  const [etat, action, enCours] = useActionState<EtatNouveauLien | undefined, FormData>(
    demanderNouveauLien,
    undefined,
  );
  const formulaire = (
    <>
      <form action={action} className={integre ? "" : "mt-6"}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="jeton" value={jeton} />
        <button
          type="submit"
          disabled={enCours || etat?.envoye === true}
          className={
            integre
              ? "bg-terracotta hover:bg-terracotta-deep min-h-[56px] w-full rounded-xl px-6 text-[17px] font-bold text-white disabled:opacity-60"
              : "bg-terracotta hover:bg-terracotta-deep min-h-[48px] rounded-xl px-5 text-[17px] font-bold text-white disabled:opacity-60"
          }
        >
          {integre ? "Recevoir le lien de mon espace" : "Recevoir un nouveau lien"}
        </button>
      </form>
      {etat ? (
        <p role="status" className={integre ? "text-fg text-[18px]" : "mt-4 text-[17px]"}>
          {etat.message}
        </p>
      ) : null}
    </>
  );
  if (integre) return formulaire;
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-[28px] leading-tight font-semibold">Ce lien a expiré</h1>
      <p className="mt-4 text-[17px]">
        Pour votre sécurité, le lien de votre dossier n&apos;est valable que 30 jours. Vos
        informations déjà saisies sont conservées.
      </p>
      {formulaire}
    </main>
  );
}
